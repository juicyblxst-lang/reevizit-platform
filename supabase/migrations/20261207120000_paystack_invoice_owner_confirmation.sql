-- Successful Paystack invoice webhooks are evidence of funds received, not owner
-- authorization to settle an invoice. Keep the verified event in a pending queue until
-- an authenticated owner explicitly confirms it. Consultation commitments retain their
-- existing automatic confirmation behavior and are deliberately excluded here.

alter table public.reevizit_payment_events
  drop constraint if exists reevizit_payment_events_processing_status_check;
alter table public.reevizit_payment_events
  add constraint reevizit_payment_events_processing_status_check
  check (processing_status in ('received','processed','ignored','failed','review_required','pending_verification'));

create table if not exists public.reevizit_paystack_invoice_verifications (
  id uuid primary key default gen_random_uuid(),
  provider_event_id text not null unique,
  event_type text not null,
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  provider_reference text not null,
  provider_transaction_id text,
  amount numeric(18,2) not null check (amount > 0),
  currency text not null,
  received_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending','confirming','confirmed')),
  payment_id uuid unique references public.reevizit_payments(id) on delete restrict,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  confirmed_by uuid references auth.users(id) on delete set null
);

create index if not exists reevizit_paystack_invoice_verifications_pending_idx
  on public.reevizit_paystack_invoice_verifications(created_at)
  where status='pending';

alter table public.reevizit_paystack_invoice_verifications enable row level security;
revoke all on public.reevizit_paystack_invoice_verifications from public,anon,authenticated;
grant all on public.reevizit_paystack_invoice_verifications to service_role;

do $paystack_manual_confirmation$
declare
  v_definition text;
  v_anchor text;
  v_injection text;
begin
  select pg_get_functiondef(
    'public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamptz,boolean)'::regprocedure
  ) into v_definition;

  v_anchor := ' if v_attempt.consultation_id is not null then';
  if position(v_anchor in v_definition)=0 then
    raise exception 'Could not locate consultation branch in Paystack event processor';
  end if;

  v_injection := $inject$
 if v_attempt.consultation_id is null then
  -- A confirming row is created only inside the owner-confirmation RPC below.
  -- All ordinary successful invoice webhooks stop here and await owner review.
  if not exists (
    select 1 from public.reevizit_paystack_invoice_verifications
    where provider_event_id=p_event_id and status='confirming'
  ) then
   insert into public.reevizit_paystack_invoice_verifications(
    provider_event_id,event_type,payload_hash,provider_reference,
    provider_transaction_id,amount,currency,received_at
   ) values (
    p_event_id,p_event_type,p_payload_hash,p_reference,p_transaction_id,
    p_amount,p_currency,coalesce(p_received_at,now())
   );
   insert into public.reevizit_payment_events(
    provider,provider_event_id,event_type,signature_valid,payload_hash,
    processing_status,processed_at
   ) values (
    'paystack',p_event_id,p_event_type,true,p_payload_hash,
    'pending_verification',now()
   );
   return jsonb_build_object(
    'status','pending_verification',
    'verification_id',(select id from public.reevizit_paystack_invoice_verifications
      where provider_event_id=p_event_id),
    'attempt_id',v_attempt.id
   );
  end if;
 end if;

$inject$;

  v_definition := replace(v_definition,v_anchor,v_injection||v_anchor);
  execute v_definition;
end
$paystack_manual_confirmation$;

create or replace function public.reevizit_admin_confirm_paystack_invoice_payment(
  p_verification_id uuid,
  p_actor_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_verification public.reevizit_paystack_invoice_verifications;
  v_result jsonb;
  v_payment_id uuid;
begin
  if p_verification_id is null or p_actor_user_id is null then
    raise exception 'Verification and owner identity are required' using errcode='22023';
  end if;

  select * into v_verification
  from public.reevizit_paystack_invoice_verifications
  where id=p_verification_id
  for update;

  if not found then
    raise exception 'Paystack invoice verification record was not found' using errcode='P0002';
  end if;

  if v_verification.status='confirmed' then
    return jsonb_build_object(
      'status','already_confirmed',
      'payment_id',v_verification.payment_id,
      'verification_id',v_verification.id
    );
  end if;

  if v_verification.status<>'pending' then
    raise exception 'Paystack invoice verification is already being processed'
      using errcode='55000';
  end if;

  update public.reevizit_paystack_invoice_verifications
  set status='confirming'
  where id=v_verification.id;

  -- Remove the pending event marker so the original, fully tested payment processor
  -- can run atomically. Its injected guard sees status=confirming and permits this call.
  delete from public.reevizit_payment_events
  where provider='paystack' and provider_event_id=v_verification.provider_event_id
    and processing_status='pending_verification';

  if not found then
    raise exception 'Pending provider event marker is missing' using errcode='55000';
  end if;

  v_result:=public.reevizit_process_paystack_event(
    v_verification.provider_event_id,
    v_verification.event_type,
    v_verification.payload_hash,
    v_verification.provider_reference,
    v_verification.provider_transaction_id,
    v_verification.amount,
    v_verification.currency,
    v_verification.received_at,
    true
  );

  v_payment_id:=nullif(v_result->>'payment_id','')::uuid;
  if v_payment_id is null then
    raise exception 'Owner confirmation did not create a payment: %',v_result
      using errcode='55000';
  end if;

  update public.reevizit_paystack_invoice_verifications
  set status='confirmed',payment_id=v_payment_id,
      confirmed_at=now(),confirmed_by=p_actor_user_id
  where id=v_verification.id;

  insert into public.reevizit_financial_activity(
    entity_type,entity_id,event_type,metadata,actor_user_id
  ) values (
    'payment',v_payment_id,'paystack_invoice_payment_owner_confirmed',
    jsonb_build_object(
      'verification_id',v_verification.id,
      'provider_event_id',v_verification.provider_event_id,
      'amount',v_verification.amount,
      'currency',v_verification.currency
    ),
    p_actor_user_id
  );

  insert into public.reevizit_audit_log(
    action,entity_type,entity_id,metadata,actor_user_id
  ) values (
    'paystack_invoice_payment_owner_confirmed','payment',v_payment_id::text,
    jsonb_build_object(
      'verification_id',v_verification.id,
      'provider_event_id',v_verification.provider_event_id,
      'provider_reference',v_verification.provider_reference,
      'amount',v_verification.amount,
      'currency',v_verification.currency
    ),
    p_actor_user_id
  );

  return jsonb_build_object(
    'status',v_result->>'status',
    'payment_id',v_payment_id,
    'verification_id',v_verification.id,
    'payment_result',v_result
  );
end
$$;

revoke all on function public.reevizit_admin_confirm_paystack_invoice_payment(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_confirm_paystack_invoice_payment(uuid,uuid)
  to service_role;
