-- A02/A03/A05: reconcile expired Paystack attempts before expiry and create
-- a fresh attempt for the same consultation only after definitive expiry/failure.
begin;

create or replace function public.reevizit_admin_resolve_expired_paystack_attempt(
  p_attempt_id uuid,
  p_environment text,
  p_resolution text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_attempt public.reevizit_payment_attempts;
  v_payment_count integer;
  v_next_status text;
  v_previous_status text;
begin
  if p_environment not in ('test','live')
    or p_resolution not in ('expired','review_required') then
    raise exception 'Invalid expired-payment resolution' using errcode='22023';
  end if;

  select * into v_attempt
  from public.reevizit_payment_attempts
  where id=p_attempt_id and provider='paystack' and environment=p_environment
  for update;

  if not found then
    raise exception 'Payment attempt not found in this environment' using errcode='P0002';
  end if;

  select count(*) into v_payment_count
  from public.reevizit_payments
  where attempt_id=v_attempt.id and status='confirmed';

  if v_payment_count>0 or v_attempt.status='succeeded' then
    return jsonb_build_object('status','confirmed','attempt_id',v_attempt.id);
  end if;

  if v_attempt.status in ('underpaid','overpaid','review_required','cancelled') then
    return jsonb_build_object('status','review_required','attempt_id',v_attempt.id);
  end if;

  if v_attempt.expires_at is null or v_attempt.expires_at>now() then
    raise exception 'Payment attempt has not expired' using errcode='23514';
  end if;

  if v_attempt.status not in ('created','pending','failed','expired') then
    raise exception 'Payment attempt cannot be resolved by expiry worker' using errcode='23514';
  end if;

  v_previous_status:=v_attempt.status;
  v_next_status:=case when p_resolution='expired' then 'expired' else 'review_required' end;
  update public.reevizit_payment_attempts
  set status=v_next_status,
      provider_initialization_state=case when p_resolution='review_required' then 'review_required' else provider_initialization_state end,
      provider_initialization_lease_until=null,
      provider_payload=coalesce(provider_payload,'{}'::jsonb)||jsonb_build_object(
        'expiry_reconciliation_at',now(),
        'expiry_reconciliation_resolution',p_resolution,
        'expiry_reconciliation_reason',left(coalesce(p_reason,''),300)
      ),
      updated_at=now()
  where id=v_attempt.id
  returning * into v_attempt;

  update public.reevizit_payment_links
  set status='expired'
  where attempt_id=v_attempt.id and status='active';

  if v_attempt.consultation_id is not null and p_resolution='review_required' then
    update public.reevizit_consultations
    set payment_status='review_required',updated_at=now()
    where id=v_attempt.consultation_id and payment_status='pending';
  end if;

  insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
  values(null,'payment.expiry_reconciled','payment_attempt',v_attempt.id::text,
    jsonb_build_object('environment',p_environment,'resolution',p_resolution,
      'reason',left(coalesce(p_reason,''),300),'previous_status',v_previous_status));

  return jsonb_build_object('status',v_next_status,'attempt_id',v_attempt.id);
end
$function$;


-- A03: the database must never hand out an expired Paystack URL, even if
-- an internal caller reaches the initialization-claim RPC directly.
create or replace function public.reevizit_admin_claim_paystack_attempt_initialization(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_attempt public.reevizit_payment_attempts;
begin
  select * into v_attempt
  from public.reevizit_payment_attempts
  where id=p_attempt_id
  for update;
  if not found or v_attempt.provider<>'paystack' then
    raise exception 'Paystack payment attempt not found' using errcode='P0002';
  end if;

  if v_attempt.checkout_url is not null and v_attempt.status='pending'
    and v_attempt.expires_at>now() then
    return jsonb_build_object('claimed',false,'completed',true,'checkout_url',v_attempt.checkout_url,'attempt',to_jsonb(v_attempt));
  end if;

  if v_attempt.status<>'created' or v_attempt.expires_at<=now() then
    return jsonb_build_object('claimed',false,'completed',false,'status',v_attempt.status,'state',v_attempt.provider_initialization_state);
  end if;

  if v_attempt.provider_initialization_state='in_progress'
    and v_attempt.provider_initialization_lease_until>now() then
    return jsonb_build_object('claimed',false,'completed',false,'state','in_progress');
  end if;

  if v_attempt.provider_initialization_state='in_progress'
    and coalesce(v_attempt.provider_initialization_lease_until,'-infinity'::timestamptz)<=now() then
    update public.reevizit_payment_attempts
    set provider_initialization_state='review_required',
        status='review_required',
        provider_initialization_lease_until=null,
        provider_payload=coalesce(provider_payload,'{}'::jsonb)||jsonb_build_object(
          'initialization_review_required_at',now(),
          'initialization_review_reason','Provider initialization lease expired; provider outcome is unknown.'
        ),
        updated_at=now()
    where id=p_attempt_id;
    return jsonb_build_object('claimed',false,'completed',false,'state','review_required');
  end if;

  if v_attempt.provider_initialization_state in ('failed','review_required') then
    return jsonb_build_object('claimed',false,'completed',false,'state',v_attempt.provider_initialization_state);
  end if;

  update public.reevizit_payment_attempts
  set provider_initialization_state='in_progress',
      provider_initialization_started_at=now(),
      provider_initialization_lease_until=now()+interval '2 minutes',
      updated_at=now()
  where id=p_attempt_id
  returning * into v_attempt;

  return jsonb_build_object('claimed',true,'completed',false,'attempt',to_jsonb(v_attempt));
end
$function$;

create or replace function public.reevizit_admin_create_consultation_retry_attempt(
  p_previous_attempt_id uuid,
  p_environment text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_previous public.reevizit_payment_attempts;
  v_consultation public.reevizit_consultations;
  v_attempt public.reevizit_payment_attempts;
  v_payment_count integer;
  v_reference text;
begin
  if p_environment not in ('test','live')
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$' then
    raise exception 'Invalid consultation retry request' using errcode='22023';
  end if;

  select * into v_previous
  from public.reevizit_payment_attempts
  where id=p_previous_attempt_id and provider='paystack' and environment=p_environment
  for update;
  if not found or v_previous.consultation_id is null then
    raise exception 'Original consultation payment attempt not found' using errcode='P0002';
  end if;

  if v_previous.status not in ('expired','failed') or
    (v_previous.status='expired' and (v_previous.expires_at is null or v_previous.expires_at>now())) then
    raise exception 'A retry is allowed only after a definitively expired or failed attempt' using errcode='23514';
  end if;

  select * into v_consultation from public.reevizit_consultations
  where id=v_previous.consultation_id and environment=p_environment
  for update;
  if not found or v_consultation.payment_status not in ('pending','failed') then
    raise exception 'Consultation is not eligible for a payment retry' using errcode='23514';
  end if;

  select count(*) into v_payment_count
  from public.reevizit_payments
  where consultation_id=v_consultation.id
    and (status='confirmed' or status in ('exception_review','review_required'));
  if v_payment_count>0 then
    raise exception 'A successful or ambiguous payment exists; manual reconciliation is required' using errcode='23514';
  end if;

  if exists(select 1 from public.reevizit_payment_attempts where idempotency_key=p_idempotency_key) then
    select * into v_attempt from public.reevizit_payment_attempts where idempotency_key=p_idempotency_key;
    if v_attempt.consultation_id=v_consultation.id and v_attempt.environment=p_environment then
      return jsonb_build_object('attempt',to_jsonb(v_attempt),'reused',true);
    end if;
    raise exception 'Retry idempotency key is already in use' using errcode='23505';
  end if;

  v_reference:='RVZPAY-'||replace(gen_random_uuid()::text,'-','');
  insert into public.reevizit_payment_attempts(
    invoice_id,consultation_id,provider,provider_reference,idempotency_key,currency,amount,status,expires_at,
    commitment_terms_version,commitment_terms_accepted_at,environment
  ) values (
    null,v_consultation.id,'paystack',v_reference,p_idempotency_key,'NGN',v_previous.amount,'created',
    now()+interval '24 hours',v_previous.commitment_terms_version,v_previous.commitment_terms_accepted_at,p_environment
  ) returning * into v_attempt;

  update public.reevizit_consultations
  set payment_status='pending',updated_at=now()
  where id=v_consultation.id;

  insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
  values(null,'payment.retry_attempt_created','consultation',v_consultation.id::text,
    jsonb_build_object('environment',p_environment,'previous_attempt_id',v_previous.id,'new_attempt_id',v_attempt.id));

  return jsonb_build_object('attempt',to_jsonb(v_attempt),'reused',false);
end
$function$;

revoke all on function public.reevizit_admin_resolve_expired_paystack_attempt(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_resolve_expired_paystack_attempt(uuid,text,text,text) to service_role;
revoke all on function public.reevizit_admin_create_consultation_retry_attempt(uuid,text,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_consultation_retry_attempt(uuid,text,text) to service_role;

notify pgrst,'reload schema';
commit;
