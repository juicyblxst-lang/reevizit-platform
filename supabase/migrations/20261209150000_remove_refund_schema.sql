-- Remove refund concepts from the Reevizit schema entirely.
-- Reevizit never processes, requests, records or reconciles refunds. Any exceptional
-- refund is handled manually outside Reevizit and is not represented in this database.

-- Remove refund-only fields and matching support from bank statement reconciliation.
drop function if exists public.reevizit_admin_auto_match_statement_line(uuid,uuid);
drop function if exists public.reevizit_admin_match_statement_line(uuid,uuid,uuid,uuid,uuid);

alter table public.reevizit_bank_statement_lines
  drop constraint if exists reevizit_bank_statement_lines_matched_refund_id_fkey,
  drop constraint if exists reevizit_statement_line_one_match;
alter table public.reevizit_bank_statement_lines
  drop column if exists matched_refund_id;
alter table public.reevizit_bank_statement_lines
  add constraint reevizit_statement_line_one_match
  check (num_nonnulls(matched_payment_id,matched_settlement_id)<=1);

create or replace function public.reevizit_admin_match_statement_line(
  p_statement_line_id uuid,
  p_payment_id uuid,
  p_settlement_id uuid,
  p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_line public.reevizit_bank_statement_lines;
  v_payment public.reevizit_payments;
  v_settlement public.reevizit_paystack_settlements;
begin
  if p_actor_user_id is null then
    raise exception 'An acting administrator is required' using errcode='22023';
  end if;
  select * into v_line from public.reevizit_bank_statement_lines
  where id=p_statement_line_id for update;
  if not found or v_line.match_status<>'unmatched' then
    raise exception 'Statement line is not available for matching' using errcode='23514';
  end if;
  if num_nonnulls(p_payment_id,p_settlement_id)<>1 then
    raise exception 'Choose exactly one payment or settlement' using errcode='22023';
  end if;

  if p_payment_id is not null then
    select * into v_payment from public.reevizit_payments where id=p_payment_id;
    if not found or v_payment.status not in ('confirmed','exception_review')
      or v_line.direction<>'credit' or v_line.currency<>v_payment.currency
      or v_line.amount<>v_payment.amount_received
      or (v_line.reference is not null and v_line.reference not in (v_payment.provider_reference,v_payment.provider_transaction_id)) then
      raise exception 'Statement line does not match a verified payment' using errcode='23514';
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
  set match_status='matched',matched_payment_id=p_payment_id,
    matched_settlement_id=p_settlement_id,matched_at=now(),matched_by=p_actor_user_id,
    resolution_note=null
  where id=p_statement_line_id returning * into v_line;

  if p_settlement_id is not null then
    update public.reevizit_paystack_settlements
    set bank_statement_line_id=v_line.id,status='matched'
    where id=p_settlement_id;
  end if;

  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('bank_statement_line_matched','bank_statement_line',v_line.id::text,
    jsonb_build_object('payment_id',p_payment_id,'settlement_id',p_settlement_id,
      'amount',v_line.amount,'currency',v_line.currency),p_actor_user_id);
  return to_jsonb(v_line);
end
$$;

create or replace function public.reevizit_admin_auto_match_statement_line(
  p_statement_line_id uuid,p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_line public.reevizit_bank_statement_lines;
  v_payment uuid;
  v_settlement uuid;
  v_candidates integer:=0;
begin
  select * into v_line from public.reevizit_bank_statement_lines
  where id=p_statement_line_id for update;
  if not found or v_line.match_status<>'unmatched' or v_line.reference is null then
    raise exception 'Statement line requires an unmatched line with a reference' using errcode='23514';
  end if;
  if v_line.direction<>'credit' then
    raise exception 'Only credit statement lines can be automatically matched' using errcode='23514';
  end if;

  select (array_agg(id order by id))[1],count(*) into v_payment,v_candidates
  from public.reevizit_payments
  where currency=v_line.currency and amount_received=v_line.amount
    and v_line.reference in (provider_reference,provider_transaction_id)
    and status in ('confirmed','exception_review');
  if v_candidates=0 then
    select min(id),count(*) into v_settlement,v_candidates
    from public.reevizit_paystack_settlements
    where currency=v_line.currency and net_amount=v_line.amount
      and v_line.reference in (bank_reference,settlement_reference)
      and bank_statement_line_id is null;
  end if;
  if v_candidates<>1 then
    raise exception 'Automatic match requires exactly one matching payment or settlement; found %',v_candidates
      using errcode='23514';
  end if;
  return public.reevizit_admin_match_statement_line(
    p_statement_line_id,v_payment,v_settlement,p_actor_user_id
  );
end
$$;

revoke all on function public.reevizit_admin_match_statement_line(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_match_statement_line(uuid,uuid,uuid,uuid) to service_role;
revoke all on function public.reevizit_admin_auto_match_statement_line(uuid,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_auto_match_statement_line(uuid,uuid) to service_role;

-- Remove refund-only reporting and reconciliation references before dropping the table.
create or replace function public.reevizit_admin_finance_summary(
  p_from timestamptz,p_to timestamptz
) returns jsonb
language sql stable set search_path='' as $$
with currencies as (
  select unnest(array['NGN','USD','USDT']::text[]) currency
),
payments as (
  select currency,sum(amount_received) received
  from public.reevizit_payments
  where status in ('confirmed','exception_review') and received_at>=p_from and received_at<p_to
  group by currency
),
expenses as (
  select currency,sum(amount) filter(where payment_status='paid') paid,
    sum(amount) incurred
  from public.reevizit_expenses
  where incurred_at>=p_from::date and incurred_at<p_to::date
  group by currency
),
outstanding as (
  select currency,sum(greatest(total-amount_paid,0)) due
  from public.reevizit_invoices
  where status in ('issued','partially_paid','overdue')
  group by currency
)
select jsonb_build_object('from',p_from,'to',p_to,
  'currencies',jsonb_agg(jsonb_build_object(
    'currency',c.currency,'received',coalesce(p.received,0),
    'expenses',coalesce(e.paid,0),'expenses_incurred',coalesce(e.incurred,0),
    'net_recorded_cash',coalesce(p.received,0)-coalesce(e.paid,0),
    'outstanding',coalesce(o.due,0)
  ) order by c.currency))
from currencies c
left join payments p using(currency)
left join expenses e using(currency)
left join outstanding o using(currency);
$$;

create or replace function public.reevizit_admin_financial_reconciliation()
returns jsonb
language sql stable set search_path='' as $$
with payment_totals as (
  select invoice_id,currency,sum(amount_applied)::numeric(18,2) applied
  from public.reevizit_payments
  where status in ('confirmed','exception_review')
  group by invoice_id,currency
),
receipt_totals as (
  select invoice_id,currency,sum(amount)::numeric(18,2) receipted,count(*)::integer receipt_count
  from public.reevizit_receipts group by invoice_id,currency
),
invoice_checks as (
  select i.id,i.invoice_number,i.currency,i.total,i.amount_paid,
    coalesce(p.applied,0)::numeric(18,2) payment_applied,
    coalesce(r.receipted,0)::numeric(18,2) receipt_total,
    coalesce(r.receipt_count,0) receipt_count
  from public.reevizit_invoices i
  left join payment_totals p on p.invoice_id=i.id and p.currency=i.currency
  left join receipt_totals r on r.invoice_id=i.id and r.currency=i.currency
),
consultation_payment_totals as (
  select consultation_id,sum(amount_applied) filter(where status='confirmed')::numeric(18,2) applied_payments
  from public.reevizit_payments
  where consultation_id is not null group by consultation_id
),
consultation_receipt_totals as (
  select consultation_id,sum(amount)::numeric(18,2) issued_receipts
  from public.reevizit_receipts
  where consultation_id is not null group by consultation_id
),
consultation_checks as (
  select c.id,c.reference,c.commitment_fee_ngn,c.payment_status,c.credit_status,
    coalesce(p.applied_payments,0)::numeric(18,2) applied_payments,
    coalesce(r.issued_receipts,0)::numeric(18,2) issued_receipts
  from public.reevizit_consultations c
  left join consultation_payment_totals p on p.consultation_id=c.id
  left join consultation_receipt_totals r on r.consultation_id=c.id
),
discrepancies as (
  select 'invoice_balance_mismatch'::text type,id entity_id,invoice_number reference,currency,
    amount_paid recorded_amount,payment_applied expected_amount,
    'Invoice amount_paid does not equal verified applied payments.'::text detail
  from invoice_checks where abs(amount_paid-payment_applied)>0.01
  union all
  select 'receipt_total_mismatch',id,invoice_number,currency,receipt_total,payment_applied,
    'Receipt totals do not equal verified applied payments.'
  from invoice_checks where abs(receipt_total-payment_applied)>0.01
  union all
  select 'invoice_overpaid',id,invoice_number,currency,amount_paid,total,
    'Recorded invoice payments exceed the invoice total.'
  from invoice_checks where amount_paid-total>0.01
  union all
  select 'consultation_receipt_mismatch',id,reference,'NGN',issued_receipts,applied_payments,
    'Consultation commitment receipts do not match verified applied payments.'
  from consultation_checks where abs(issued_receipts-applied_payments)>0.01
  union all
  select 'paid_consultation_missing_receipt',id,reference,'NGN',applied_payments,commitment_fee_ngn,
    'A consultation marked paid has no matching official receipt.'
  from consultation_checks where payment_status='paid'
    and (issued_receipts<=0 or abs(issued_receipts-applied_payments)>0.01)
),
unresolved as (select count(*)::integer count from public.reevizit_payment_exceptions where status='open'),
review_events as (select count(*)::integer count from public.reevizit_payment_events where processing_status not in ('processed','ignored')),
totals as (
  select
    (select count(*)::integer from public.reevizit_invoices) invoices,
    (select count(*)::integer from public.reevizit_payments) payments,
    (select count(*)::integer from public.reevizit_receipts) receipts,
    (select count(*)::integer from public.reevizit_payment_events) events,
    (select count(*)::integer from public.reevizit_expenses) expenses,
    (select count(*)::integer from public.reevizit_consultations) consultations
),
all_discrepancies as (
  select coalesce(jsonb_agg(to_jsonb(d) order by d.type,d.reference),'[]'::jsonb) items from discrepancies d
)
select jsonb_build_object(
  'generated_at',now(),
  'status',case
    when (totals.invoices+totals.payments+totals.receipts+totals.events+totals.expenses+totals.consultations)=0 then 'no_activity'
    when jsonb_array_length(all_discrepancies.items)>0 or unresolved.count>0 or review_events.count>0 then 'needs_review'
    else 'reconciled' end,
  'summary',jsonb_build_object('invoices',totals.invoices,'payments',totals.payments,
    'receipts',totals.receipts,'consultations',totals.consultations,'webhook_events',totals.events,
    'expenses',totals.expenses,'discrepancies',jsonb_array_length(all_discrepancies.items),
    'open_payment_exceptions',unresolved.count,'webhook_events_needing_review',review_events.count),
  'discrepancies',all_discrepancies.items
)
from totals,unresolved,review_events,all_discrepancies;
$$;

-- Retain the existing full accounting reconciliation checks, minus the deleted refund CTE.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_admin_accounting_reconciliation()'::regprocedure);
  v_definition:=replace(v_definition,
    E'missing_refunds as (\n  select count(*)::integer count from public.reevizit_refunds r cross join control c\n  where r.status=''succeeded'' and r.resolved_at>=c.ledger_enabled_at\n    and not exists(select 1 from public.reevizit_journal_entries j\n      where j.source_type=''refund'' and j.source_id=r.id and j.source_event=''refund_succeeded''\n        and j.status in (''posted'',''reversed''))\n),\n','');
  v_definition:=replace(v_definition,E'      or (select count from missing_refunds)>0\n','');
  v_definition:=replace(v_definition,E'    ''refunds_missing_journal'',(select count from missing_refunds),\n','');
  if position('reevizit_refunds' in v_definition)>0 or position('missing_refunds' in v_definition)>0 then
    raise exception 'Accounting reconciliation still references refunds; refusing to drop the refund table';
  end if;
  execute v_definition;
end
$$;

do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_admin_cash_flow_statement(date,date)'::regprocedure);
  v_definition:=replace(v_definition,E'        when source_type=''refund'' then ''customer_refunds''\n','');
  if position('customer_refunds' in v_definition)>0 then
    raise exception 'Cash-flow report still contains refund classification';
  end if;
  execute v_definition;
end
$$;

-- Remove refund language and policy metadata from accounting functions.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_account_for_payment()'::regprocedure);
  v_definition:=replace(v_definition,'Recognize completed non-refundable consultation commitment','Recognize completed consultation commitment');
  v_definition:=replace(v_definition,'refund_policy','');
  v_definition:=replace(v_definition,'''strictly_non_refundable''','');
  execute v_definition;

  v_definition:=pg_get_functiondef('public.reevizit_admin_allocate_consultation_commitment(uuid,text,uuid,text)'::regprocedure);
  v_definition:=replace(v_definition,'Recognize non-refundable consultation commitment liability','Recognize consultation commitment liability');
  v_definition:=replace(v_definition,',''refund_policy'',''strictly_non_refundable''','');
  if position('refund' in lower(v_definition))>0 then
    raise exception 'Commitment allocation still contains refund policy language';
  end if;
  execute v_definition;
end
$$;

-- Remove refund-only task types and linked-entity types.
alter table public.reevizit_operations_tasks
  drop constraint if exists reevizit_operations_tasks_task_type_check,
  drop constraint if exists reevizit_operations_tasks_linked_entity_type_check;
alter table public.reevizit_operations_tasks
  add constraint reevizit_operations_tasks_task_type_check
    check (task_type in ('consultation_followup','payment_followup','reconciliation','expense_review','admin','other')),
  add constraint reevizit_operations_tasks_linked_entity_type_check
    check (linked_entity_type is null or linked_entity_type in ('inquiry','consultation','payment','invoice','expense'));

do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef(
    'public.reevizit_admin_create_operations_task(text,text,text,text,timestamptz,uuid,text,uuid,uuid)'::regprocedure
  );
  v_definition:=replace(v_definition,'''refund_review'',','');
  v_definition:=replace(v_definition,'''refund'',','');
  if position('refund' in lower(v_definition))>0 then
    raise exception 'Operations task RPC still contains refund task/entity types';
  end if;
  execute v_definition;
end
$$;

-- There are no refund records. Drop the now-unused schema instead of keeping a tombstone.
alter table public.reevizit_bank_statement_lines
  drop constraint if exists reevizit_bank_statement_lines_matched_refund_id_fkey;
drop table public.reevizit_refunds;

