-- Purchase orders are recorded with the other documents. The one-party-per-number
-- rule applies to them; the fixed-price rule stays for proformas only.
alter table public.ckd_documents drop constraint ckd_documents_doc_type_check;
alter table public.ckd_documents add constraint ckd_documents_doc_type_check
  check (doc_type in ('invoice', 'proforma', 'quotation', 'purchase'));
