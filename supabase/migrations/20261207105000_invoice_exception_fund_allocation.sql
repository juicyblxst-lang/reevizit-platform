-- Controlled allocation of verified but unapplied invoice receipts.
-- Payment rows remain immutable; each allocation is its own idempotent journaled event.

create table if not exists public.reevizit_payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.reevizit_payments(id) on delete restrict,
  exception_id uuid not null references public.reevizit_payment_exceptions(id) on delete restrict,
  target_invoice_id uuid not null references public.reevizit_invoices(id) on delete restrict,
  currency text not null check (currency in ('NGN','USD')),
  amount numeric(20,2) not null check (amount>0),
  idempotency_key text not null unique
    check (length(idempotency_key) between 16 and 128 and idempotency_key ~ '^[A-Za-z0-9._:-]+$'),
  request_fingerprint text not null check (request_fingerprint ~ '^[0-9a-f]{64}$'),
  journal_entry_id uuid not null references public.reevizit_journal_entries(id) on delete restrict,
  note text not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index if not exists reevizit_payment_allocations_payment_idx
  on public.reevizit_payment_allocations(payment_id,created_at);
create index if not exists reevizit_payment_allocations_exception_idx
  on public.reevizit_payment_allocations(exception_id,created_at);

alter table public.reevizit_payment_allocations enable row level security;
revoke all on public.reevizit_payment_allocations from anon,authenticated;
grant all on public.reevizit_payment_allocations to service_role;

