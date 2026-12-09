-- Durable Paystack settlement ingestion review plus journal-derived cash-flow statement.
-- Provider payloads are reduced to settlement and transaction identifiers/amounts only.

create table if not exists public.reevizit_paystack_settlement_ingestions (
  id uuid primary key default gen_random_uuid(),
  provider_settlement_id text not null unique,
  settlement_reference text not null unique,
  provider_status text not null,
  currency text not null,
  settled_at timestamptz,
  gross_amount numeric(20,2),
  fees_amount numeric(20,2),
  net_amount numeric(20,2),
  transaction_count integer not null default 0 check(transaction_count>=0),
  matched_count integer not null default 0 check(matched_count>=0),
  unmatched_count integer not null default 0 check(unmatched_count>=0),
  status text not null check(status in ('needs_review','recorded','skipped')),
  review_reason text,
  provider_payload jsonb not null default '{}'::jsonb,
  transaction_summary jsonb not null default '[]'::jsonb,
  settlement_id uuid references public.reevizit_paystack_settlements(id) on delete restrict,
  imported_by uuid,
  imported_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reevizit_settlement_ingestion_counts check(matched_count+unmatched_count<=transaction_count),
  constraint reevizit_settlement_ingestion_recorded check(status<>'recorded' or settlement_id is not null)
);
alter table public.reevizit_paystack_settlement_ingestions
  add column if not exists reviewed_by uuid,
  add column if not exists reviewed_at timestamptz;

create index if not exists reevizit_paystack_settlement_ingestions_status_idx
  on public.reevizit_paystack_settlement_ingestions(status,imported_at desc);
alter table public.reevizit_paystack_settlement_ingestions enable row level security;
revoke all on public.reevizit_paystack_settlement_ingestions from public,anon,authenticated;
grant all on public.reevizit_paystack_settlement_ingestions to service_role;

create or replace function public.reevizit_admin_cash_flow_statement(
  p_from date,
  p_to date
) returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $$
declare
  v_result jsonb;
begin
  if p_from is null or p_to is null or p_from>p_to or p_to-p_from>366 then
    raise exception 'Choose a valid cash-flow period of no more than 367 days' using errcode='22023';
  end if;

  with cash_accounts as (
    select id,account_code,currency
    from public.reevizit_accounts
    where account_type='asset'
      and account_code in (
        '1000','1010','1020',
        '6000','6010','6020',
        '10000','10010','10020'
      )
  ),
  all_cash as (
    select j.id,j.currency,
      (j.effective_at at time zone 'Africa/Lagos')::date as flow_date,
      j.source_type,j.source_event,
      sum(l.debit-l.credit)::numeric(20,2) as net_movement
    from public.reevizit_journal_entries j
    join public.reevizit_journal_lines l on l.journal_entry_id=j.id
    join cash_accounts a on a.id=l.account_id and a.currency=j.currency
    where j.status in ('posted','reversed')
    group by j.id,j.currency,(j.effective_at at time zone 'Africa/Lagos')::date,j.source_type,j.source_event
    having sum(l.debit-l.credit)<>0
  ),
  period_cash as (
    select * from all_cash where flow_date between p_from and p_to
  ),
  classified as (
    select currency,flow_date,
      case
        when source_type='payment' then 'customer_receipts'
        when source_type='refund' then 'customer_refunds'
        when source_type='expense' then 'operating_expenses'
        when source_type='paystack_settlement' then 'processor_fees_and_settlement_adjustment'
        when source_type ilike '%fx%' then 'currency_transfers'
        else 'other_cash_movements'
      end as category,
      greatest(net_movement,0)::numeric(20,2) as inflow,
      greatest(-net_movement,0)::numeric(20,2) as outflow,
      net_movement
    from period_cash
  ),
  currencies as (
    select currency from cash_accounts group by currency
  ),
  totals as (
    select c.currency,
      coalesce((select sum(net_movement) from all_cash a where a.currency=c.currency and a.flow_date<p_from),0)::numeric(20,2) as opening_balance,
      coalesce((select sum(inflow) from classified x where x.currency=c.currency),0)::numeric(20,2) as inflows,
      coalesce((select sum(outflow) from classified x where x.currency=c.currency),0)::numeric(20,2) as outflows,
      coalesce((select sum(net_movement) from all_cash a where a.currency=c.currency and a.flow_date<=p_to),0)::numeric(20,2) as closing_balance
    from currencies c
  ),
  categories as (
    select currency,category,sum(inflow)::numeric(20,2) inflows,
      sum(outflow)::numeric(20,2) outflows,sum(net_movement)::numeric(20,2) net_movement
    from classified group by currency,category
  ),
  monthly as (
    select currency,to_char(date_trunc('month',flow_date::timestamp),'YYYY-MM') as month,
      category,sum(inflow)::numeric(20,2) inflows,sum(outflow)::numeric(20,2) outflows,
      sum(net_movement)::numeric(20,2) net_movement
    from classified group by currency,date_trunc('month',flow_date::timestamp),category
  )
  select jsonb_build_object(
    'from',p_from,'to',p_to,'basis','posted_journal_cash_accounts',
    'opening_balance_note','Opening and closing balances are ledger-derived from recorded journals only. They are not a substitute for an imported and reconciled opening bank balance.',
    'currencies',coalesce((select jsonb_agg(jsonb_build_object(
      'currency',currency,'opening_ledger_balance',opening_balance,
      'cash_inflows',inflows,'cash_outflows',outflows,
      'net_cash_movement',inflows-outflows,'closing_ledger_balance',closing_balance
    ) order by currency) from totals),'[]'::jsonb),
    'categories',coalesce((select jsonb_agg(jsonb_build_object(
      'currency',currency,'category',category,'inflows',inflows,'outflows',outflows,'net_movement',net_movement
    ) order by currency,category) from categories),'[]'::jsonb),
    'monthly',coalesce((select jsonb_agg(jsonb_build_object(
      'currency',currency,'month',month,'category',category,'inflows',inflows,'outflows',outflows,'net_movement',net_movement
    ) order by currency,month,category) from monthly),'[]'::jsonb)
  ) into v_result;
  return v_result;
end
$$;

revoke all on function public.reevizit_admin_cash_flow_statement(date,date) from public,anon,authenticated;
grant execute on function public.reevizit_admin_cash_flow_statement(date,date) to service_role;


-- Admins may close a reviewed ingestion exception without creating a ledger posting.
create or replace function public.reevizit_admin_skip_paystack_settlement_ingestion(
  p_ingestion_id uuid,
  p_reason text,
  p_actor_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_result jsonb;
begin
  if p_ingestion_id is null or p_actor_user_id is null
    or p_reason is null or length(btrim(p_reason))<5 or length(p_reason)>1000 then
    raise exception 'A valid ingestion, actor and review reason are required' using errcode='22023';
  end if;

  update public.reevizit_paystack_settlement_ingestions i
  set status='skipped',
      review_reason='Skipped after review: '||btrim(p_reason),
      reviewed_by=p_actor_user_id,
      reviewed_at=now(),
      updated_at=now()
  where i.id=p_ingestion_id and i.status='needs_review'
  returning to_jsonb(i) into v_result;

  if v_result is null then
    raise exception 'Only a settlement ingestion currently marked needs_review can be skipped' using errcode='55000';
  end if;
  return v_result;
end
$$;

revoke all on function public.reevizit_admin_skip_paystack_settlement_ingestion(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_skip_paystack_settlement_ingestion(uuid,text,uuid) to service_role;
