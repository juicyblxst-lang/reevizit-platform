-- Compare each account's latest imported statement opening/closing balances with
-- posted ledger balances at the same Nigeria-local dates.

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
missing_commitment_allocations as (
  select count(*)::integer count from public.reevizit_consultation_commitment_allocations a
  where not exists(select 1 from public.reevizit_journal_entries j
    where j.source_type='consultation_commitment_allocation' and j.source_id=a.exception_id
      and j.source_event='commitment_funds_allocated' and j.status in ('posted','reversed'))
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
latest_statement_balances as (
  select distinct on (account_code,currency)
    account_code,currency,statement_from,statement_to,opening_balance,closing_balance
  from public.reevizit_bank_statement_imports
  where statement_to is not null and closing_balance is not null
  order by account_code,currency,statement_to desc,imported_at desc
),
bank_ledger_balances as (
  select s.account_code,s.currency,s.statement_from,s.statement_to,
    s.opening_balance,s.closing_balance,
    coalesce(sum(l.debit-l.credit) filter(where j.id is not null
      and (j.effective_at at time zone 'Africa/Lagos')::date<s.statement_from),0)::numeric(20,2) ledger_opening,
    coalesce(sum(l.debit-l.credit) filter(where j.id is not null
      and (j.effective_at at time zone 'Africa/Lagos')::date<=s.statement_to),0)::numeric(20,2) ledger_closing
  from latest_statement_balances s
  left join public.reevizit_accounts a on a.account_code=s.account_code and a.currency=s.currency
  left join public.reevizit_journal_lines l on l.account_id=a.id
  left join public.reevizit_journal_entries j on j.id=l.journal_entry_id
    and j.status in ('posted','reversed')
  group by s.account_code,s.currency,s.statement_from,s.statement_to,s.opening_balance,s.closing_balance
),
bank_balance_mismatches as (
  select
    count(*) filter(where abs(ledger_closing-closing_balance)>0.01
      or (opening_balance is not null and abs(ledger_opening-opening_balance)>0.01))::integer mismatch_count,
    coalesce(jsonb_agg(jsonb_build_object(
      'account_code',account_code,'currency',currency,
      'statement_from',statement_from,'statement_to',statement_to,
      'opening_balance',opening_balance,'ledger_opening',ledger_opening,
      'closing_balance',closing_balance,'ledger_closing',ledger_closing,
      'opening_difference',case when opening_balance is null then null else ledger_opening-opening_balance end,
      'closing_difference',ledger_closing-closing_balance
    ) order by account_code),'[]'::jsonb) details
  from bank_ledger_balances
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
      or (select count from missing_commitment_allocations)>0
      or (select count from missing_invoices)>0
      or (select count from missing_refunds)>0
      or (select count from missing_expenses)>0
      or (select count from unapplied_liabilities)>0
      or (select mismatch_count from bank_balance_mismatches)>0 then 'needs_review'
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
    'commitment_allocations_missing_journal',(select count from missing_commitment_allocations),
    'invoices_missing_journal',(select count from missing_invoices),
    'refunds_missing_journal',(select count from missing_refunds),
    'expenses_missing_journal',(select count from missing_expenses),
    'negative_unapplied_fund_liabilities',(select count from unapplied_liabilities),
    'bank_statement_balance_mismatches',(select mismatch_count from bank_balance_mismatches),
    'bank_statement_balance_details',(select details from bank_balance_mismatches),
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
