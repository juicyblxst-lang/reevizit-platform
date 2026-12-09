-- The settlement match target was referenced by the original RPC but its FK column
-- was missing from the statement-line table.
alter table public.reevizit_bank_statement_lines
  add column if not exists matched_settlement_id uuid
  references public.reevizit_paystack_settlements(id);

alter table public.reevizit_bank_statement_lines
  drop constraint if exists reevizit_statement_line_one_match;

alter table public.reevizit_bank_statement_lines
  add constraint reevizit_statement_line_one_match
  check (num_nonnulls(matched_payment_id,matched_refund_id,matched_settlement_id)<=1);

-- Tighten manual statement matching to verified financial events only.

create or replace function public.reevizit_admin_match_statement_line(
  p_statement_line_id uuid,
  p_payment_id uuid,
  p_refund_id uuid,
  p_settlement_id uuid,
  p_actor_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line public.reevizit_bank_statement_lines;
  v_payment public.reevizit_payments;
  v_refund public.reevizit_refunds;
  v_settlement public.reevizit_paystack_settlements;
begin
  if p_actor_user_id is null then
    raise exception 'An acting administrator is required' using errcode='22023';
  end if;

  select * into v_line
  from public.reevizit_bank_statement_lines
  where id=p_statement_line_id
  for update;

  if not found or v_line.match_status<>'unmatched' then
    raise exception 'Statement line is not available for matching' using errcode='23514';
  end if;

  if num_nonnulls(p_payment_id,p_refund_id,p_settlement_id)<>1 then
    raise exception 'Choose exactly one payment, refund or settlement' using errcode='22023';
  end if;

  if p_payment_id is not null then
    select * into v_payment from public.reevizit_payments where id=p_payment_id;
    if not found or v_payment.status not in ('confirmed','exception_review')
      or v_line.direction<>'credit' or v_line.currency<>v_payment.currency
      or v_line.amount<>v_payment.amount_received
      or (v_line.reference is not null and v_line.reference not in (v_payment.provider_reference,v_payment.provider_transaction_id)) then
      raise exception 'Statement line does not match a verified payment' using errcode='23514';
    end if;
  elsif p_refund_id is not null then
    select * into v_refund from public.reevizit_refunds where id=p_refund_id;
    if not found or v_refund.status<>'succeeded'
      or v_line.direction<>'debit' or v_line.currency<>v_refund.currency
      or v_line.amount<>v_refund.amount
      or (v_line.reference is not null and v_line.reference not in (v_refund.provider_refund_reference,v_refund.provider_refund_id)) then
      raise exception 'Statement line does not match a succeeded refund' using errcode='23514';
    end if;
  else
    select * into v_settlement from public.reevizit_paystack_settlements where id=p_settlement_id;
    if not found or v_settlement.status not in ('recorded','review_required')
      or v_line.direction<>'credit' or v_line.currency<>v_settlement.currency
      or v_line.amount<>v_settlement.net_amount
      or (v_line.reference is not null and v_line.reference not in (v_settlement.bank_reference,v_settlement.settlement_reference)) then
      raise exception 'Statement line does not match an open settlement' using errcode='23514';
    end if;
    if v_settlement.bank_statement_line_id is not null then
      raise exception 'Settlement is already matched to a bank statement line' using errcode='23505';
    end if;
  end if;

  update public.reevizit_bank_statement_lines
  set match_status='matched',
      matched_payment_id=p_payment_id,
      matched_refund_id=p_refund_id,
      matched_settlement_id=p_settlement_id,
      matched_at=now(),
      matched_by=p_actor_user_id,
      resolution_note=null
  where id=p_statement_line_id
  returning * into v_line;

  if p_settlement_id is not null then
    update public.reevizit_paystack_settlements
    set bank_statement_line_id=v_line.id,status='matched'
    where id=p_settlement_id;
  end if;

  insert into public.reevizit_audit_log(
    action,entity_type,entity_id,metadata,actor_user_id
  ) values (
    'bank_statement_line_matched','bank_statement_line',v_line.id::text,
    jsonb_build_object('payment_id',p_payment_id,'refund_id',p_refund_id,
      'settlement_id',p_settlement_id,'amount',v_line.amount,'currency',v_line.currency),
    p_actor_user_id
  );

  return to_jsonb(v_line);
end
$$;

revoke all on function public.reevizit_admin_match_statement_line(uuid,uuid,uuid,uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_match_statement_line(uuid,uuid,uuid,uuid,uuid)
  to service_role;

-- Reconcile every verified receipt, including exception-held funds with zero applied amount.
create or replace function public.reevizit_admin_accounting_reconciliation()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
with control as (
  select ledger_enabled_at from public.reevizit_accounting_controls where control_key='primary'
),
balances as (
  select j.currency,
    sum(l.debit)::numeric(20,2) debits,
    sum(l.credit)::numeric(20,2) credits
  from public.reevizit_journal_entries j
  join public.reevizit_journal_lines l on l.journal_entry_id=j.id
  where j.status in ('posted','reversed')
  group by j.currency
),
unposted as (
  select count(*)::integer count
  from public.reevizit_journal_entries where status='draft'
),
missing_payments as (
  select count(*)::integer count
  from public.reevizit_payments p cross join control c
  where p.created_at>=c.ledger_enabled_at
    and p.status in ('confirmed','exception_review')
    and p.amount_received>0
    and not exists(
      select 1 from public.reevizit_journal_entries j
      where j.source_type='payment' and j.source_id=p.id
        and j.source_event='payment_applied' and j.status in ('posted','reversed')
    )
),
missing_invoices as (
  select count(*)::integer count
  from public.reevizit_invoices i cross join control c
  where i.status='issued' and i.issued_at>=c.ledger_enabled_at
    and not exists(
      select 1 from public.reevizit_journal_entries j
      where j.source_type='invoice' and j.source_id=i.id
        and j.source_event='invoice_issued' and j.status in ('posted','reversed')
    )
),
missing_refunds as (
  select count(*)::integer count
  from public.reevizit_refunds r cross join control c
  where r.status='succeeded' and r.resolved_at>=c.ledger_enabled_at
    and not exists(
      select 1 from public.reevizit_journal_entries j
      where j.source_type='refund' and j.source_id=r.id
        and j.source_event='refund_succeeded' and j.status in ('posted','reversed')
    )
),
missing_expenses as (
  select count(*)::integer count
  from public.reevizit_expenses e cross join control c
  where e.created_at>=c.ledger_enabled_at and e.payment_status in ('paid','unpaid')
    and not exists(
      select 1 from public.reevizit_journal_entries j
      where j.source_type='expense' and j.source_id=e.id
        and j.status in ('posted','reversed')
    )
),
fx_clearing as (
  select
    coalesce((
      select sum(l.credit-l.debit)
      from public.reevizit_journal_lines l
      join public.reevizit_accounts a on a.id=l.account_id
      join public.reevizit_journal_entries j on j.id=l.journal_entry_id
      where a.account_code='2050' and j.status in ('posted','reversed')
    ),0)::numeric(20,2) ngn_payable,
    coalesce((
      select sum(l.debit-l.credit)
      from public.reevizit_journal_lines l
      join public.reevizit_accounts a on a.id=l.account_id
      join public.reevizit_journal_entries j on j.id=l.journal_entry_id
      where a.account_code='6050' and j.status in ('posted','reversed')
    ),0)::numeric(20,2) usd_receivable
),
statements as (
  select count(*) filter(where match_status='unmatched')::integer unmatched,
    count(*)::integer total
  from public.reevizit_bank_statement_lines
),
settlements as (
  select count(*) filter(where status<>'matched')::integer unmatched,
    count(*)::integer total
  from public.reevizit_paystack_settlements
),
currency_checks as (
  select
    coalesce(jsonb_agg(jsonb_build_object(
      'currency',currency,'debits',debits,'credits',credits,
      'difference',debits-credits,'balanced',abs(debits-credits)<=0.01
    ) order by currency),'[]'::jsonb) items,
    bool_and(abs(debits-credits)<=0.01) balanced
  from balances
)
select jsonb_build_object(
  'generated_at',now(),
  'ledger_enabled_at',(select ledger_enabled_at from control),
  'status',case
    when coalesce((select balanced from currency_checks),true)=false
      or (select count from unposted)>0
      or (select count from missing_payments)>0
      or (select count from missing_invoices)>0
      or (select count from missing_refunds)>0
      or (select count from missing_expenses)>0 then 'needs_review'
    when (select unmatched from statements)>0
      or (select unmatched from settlements)>0
      or (select ngn_payable from fx_clearing)<>0
      or (select usd_receivable from fx_clearing)<>0 then 'pending_reconciliation'
    else 'reconciled'
  end,
  'currency_balances',(select items from currency_checks),
  'checks',jsonb_build_object(
    'unposted_journals',(select count from unposted),
    'payments_missing_journal',(select count from missing_payments),
    'invoices_missing_journal',(select count from missing_invoices),
    'refunds_missing_journal',(select count from missing_refunds),
    'expenses_missing_journal',(select count from missing_expenses),
    'unmatched_bank_statement_lines',(select unmatched from statements),
    'bank_statement_lines',(select total from statements),
    'unmatched_paystack_settlements',(select unmatched from settlements),
    'paystack_settlements',(select total from settlements),
    'ngn_fx_clearing_payable',(select ngn_payable from fx_clearing),
    'usd_fx_clearing_receivable',(select usd_receivable from fx_clearing)
  )
);
$$;

revoke all on function public.reevizit_admin_accounting_reconciliation()
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_accounting_reconciliation()
  to service_role;
