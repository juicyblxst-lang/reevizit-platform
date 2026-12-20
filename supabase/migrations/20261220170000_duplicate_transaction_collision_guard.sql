-- Prevent a Paystack transaction ID already allocated to one payment from
-- being inserted a second time against a different provider reference.
-- Preserve the established environment-aware RPC signature and delegate all
-- non-collision processing to the existing core event processor.

begin;

create or replace function public.reevizit_process_paystack_event(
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
  if p_environment not in ('test','live')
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

  -- Exact repeats remain idempotent in the core processor.
  if v_existing_payment.provider_reference=p_reference
    and v_existing_payment.amount_received=p_amount
    and v_existing_payment.currency=p_currency then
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

  if not found then
    return public.reevizit_process_paystack_event(
      v_event_id,p_event_type,p_payload_hash,p_reference,p_transaction_id,
      p_amount,p_currency,p_received_at,p_success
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

revoke all on function public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamp with time zone,boolean,text) from public,anon,authenticated;
grant execute on function public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamp with time zone,boolean,text) to service_role;

notify pgrst,'reload schema';
commit;
