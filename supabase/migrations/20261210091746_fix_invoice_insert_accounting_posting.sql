-- Ensure invoices created directly in the issued state are accounted for.
-- The journal writer is idempotent by source type, source ID, and source event.
create or replace function public.reevizit_account_for_invoice_issue()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_ar text;
  v_revenue text;
begin
  if new.status <> 'issued' then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status = 'issued' then
    return new;
  end if;

  if new.total is null or new.total <= 0 then
    raise exception 'Issued invoice must have a positive total before accounting post'
      using errcode = '23514';
  end if;

  v_ar := public.reevizit_account_code_for_currency('1030', new.currency);
  v_revenue := public.reevizit_account_code_for_currency('4000', new.currency);

  perform public.reevizit_post_journal(
    'invoice', new.id, 'invoice_issued',
    'Revenue recognized for invoice ' || new.invoice_number,
    new.currency,
    jsonb_build_array(
      jsonb_build_object('account_code', v_ar, 'debit', new.total, 'credit', 0, 'memo', 'Accounts receivable'),
      jsonb_build_object('account_code', v_revenue, 'debit', 0, 'credit', new.total, 'memo', 'Service revenue')
    ),
    coalesce(new.issued_at, now()), new.created_by,
    jsonb_build_object(
      'invoice_number', new.invoice_number,
      'project_id', new.project_id,
      'subtotal', new.subtotal,
      'discount', new.discount,
      'consultation_credit_applied', new.consultation_credit_applied
    )
  );

  return new;
end
$function$;

drop trigger if exists reevizit_invoice_issue_accounting_post on public.reevizit_invoices;

create trigger reevizit_invoice_issue_accounting_post
after insert or update of status on public.reevizit_invoices
for each row
execute function public.reevizit_account_for_invoice_issue();
