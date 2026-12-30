-- Carbon King FZCO (Dubai) invoice site: records, private settings, access.
--
-- Everything is prefixed ckd_ and nothing outside that prefix is touched, so
-- this can run in its own Supabase project or in one shared with other apps.
--
-- Access: only emails in ckd_users can read or write anything here. Every
-- listed user sees every record; only the person who created one can delete it.
-- Records are append-only: a changed re-issue adds a row.

-- ─── Allow-list ─────────────────────────────────────────────────────────────
create table public.ckd_users (
  email      text primary key check (email = lower(trim(email)) and email like '%@%'),
  created_at timestamptz not null default now()
);
alter table public.ckd_users enable row level security;
-- No policies: read only through ckd_allowed().
revoke all on table public.ckd_users from anon, authenticated;
grant all on table public.ckd_users to service_role;

-- The email comes from the verified JWT, so the browser can't spoof it.
create function public.ckd_allowed()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.ckd_users u where u.email = lower(auth.jwt() ->> 'email')
  );
$$;
revoke all on function public.ckd_allowed() from public, anon;
grant execute on function public.ckd_allowed() to authenticated;

-- ─── Private settings: bank accounts, stamp + signature ─────────────────────
-- Kept here because the site's own files are public. Users can read, not edit.
create table public.ckd_settings (
  key        text primary key check (key in ('banks', 'stamp', 'contact')),
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.ckd_settings enable row level security;
create policy ckd_settings_select on public.ckd_settings
  for select to authenticated using ((select public.ckd_allowed()));
revoke all on table public.ckd_settings from anon, authenticated;
grant select on table public.ckd_settings to authenticated;
grant all on table public.ckd_settings to service_role;

-- ─── Documents ──────────────────────────────────────────────────────────────
create table public.ckd_documents (
  id               uuid primary key default gen_random_uuid(),
  doc_type         text not null check (doc_type in ('invoice', 'proforma', 'quotation')),
  doc_no           text not null check (length(trim(doc_no)) > 0),
  doc_date         date not null,
  party_name       text not null check (length(trim(party_name)) > 0),
  amount           numeric(14, 2) not null,
  currency         text not null,
  pol              text,
  pod              text,
  items            integer not null default 0,
  data             jsonb not null,   -- full form state; the site restores from this
  created_by       uuid not null default auth.uid() references auth.users (id),
  created_by_email text not null default lower(auth.jwt() ->> 'email'),
  created_at       timestamptz not null default now()
);
create index ckd_documents_type_no_idx on public.ckd_documents (doc_type, upper(trim(doc_no)));
create index ckd_documents_created_at_idx on public.ckd_documents (created_at desc);
create index ckd_documents_created_by_idx on public.ckd_documents (created_by);

alter table public.ckd_documents enable row level security;
create policy ckd_documents_select on public.ckd_documents
  for select to authenticated using ((select public.ckd_allowed()));
create policy ckd_documents_insert on public.ckd_documents
  for insert to authenticated
  with check ((select public.ckd_allowed()) and created_by = (select auth.uid()));
create policy ckd_documents_delete on public.ckd_documents
  for delete to authenticated
  using ((select public.ckd_allowed()) and created_by = (select auth.uid()));
revoke all on table public.ckd_documents from anon, authenticated;
grant select, insert, delete on table public.ckd_documents to authenticated;
grant all on table public.ckd_documents to service_role;

-- Stamps ownership and enforces the number rules. Messages are shown to the
-- user as they are.
--   CKD01: a number belongs to one buyer.
--   CKD02: a proforma number keeps one price (amount + currency).
create function public.ckd_documents_check()
returns trigger language plpgsql set search_path = ''
as $$
declare
  prev public.ckd_documents;
begin
  new.doc_no := upper(trim(new.doc_no));
  if auth.uid() is not null then
    new.created_by       := auth.uid();
    new.created_by_email := lower(auth.jwt() ->> 'email');
    new.created_at       := now();
  end if;

  -- Two people saving the same number at once are checked one after the other.
  perform pg_advisory_xact_lock(hashtext('ckd:' || new.doc_type || ':' || new.doc_no));

  select d.* into prev from public.ckd_documents d
  where d.doc_type = new.doc_type and upper(trim(d.doc_no)) = new.doc_no
  order by d.created_at desc limit 1;
  if not found then return new; end if;

  if lower(regexp_replace(prev.party_name, '[[:space:][:punct:]]+', '', 'g'))
     <> lower(regexp_replace(new.party_name, '[[:space:][:punct:]]+', '', 'g')) then
    raise exception '% is already used for %. Use a new number.', new.doc_no, prev.party_name
      using errcode = 'CKD01';
  end if;
  if new.doc_type = 'proforma'
     and (prev.amount <> new.amount or prev.currency <> new.currency) then
    raise exception '% was already issued at % %. A different price needs a new proforma number.',
      new.doc_no, prev.currency, to_char(prev.amount, 'FM999,999,999,990.00')
      using errcode = 'CKD02';
  end if;
  return new;
end;
$$;
revoke all on function public.ckd_documents_check() from public, anon, authenticated;
create trigger ckd_documents_check before insert on public.ckd_documents
  for each row execute function public.ckd_documents_check();

-- Highest sequence used for a type + prefix + year label, e.g.
-- ('proforma', 'CKFZCO/PI/', '26-27'). The part after the prefix must be exactly
-- '<digits>/<year>', so CKFZCO/PI/… never counts towards CKFZCO/ invoices.
create function public.ckd_max_seq(p_doc_type text, p_prefix text, p_year text)
returns integer language sql stable set search_path = ''
as $$
  select coalesce(max(split_part(s.rest, '/', 1)::int), 0)
  from (
    select substring(d.doc_no from length(p_prefix) + 1) as rest
    from public.ckd_documents d
    where d.doc_type = p_doc_type and left(d.doc_no, length(p_prefix)) = upper(p_prefix)
  ) s
  where s.rest ~ '^\d{1,9}/[^/]+$' and split_part(s.rest, '/', 2) = p_year;
$$;
revoke all on function public.ckd_max_seq(text, text, text) from public, anon;
grant execute on function public.ckd_max_seq(text, text, text) to authenticated;