create or replace function public.reevizit_admin_allocate_payment_exception(
  p_exception_id uuid,
  p_target_invoice_id uuid,
  p_amount numeric,
  p_note text,
  p_actor_user_id uuid,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_exception public.reevizit_payment_exceptions;
  v_payment public.reevizit_payments;
  v_source_invoice public.reevizit_invoices;
  v_target_invoice public.reevizit_invoices;
  v_existing public.reevizit_payment_allocations;
  v_allocation public.reevizit_payment_allocations;
  v_source_client_email text;
  v_target_client_email text;
  v_fingerprint text;
  v_allocated numeric(20,2);
  v_available numeric(20,2);
  v_invoice_balance numeric(20,2);
  v_remaining numeric(20,2);
  v_allocation_id uuid:=gen_random_uuid();
  v_journal jsonb;
  v_liability_account text;
  v_receivable_account text;
  v_next_exception_status text;
begin
  if p_exception_id is null or p_target_invoice_id is null
    or p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2)
    or length(btrim(coalesce(p_note,''))) not between 5 and 1000
    or p_actor_user_id is null
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$' then
    raise exception 'A valid exception, target invoice, amount, reason, administrator and idempotency key are required'
      using errcode='22023';
  end if;

  v_fingerprint:=encode(extensions.digest(convert_to(jsonb_build_object(
    'exception_id',p_exception_id,'target_invoice_id',p_target_invoice_id,
    'amount',p_amount,'note',btrim(p_note)
  )::text,'UTF8'),'sha256'),'hex');

  perform pg_advisory_xact_lock(hashtextextended('payment-allocation:'||p_idempotency_key,0));

  select * into v_existing
  from public.reevizit_payment_allocations
  where idempotency_key=p_idempotency_key
  for update;

  if found then
    if v_existing.request_fingerprint<>v_fingerprint then
      raise exception 'Allocation idempotency key was already used for different details'
        using errcode='23505';
    end if;
    return jsonb_build_object('allocation',to_jsonb(v_existing),'reused',true);
  end if;

  select * into v_exception
  from public.reevizit_payment_exceptions
  where id=p_exception_id
  for update;

  if not found or v_exception.status not in ('open','reviewing') or v_exception.payment_id is null then
    raise exception 'An open invoice-linked payment exception is required'
      using errcode='23514';
  end if;

  select * into v_payment
  from public.reevizit_payments
  where id=v_exception.payment_id
  for update;

  if not found or v_payment.invoice_id is null or v_payment.consultation_id is not null
    or v_payment.status not in ('confirmed','exception_review')
    or v_payment.amount_received<=0
    or (v_exception.invoice_id is not null and v_exception.invoice_id<>v_payment.invoice_id) then
    raise exception 'Only verified invoice payments can have held funds allocated here'
      using errcode='23514';
  end if;

  select * into v_source_invoice
  from public.reevizit_invoices
  where id=v_payment.invoice_id;

  if not found then
    raise exception 'The source invoice for this payment no longer exists'
      using errcode='23503';
  end if;

  select p.client_email into v_source_client_email
  from public.reevizit_projects p
  where p.id=v_source_invoice.project_id;

  select * into v_target_invoice
  from public.reevizit_invoices
  where id=p_target_invoice_id
  for update;

  if not found or v_target_invoice.status not in ('issued','partially_paid','overdue')
    or v_target_invoice.total is null or v_target_invoice.total<=0
    or v_target_invoice.currency<>v_payment.currency then
    raise exception 'Target invoice must be open and use the payment currency'
      using errcode='23514';
  end if;

  select p.client_email into v_target_client_email
  from public.reevizit_projects p
  where p.id=v_target_invoice.project_id;

  if v_source_client_email is null or v_target_client_email is null
    or lower(v_source_client_email)<>lower(v_target_client_email) then
    raise exception 'Held funds can only be allocated to an invoice belonging to the same client'
      using errcode='23514';
  end if;

  select coalesce(sum(amount),0) into v_allocated
  from public.reevizit_payment_allocations
  where payment_id=v_payment.id;

  v_available:=v_payment.amount_received-v_payment.amount_applied-v_allocated;
  v_invoice_balance:=v_target_invoice.total-v_target_invoice.amount_paid;

  if v_available<=0.01 or p_amount>v_available or p_amount>v_invoice_balance then
    raise exception 'Allocation exceeds held funds or the target invoice balance (held %, invoice due %)',
      greatest(v_available,0),greatest(v_invoice_balance,0) using errcode='23514';
  end if;

  v_liability_account:=case when v_payment.currency='NGN' then '2010' else '7010' end;
  v_receivable_account:=case when v_payment.currency='NGN' then '1030' else '6030' end;

  v_journal:=public.reevizit_post_journal(
    'payment_allocation',v_allocation_id,'held_funds_allocated',
    'Allocate held payment funds to invoice '||v_target_invoice.invoice_number,
    v_payment.currency,
    jsonb_build_array(
      jsonb_build_object('account_code',v_liability_account,'debit',p_amount,'credit',0,
        'memo','Release unapplied client funds liability'),
      jsonb_build_object('account_code',v_receivable_account,'debit',0,'credit',p_amount,
        'memo','Apply held funds against accounts receivable')
    ),
    now(),p_actor_user_id,
    jsonb_build_object('payment_id',v_payment.id,'exception_id',v_exception.id,
      'target_invoice_id',v_target_invoice.id,'amount',p_amount,'reason',btrim(p_note))
  );

  insert into public.reevizit_payment_allocations(
    id,payment_id,exception_id,target_invoice_id,currency,amount,idempotency_key,
    request_fingerprint,journal_entry_id,note,created_by
  ) values (
    v_allocation_id,v_payment.id,v_exception.id,v_target_invoice.id,v_payment.currency,p_amount,
    p_idempotency_key,v_fingerprint,(v_journal->'entry'->>'id')::uuid,btrim(p_note),p_actor_user_id
  ) returning * into v_allocation;

  update public.reevizit_invoices
  set amount_paid=amount_paid+p_amount,
      status=case when amount_paid+p_amount>=total then 'paid' else 'partially_paid' end,
      updated_at=now()
  where id=v_target_invoice.id;

  v_remaining:=v_available-p_amount;
  v_next_exception_status:=case when v_remaining<=0.01 then 'resolved' else 'reviewing' end;

  update public.reevizit_payment_exceptions
  set status=v_next_exception_status,
      note=left(coalesce(note,'')||E'\n'||'Allocated '||p_amount::text||' '||v_payment.currency||
        ' to invoice '||v_target_invoice.invoice_number||'. Reason: '||btrim(p_note),4000),
      resolved_by=case when v_next_exception_status='resolved' then p_actor_user_id else null end,
      resolved_at=case when v_next_exception_status='resolved' then now() else null end
  where id=v_exception.id;

  insert into public.reevizit_financial_activity(
    entity_type,entity_id,event_type,metadata,actor_user_id
  ) values (
    'payment_allocation',v_allocation.id,'held_funds_allocated',
    jsonb_build_object('payment_id',v_payment.id,'exception_id',v_exception.id,
      'target_invoice_id',v_target_invoice.id,'amount',p_amount,'currency',v_payment.currency,
      'remaining_held',greatest(v_remaining,0),'journal',v_journal),
    p_actor_user_id
  );

  insert into public.reevizit_audit_log(
    action,entity_type,entity_id,metadata,actor_user_id
  ) values (
    'payment_exception_funds_allocated','payment_exception',v_exception.id::text,
    jsonb_build_object('allocation_id',v_allocation.id,'payment_id',v_payment.id,
      'target_invoice_id',v_target_invoice.id,'amount',p_amount,'currency',v_payment.currency,
      'remaining_held',greatest(v_remaining,0),'reason',btrim(p_note)),
    p_actor_user_id
  );

  return jsonb_build_object('allocation',to_jsonb(v_allocation),'journal',v_journal,
    'remaining_held',greatest(v_remaining,0),'exception_status',v_next_exception_status,'reused',false);
end
$$;

