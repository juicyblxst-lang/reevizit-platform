-- Admin-managed Paystack top-up for a reviewed consultation underpayment.
-- When the top-up completes the agreed commitment, previously held funds are
-- reclassified from unapplied client funds into the commitment liability and receipted.

create or replace function public.reevizit_admin_create_paystack_consultation_topup(
  p_consultation_id uuid,
  p_idempotency_key text,
  p_actor_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_consultation public.reevizit_consultations;
  v_existing public.reevizit_payment_attempts;
  v_attempt public.reevizit_payment_attempts;
  v_received numeric(20,2);
  v_remaining numeric(20,2);
  v_reference text;
begin
  if p_consultation_id is null or p_actor_user_id is null
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$' then
    raise exception 'A consultation, administrator and valid idempotency key are required'
      using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('consultation-topup:'||p_idempotency_key,0));

  select * into v_existing
  from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key
  for update;

  if found then
    if v_existing.consultation_id is distinct from p_consultation_id
      or v_existing.provider<>'paystack' then
      raise exception 'Idempotency key is already assigned to another payment attempt'
        using errcode='23505';
    end if;
    select * into v_consultation from public.reevizit_consultations where id=p_consultation_id;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  select * into v_consultation
  from public.reevizit_consultations
  where id=p_consultation_id
  for update;

  if not found or v_consultation.payment_status not in ('review_required','failed','pending')
    or v_consultation.credit_status not in ('pending') then
    raise exception 'Consultation is not eligible for a payment top-up'
      using errcode='23514';
  end if;

  if not exists(
    select 1 from public.reevizit_payment_exceptions e
    join public.reevizit_payments p on p.id=e.payment_id
    where p.consultation_id=v_consultation.id
      and e.exception_type='underpayment' and e.status in ('open','reviewing')
  ) then
    raise exception 'An open underpayment exception is required before creating a top-up'
      using errcode='23514';
  end if;

  select coalesce(sum(amount_received),0) into v_received
  from public.reevizit_payments
  where consultation_id=v_consultation.id and provider='paystack' and currency='NGN'
    and status in ('confirmed','exception_review');

  v_remaining:=v_consultation.commitment_fee_ngn-v_received;
  if v_remaining<=0.01 then
    raise exception 'There is no remaining commitment balance to collect'
      using errcode='23514';
  end if;

  if exists(
    select 1 from public.reevizit_payment_attempts
    where consultation_id=v_consultation.id and provider='paystack'
      and status in ('created','pending') and expires_at>now()
  ) then
    raise exception 'An active Paystack top-up attempt already exists for this consultation'
      using errcode='23505';
  end if;

  v_reference:='RVZTOPUP-'||replace(gen_random_uuid()::text,'-','');

  insert into public.reevizit_payment_attempts(
    invoice_id,consultation_id,provider,provider_reference,idempotency_key,
    currency,amount,status,expires_at,created_by
  ) values (
    null,v_consultation.id,'paystack',v_reference,p_idempotency_key,
    'NGN',v_remaining,'created',now()+interval '24 hours',p_actor_user_id
  ) returning * into v_attempt;

  update public.reevizit_consultations
  set payment_status='pending',updated_at=now()
  where id=v_consultation.id
  returning * into v_consultation;

  insert into public.reevizit_financial_activity(
    entity_type,entity_id,event_type,metadata,actor_user_id
  ) values (
    'consultation',v_consultation.id,'commitment_topup_created',
    jsonb_build_object('attempt_id',v_attempt.id,'reference',v_attempt.provider_reference,
      'remaining_amount',v_remaining,'currency','NGN','idempotency_key',p_idempotency_key),
    p_actor_user_id
  );

  insert into public.reevizit_audit_log(
    action,entity_type,entity_id,metadata,actor_user_id
  ) values (
    'consultation_commitment_topup_created','consultation',v_consultation.id::text,
    jsonb_build_object('attempt_id',v_attempt.id,'reference',v_attempt.provider_reference,
      'remaining_amount',v_remaining,'currency','NGN'),
    p_actor_user_id
  );

  return jsonb_build_object('attempt',to_jsonb(v_attempt),'email',v_consultation.client_email,
    'consultation_reference',v_consultation.reference,'reused',false);
end
$$;

revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid)
  to service_role;

