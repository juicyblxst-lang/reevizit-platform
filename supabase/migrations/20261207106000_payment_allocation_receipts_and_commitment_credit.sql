-- Issue an official receipt for each allocation of previously held funds.
alter table public.reevizit_payment_allocations
  add column if not exists receipt_id uuid references public.reevizit_receipts(id) on delete restrict;

create unique index if not exists reevizit_payment_allocation_receipt_unique
  on public.reevizit_payment_allocations(receipt_id)
  where receipt_id is not null;

create or replace function public.reevizit_issue_allocation_receipt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.reevizit_payments;
  v_receipt public.reevizit_receipts;
  v_number text;
begin
  select * into v_payment
  from public.reevizit_payments
  where id=new.payment_id;

  if not found then
    raise exception 'Allocation payment not found' using errcode='23503';
  end if;

  v_number:='RCT-'||to_char(coalesce(v_payment.received_at,now()),'YYYY')||'-'||
    lpad(nextval('public.reevizit_receipt_ref_seq')::text,6,'0');

  insert into public.reevizit_receipts(
    receipt_number,payment_id,invoice_id,consultation_id,currency,amount,issued_by
  ) values (
    v_number,v_payment.id,new.target_invoice_id,null,new.currency,new.amount,new.created_by
  ) returning * into v_receipt;

  new.receipt_id:=v_receipt.id;
  return new;
end
$$;

drop trigger if exists reevizit_payment_allocation_receipt on public.reevizit_payment_allocations;
create trigger reevizit_payment_allocation_receipt
before insert on public.reevizit_payment_allocations
for each row execute function public.reevizit_issue_allocation_receipt();

create table if not exists public.reevizit_consultation_commitment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.reevizit_payments(id) on delete restrict,
  exception_id uuid not null unique references public.reevizit_payment_exceptions(id) on delete restrict,
  consultation_id uuid not null references public.reevizit_consultations(id) on delete restrict,
  currency text not null check (currency='NGN'),
  amount numeric(20,2) not null check (amount>0),
  idempotency_key text not null unique
    check (length(idempotency_key) between 16 and 128 and idempotency_key ~ '^[A-Za-z0-9._:-]+$'),
  request_fingerprint text not null check (request_fingerprint ~ '^[0-9a-f]{64}$'),
  journal_entry_id uuid not null references public.reevizit_journal_entries(id) on delete restrict,
  receipt_id uuid not null unique references public.reevizit_receipts(id) on delete restrict,
  note text not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

alter table public.reevizit_consultation_commitment_allocations enable row level security;
revoke all on public.reevizit_consultation_commitment_allocations from anon,authenticated;
grant all on public.reevizit_consultation_commitment_allocations to service_role;

