-- Access and number rules. Any failed check raises and stops the run.
insert into public.ckd_users (email) values ('a@example.com'), ('b@example.com');
insert into public.ckd_settings (key, value) values ('contact', '{}');

create function pg_temp.login(who text) returns void language sql security definer as $$
  select set_config('request.jwt.claims', json_build_object('sub', id, 'email', email)::text, false)
  from auth.users where email = who; $$;
create function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
  begin if cond is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.refused(q text, code text, what text) returns void language plpgsql as $$
  begin
    begin execute q; exception when others then
      if sqlstate = code then raise notice 'ok: % (%)', what, sqlerrm; return; end if;
      raise exception 'FAILED: % got % %', what, sqlstate, sqlerrm;
    end;
    raise exception 'FAILED: % was allowed', what;
  end $$;
create function pg_temp.ins(t text, n text, buyer text, amt numeric, cur text default 'USD') returns text language sql as $$
  select format('insert into public.ckd_documents (doc_type,doc_no,doc_date,party_name,amount,currency,data) values (%L,%L,%L,%L,%s,%L,''{}'')',
    t, n, '2026-12-30', buyer, amt, cur) $$;
do $$ begin execute 'grant usage on schema ' || (select nspname from pg_namespace where oid = pg_my_temp_schema()) || ' to authenticated, anon'; end $$;

set role anon;
select pg_temp.refused('select * from public.ckd_documents', '42501', 'signed-out visitor cannot read records');
select pg_temp.refused('select * from public.ckd_settings', '42501', 'signed-out visitor cannot read bank details');
select pg_temp.refused('select public.ckd_allowed()', '42501', 'signed-out visitor cannot call functions');
reset role;

set role authenticated;
select pg_temp.login('outsider@example.com');
select pg_temp.ok(not public.ckd_allowed(), 'other-app user is not allowed');
select pg_temp.ok((select count(*) = 0 from public.ckd_settings), 'other-app user sees no bank details');
select pg_temp.refused(pg_temp.ins('invoice','X/001/26-27','X',1), '42501', 'other-app user cannot save');
select pg_temp.refused('select * from public.ckd_users', '42501', 'allow-list is not readable');

select pg_temp.login('a@example.com');
select pg_temp.ok((select count(*) = 1 from public.ckd_settings), 'allowed user reads settings');
select pg_temp.refused('update public.ckd_settings set value = ''{}''', '42501', 'allowed user cannot change bank details');
do $$ begin execute pg_temp.ins('proforma',' ckfzco/pi/1126/26-27 ','Sample Metals',361400); end $$;
do $$ begin execute pg_temp.ins('invoice','CKFZCO/002/26-27','Other Buyer',10); end $$;
select pg_temp.ok((select count(*) = 1 from public.ckd_documents where doc_no = 'CKFZCO/PI/1126/26-27' and created_by_email = 'a@example.com'), 'number is tidied, creator stamped');

select pg_temp.login('b@example.com');
select pg_temp.refused(pg_temp.ins('proforma','CKFZCO/PI/1126/26-27','Sample Metals',84000), 'CKD02', 'second price on a proforma');
select pg_temp.refused(pg_temp.ins('proforma','CKFZCO/PI/1126/26-27','Sample Metals',361400,'AED'), 'CKD02', 'second currency on a proforma');
select pg_temp.refused(pg_temp.ins('proforma','CKFZCO/PI/1126/26-27','Other Ltd',361400), 'CKD01', 'number used for another buyer');
do $$ begin execute pg_temp.ins('proforma','CKFZCO/PI/1126/26-27','SAMPLE  Metals.',361400); end $$;
do $$ begin execute pg_temp.ins('invoice','CKFZCO/002/26-27','Other Buyer',12); end $$;
select pg_temp.ok((select count(*) = 4 from public.ckd_documents), 'same-price re-issue and corrected invoice are saved; everyone sees all');
select pg_temp.ok(public.ckd_max_seq('proforma','CKFZCO/PI/','26-27') = 1126, 'proforma series');
select pg_temp.ok(public.ckd_max_seq('invoice','CKFZCO/','26-27') = 2, 'invoice series ignores proformas');
select pg_temp.ok(public.ckd_max_seq('invoice','CKFZCO/','27-28') = 0, 'new year starts empty');
do $$ begin execute pg_temp.ins('purchase','CKFZCO/PO/1121/26-27','Supplier A',100); end $$;
do $$ begin execute pg_temp.ins('purchase','CKFZCO/PO/1121/26-27','Supplier A',120); end $$;
select pg_temp.refused(pg_temp.ins('purchase','CKFZCO/PO/1121/26-27','Supplier B',100), 'CKD01', 'order number used for another supplier');
select pg_temp.refused(pg_temp.ins('other','X/1','X',1), '23514', 'unknown document type');
select pg_temp.ok(public.ckd_max_seq('invoice','CKFZCO/','26-27') = 2, 'purchase orders do not move the invoice series');
with d as (delete from public.ckd_documents where created_by_email = 'a@example.com' returning 1)
  select pg_temp.ok((select count(*) = 0 from d), 'cannot delete another person''s records');
select pg_temp.refused('update public.ckd_documents set amount = 1', '42501', 'records cannot be edited');
with d as (delete from public.ckd_documents returning 1)
  select pg_temp.ok((select count(*) = 4 from d), 'can delete own records');
reset role;