create or replace function public.reevizit_account_for_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_currency text := new.currency;
  v_cash_account text;
  v_offset_account text;
  v_unapplied_account text;
  v_description text;
  v_unapplied numeric(20,2);
  v_lines jsonb;
  v_consultation public.reevizit_consultations;
  v_prior record;
  v_remaining numeric(20,2);
  v_allocate numeric(20,2);
  v_journal jsonb;
  v_receipt public.reevizit_receipts;
  v_receipt_number text;
  v_fingerprint text;
  v_status text;
  v_actor_user_id uuid;
begin
  if new.status not in ('confirmed','exception_review') or new.amount_received<=0 then
    return new;
  end if;

  if new.amount_applied<0 or new.amount_applied>new.amount_received then
    raise exception 'Applied payment amount must be between zero and the amount received'
      using errcode='23514';
  end if;

  if num_nonnulls(new.invoice_id,new.consultation_id)<>1 then
    raise exception 'Payment must belong to exactly one invoice or consultation'
      using errcode='23514';
  end if;

  if new.provider='paystack' then
    v_cash_account:=case when v_currency='NGN' then '1020' else '6020' end;
  elsif new.provider in ('manual_cash','cash') then
    v_cash_account:=case when v_currency='NGN' then '1000' else '6000' end;
  else
    v_cash_account:=case when v_currency='NGN' then '1010' else '6010' end;
  end if;

  v_unapplied_account:=case when v_currency='NGN' then '2010' else '7010' end;
  v_unapplied:=new.amount_received-new.amount_applied;

  v_lines:=jsonb_build_array(
    jsonb_build_object('account_code',v_cash_account,'debit',new.amount_received,'credit',0,
      'memo','Full verified funds received')
  );

  if new.amount_applied>0 then
    if new.consultation_id is not null then
      v_offset_account:=case when v_currency='NGN' then '2000' else '7000' end;
      v_description:='Client consultation commitment received: '||new.provider_reference;
    else
      v_offset_account:=case when v_currency='NGN' then '1030' else '6030' end;
      v_description:='Invoice payment received: '||new.provider_reference;
    end if;
    v_lines:=v_lines||jsonb_build_array(jsonb_build_object(
      'account_code',v_offset_account,'debit',0,'credit',new.amount_applied,
      'memo',case when new.consultation_id is not null
        then 'Commitment liability recognized'
        else 'Invoice receivable settled' end
    ));
  else
    v_description:='Verified funds held pending allocation: '||new.provider_reference;
  end if;

  if v_unapplied>0 then
    v_lines:=v_lines||jsonb_build_array(jsonb_build_object(
      'account_code',v_unapplied_account,'debit',0,'credit',v_unapplied,
      'memo','Unapplied client funds held as a liability'
    ));
  end if;

  perform public.reevizit_post_journal(
    'payment',new.id,'payment_applied',v_description,v_currency,v_lines,
    coalesce(new.confirmed_at,new.received_at,now()),null,
    jsonb_build_object('payment_id',new.id,'provider',new.provider,
      'provider_reference',new.provider_reference,'invoice_id',new.invoice_id,
      'consultation_id',new.consultation_id,'amount_received',new.amount_received,
      'amount_applied',new.amount_applied,'amount_unapplied',v_unapplied)
  );

  -- When an admin-created top-up completes a reviewed consultation underpayment,
  -- allocate the earlier held receipt(s) into the commitment liability.
  if new.consultation_id is not null and new.provider='paystack' and new.currency='NGN'
    and new.status='confirmed' and new.amount_applied>0 then
    if new.attempt_id is not null then
      select created_by into v_actor_user_id
      from public.reevizit_payment_attempts where id=new.attempt_id;
    end if;
    select * into v_consultation
    from public.reevizit_consultations
    where id=new.consultation_id;

    if found and v_consultation.payment_status='paid' and v_consultation.credit_status='available' then
      v_remaining:=greatest(v_consultation.commitment_fee_ngn-new.amount_applied,0);

      for v_prior in
        select p.id as payment_id,p.amount_received,p.received_at,e.id as exception_id
        from public.reevizit_payments p
        join public.reevizit_payment_exceptions e on e.payment_id=p.id
        where p.consultation_id=new.consultation_id and p.id<>new.id
          and p.status='exception_review' and p.amount_applied=0
          and e.exception_type='underpayment' and e.status in ('open','reviewing')
        order by p.received_at,p.created_at
        for update of p,e
      loop
        exit when v_remaining<=0.01;
        v_allocate:=least(v_prior.amount_received,v_remaining);
        if v_allocate<=0 then continue; end if;

        v_journal:=public.reevizit_post_journal(
          'consultation_commitment_allocation',v_prior.exception_id,'commitment_funds_allocated',
          'Allocate held underpayment after top-up: '||v_consultation.reference,
          'NGN',
          jsonb_build_array(
            jsonb_build_object('account_code','2010','debit',v_allocate,'credit',0,
              'memo','Release unapplied client funds after commitment top-up'),
            jsonb_build_object('account_code','2000','debit',0,'credit',v_allocate,
              'memo','Recognize completed non-refundable consultation commitment')
          ),
          coalesce(v_prior.received_at,now()),null,
          jsonb_build_object('consultation_id',v_consultation.id,'prior_payment_id',v_prior.payment_id,
            'topup_payment_id',new.id,'amount_allocated',v_allocate)
        );

        v_receipt_number:='RCT-'||to_char(coalesce(v_prior.received_at,now()),'YYYY')||'-'||
          lpad(nextval('public.reevizit_receipt_ref_seq')::text,6,'0');

        insert into public.reevizit_receipts(
          receipt_number,payment_id,invoice_id,consultation_id,currency,amount,issued_by
        ) values(
          v_receipt_number,v_prior.payment_id,null,v_consultation.id,'NGN',v_allocate,v_actor_user_id
        ) returning * into v_receipt;

        v_fingerprint:=encode(extensions.digest(convert_to(jsonb_build_object(
          'exception_id',v_prior.exception_id,'topup_payment_id',new.id,'amount',v_allocate
        )::text,'UTF8'),'sha256'),'hex');

        insert into public.reevizit_consultation_commitment_allocations(
          payment_id,exception_id,consultation_id,currency,amount,idempotency_key,
          request_fingerprint,journal_entry_id,receipt_id,note,created_by
        ) values(
          v_prior.payment_id,v_prior.exception_id,v_consultation.id,'NGN',v_allocate,
          'topup-'||v_prior.exception_id::text,v_fingerprint,
          (v_journal->'entry'->>'id')::uuid,v_receipt.id,
          'Automatically allocated after verified top-up completed the agreed commitment',v_actor_user_id
        );

        v_status:=case when v_allocate>=v_prior.amount_received then 'resolved' else 'reviewing' end;
        update public.reevizit_payment_exceptions
        set status=v_status,
          note=left(coalesce(note,'')||E'\n'||'Held funds allocated after verified commitment top-up. Amount: '||
            v_allocate::text||' NGN.',4000),
          resolved_by=case when v_status='resolved' then v_actor_user_id else null end,
          resolved_at=case when v_status='resolved' then now() else null end
        where id=v_prior.exception_id;

        insert into public.reevizit_financial_activity(
          entity_type,entity_id,event_type,metadata,actor_user_id
        ) values(
          'consultation',v_consultation.id,'commitment_topup_held_funds_allocated',
          jsonb_build_object('prior_payment_id',v_prior.payment_id,'topup_payment_id',new.id,
            'exception_id',v_prior.exception_id,'amount',v_allocate,'journal',v_journal,
            'receipt_id',v_receipt.id),
          v_actor_user_id
        );

        insert into public.reevizit_audit_log(
          action,entity_type,entity_id,metadata,actor_user_id
        ) values(
          'consultation_topup_held_funds_allocated','consultation',v_consultation.id::text,
          jsonb_build_object('prior_payment_id',v_prior.payment_id,'topup_payment_id',new.id,
            'exception_id',v_prior.exception_id,'amount',v_allocate,'journal',v_journal,
            'receipt_id',v_receipt.id),
          v_actor_user_id
        );

        v_remaining:=v_remaining-v_allocate;
      end loop;

      if v_remaining>0.01 then
        raise exception 'Verified top-up did not reconcile the full consultation commitment balance'
          using errcode='23514';
      end if;
    end if;
  end if;

  return new;
end
$$;

drop trigger if exists reevizit_payments_accounting_post on public.reevizit_payments;
create trigger reevizit_payments_accounting_post
after insert on public.reevizit_payments
for each row execute function public.reevizit_account_for_payment();
