-- Prevent a Paystack transaction ID already allocated to one payment from
-- being inserted a second time against a different provider reference.
-- Preserve the established environment-aware RPC signature and delegate all
-- non-collision processing to the existing core event processor.

begin;

-- Replace the exact environment-aware overload explicitly. This prevents an
-- older compatibility wrapper from remaining the selected RPC implementation.
drop function if exists public.reevizit_process_paystack_event(
  text,text,text,text,text,numeric,text,timestamp with time zone,boolean,text
);

create function public.reevizit_process_paystack_event(
  p_event_id text,
  p_event_type text,
  p_payload_hash text,
  p_reference text,
  p_transaction_id text,
  p_amount numeric,
  p_currency text,
  p_received_at timestamp with time zone,
  p_success boolean,
  p_environment text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_existing_payment public.reevizit_payments;
  v_attempt public.reevizit_payment_attempts;
  v_event_id text:=p_environment||':'||p_event_id;
  v_rows integer:=0;
  v_exception_id uuid;
begin
  if p_environment is null or p_environment not in ('test','live')
    or nullif(btrim(coalesce(p_event_id,'')),'') is null
    or length(coalesce(p_payload_hash,''))<>64
    or nullif(btrim(coalesce(p_reference,'')),'') is null
    or nullif(btrim(coalesce(p_transaction_id,'')),'') is null
    or p_amount is null or p_amount<=0 then
    raise exception 'Invalid Paystack event envelope' using errcode='22023';
  end if;

  perform set_config('reevizit.paystack_environment',p_environment,true);

  -- Failed charges and all events without a transaction collision continue
  -- through the original processor unchanged.
  if p_success is not true then
    return public.reevizit_process_paystack_event(
      v_event_id,p_event_type,p_payload_hash,p_reference,p_transaction_id,
      p_amount,p_currency,p_received_at,p_success
    );
  end if;

  -- Serialize all successful events claiming the same provider transaction ID.
  perform pg_advisory_xact_lock(
    hashtextextended('paystack:transaction:'||p_environment||':'||p_transaction_id,0)
  );

  if exists(
    select 1 from public.reevizit_payment_events e
    where e.provider='paystack' and e.environment=p_environment
      and e.provider_event_id=v_event_id
  ) then
    return jsonb_build_object('status','duplicate_event','event_id',v_event_id);
  end if;

  select * into v_existing_payment
  from public.reevizit_payments p
  where p.provider='paystack' and p.environment=p_environment
    and p.provider_transaction_id=p_transaction_id
  limit 1;

  if not found then
    return public.reevizit_process_paystack_event(
      v_event_id,p_event_type,p_payload_hash,p_reference,p_transaction_id,
      p_amount,p_currency,p_received_at,p_success
    );
  end if;

  select * into v_attempt
  from public.reevizit_payment_attempts a
  where a.provider='paystack' and a.environment=p_environment
    and a.provider_reference=p_reference
  for update;

  -- A repeat for the same attempt is idempotent. A second attempt claiming
  -- the same provider transaction ID is a collision even if its reference
  -- happens to match; never delegate a known transaction collision to the
  -- legacy processor, which could hit the unique index while inserting.
  if found
    and v_existing_payment.attempt_id=v_attempt.id
    and v_existing_payment.provider_reference=p_reference
    and v_existing_payment.amount_received=p_amount
    and v_existing_payment.currency=p_currency then
    return jsonb_build_object(
      'status','confirmed',
      'payment_id',v_existing_payment.id,
      'attempt_id',v_existing_payment.attempt_id,
      'payment_created',false,
      'duplicate_transaction',true,
      'event_id',v_event_id
    );
  end if;

  -- If the reference cannot be resolved to an attempt, preserve the collision
  -- as an exception without attempting a second payment insert.
  if not found then
    insert into public.reevizit_payment_events(
      provider,provider_event_id,event_type,signature_valid,payload_hash,
      processing_status,received_at,processed_at,environment
    ) values(
      'paystack',v_event_id,p_event_type,true,p_payload_hash,
      'review_required',coalesce(p_received_at,now()),now(),p_environment
    ) on conflict do nothing;
    get diagnostics v_rows=row_count;
    if v_rows=0 then
      return jsonb_build_object('status','duplicate_event','event_id',v_event_id);
    end if;
    insert into public.reevizit_payment_exceptions(
      invoice_id,payment_id,attempt_id,exception_type,status,amount_difference,
      currency,note,environment
    ) values(
      v_existing_payment.invoice_id,v_existing_payment.id,null,'duplicate','open',
      abs(coalesce(p_amount,0)-v_existing_payment.amount_received),p_currency,
      'Paystack transaction ID '||p_transaction_id||
        ' is already recorded and the new reference '||p_reference||
        ' could not be resolved to an attempt. Manual review is required.',
      p_environment
    ) returning id into v_exception_id;
    return jsonb_build_object(
      'status','duplicate_transaction_id_held',
      'event_id',v_event_id,
      'existing_payment_id',v_existing_payment.id,
      'exception_id',v_exception_id,
      'payment_created',false
    );
  end if;

  insert into public.reevizit_payment_events(
    provider,provider_event_id,event_type,signature_valid,payload_hash,
    processing_status,received_at,processed_at,environment
  ) values(
    'paystack',v_event_id,p_event_type,true,p_payload_hash,
    'review_required',coalesce(p_received_at,now()),now(),p_environment
  ) on conflict do nothing;
  get diagnostics v_rows=row_count;
  if v_rows=0 then
    return jsonb_build_object('status','duplicate_event','event_id',v_event_id);
  end if;

  insert into public.reevizit_payment_exceptions(
    invoice_id,payment_id,attempt_id,exception_type,status,amount_difference,
    currency,note,environment
  ) values(
    v_attempt.invoice_id,null,v_attempt.id,'duplicate','open',
    abs(coalesce(p_amount,0)-v_existing_payment.amount_received),p_currency,
    'Paystack transaction ID '||p_transaction_id||
      ' is already recorded against reference '||v_existing_payment.provider_reference||
      ' and was received again for reference '||p_reference||
      '. No second payment was created; manual review is required.',
    p_environment
  ) returning id into v_exception_id;

  update public.reevizit_payment_attempts
  set status='review_required',updated_at=now()
  where id=v_attempt.id;

  if v_attempt.consultation_id is not null then
    update public.reevizit_consultations
    set payment_status='exception_review'
    where id=v_attempt.consultation_id;
  end if;

  update public.reevizit_payment_links
  set status='expired',
      failure_reason='Duplicate Paystack transaction ID held for manual review'
  where attempt_id=v_attempt.id and status='active';

  return jsonb_build_object(
    'status','duplicate_transaction_id_held',
    'event_id',v_event_id,
    'attempt_id',v_attempt.id,
    'existing_payment_id',v_existing_payment.id,
    'exception_id',v_exception_id,
    'payment_created',false
  );
end
$function$;

do $verify_duplicate_guard$
declare
  v_definition text;
begin
  v_definition:=pg_get_functiondef(
    'public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamp with time zone,boolean,text)'::regprocedure
  );
  if position('paystack:transaction:' in v_definition)=0
    or position('duplicate_transaction_id_held' in v_definition)=0 then
    raise exception 'The environment-aware Paystack duplicate transaction guard was not installed';
  end if;
end
$verify_duplicate_guard$;

revoke all on function public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamp with time zone,boolean,text) from public,anon,authenticated;
grant execute on function public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamp with time zone,boolean,text) to service_role;

