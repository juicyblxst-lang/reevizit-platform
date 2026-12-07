-- Surface Paystack clearing balances in daily integrity reconciliation. A non-zero
-- clearing balance remains pending until its provider settlement is recorded and matched.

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
  select j.currency,sum(l.debit)::numeric(20,2) debits,sum(l.credit)::numeric(20,2) credits
  from public.reevizit_journal_entries j
  join public.reevizit_journal_lines l on l.journal_entry_id=j.id
  where j.status in ('posted','reversed')
  group by j.currency
),
unposted as (
  select count(*)::integer count from public.reevizit_journal_entries where status='draft'
),
missing_payments as (
  select count(*)::integer count from public.reevizit_payments p cross join control c
  where p.created_at>=c.ledger_enabled_at
    and p.status in ('confirmed','exception_review') and p.amount_received>0
    and not exists(select 1 from public.reevizit_journal_entries j
      where j.source_type='payment' and j.source_id=p.id and j.source_event='payment_applied'
        and j.status in ('posted','reversed'))
),
missing_allocations as (
  select count(*)::integer count from public.reevizit_payment_allocations a
  where not exists(select 1 from public.reevizit_journal_entries j
    where j.source_type='payment_allocation' and j.source_id=a.id
      and j.source_event='held_funds_allocated' and j.status in ('posted','reversed'))
),
missing_invoices as (
  select count(*)::integer count from public.reevizit_invoices i cross join control c
  where i.status='issued' and i.issued_at>=c.ledger_enabled_at
    and not exists(select 1 from public.reevizit_journal_entries j
      where j.source_type='invoice' and j.source_id=i.id and j.source_event='invoice_issued'
        and j.status in ('posted','reversed'))
),
missing_refunds as (
  select count(*)::integer count from public.reevizit_refunds r cross join control c
  where r.status='succeeded' and r.resolved_at>=c.ledger_enabled_at
    and not exists(select 1 from public.reevizit_journal_entries j
      where j.source_type='refund' and j.source_id=r.id and j.source_event='refund_succeeded'
        and j.status in ('posted','reversed'))
),
missing_expenses as (
  select count(*)::integer count from public.reevizit_expenses e cross join control c
  where e.created_at>=c.ledger_enabled_at and e.payment_status in ('paid','unpaid')
    and not exists(select 1 from public.reevizit_journal_entries j
      where j.source_type='expense' and j.source_id=e.id and j.status in ('posted','reversed'))
),
unapplied_liabilities as (
  select count(*)::integer count
  from (
    select a.account_code,sum(l.credit-l.debit) balance
    from public.reevizit_accounts a
    join public.reevizit_journal_lines l on l.account_id=a.id
    join public.reevizit_journal_entries j on j.id=l.journal_entry_id
    where a.account_code in ('2010','7010') and j.status in ('posted','reversed')
    group by a.account_code
  ) held
  where balance < -0.01
),
paystack_clearing as (
  select a.currency,sum(l.debit-l.credit)::numeric(20,2) balance
  from public.reevizit_accounts a
  join public.reevizit_journal_lines l on l.account_id=a.id
  join public.reevizit_journal_entries j on j.id=l.journal_entry_id
  where a.account_code in ('1020','6020') and j.status in ('posted','reversed')
  group by a.currency
),
fx_clearing as (
  select
    coalesce((select sum(l.credit-l.debit) from public.reevizit_journal_lines l
      join public.reevizit_accounts a on a.id=l.account_id
      join public.reevizit_journal_entries j on j.id=l.journal_entry_id
      where a.account_code='2050' and j.status in ('posted','reversed')),0)::numeric(20,2) ngn_payable,
    coalesce((select sum(l.debit-l.credit) from public.reevizit_journal_lines l
      join public.reevizit_accounts a on a.id=l.account_id
      join public.reevizit_journal_entries j on j.id=l.journal_entry_id
      where a.account_code='6050' and j.status in ('posted','reversed')),0)::numeric(20,2) usd_receivable
),
statements as (
  select count(*) filter(where match_status='unmatched')::integer unmatched,count(*)::integer total
  from public.reevizit_bank_statement_lines
),
settlements as (
  select count(*) filter(where status<>'matched')::integer unmatched,count(*)::integer total
  from public.reevizit_paystack_settlements
),
currency_checks as (
  select coalesce(jsonb_agg(jsonb_build_object('currency',currency,'debits',debits,'credits',credits,
    'difference',debits-credits,'balanced',abs(debits-credits)<=0.01) order by currency),'[]'::jsonb) items,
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
      or (select count from missing_allocations)>0
      or (select count from missing_invoices)>0
      or (select count from missing_refunds)>0
      or (select count from missing_expenses)>0
      or (select count from unapplied_liabilities)>0 then 'needs_review'
    when (select unmatched from statements)>0 or (select unmatched from settlements)>0
      or exists(select 1 from paystack_clearing where abs(balance)>0.01)
      or (select ngn_payable from fx_clearing)<>0 or (select usd_receivable from fx_clearing)<>0
      then 'pending_reconciliation'
    else 'reconciled'
  end,
  'currency_balances',(select items from currency_checks),
  'checks',jsonb_build_object(
    'unposted_journals',(select count from unposted),
    'payments_missing_journal',(select count from missing_payments),
    'allocations_missing_journal',(select count from missing_allocations),
    'invoices_missing_journal',(select count from missing_invoices),
    'refunds_missing_journal',(select count from missing_refunds),
    'expenses_missing_journal',(select count from missing_expenses),
    'negative_unapplied_fund_liabilities',(select count from unapplied_liabilities),
    'unmatched_bank_statement_lines',(select unmatched from statements),
    'bank_statement_lines',(select total from statements),
    'unmatched_paystack_settlements',(select unmatched from settlements),
    'paystack_settlements',(select total from settlements),
    'paystack_clearing_balances',(select coalesce(jsonb_agg(jsonb_build_object('currency',currency,'balance',balance) order by currency),'[]'::jsonb) from paystack_clearing),
    'ngn_fx_clearing_payable',(select ngn_payable from fx_clearing),
    'usd_fx_clearing_receivable',(select usd_receivable from fx_clearing)
  )
);
$$;

revoke all on function public.reevizit_admin_accounting_reconciliation()
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_accounting_reconciliation()
  to service_role;
