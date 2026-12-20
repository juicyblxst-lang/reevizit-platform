-- Workstream 5: distinguish exact webhook retries from event-ID collisions.
-- A reused provider event ID with changed payload is not an ordinary duplicate.
begin;

do $event_collision_guard$
declare
  v_definition text;
  v_old_declaration text := $old_decl$
declare
  v_existing_payment public.reevizit_payments;
  v_attempt public.reevizit_payment_attempts;
$old_decl$;
  v_new_declaration text := $new_decl$
declare
  v_existing_event public.reevizit_payment_events;
  v_existing_payment public.reevizit_payments;
  v_attempt public.reevizit_payment_attempts;
  v_collision_note text;
$new_decl$;
  v_old_event_block text := $old_event$
  if p_success is not true then
    return public.reevizit_process_paystack_event(
      v_event_id,p_event_type,p_payload_hash,p_reference,p_transaction_id,
      p_amount,p_currency,p_received_at,p_success
    );
  end if;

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
$old_event$;
  v_new_event_block text := $new_event$
  -- Serialize event identity before checking either exact retries or collisions.
  perform pg_advisory_xact_lock(hashtextextended('paystack-event:'||v_event_id,0));
  select * into v_existing_event
  from public.reevizit_payment_events e
  where e.provider='paystack' and e.environment=p_environment
    and e.provider_event_id=v_event_id
  for update;

  if found then
    if v_existing_event.payload_hash is not distinct from p_payload_hash
      and v_existing_event.event_type is not distinct from p_event_type then
      return jsonb_build_object('status','duplicate_event','event_id',v_event_id);
    end if;

    select * into v_attempt
    from public.reevizit_payment_attempts a
    where a.provider='paystack' and a.environment=p_environment
      and a.provider_reference=p_reference
    for update;

    select * into v_existing_payment
    from public.reevizit_payments p
    where p.provider='paystack' and p.environment=p_environment
      and (p.provider_transaction_id=p_transaction_id or p.provider_reference=p_reference)
    order by case when p.provider_transaction_id=p_transaction_id then 0 else 1 end
    limit 1;

    v_collision_note:='Paystack event ID '||v_event_id||
      ' was replayed with a different payload hash or event type. Manual review is required.';

    if not exists(
      select 1 from public.reevizit_payment_exceptions pe
      where pe.note=v_collision_note and pe.status='open'
    ) then
      insert into public.reevizit_payment_exceptions(
        invoice_id,payment_id,attempt_id,exception_type,status,amount_difference,currency,note,environment
      ) values(
        coalesce(v_attempt.invoice_id,v_existing_payment.invoice_id),
        v_existing_payment.id,v_attempt.id,'duplicate','open',
        case when v_existing_payment.id is not null
          then abs(p_amount-v_existing_payment.amount_received) else null end,
        p_currency,v_collision_note,p_environment
      );
    end if;

    if v_attempt.id is not null
      and v_attempt.status not in ('succeeded','underpaid','overpaid','expired') then
      update public.reevizit_payment_attempts
      set status='review_required',updated_at=now()
      where id=v_attempt.id;
      if v_attempt.consultation_id is not null then
        update public.reevizit_consultations
        set payment_status='review_required',updated_at=now()
        where id=v_attempt.consultation_id and payment_status in ('pending','failed');
      end if;
      update public.reevizit_payment_links
      set status='expired',failure_reason='Paystack event ID collision held for manual review'
      where attempt_id=v_attempt.id and status='active';
    end if;

    return jsonb_build_object(
      'status','event_id_collision_held','event_id',v_event_id,
      'attempt_id',v_attempt.id,'existing_payment_id',v_existing_payment.id,
      'payment_created',false
    );
  end if;

  if p_success is not true then
    return public.reevizit_process_paystack_event(
      v_event_id,p_event_type,p_payload_hash,p_reference,p_transaction_id,
      p_amount,p_currency,p_received_at,p_success
    );
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('paystack:transaction:'||p_environment||':'||p_transaction_id,0)
  );
$new_event$;
begin
  v_definition:=pg_get_functiondef(
    'public.reevizit_process_paystack_event_guarded(text,text,text,text,text,numeric,text,timestamp with time zone,boolean,text)'::regprocedure
  );
  if position(v_old_declaration in v_definition)=0 then
    raise exception 'Paystack guarded event declaration changed; collision hardening aborted';
  end if;
  if position(v_old_event_block in v_definition)=0 then
    raise exception 'Paystack guarded event identity block changed; collision hardening aborted';
  end if;
  v_definition:=replace(v_definition,v_old_declaration,v_new_declaration);
  v_definition:=replace(v_definition,v_old_event_block,v_new_event_block);
  if position('event_id_collision_held' in v_definition)=0
    or position('v_existing_event.payload_hash' in v_definition)=0 then
    raise exception 'Paystack event collision hardening did not install';
  end if;
  execute v_definition;
end
$event_collision_guard$;

notify pgrst,'reload schema';
commit;