-- A single active Paystack attempt may exist for an invoice/environment.
-- Expired attempts are closed before the uniqueness guard is established.
update public.reevizit_payment_attempts
set status='expired',updated_at=now()
where invoice_id is not null and status in ('created','pending')
  and expires_at is not null and expires_at<=now();

update public.reevizit_payment_links l
set status='expired',failure_reason='Payment attempt expired before completion'
from public.reevizit_payment_attempts a
where l.attempt_id=a.id and a.status='expired' and l.status='active';

create unique index if not exists reevizit_one_active_invoice_paystack_attempt
on public.reevizit_payment_attempts(invoice_id,environment)
where invoice_id is not null and provider='paystack' and status in ('created','pending');

-- Environment-aware wrapper serializes attempt creation by invoice, reuses an
-- existing active attempt across different request keys, and rejects a second
-- concurrent amount rather than creating a second provider charge.
create or replace function public.reevizit_admin_create_paystack_attempt(
  p_invoice_id uuid,p_amount numeric,p_idempotency_key text,p_actor_user_id uuid,p_environment text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_invoice public.reevizit_invoices;
  v_project public.reevizit_projects;
  v_existing public.reevizit_payment_attempts;
  v_result jsonb;
  v_due numeric(18,2);
begin
  if p_environment is null or p_environment not in ('test','live')
    or p_invoice_id is null or p_actor_user_id is null
    or p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2)
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('invoice-paystack-attempt:'||p_environment||':'||p_invoice_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_invoice from public.reevizit_invoices
  where id=p_invoice_id and environment=p_environment for update;
  if not found or v_invoice.status not in ('issued','partially_paid','overdue') then
    raise exception 'Invoice is not payable in the selected environment' using errcode='23514';
  end if;
  if v_invoice.currency<>'NGN' then
    raise exception 'Paystack checkout is only enabled for NGN invoices' using errcode='22023';
  end if;
  v_due:=v_invoice.total-v_invoice.amount_paid;
  if p_amount>v_due then
    raise exception 'Payment amount exceeds invoice balance' using errcode='22023';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.invoice_id is distinct from p_invoice_id or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' or v_existing.amount<>p_amount then
      return jsonb_build_object('reused',true,'conflict',true,'attempt',to_jsonb(v_existing));
    end if;
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,'reused',true);
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where invoice_id=p_invoice_id and environment=p_environment
    and provider='paystack' and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,
      'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where invoice_id=p_invoice_id and environment=p_environment
    and provider='paystack' and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc
  limit 1 for update;

  if found then
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    if v_existing.amount<>p_amount then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,
        'reused',true,'conflict',true,'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_attempt(
    p_invoice_id,p_amount,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) to service_role;

