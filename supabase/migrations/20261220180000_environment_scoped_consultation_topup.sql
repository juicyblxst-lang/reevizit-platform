-- Environment-scoped consultation top-up attempt creation.
-- Serializes all attempts for a consultation and reuses existing active/review states.

begin;

create or replace function public.reevizit_admin_create_paystack_consultation_topup(
  p_consultation_id uuid,
  p_idempotency_key text,
  p_actor_user_id uuid,
  p_environment text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_consultation public.reevizit_consultations;
  v_existing public.reevizit_payment_attempts;
  v_result jsonb;
  v_received numeric(20,2);
  v_remaining numeric(20,2);
begin
  if p_environment is null or p_environment not in ('test','live')
    or p_consultation_id is null or p_actor_user_id is null
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$' then
    raise exception 'A consultation, administrator, environment and valid idempotency key are required'
      using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('consultation-topup:'||p_environment||':'||p_consultation_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_consultation
  from public.reevizit_consultations
  where id=p_consultation_id and environment=p_environment
  for update;
  if not found then
    raise exception 'Consultation not found in the selected payment environment'
      using errcode='P0002';
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key
  for update;
  if found then
    if v_existing.consultation_id is distinct from p_consultation_id
      or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' then
      raise exception 'Idempotency key is already assigned to another payment attempt'
        using errcode='23505';
    end if;
    return jsonb_build_object(
      'attempt',to_jsonb(v_existing),
      'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,
      'reused',true
    );
  end if;

  select coalesce(sum(amount_received),0) into v_received
  from public.reevizit_payments
  where consultation_id=p_consultation_id
    and provider='paystack' and currency='NGN'
    and environment=p_environment
    and status in ('confirmed','exception_review');
  v_remaining:=v_consultation.commitment_fee_ngn-v_received;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id
    and provider='paystack' and environment=p_environment
    and status='review_required'
  order by created_at desc
  limit 1
  for update;
  if found then
    return jsonb_build_object(
      'attempt',to_jsonb(v_existing),
      'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,
      'reused',true,'conflict',true,'reason','review_required'
    );
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id
    and provider='paystack' and environment=p_environment
    and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc
  limit 1
  for update;
  if found then
    if v_existing.amount<>v_remaining then
      return jsonb_build_object(
        'attempt',to_jsonb(v_existing),
        'email',v_consultation.client_email,
        'consultation_reference',v_consultation.reference,
        'reused',true,'conflict',true,'reason','active_attempt_amount_mismatch'
      );
    end if;
    return jsonb_build_object(
      'attempt',to_jsonb(v_existing),
      'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,
      'reused',true
    );
  end if;

  v_result:=public.reevizit_admin_create_paystack_consultation_topup(
    p_consultation_id,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end;
$function$;

revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text)
  to service_role;

notify pgrst,'reload schema';
commit;
