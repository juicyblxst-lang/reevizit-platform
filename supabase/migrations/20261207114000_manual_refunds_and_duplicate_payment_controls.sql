-- Offline refund capture and stronger provider duplicate/late-payment handling.
-- Forward-only: no existing payments, refunds, invoices or project lifecycle records are rewritten.

alter table public.reevizit_refunds
  drop constraint if exists reevizit_refunds_provider_check;
alter table public.reevizit_refunds
  add constraint reevizit_refunds_provider_check
  check (provider in ('paystack','crypto_manual','manual_bank_transfer','manual_cash','manual_pos','manual_other','manual_crypto'));

alter table public.reevizit_refunds
  add column if not exists request_fingerprint text,
  add column if not exists payment_method text,
  add column if not exists external_reference text;

create unique index if not exists reevizit_refunds_idempotency_key_uidx
  on public.reevizit_refunds(idempotency_key)
  where idempotency_key is not null;

-- Payment financial fields remain immutable, but refund workflows must be able to
-- advance the payment status after a successfully recorded refund.
create or replace function public.reevizit_guard_payment_status_transition()
returns trigger
language plpgsql
set search_path = ''
as $
begin
  if tg_op='UPDATE'
    and (to_jsonb(new)-'status'-'updated_at')=(to_jsonb(old)-'status'-'updated_at')
    and old.status in ('confirmed','refunded_partially')
    and new.status in ('refunded_partially','refunded_fully') then
    return new;
  end if;

  raise exception 'Payment financial records are immutable except for valid refund status transitions'
    using errcode='55000';
end
$;

drop trigger if exists reevizit_payments_immutable on public.reevizit_payments;
create trigger reevizit_payments_immutable
before update or delete on public.reevizit_payments
for each row execute function public.reevizit_guard_payment_status_transition();


create or replace function public.reevizit_account_for_refund()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.reevizit_payments;
  v_cash_code text;
  v_receivable_code text;
begin
  if new.status<>'succeeded' then return new; end if;
  if tg_op='UPDATE' then
    if old.status='succeeded' then return new; end if;
  end if;

  select * into v_payment
  from public.reevizit_payments
  where id=new.payment_id;

  if not found or v_payment.consultation_id is not null then
    raise exception 'Consultation commitment payments are strictly non-refundable'
      using errcode='23514';
  end if;

  v_cash_code:=case
    when new.provider='manual_cash' then public.reevizit_account_code_for_currency('1000',new.currency)
    when new.provider='paystack' then public.reevizit_account_code_for_currency('1020',new.currency)
    else public.reevizit_account_code_for_currency('1010',new.currency)
  end;
  v_receivable_code:=public.reevizit_account_code_for_currency('1030',new.currency);

  perform public.reevizit_post_journal(
    'refund',new.id,'refund_succeeded',
    'Refund paid to client for payment '||v_payment.provider_reference,
    new.currency,
    jsonb_build_array(
      jsonb_build_object('account_code',v_receivable_code,'debit',new.amount,'credit',0,
        'memo','Restore invoice receivable for refunded payment'),
      jsonb_build_object('account_code',v_cash_code,'debit',0,'credit',new.amount,
        'memo','Refund paid from bank, cash or provider clearing')
    ),
    coalesce(new.resolved_at,new.created_at,now()),
    new.resolved_by,
    jsonb_build_object('payment_id',new.payment_id,'invoice_id',new.invoice_id,
      'refund_id',new.id,'provider',new.provider,'amount',new.amount,
      'currency',new.currency,'reason',new.reason,'payment_method',new.payment_method)
  );
  return new;
end
$$;

drop trigger if exists reevizit_refunds_accounting_post on public.reevizit_refunds;
create trigger reevizit_refunds_accounting_post
after insert or update of status on public.reevizit_refunds
for each row execute function public.reevizit_account_for_refund();