-- Environment-aware consultation top-up wrapper. It reuses an active
-- top-up attempt across request keys and serializes all attempts for a consultation.
create or replace function public.reevizit_admin_create_paystack_consultation_topup(
  p_consultation_id uuid,p_idempotency_key text,p_actor_user_id uuid,p_environment text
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
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+
    raise exception 'A consultation, administrator, environment and valid idempotency key are required'
      using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('consultation-topup:'||p_environment||':'||p_consultation_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_consultation from public.reevizit_consultations
  where id=p_consultation_id and environment=p_environment for update;
  if not found then
    raise exception 'Consultation not found in the selected payment environment' using errcode='P0002';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.consultation_id is distinct from p_consultation_id
      or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' then
      raise exception 'Idempotency key is already assigned to another payment attempt' using errcode='23505';
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  select coalesce(sum(amount_received),0) into v_received
  from public.reevizit_payments
  where consultation_id=p_consultation_id and provider='paystack'
    and currency='NGN' and environment=p_environment
    and status in ('confirmed','exception_review');
  if v_consultation.commitment_fee_ngn is null or v_consultation.commitment_fee_ngn<=0 then
    raise exception 'Consultation has no authoritative NGN commitment balance' using errcode='23514';
  end if;
  v_remaining:=v_consultation.commitment_fee_ngn-v_received;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc limit 1 for update;
  if found then
    if v_existing.amount<>v_remaining then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
        'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,
        'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_consultation_topup(
    p_consultation_id,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) to service_role;

notify pgrst,'reload schema';
commit;
 then
    raise exception 'Invalid payment amount, environment or idempotency key' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('invoice-paystack-attempt:'||p_environment||':'||p_invoice_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_invoice from public.reevizit_invoices
  where id=p_invoice_id and environment=p_environment for update;
  if not found or v_invoice.status not in ('issued','partially_paid','overdue') then
    raise exception 'Invoice is not payable in the selected environment' using errcode='23514';
  end if;
  if v_invoice.currency<>'NGN' then
    raise exception 'Paystack checkout is only enabled for NGN invoices' using errcode='22023';
  end if;
  v_due:=v_invoice.total-v_invoice.amount_paid;
  if p_amount>v_due then
    raise exception 'Payment amount exceeds invoice balance' using errcode='22023';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.invoice_id is distinct from p_invoice_id or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' or v_existing.amount<>p_amount then
      return jsonb_build_object('reused',true,'conflict',true,'attempt',to_jsonb(v_existing));
    end if;
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,'reused',true);
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where invoice_id=p_invoice_id and environment=p_environment
    and provider='paystack' and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,
      'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where invoice_id=p_invoice_id and environment=p_environment
    and provider='paystack' and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc
  limit 1 for update;

  if found then
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    if v_existing.amount<>p_amount then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,
        'reused',true,'conflict',true,'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_attempt(
    p_invoice_id,p_amount,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) to service_role;