create or replace function public.reevizit_admin_allocate_consultation_commitment(
  p_exception_id uuid,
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
  v_consultation public.reevizit_consultations;
  v_existing public.reevizit_consultation_commitment_allocations;
  v_allocation public.reevizit_consultation_commitment_allocations;
  v_fingerprint text;
  v_amount numeric(20,2);
  v_journal jsonb;
  v_receipt public.reevizit_receipts;
  v_receipt_number text;
  v_remaining numeric(20,2);
  v_next_status text;
begin
  if p_exception_id is null
    or length(btrim(coalesce(p_note,''))) not between 5 and 1000
    or p_actor_user_id is null
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$' then
    raise exception 'A valid exception, reason, administrator and idempotency key are required'
      using errcode='22023';
  end if;

  v_fingerprint:=encode(extensions.digest(convert_to(jsonb_build_object(
    'exception_id',p_exception_id,'note',btrim(p_note)
  )::text,'UTF8'),'sha256'),'hex');

  perform pg_advisory_xact_lock(hashtextextended('consultation-commitment-allocation:'||p_idempotency_key,0));

  select * into v_existing
  from public.reevizit_consultation_commitment_allocations
  where idempotency_key=p_idempotency_key
  for update;

  if found then
    if v_existing.request_fingerprint<>v_fingerprint then
      raise exception 'Commitment allocation idempotency key was used for different details'
        using errcode='23505';
    end if;
    return jsonb_build_object('allocation',to_jsonb(v_existing),'remaining_held',
      (select p.amount_received-p.amount_applied-v_existing.amount
       from public.reevizit_payments p where p.id=v_existing.payment_id),'reused',true);
  end if;

  select * into v_exception
  from public.reevizit_payment_exceptions
  where id=p_exception_id
  for update;

  if not found or v_exception.status not in ('open','reviewing')
    or v_exception.exception_type<>'overpayment' or v_exception.payment_id is null then
    raise exception 'An open consultation overpayment exception is required'
      using errcode='23514';
  end if;

  select * into v_payment
  from public.reevizit_payments
  where id=v_exception.payment_id
  for update;

  if not found or v_payment.consultation_id is null or v_payment.invoice_id is not null
    or v_payment.status<>'exception_review' or v_payment.amount_applied<>0
    or v_payment.currency<>'NGN' then
    raise exception 'Only an unapplied NGN consultation overpayment can be allocated'
      using errcode='23514';
  end if;

  select * into v_consultation
  from public.reevizit_consultations
  where id=v_payment.consultation_id
  for update;

  if not found or v_consultation.payment_status<>'review_required'
    or v_consultation.credit_status<>'pending' then
    raise exception 'Consultation is not awaiting payment exception review'
      using errcode='23514';
  end if;

  v_amount:=v_consultation.commitment_fee_ngn;
  if v_payment.amount_received<v_amount then
    raise exception 'Received funds do not cover the full agreed commitment'
      using errcode='23514';
  end if;

  v_journal:=public.reevizit_post_journal(
    'consultation_commitment_allocation',v_exception.id,'commitment_funds_allocated',
    'Allocate reviewed overpayment to consultation commitment '||v_consultation.reference,
    'NGN',
    jsonb_build_array(
      jsonb_build_object('account_code','2010','debit',v_amount,'credit',0,
        'memo','Release unapplied client funds'),
      jsonb_build_object('account_code','2000','debit',0,'credit',v_amount,
        'memo','Recognize non-refundable consultation commitment liability')
    ),
    coalesce(v_payment.received_at,now()),p_actor_user_id,
    jsonb_build_object('payment_id',v_payment.id,'consultation_id',v_consultation.id,
      'exception_id',v_exception.id,'amount_allocated',v_amount,
      'amount_remaining_unapplied',v_payment.amount_received-v_amount,
      'reason',btrim(p_note),'refund_policy','strictly_non_refundable')
  );

  v_receipt_number:='RCT-'||to_char(coalesce(v_payment.received_at,now()),'YYYY')||'-'||
    lpad(nextval('public.reevizit_receipt_ref_seq')::text,6,'0');

  insert into public.reevizit_receipts(
    receipt_number,payment_id,invoice_id,consultation_id,currency,amount,issued_by
  ) values(
    v_receipt_number,v_payment.id,null,v_consultation.id,'NGN',v_amount,p_actor_user_id
  ) returning * into v_receipt;

  insert into public.reevizit_consultation_commitment_allocations(
    payment_id,exception_id,consultation_id,currency,amount,idempotency_key,
    request_fingerprint,journal_entry_id,receipt_id,note,created_by
  ) values(
    v_payment.id,v_exception.id,v_consultation.id,'NGN',v_amount,p_idempotency_key,
    v_fingerprint,(v_journal->'entry'->>'id')::uuid,v_receipt.id,btrim(p_note),p_actor_user_id
  ) returning * into v_allocation;

  update public.reevizit_consultations
  set payment_status='paid',credit_status='available',
      paid_at=coalesce(v_payment.received_at,now()),updated_at=now()
  where id=v_consultation.id;

  v_remaining:=v_payment.amount_received-v_payment.amount_applied-v_amount;
  v_next_status:=case when v_remaining<=0.01 then 'resolved' else 'reviewing' end;

  update public.reevizit_payment_exceptions
  set status=v_next_status,
      note=left(coalesce(note,'')||E'\n'||'Allocated commitment '||v_amount::text||
        ' NGN. Remaining excess is held as unapplied client funds. Reason: '||btrim(p_note),4000),
      resolved_by=case when v_next_status='resolved' then p_actor_user_id else null end,
      resolved_at=case when v_next_status='resolved' then now() else null end
  where id=v_exception.id;

  insert into public.reevizit_financial_activity(
    entity_type,entity_id,event_type,metadata,actor_user_id
  ) values(
    'consultation',v_consultation.id,'commitment_payment_exception_allocated',
    jsonb_build_object('payment_id',v_payment.id,'exception_id',v_exception.id,
      'allocation_id',v_allocation.id,'receipt_id',v_receipt.id,'amount',v_amount,
      'remaining_held',greatest(v_remaining,0),'reason',btrim(p_note)),
    p_actor_user_id
  );

  insert into public.reevizit_audit_log(
    action,entity_type,entity_id,metadata,actor_user_id
  ) values(
    'consultation_commitment_allocated','consultation',v_consultation.id::text,
    jsonb_build_object('payment_id',v_payment.id,'exception_id',v_exception.id,
      'allocation_id',v_allocation.id,'receipt_id',v_receipt.id,'amount',v_amount,
      'remaining_held',greatest(v_remaining,0),'reason',btrim(p_note)),
    p_actor_user_id
  );

  return jsonb_build_object('allocation',to_jsonb(v_allocation),'journal',v_journal,
    'receipt',to_jsonb(v_receipt),'remaining_held',greatest(v_remaining,0),
    'exception_status',v_next_status,'reused',false);
end
$$;

revoke all on function public.reevizit_admin_allocate_consultation_commitment(uuid,text,uuid,text)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_allocate_consultation_commitment(uuid,text,uuid,text)
  to service_role;

-- Reconciliation must require the journal for every commitment allocation.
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
  where p.created_at>=c.ledger_enabled_at and p.status in ('confirmed','exception_review')
    and p.amount_received>0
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
  select count(*)::integer count from (
    select a.account_code,sum(l.credit-l.debit) balance
    from public.reevizit_accounts a
    join public.reevizit_journal_lines l on l.account_id=a.id
    join public.reevizit_journal_entries j on j.id=l.journal_entry_id
    where a.account_code in ('2010','7010') and j.status in ('posted','reversed')
    group by a.account_code
  ) held where balance < -0.01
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
  'generated_at',now(),'ledger_enabled_at',(select ledger_enabled_at from control),
  'status',case
    when coalesce((select balanced from currency_checks),true)=false
      or (select count from unposted)>0
      or (select count from missing_payments)>0
      or (select count from missing_allocations)>0
      or (select count from missing_commitment_allocations)>0
      or (select count from missing_invoices)>0
      or (select count from missing_refunds)>0
      or (select count from missing_expenses)>0
      or (select count from unapplied_liabilities)>0 then 'needs_review'
    when (select unmatched from statements)>0 or (select unmatched from settlements)>0
      or (select ngn_payable from fx_clearing)<>0 or (select usd_receivable from fx_clearing)<>0
      then 'pending_reconciliation'
    else 'reconciled'
  end,
  'currency_balances',(select coalesce(jsonb_agg(jsonb_build_object('currency',currency,'debits',debits,
    'credits',credits,'difference',debits-credits,'balanced',abs(debits-credits)<=0.01) order by currency),'[]'::jsonb) from balances),
  'checks',jsonb_build_object(
    'unposted_journals',(select count from unposted),
    'payments_missing_journal',(select count from missing_payments),
    'allocations_missing_journal',(select count from missing_allocations),
    'commitment_allocations_missing_journal',(select count from missing_commitment_allocations),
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
