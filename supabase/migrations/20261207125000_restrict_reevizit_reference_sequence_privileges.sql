-- Restrict Reevizit reference sequences to the server-side service role.
-- The API creates inquiries, expenses and receipts through service-role RPCs;
-- no browser/client code should call nextval() directly.
--
-- This is intentionally limited to the three Reevizit-owned sequences. Do not
-- change schema-wide default privileges: public is shared with other apps.

do $$
declare
  v_expected text[] := array[
    'reevizit_expense_ref_seq',
    'reevizit_inquiry_ref_seq',
    'reevizit_receipt_ref_seq'
  ];
  v_found text[];
begin
  select array_agg(c.relname order by c.relname)
    into v_found
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'S'
    and c.relname = any(v_expected);

  if coalesce(v_found, array[]::text[]) <> v_expected then
    raise exception 'Expected exactly the three Reevizit reference sequences; found %', v_found
      using errcode = '55000';
  end if;
end;
$$;

revoke all privileges on sequence
  public.reevizit_expense_ref_seq,
  public.reevizit_inquiry_ref_seq,
  public.reevizit_receipt_ref_seq
from public, anon, authenticated;

-- Keep server-side API sequence access explicit even if defaults change.
grant usage, select, update on sequence
  public.reevizit_expense_ref_seq,
  public.reevizit_inquiry_ref_seq,
  public.reevizit_receipt_ref_seq
to service_role;