-- Environment-aware consultation top-up wrapper. It reuses an active
-- top-up attempt across request keys and serializes all attempts for a consultation.
create or replace function public.reevizit_admin_create_paystack_consultation_topup(
  p_consultation_id uuid,p_idempotency_key text,p_actor_user_id uuid,p_environment text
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
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+
 then
    raise exception 'A consultation, administrator, environment and valid idempotency key are required'
      using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('consultation-topup:'||p_environment||':'||p_consultation_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_consultation from public.reevizit_consultations
  where id=p_consultation_id and environment=p_environment for update;
  if not found then
    raise exception 'Consultation not found in the selected payment environment' using errcode='P0002';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.consultation_id is distinct from p_consultation_id
      or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' then
      raise exception 'Idempotency key is already assigned to another payment attempt' using errcode='23505';
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  select coalesce(sum(amount_received),0) into v_received
  from public.reevizit_payments
  where consultation_id=p_consultation_id and provider='paystack'
    and currency='NGN' and environment=p_environment
    and status in ('confirmed','exception_review');
  v_remaining:=v_consultation.commitment_fee_ngn-v_received;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc limit 1 for update;
  if found then
    if v_existing.amount<>v_remaining then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
        'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,
        'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_consultation_topup(
    p_consultation_id,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) to service_role;

notify pgrst,'reload schema';
commit;
 then
    raise exception 'A consultation, administrator, environment and valid idempotency key are required'
      using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('consultation-topup:'||p_environment||':'||p_consultation_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_consultation from public.reevizit_consultations
  where id=p_consultation_id and environment=p_environment for update;
  if not found then
    raise exception 'Consultation not found in the selected payment environment' using errcode='P0002';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.consultation_id is distinct from p_consultation_id
      or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' then
      raise exception 'Idempotency key is already assigned to another payment attempt' using errcode='23505';
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  select coalesce(sum(amount_received),0) into v_received
  from public.reevizit_payments
  where consultation_id=p_consultation_id and provider='paystack'
    and currency='NGN' and environment=p_environment
    and status in ('confirmed','exception_review');
  v_remaining:=v_consultation.commitment_fee_ngn-v_received;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc limit 1 for update;
  if found then
    if v_existing.amount<>v_remaining then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
        'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,
        'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_consultation_topup(
    p_consultation_id,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) to service_role;

notify pgrst,'reload schema';
commit;
 then
    raise exception 'Invalid payment amount, environment or idempotency key' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('invoice-paystack-attempt:'||p_environment||':'||p_invoice_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_invoice from public.reevizit_invoices
  where id=p_invoice_id and environment=p_environment for update;
  if not found or v_invoice.status not in ('issued','partially_paid','overdue') then
    raise exception 'Invoice is not payable in the selected environment' using errcode='23514';
  end if;
  if v_invoice.currency<>'NGN' then
    raise exception 'Paystack checkout is only enabled for NGN invoices' using errcode='22023';
  end if;
  v_due:=v_invoice.total-v_invoice.amount_paid;
  if p_amount>v_due then
    raise exception 'Payment amount exceeds invoice balance' using errcode='22023';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.invoice_id is distinct from p_invoice_id or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' or v_existing.amount<>p_amount then
      return jsonb_build_object('reused',true,'conflict',true,'attempt',to_jsonb(v_existing));
    end if;
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,'reused',true);
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where invoice_id=p_invoice_id and environment=p_environment
    and provider='paystack' and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,
      'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where invoice_id=p_invoice_id and environment=p_environment
    and provider='paystack' and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc
  limit 1 for update;

  if found then
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    if v_existing.amount<>p_amount then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,
        'reused',true,'conflict',true,'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_attempt(
    p_invoice_id,p_amount,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) to service_role;

