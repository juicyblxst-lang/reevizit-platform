-- Standard balance-sheet and receivables-aging reports, with reporting dates in Nigeria time.

create or replace function public.reevizit_admin_balance_sheet(
  p_as_of date
) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
with balances as (
  select
    a.currency,a.account_code,a.account_name,a.account_type,a.normal_balance,
    case when a.normal_balance='debit'
      then sum(case when j.id is not null then l.debit-l.credit else 0 end)
      else sum(case when j.id is not null then l.credit-l.debit else 0 end)
    end::numeric(20,2) balance
  from public.reevizit_accounts a
  left join public.reevizit_journal_lines l on l.account_id=a.id
  left join public.reevizit_journal_entries j
    on j.id=l.journal_entry_id
    and j.status in ('posted','reversed')
    and (j.effective_at at time zone 'Africa/Lagos')::date<=p_as_of
  where a.is_active
  group by a.currency,a.account_code,a.account_name,a.account_type,a.normal_balance
),
totals as (
  select currency,
    coalesce(sum(balance) filter(where account_type='asset'),0)::numeric(20,2) assets,
    coalesce(sum(balance) filter(where account_type='liability'),0)::numeric(20,2) liabilities,
    coalesce(sum(balance) filter(where account_type='equity'),0)::numeric(20,2) equity,
    coalesce(sum(balance) filter(where account_type='revenue'),0)::numeric(20,2) income,
    coalesce(sum(balance) filter(where account_type='expense'),0)::numeric(20,2) expenses,
    jsonb_agg(jsonb_build_object(
      'account_code',account_code,'account_name',account_name,
      'account_type',account_type,'balance',balance
    ) order by account_code) accounts
  from balances
  group by currency
)
select jsonb_build_object(
  'as_of',p_as_of,
  'currencies',coalesce(jsonb_agg(jsonb_build_object(
    'currency',currency,
    'assets',assets,
    'liabilities',liabilities,
    'equity',equity,
    'current_earnings',income-expenses,
    'total_equity',equity+income-expenses,
    'difference',assets-liabilities-equity-income+expenses,
    'balanced',abs(assets-liabilities-equity-income+expenses)<=0.01,
    'accounts',accounts
  ) order by currency),'[]'::jsonb)
)
from totals;
$$;

create or replace function public.reevizit_admin_accounts_receivable_aging(
  p_as_of date
) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
with open_invoices as (
  select i.id,i.invoice_number,i.currency,i.total,i.amount_paid,
    greatest(i.total-i.amount_paid,0)::numeric(20,2) outstanding,
    i.due_date,p.client_name,p.client_email,
    case
      when i.due_date is null or i.due_date>=p_as_of then 'current'
      when p_as_of-i.due_date between 1 and 30 then '1-30 days'
      when p_as_of-i.due_date between 31 and 60 then '31-60 days'
      when p_as_of-i.due_date between 61 and 90 then '61-90 days'
      else '90+ days'
    end aging_bucket
  from public.reevizit_invoices i
  join public.reevizit_projects p on p.id=i.project_id
  where i.status in ('issued','partially_paid','overdue')
    and greatest(i.total-i.amount_paid,0)>0
),
totals as (
  select currency,
    coalesce(sum(outstanding) filter(where aging_bucket='current'),0)::numeric(20,2) current,
    coalesce(sum(outstanding) filter(where aging_bucket='1-30 days'),0)::numeric(20,2) days_1_30,
    coalesce(sum(outstanding) filter(where aging_bucket='31-60 days'),0)::numeric(20,2) days_31_60,
    coalesce(sum(outstanding) filter(where aging_bucket='61-90 days'),0)::numeric(20,2) days_61_90,
    coalesce(sum(outstanding) filter(where aging_bucket='90+ days'),0)::numeric(20,2) days_90_plus,
    sum(outstanding)::numeric(20,2) total
  from open_invoices
  group by currency
)
select jsonb_build_object(
  'as_of',p_as_of,
  'currencies',coalesce((select jsonb_agg(to_jsonb(t) order by currency) from totals t),'[]'::jsonb),
  'invoices',coalesce((
    select jsonb_agg(jsonb_build_object(
      'invoice_id',id,'invoice_number',invoice_number,'client_name',client_name,
      'client_email',client_email,'currency',currency,'due_date',due_date,
      'outstanding',outstanding,'aging_bucket',aging_bucket
    ) order by due_date nulls first,invoice_number)
    from open_invoices
  ),'[]'::jsonb)
);
$$;

revoke all on function public.reevizit_admin_balance_sheet(date)
  from public,anon,authenticated;
revoke all on function public.reevizit_admin_accounts_receivable_aging(date)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_balance_sheet(date)
  to service_role;
grant execute on function public.reevizit_admin_accounts_receivable_aging(date)
  to service_role;
