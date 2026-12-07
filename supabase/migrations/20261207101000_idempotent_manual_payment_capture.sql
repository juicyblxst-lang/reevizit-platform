-- Idempotent admin capture of offline payments. A retry of the same request returns
-- the original payment and receipt rather than creating a second receipt or posting.

create table if not exists public.reevizit_manual_payment_requests (
  idempotency_key text primary key
    check (length(idempotency_key) between 16 and 128 and idempotency_key ~ '^[A-Za-z0-9._:-]+$'),
  request_fingerprint text not null check (request_fingerprint ~ '^[0-9a-f]{64}$'),
  payment_id uuid not null unique references public.reevizit_payments(id) on delete restrict,
  receipt_id uuid not null unique references public.reevizit_receipts(id) on delete restrict,
  actor_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.reevizit_manual_payment_requests enable row level security;
revoke all on public.reevizit_manual_payment_requests from anon,authenticated;
grant all on public.reevizit_manual_payment_requests to service_role;

create or replace function public.reevizit_admin_record_manual_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_currency text,
  p_method text,
  p_reference text,
  p_received_at timestamptz,
  p_notes text,
  p_actor_user_id uuid,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.reevizit_invoices;
  v_payment public.reevizit_payments;
  v_receipt public.reevizit_receipts;
  v_request public.reevizit_manual_payment_requests;
  v_provider text;
  v_reference text;
  v_balance numeric(20,2);
  v_fingerprint text;
begin
  if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2)
    or p_currency is null or p_currency not in ('NGN','USD')
    or p_method is null or p_method not in ('bank_transfer','cash','pos','other')
    or (p_reference is not null and length(btrim(p_reference))>160)
    or (p_notes is not null and length(p_notes)>2000)
    or p_received_at is null
    or p_actor_user_id is null
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$' then
    raise exception 'Invalid manual payment details or idempotency key' using errcode='22023';
  end if;

  v_fingerprint := encode(extensions.digest(convert_to(jsonb_build_object(
    'invoice_id',p_invoice_id,
    'amount',p_amount,
    'currency',p_currency,
    'method',p_method,
    'reference',nullif(btrim(p_reference),''),
    'received_at',p_received_at,
    'notes',p_notes
  )::text,'UTF8'),'sha256'),'hex');

  perform pg_advisory_xact_lock(hashtextextended('manual-payment-idem:'||p_idempotency_key,0));

  select * into v_request
  from public.reevizit_manual_payment_requests
  where idempotency_key=p_idempotency_key
  for update;

  if found then
    if v_request.request_fingerprint<>v_fingerprint then
      raise exception 'Manual payment idempotency key was already used for different payment details'
        using errcode='23505';
    end if;
    select * into v_payment from public.reevizit_payments where id=v_request.payment_id;
    select * into v_receipt from public.reevizit_receipts where id=v_request.receipt_id;
    if v_payment.id is null or v_receipt.id is null then
      raise exception 'The original manual payment or receipt record is missing'
        using errcode='23503';
    end if;
    return jsonb_build_object('payment',to_jsonb(v_payment),'receipt',to_jsonb(v_receipt),'reused',true);
  end if;

  select * into v_invoice
  from public.reevizit_invoices
  where id=p_invoice_id
  for update;

  if not found or v_invoice.status not in ('issued','partially_paid','overdue') then
    raise exception 'Invoice is not open for payment' using errcode='23514';
  end if;
  if v_invoice.currency<>p_currency then
    raise exception 'Payment currency must match invoice currency' using errcode='23514';
  end if;

  v_balance:=v_invoice.total-v_invoice.amount_paid;
  if p_amount>v_balance then
    raise exception 'Payment exceeds the outstanding invoice balance' using errcode='23514';
  end if;

  v_provider:='manual_'||p_method;
  v_reference:=coalesce(nullif(btrim(p_reference),''),'MANUAL-'||replace(gen_random_uuid()::text,'-',''));

  if exists(
    select 1 from public.reevizit_payments
    where provider=v_provider and provider_reference=v_reference
  ) then
    raise exception 'This manual payment reference has already been recorded' using errcode='23505';
  end if;

  insert into public.reevizit_payments(
    invoice_id,attempt_id,provider,provider_transaction_id,provider_reference,currency,
    amount_received,amount_applied,status,received_at,confirmed_at,raw_event_id
  ) values (
    p_invoice_id,null,v_provider,null,v_reference,p_currency,p_amount,p_amount,
    'confirmed',p_received_at,p_received_at,null
  ) returning * into v_payment;

  update public.reevizit_invoices
  set amount_paid=amount_paid+p_amount,
      status=case when amount_paid+p_amount>=total then 'paid' else 'partially_paid' end,
      updated_at=now()
  where id=p_invoice_id;

  insert into public.reevizit_receipts(
    receipt_number,payment_id,invoice_id,consultation_id,currency,amount,issued_by
  ) values (
    'RCT-'||to_char(p_received_at,'YYYY')||'-'||lpad(nextval('public.reevizit_receipt_ref_seq')::text,6,'0'),
    v_payment.id,p_invoice_id,null,p_currency,p_amount,p_actor_user_id
  ) returning * into v_receipt;

  insert into public.reevizit_financial_activity(
    entity_type,entity_id,event_type,metadata,actor_user_id
  ) values (
    'payment',v_payment.id,'manual_payment_recorded',
    jsonb_build_object('method',p_method,'reference',v_reference,'notes',p_notes,
      'amount',p_amount,'currency',p_currency,'idempotency_key',p_idempotency_key),
    p_actor_user_id
  );

  insert into public.reevizit_audit_log(
    action,entity_type,entity_id,metadata,actor_user_id
  ) values (
    'manual_payment_recorded','payment',v_payment.id::text,
    jsonb_build_object('invoice_id',p_invoice_id,'receipt_number',v_receipt.receipt_number,
      'amount',p_amount,'currency',p_currency,'method',p_method,'idempotency_key',p_idempotency_key),
    p_actor_user_id
  );

  insert into public.reevizit_manual_payment_requests(
    idempotency_key,request_fingerprint,payment_id,receipt_id,actor_user_id
  ) values (
    p_idempotency_key,v_fingerprint,v_payment.id,v_receipt.id,p_actor_user_id
  );

  return jsonb_build_object('payment',to_jsonb(v_payment),'receipt',to_jsonb(v_receipt),'reused',false);
end
$$;

revoke all on function public.reevizit_admin_record_manual_payment(
  uuid,numeric,text,text,text,timestamptz,text,uuid
) from public,anon,authenticated,service_role;

revoke all on function public.reevizit_admin_record_manual_payment(
  uuid,numeric,text,text,text,timestamptz,text,uuid,text
) from public,anon,authenticated;

grant execute on function public.reevizit_admin_record_manual_payment(
  uuid,numeric,text,text,text,timestamptz,text,uuid,text
) to service_role;