create or replace function public.reevizit_admin_record_manual_refund(
  p_payment_id uuid,
  p_amount numeric,
  p_method text,
  p_external_reference text,
  p_reason text,
  p_refunded_at timestamptz,
  p_actor_user_id uuid,
  p_idempotency_key text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.reevizit_payments;
  v_refund public.reevizit_refunds;
  v_existing public.reevizit_refunds;
  v_fingerprint text;
  v_provider text;
  v_reference text;
  v_reserved numeric(20,2);
  v_invoice public.reevizit_invoices;
  v_total_refunded numeric(20,2);
begin
  if p_payment_id is null or p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2)
    or p_method is null or p_method not in ('bank_transfer','cash','pos','other','crypto')
    or length(btrim(coalesce(p_reason,''))) not between 3 and 1000
    or (p_external_reference is not null and length(btrim(p_external_reference))>200)
    or p_refunded_at is null or p_actor_user_id is null
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$' then
    raise exception 'Invalid manual refund details or idempotency key' using errcode='22023';
  end if;

  v_fingerprint:=encode(extensions.digest(convert_to(jsonb_build_object(
    'payment_id',p_payment_id,'amount',p_amount,'method',p_method,
    'external_reference',nullif(btrim(p_external_reference),''),
    'reason',btrim(p_reason),'refunded_at',p_refunded_at
  )::text,'UTF8'),'sha256'),'hex');

  perform pg_advisory_xact_lock(hashtextextended('manual-refund:'||p_idempotency_key,0));
  select * into v_existing from public.reevizit_refunds
  where idempotency_key=p_idempotency_key for update;
  if found then
    if v_existing.request_fingerprint is distinct from v_fingerprint then
      raise exception 'Refund idempotency key was already used for different details' using errcode='23505';
    end if;
    return jsonb_build_object('refund',to_jsonb(v_existing),'reused',true);
  end if;

  select * into v_payment from public.reevizit_payments
  where id=p_payment_id for update;
  if not found or v_payment.invoice_id is null or v_payment.consultation_id is not null
    or v_payment.status not in ('confirmed','refunded_partially','refunded_fully')
    or v_payment.amount_applied<=0 then
    raise exception 'Only applied invoice payments can be refunded offline' using errcode='23514';
  end if;
  if v_payment.currency='USDT' and p_method not in ('crypto','other') then
    raise exception 'USDT refunds must be recorded as crypto or other offline transfers' using errcode='23514';
  elsif v_payment.currency<>'USDT' and p_method='crypto' then
    raise exception 'Crypto refund method is only valid for USDT payments' using errcode='23514';
  end if;

  select coalesce(sum(amount),0) into v_reserved
  from public.reevizit_refunds
  where payment_id=p_payment_id and status in ('requested','processing','succeeded');
  if p_amount>v_payment.amount_applied-v_reserved then
    raise exception 'Refund exceeds the remaining applied payment amount' using errcode='23514';
  end if;

  v_provider:=case p_method
    when 'bank_transfer' then 'manual_bank_transfer'
    when 'cash' then 'manual_cash'
    when 'pos' then 'manual_pos'
    when 'crypto' then 'manual_crypto'
    else 'manual_other'
  end;
  v_reference:=coalesce(nullif(btrim(p_external_reference),''),'MANUAL-RFND-'||replace(gen_random_uuid()::text,'-',''));

  insert into public.reevizit_refunds(
    payment_id,invoice_id,provider,provider_refund_reference,provider_refund_id,
    idempotency_key,request_fingerprint,payment_method,external_reference,
    currency,amount,status,reason,requested_by,resolved_by,created_at,resolved_at
  ) values (
    v_payment.id,v_payment.invoice_id,v_provider,v_reference,null,
    p_idempotency_key,v_fingerprint,p_method,nullif(btrim(p_external_reference),''),
    v_payment.currency,p_amount,'succeeded',btrim(p_reason),p_actor_user_id,p_actor_user_id,
    p_refunded_at,p_refunded_at
  ) returning * into v_refund;

  select * into v_invoice from public.reevizit_invoices where id=v_payment.invoice_id for update;
  update public.reevizit_invoices
  set amount_paid=greatest(amount_paid-p_amount,0),
      status=case when greatest(amount_paid-p_amount,0)=0
        then case when due_date is not null and due_date<current_date then 'overdue' else 'issued' end
        when greatest(amount_paid-p_amount,0)<total then 'partially_paid' else 'paid' end,
      updated_at=now()
  where id=v_payment.invoice_id;

  select coalesce(sum(amount),0) into v_total_refunded
  from public.reevizit_refunds where payment_id=p_payment_id and status='succeeded';
  update public.reevizit_payments
  set status=case when v_total_refunded>=amount_applied then 'refunded_fully' else 'refunded_partially' end
  where id=p_payment_id;

  insert into public.reevizit_financial_activity(entity_type,entity_id,event_type,metadata,actor_user_id)
  values('refund',v_refund.id,'manual_refund_recorded',
    jsonb_build_object('payment_id',v_payment.id,'invoice_id',v_payment.invoice_id,
      'amount',p_amount,'currency',v_payment.currency,'method',p_method,
      'external_reference',p_external_reference,'reason',btrim(p_reason)),
    p_actor_user_id);

  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('manual_refund_recorded','refund',v_refund.id::text,
    jsonb_build_object('payment_id',v_payment.id,'invoice_id',v_payment.invoice_id,
      'amount',p_amount,'currency',v_payment.currency,'method',p_method,
      'external_reference',p_external_reference,'reason',btrim(p_reason)),
    p_actor_user_id);

  return jsonb_build_object('refund',to_jsonb(v_refund),'reused',false);