-- Environment-aware consultation top-up wrapper. It reuses an active
-- top-up attempt across request keys and serializes all attempts for a consultation.
create or replace function public.reevizit_admin_create_paystack_consultation_topup(
  p_consultation_id uuid,p_idempotency_key text,p_actor_user_id uuid,p_environment text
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
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+
 then
    raise exception 'A consultation, administrator, environment and valid idempotency key are required'
      using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('consultation-topup:'||p_environment||':'||p_consultation_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_consultation from public.reevizit_consultations
  where id=p_consultation_id and environment=p_environment for update;
  if not found then
    raise exception 'Consultation not found in the selected payment environment' using errcode='P0002';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.consultation_id is distinct from p_consultation_id
      or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' then
      raise exception 'Idempotency key is already assigned to another payment attempt' using errcode='23505';
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  select coalesce(sum(amount_received),0) into v_received
  from public.reevizit_payments
  where consultation_id=p_consultation_id and provider='paystack'
    and currency='NGN' and environment=p_environment
    and status in ('confirmed','exception_review');
  v_remaining:=v_consultation.commitment_fee_ngn-v_received;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc limit 1 for update;
  if found then
    if v_existing.amount<>v_remaining then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
        'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,
        'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_consultation_topup(
    p_consultation_id,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) to service_role;

notify pgrst,'reload schema';
commit;
 then
    raise exception 'Invalid payment amount, environment or idempotency key' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('invoice-paystack-attempt:'||p_environment||':'||p_invoice_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_invoice from public.reevizit_invoices
  where id=p_invoice_id and environment=p_environment for update;
  if not found or v_invoice.status not in ('issued','partially_paid','overdue') then
    raise exception 'Invoice is not payable in the selected environment' using errcode='23514';
  end if;
  if v_invoice.currency<>'NGN' then
    raise exception 'Paystack checkout is only enabled for NGN invoices' using errcode='22023';
  end if;
  v_due:=v_invoice.total-v_invoice.amount_paid;
  if p_amount>v_due then
    raise exception 'Payment amount exceeds invoice balance' using errcode='22023';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.invoice_id is distinct from p_invoice_id or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' or v_existing.amount<>p_amount then
      return jsonb_build_object('reused',true,'conflict',true,'attempt',to_jsonb(v_existing));
    end if;
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,'reused',true);
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where invoice_id=p_invoice_id and environment=p_environment
    and provider='paystack' and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,
      'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where invoice_id=p_invoice_id and environment=p_environment
    and provider='paystack' and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc
  limit 1 for update;

  if found then
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    if v_existing.amount<>p_amount then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,
        'reused',true,'conflict',true,'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_attempt(
    p_invoice_id,p_amount,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) to service_role;