create or replace function public.reevizit_admin_resolve_payment_exception(
  p_exception_id uuid,
  p_status text,
  p_note text,
  p_actor_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_exception public.reevizit_payment_exceptions;
  v_payment public.reevizit_payments;
  v_allocated numeric(20,2);
  v_held numeric(20,2);
begin
  if p_status not in ('resolved','dismissed')
    or length(btrim(coalesce(p_note,''))) not between 1 and 2000
    or p_actor_user_id is null then
    raise exception 'A resolution status, note and acting administrator are required'
      using errcode='22023';
  end if;

  select * into v_exception
  from public.reevizit_payment_exceptions
  where id=p_exception_id
  for update;

  if not found or v_exception.status not in ('open','reviewing') then
    raise exception 'Open payment exception not found' using errcode='P0002';
  end if;

  if v_exception.payment_id is not null then
    select * into v_payment
    from public.reevizit_payments
    where id=v_exception.payment_id
    for update;

    if found and v_payment.amount_received>0 then
      if p_status='dismissed' then
        raise exception 'A payment exception with received funds cannot be dismissed; allocate or retain the funds for review'
          using errcode='23514';
      end if;

      select coalesce(sum(amount),0) into v_allocated
      from public.reevizit_payment_allocations
      where payment_id=v_payment.id;

      v_held:=v_payment.amount_received-v_payment.amount_applied-v_allocated;
      if v_held>0.01 then
        raise exception 'Payment exception still has % % held and unallocated',
          v_held,v_payment.currency using errcode='23514';
      end if;
    end if;
  end if;

  update public.reevizit_payment_exceptions
  set status=p_status,
      note=left(coalesce(note,'')||E'\n'||btrim(p_note),4000),
      resolved_by=p_actor_user_id,
      resolved_at=now()
  where id=p_exception_id
  returning * into v_exception;

  insert into public.reevizit_financial_activity(
    entity_type,entity_id,event_type,metadata,actor_user_id
  ) values (
    'payment_exception',v_exception.id,'exception_'||p_status,
    jsonb_build_object('payment_id',v_exception.payment_id,'exception_type',v_exception.exception_type,'note',p_note),
    p_actor_user_id
  );

  insert into public.reevizit_audit_log(
    action,entity_type,entity_id,metadata,actor_user_id
  ) values (
    'payment_exception_'||p_status,'payment_exception',v_exception.id::text,
    jsonb_build_object('payment_id',v_exception.payment_id,'exception_type',v_exception.exception_type,'note',btrim(p_note)),
    p_actor_user_id
  );

  return to_jsonb(v_exception);
end
$function$;

revoke all on function public.reevizit_admin_allocate_payment_exception(uuid,uuid,numeric,text,uuid,text)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_allocate_payment_exception(uuid,uuid,numeric,text,uuid,text)
  to service_role;

revoke all on function public.reevizit_admin_resolve_payment_exception(uuid,text,text,uuid)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_resolve_payment_exception(uuid,text,text,uuid)
  to service_role;

-- Finance "received" is cash received, not only the portion already allocated.
create or replace function public.reevizit_admin_finance_summary(
  p_from timestamptz,
  p_to timestamptz
) returns jsonb
language sql
stable
set search_path = ''
as $$
with currencies as (
  select unnest(array['NGN','USD']::text[]) currency
),
invoice_payments as (
  select currency,sum(amount_received) received
  from public.reevizit_payments
  where invoice_id is not null
    and status in ('confirmed','exception_review')
    and received_at>=p_from and received_at<p_to
  group by currency
),
consultation_payments as (
  select currency,sum(amount_received) received
  from public.reevizit_payments
  where consultation_id is not null
    and status in ('confirmed','exception_review')
    and received_at>=p_from and received_at<p_to
  group by currency
),
payments as (
  select currency,sum(received) received
  from (
    select * from invoice_payments
    union all
    select * from consultation_payments
  ) all_payments
  group by currency
),
refunds as (
  select currency,sum(amount) refunded
  from public.reevizit_refunds
  where status='succeeded' and resolved_at>=p_from and resolved_at<p_to
  group by currency
),
expenses as (
  select currency,
    sum(amount) filter(where payment_status='paid') paid,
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
select jsonb_build_object(
  'from',p_from,'to',p_to,
  'currencies',jsonb_agg(jsonb_build_object(
    'currency',c.currency,
    'received',coalesce(p.received,0),
    'refunded',coalesce(r.refunded,0),
    'expenses',coalesce(e.paid,0),
    'expenses_incurred',coalesce(e.incurred,0),
    'net_recorded_cash',coalesce(p.received,0)-coalesce(r.refunded,0)-coalesce(e.paid,0),
    'outstanding',coalesce(o.due,0)
  ))
)
from currencies c
left join payments p using(currency)
left join refunds r using(currency)
left join expenses e using(currency)
left join outstanding o using(currency);
$$;

revoke all on function public.reevizit_admin_finance_summary(timestamptz,timestamptz)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_finance_summary(timestamptz,timestamptz)
  to service_role;

-- Extend the integrity report to cover allocation journals and negative held-funds liabilities.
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
    'ngn_fx_clearing_payable',(select ngn_payable from fx_clearing),
    'usd_fx_clearing_receivable',(select usd_receivable from fx_clearing)
  )
);
$$;

revoke all on function public.reevizit_admin_accounting_reconciliation()
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_accounting_reconciliation()
  to service_role;