end
$$;

revoke all on function public.reevizit_admin_record_manual_refund(uuid,numeric,text,text,text,timestamptz,uuid,text)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_record_manual_refund(uuid,numeric,text,text,text,timestamptz,uuid,text)
  to service_role;
revoke all on function public.reevizit_account_for_refund() from public,anon,authenticated;

-- A repeated notification for the exact same provider transaction is an idempotent duplicate.
-- A second successful transaction using the same checkout reference is captured as held funds
-- and an open duplicate exception, rather than disappearing from the books.
do $$
declare
  v_definition text;
  v_updated text;
  v_old text;
  v_new text;
begin
  select pg_get_functiondef('public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamptz,boolean)'::regprocedure)
    into v_definition;

  v_old:=$old_branch$
 if v_existing.id is not null then
  insert into public.reevizit_payment_exceptions(invoice_id,payment_id,attempt_id,exception_type,status,amount_difference,currency,note)
  values(v_attempt.invoice_id,v_existing.id,v_attempt.id,'duplicate','open',p_amount,p_currency,'Provider transaction or reference was already recorded.');
  update public.reevizit_payment_attempts set status='review_required',updated_at=now() where id=v_attempt.id;
  insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
  values('paystack',p_event_id,p_event_type,true,p_payload_hash,'review_required',now());
  return jsonb_build_object('status','duplicate_payment');
 end if;
$old_branch$;

  v_new:=$new_branch$
 if v_existing.id is not null then
  if v_existing.provider_transaction_id=p_transaction_id
    and v_existing.provider_reference=p_reference
    and v_existing.amount_received=p_amount then
    insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
    values('paystack',p_event_id,p_event_type,true,p_payload_hash,'processed',now());
    return jsonb_build_object('status','duplicate_transaction_notification');
  end if;
  insert into public.reevizit_payments(
    invoice_id,consultation_id,attempt_id,provider,provider_transaction_id,provider_reference,
    currency,amount_received,amount_applied,status,received_at,raw_event_id
  ) values (
    v_attempt.invoice_id,v_attempt.consultation_id,v_attempt.id,'paystack',p_transaction_id,
    left(p_reference||'-DUP-'||left(regexp_replace(coalesce(p_transaction_id,p_event_id),'[^A-Za-z0-9]','','g'),32),200),
    p_currency,p_amount,0,'exception_review',coalesce(p_received_at,now()),p_event_id
  ) returning * into v_payment;
  insert into public.reevizit_payment_exceptions(invoice_id,payment_id,attempt_id,exception_type,status,amount_difference,currency,note)
  values(v_attempt.invoice_id,v_payment.id,v_attempt.id,'duplicate','open',p_amount,p_currency,
    'A second successful provider transaction used a reference that already has a recorded payment. Funds are held pending review.');
  update public.reevizit_payment_attempts set status='review_required',updated_at=now() where id=v_attempt.id;
  insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
  values('paystack',p_event_id,p_event_type,true,p_payload_hash,'review_required',now());
  return jsonb_build_object('status','duplicate_payment_held','payment_id',v_payment.id);
 end if;
$new_branch$;

  if position(v_old in v_definition)=0 then
    raise exception 'Could not locate the expected duplicate-payment branch in Paystack event processor';
  end if;
  v_updated:=replace(v_definition,v_old,v_new);

  v_old := ' elsif v_attempt.status not in (''pending'',''created'') or v_attempt.expires_at<=coalesce(p_received_at,now()) then v_exception:=''expired_invoice'';';
  v_new := ' elsif v_attempt.status=''succeeded'' then v_exception:=''duplicate''; elsif v_attempt.status not in (''pending'',''created'') or v_attempt.expires_at<=coalesce(p_received_at,now()) then v_exception:=''expired_invoice'';';
  if position(v_old in v_updated)=0 then
    raise exception 'Could not locate expected late-payment status branch in Paystack event processor';
  end if;
  v_updated:=replace(v_updated,v_old,v_new);
  execute v_updated;
end
$$;