-- Environment-aware consultation top-up wrapper. It reuses an active
-- top-up attempt across request keys and serializes all attempts for a consultation.
create or replace function public.reevizit_admin_create_paystack_consultation_topup(
  p_consultation_id uuid,p_idempotency_key text,p_actor_user_id uuid,p_environment text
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
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+
    raise exception 'A consultation, administrator, environment and valid idempotency key are required'
      using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('consultation-topup:'||p_environment||':'||p_consultation_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_consultation from public.reevizit_consultations
  where id=p_consultation_id and environment=p_environment for update;
  if not found then
    raise exception 'Consultation not found in the selected payment environment' using errcode='P0002';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.consultation_id is distinct from p_consultation_id
      or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' then
      raise exception 'Idempotency key is already assigned to another payment attempt' using errcode='23505';
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  select coalesce(sum(amount_received),0) into v_received
  from public.reevizit_payments
  where consultation_id=p_consultation_id and provider='paystack'
    and currency='NGN' and environment=p_environment
    and status in ('confirmed','exception_review');
  if v_consultation.commitment_fee_ngn is null or v_consultation.commitment_fee_ngn<=0 then
    raise exception 'Consultation has no authoritative NGN commitment balance' using errcode='23514';
  end if;
  v_remaining:=v_consultation.commitment_fee_ngn-v_received;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc limit 1 for update;
  if found then
    if v_existing.amount<>v_remaining then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
        'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,
        'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_consultation_topup(
    p_consultation_id,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) to service_role;

notify pgrst,'reload schema';
commit;
 then
    raise exception 'Invalid payment amount, environment or idempotency key' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('invoice-paystack-attempt:'||p_environment||':'||p_invoice_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_invoice from public.reevizit_invoices
  where id=p_invoice_id and environment=p_environment for update;
  if not found or v_invoice.status not in ('issued','partially_paid','overdue') then
    raise exception 'Invoice is not payable in the selected environment' using errcode='23514';
  end if;
  if v_invoice.currency<>'NGN' then
    raise exception 'Paystack checkout is only enabled for NGN invoices' using errcode='22023';
  end if;
  v_due:=v_invoice.total-v_invoice.amount_paid;
  if p_amount>v_due then
    raise exception 'Payment amount exceeds invoice balance' using errcode='22023';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.invoice_id is distinct from p_invoice_id or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' or v_existing.amount<>p_amount then
      return jsonb_build_object('reused',true,'conflict',true,'attempt',to_jsonb(v_existing));
    end if;
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,'reused',true);
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where invoice_id=p_invoice_id and environment=p_environment
    and provider='paystack' and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,
      'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where invoice_id=p_invoice_id and environment=p_environment
    and provider='paystack' and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc
  limit 1 for update;

  if found then
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    if v_existing.amount<>p_amount then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,
        'reused',true,'conflict',true,'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_attempt(
    p_invoice_id,p_amount,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) to service_role;

