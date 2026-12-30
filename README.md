# Carbon King FZCO invoice generator

Commercial invoices with packing lists, proformas, quotations, payment receipts
and official letters for the Dubai company. A static site (GitHub Pages, no
build step) with Supabase for login and records.

## Where things are
- `index.html`, `site.css`: the page
- `js/app.js`: form behaviour; `js/documents.js`: printed layouts
- `js/doc-logic.js`: numbers, totals, dates; `js/doc-store.js`: login and records
- `supabase/migrations/`: tables, all prefixed `ckd_`, and access rules

## Private data
This repository is public. Bank accounts, the stamp and signature, and the list
of people with access are **not** in it: they are in `ckd_settings` and
`ckd_users`. Never commit them. `private/` is ignored by git.

- Give someone access: invite them under Supabase → Authentication → Users, then
  add their email in lower case to `ckd_users`. Remove the row to end access.
- Bank details: `ckd_settings`, key `banks`. Email and phone for email drafts:
  key `contact`, e.g. `{"email": "...", "phone": "..."}`.

## Rules
- Numbers: `CKFZCO/002/26-27`, `CKFZCO/PI/1126/26-27`, `CKFZCO/QT/001/26-27`.
  The year label changes on 1 January ("26-27" is 2026) and numbering restarts.
- One price per proforma number, one buyer per number. The database enforces both.
- Every download is recorded. Drafts and the address book stay in the browser.

## Tests
    node --test tests/*.test.js
    node tests/browser.js            # Playwright + poppler, stand-in database
    PGHOST=... PGPORT=... PGUSER=postgres sh tests/db/run.sh   # throwaway Postgres 16