-- Environment-aware consultation top-up wrapper. It reuses an active
-- top-up attempt across request keys and serializes all attempts for a consultation.
create or replace function public.reevizit_admin_create_paystack_consultation_topup(
  p_consultation_id uuid,p_idempotency_key text,p_actor_user_id uuid,p_environment text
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
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+
 then
    raise exception 'A consultation, administrator, environment and valid idempotency key are required'
      using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('consultation-topup:'||p_environment||':'||p_consultation_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_consultation from public.reevizit_consultations
  where id=p_consultation_id and environment=p_environment for update;
  if not found then
    raise exception 'Consultation not found in the selected payment environment' using errcode='P0002';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.consultation_id is distinct from p_consultation_id
      or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' then
      raise exception 'Idempotency key is already assigned to another payment attempt' using errcode='23505';
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  select coalesce(sum(amount_received),0) into v_received
  from public.reevizit_payments
  where consultation_id=p_consultation_id and provider='paystack'
    and currency='NGN' and environment=p_environment
    and status in ('confirmed','exception_review');
  v_remaining:=v_consultation.commitment_fee_ngn-v_received;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc limit 1 for update;
  if found then
    if v_existing.amount<>v_remaining then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
        'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,
        'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_consultation_topup(
    p_consultation_id,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) to service_role;

notify pgrst,'reload schema';
commit;
 then
    raise exception 'A consultation, administrator, environment and valid idempotency key are required'
      using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('consultation-topup:'||p_environment||':'||p_consultation_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_consultation from public.reevizit_consultations
  where id=p_consultation_id and environment=p_environment for update;
  if not found then
    raise exception 'Consultation not found in the selected payment environment' using errcode='P0002';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.consultation_id is distinct from p_consultation_id
      or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' then
      raise exception 'Idempotency key is already assigned to another payment attempt' using errcode='23505';
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  select coalesce(sum(amount_received),0) into v_received
  from public.reevizit_payments
  where consultation_id=p_consultation_id and provider='paystack'
    and currency='NGN' and environment=p_environment
    and status in ('confirmed','exception_review');
  v_remaining:=v_consultation.commitment_fee_ngn-v_received;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc limit 1 for update;
  if found then
    if v_existing.amount<>v_remaining then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
        'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,
        'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_consultation_topup(
    p_consultation_id,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) to service_role;

notify pgrst,'reload schema';
commit;
 then
    raise exception 'Invalid payment amount, environment or idempotency key' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('invoice-paystack-attempt:'||p_environment||':'||p_invoice_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_invoice from public.reevizit_invoices
  where id=p_invoice_id and environment=p_environment for update;
  if not found or v_invoice.status not in ('issued','partially_paid','overdue') then
    raise exception 'Invoice is not payable in the selected environment' using errcode='23514';
  end if;
  if v_invoice.currency<>'NGN' then
    raise exception 'Paystack checkout is only enabled for NGN invoices' using errcode='22023';
  end if;
  v_due:=v_invoice.total-v_invoice.amount_paid;
  if p_amount>v_due then
    raise exception 'Payment amount exceeds invoice balance' using errcode='22023';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.invoice_id is distinct from p_invoice_id or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' or v_existing.amount<>p_amount then
      return jsonb_build_object('reused',true,'conflict',true,'attempt',to_jsonb(v_existing));
    end if;
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,'reused',true);
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where invoice_id=p_invoice_id and environment=p_environment
    and provider='paystack' and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,
      'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where invoice_id=p_invoice_id and environment=p_environment
    and provider='paystack' and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc
  limit 1 for update;

  if found then
    select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
    if v_existing.amount<>p_amount then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,
        'reused',true,'conflict',true,'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_attempt(
    p_invoice_id,p_amount,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) to service_role;

-- Environment-aware consultation top-up wrapper. It reuses an active
-- top-up attempt across request keys and serializes all attempts for a consultation.
create or replace function public.reevizit_admin_create_paystack_consultation_topup(
  p_consultation_id uuid,p_idempotency_key text,p_actor_user_id uuid,p_environment text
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
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+
 then
    raise exception 'A consultation, administrator, environment and valid idempotency key are required'
      using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('consultation-topup:'||p_environment||':'||p_consultation_id::text,0)
  );
  perform set_config('reevizit.paystack_environment',p_environment,true);

  select * into v_consultation from public.reevizit_consultations
  where id=p_consultation_id and environment=p_environment for update;
  if not found then
    raise exception 'Consultation not found in the selected payment environment' using errcode='P0002';
  end if;

  select * into v_existing from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.consultation_id is distinct from p_consultation_id
      or v_existing.environment is distinct from p_environment
      or v_existing.provider<>'paystack' then
      raise exception 'Idempotency key is already assigned to another payment attempt' using errcode='23505';
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  select coalesce(sum(amount_received),0) into v_received
  from public.reevizit_payments
  where consultation_id=p_consultation_id and provider='paystack'
    and currency='NGN' and environment=p_environment
    and status in ('confirmed','exception_review');
  v_remaining:=v_consultation.commitment_fee_ngn-v_received;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status='review_required'
  order by created_at desc limit 1 for update;
  if found then
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,'reason','review_required');
  end if;

  select * into v_existing
  from public.reevizit_payment_attempts
  where consultation_id=p_consultation_id and provider='paystack'
    and environment=p_environment and status in ('created','pending')
    and (expires_at is null or expires_at>now())
  order by created_at desc limit 1 for update;
  if found then
    if v_existing.amount<>v_remaining then
      return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
        'consultation_reference',v_consultation.reference,'reused',true,'conflict',true,
        'reason','active_attempt_amount_mismatch');
    end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  v_result:=public.reevizit_admin_create_paystack_consultation_topup(
    p_consultation_id,p_idempotency_key,p_actor_user_id
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) to service_role;

notify pgrst,'reload schema';
commit;
