-- Reevizit accounting corrections: recognize all verified cash, protect commitment non-refundability,
-- and provide an explicit audited forfeiture event for unused commitments.
-- Forward-only migration; does not backfill or rewrite existing financial history.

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
begin
  if new.status not in ('confirmed','exception_review') or new.amount_received <= 0 then
    return new;
  end if;

  if new.amount_applied < 0 or new.amount_applied > new.amount_received then
    raise exception 'Applied payment amount must be between zero and the amount received'
      using errcode='23514';
  end if;

  if num_nonnulls(new.invoice_id,new.consultation_id) <> 1 then
    raise exception 'Payment must belong to exactly one invoice or consultation'
      using errcode='23514';
  end if;

  if new.provider='paystack' then
    v_cash_account := case when v_currency='NGN' then '1020' else '6020' end;
  elsif new.provider in ('manual_cash','cash') then
    v_cash_account := case when v_currency='NGN' then '1000' else '6000' end;
  else
    v_cash_account := case when v_currency='NGN' then '1010' else '6010' end;
  end if;

  v_unapplied_account := case when v_currency='NGN' then '2010' else '7010' end;
  v_unapplied := new.amount_received - new.amount_applied;

  v_lines := jsonb_build_array(
    jsonb_build_object(
      'account_code',v_cash_account,'debit',new.amount_received,'credit',0,
      'memo','Full verified funds received'
    )
  );

  if new.amount_applied > 0 then
    if new.consultation_id is not null then
      v_offset_account := case when v_currency='NGN' then '2000' else '7000' end;
      v_description := 'Client consultation commitment received: '||new.provider_reference;
    else
      v_offset_account := case when v_currency='NGN' then '1030' else '6030' end;
      v_description := 'Invoice payment received: '||new.provider_reference;
    end if;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'account_code',v_offset_account,'debit',0,'credit',new.amount_applied,
      'memo',case when new.consultation_id is not null
        then 'Commitment liability recognized'
        else 'Invoice receivable settled' end
    ));
  else
    v_description := 'Verified funds held pending allocation: '||new.provider_reference;
  end if;

  if v_unapplied > 0 then
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'account_code',v_unapplied_account,'debit',0,'credit',v_unapplied,
      'memo','Unapplied client funds held as a liability'
    ));
  end if;

  perform public.reevizit_post_journal(
    'payment',new.id,'payment_applied',v_description,v_currency,
    v_lines,
    coalesce(new.confirmed_at,new.received_at,now()),null,
    jsonb_build_object(
      'payment_id',new.id,'provider',new.provider,'provider_reference',new.provider_reference,
      'invoice_id',new.invoice_id,'consultation_id',new.consultation_id,
      'amount_received',new.amount_received,'amount_applied',new.amount_applied,
      'amount_unapplied',v_unapplied
    )
  );
  return new;
end
$$;

drop trigger if exists reevizit_payments_accounting_post on public.reevizit_payments;
create trigger reevizit_payments_accounting_post
after insert on public.reevizit_payments
for each row execute function public.reevizit_account_for_payment();

-- A commitment refund is prohibited at the data layer as well as through the admin RPC.
create or replace function public.reevizit_block_commitment_refund()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_consultation_id uuid;
begin
  select consultation_id into v_consultation_id
  from public.reevizit_payments
  where id=new.payment_id;

  if v_consultation_id is not null then
    raise exception 'Consultation commitment payments are strictly non-refundable'
      using errcode='23514';
  end if;
  return new;
end
$$;

drop trigger if exists reevizit_commitment_refund_block on public.reevizit_refunds;
create trigger reevizit_commitment_refund_block
before insert or update of payment_id,status on public.reevizit_refunds
for each row execute function public.reevizit_block_commitment_refund();

-- The commitment is recognized as revenue only when an administrator explicitly
-- records that the client is not proceeding. Applying the credit to a project invoice
-- continues to use the existing consultation-credit posting flow.
create or replace function public.reevizit_admin_forfeit_consultation_commitment(
  p_consultation_id uuid,
  p_note text,
  p_actor_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_consultation public.reevizit_consultations;
  v_journal jsonb;
begin
  if p_consultation_id is null
    or length(btrim(coalesce(p_note,''))) not between 5 and 1000
    or p_actor_user_id is null then
    raise exception 'A consultation, reason and acting administrator are required'
      using errcode='22023';
  end if;

  select * into v_consultation
  from public.reevizit_consultations
  where id=p_consultation_id
  for update;

  if not found then
    raise exception 'Consultation not found' using errcode='P0002';
  end if;

  if v_consultation.payment_status <> 'paid'
    or v_consultation.credit_status <> 'available'
    or v_consultation.agreed_project_id is not null
    or coalesce(v_consultation.amount_credited_usd,0) <> 0
    or coalesce(v_consultation.amount_credited_project_currency,0) <> 0 then
    raise exception 'Only a paid, unapplied commitment with no agreed project can be forfeited'
      using errcode='23514';
  end if;

  v_journal := public.reevizit_post_journal(
    'consultation',v_consultation.id,'commitment_forfeited',
    'Non-refundable consultation commitment forfeited: '||v_consultation.reference,
    'NGN',
    jsonb_build_array(
      jsonb_build_object('account_code','2000','debit',v_consultation.commitment_fee_ngn,
        'credit',0,'memo','Release non-refundable client commitment liability'),
      jsonb_build_object('account_code','4000','debit',0,
        'credit',v_consultation.commitment_fee_ngn,'memo','Recognize forfeited commitment income')
    ),
    now(),p_actor_user_id,
    jsonb_build_object('consultation_id',v_consultation.id,'reference',v_consultation.reference,
      'reason',btrim(p_note),'policy','strictly_non_refundable')
  );

  update public.reevizit_consultations
  set credit_status='forfeited',updated_at=now()
  where id=v_consultation.id
  returning * into v_consultation;

  insert into public.reevizit_financial_activity(
    entity_type,entity_id,event_type,metadata,actor_user_id
  ) values (
    'consultation',v_consultation.id,'commitment_forfeited',
    jsonb_build_object('reference',v_consultation.reference,'amount',v_consultation.commitment_fee_ngn,
      'currency','NGN','reason',btrim(p_note),'journal',v_journal),
    p_actor_user_id
  );

  insert into public.reevizit_audit_log(
    action,entity_type,entity_id,metadata,actor_user_id
  ) values (
    'consultation_commitment_forfeited','consultation',v_consultation.id::text,
    jsonb_build_object('reference',v_consultation.reference,'amount',v_consultation.commitment_fee_ngn,
      'currency','NGN','reason',btrim(p_note)),
    p_actor_user_id
  );

  return jsonb_build_object('consultation',to_jsonb(v_consultation),'journal',v_journal);
end
$$;

revoke all on function public.reevizit_admin_forfeit_consultation_commitment(uuid,text,uuid)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_forfeit_consultation_commitment(uuid,text,uuid)
  to service_role;

revoke all on function public.reevizit_block_commitment_refund() from public,anon,authenticated;


-- Keep the admin-facing rejection aligned with the strict, non-refundable policy.
create or replace function public.reevizit_admin_create_paystack_refund(
  p_payment_id uuid,p_amount numeric,p_reason text,p_actor_user_id uuid,p_idempotency_key text
) returns jsonb
language plpgsql
set search_path=''
as $function$
declare
  v_payment public.reevizit_payments;
  v_refund public.reevizit_refunds;
  v_reserved numeric(18,2);
begin
  if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2)
    or length(btrim(coalesce(p_reason,''))) not between 3 and 1000
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128 then
    raise exception 'Invalid refund details or idempotency key' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('refund-idem:'||p_idempotency_key,0));
  select * into v_refund from public.reevizit_refunds where idempotency_key=p_idempotency_key;
  if found then
    if v_refund.payment_id<>p_payment_id or v_refund.amount<>p_amount then
      raise exception 'Refund idempotency key is already assigned to another request' using errcode='23505';
    end if;
    select * into v_payment from public.reevizit_payments where id=p_payment_id;
    return jsonb_build_object('refund',to_jsonb(v_refund),'transaction_reference',v_payment.provider_reference,
      'transaction_id',v_payment.provider_transaction_id,'currency',v_payment.currency,'reused',true);
  end if;

  select * into v_payment from public.reevizit_payments where id=p_payment_id for update;
  if not found or v_payment.provider<>'paystack'
    or v_payment.status not in ('confirmed','refunded_partially')
    or v_payment.currency<>'NGN' or v_payment.amount_applied<=0 then
    raise exception 'Payment is not eligible for a Paystack refund' using errcode='23514';
  end if;
  if v_payment.consultation_id is not null then
    raise exception 'Consultation commitment payments are strictly non-refundable' using errcode='23514';
  end if;

  select coalesce(sum(amount),0) into v_reserved
  from public.reevizit_refunds
  where payment_id=p_payment_id and status in ('requested','processing','succeeded');

  if p_amount>v_payment.amount_applied-v_reserved then
    raise exception 'Refund exceeds the remaining refundable amount' using errcode='22023';
  end if;

  insert into public.reevizit_refunds(
    payment_id,invoice_id,provider,provider_refund_reference,idempotency_key,
    currency,amount,status,reason,requested_by
  ) values (
    v_payment.id,v_payment.invoice_id,'paystack',
    'RVZRFND-'||replace(gen_random_uuid()::text,'-',''),
    p_idempotency_key,'NGN',p_amount,'requested',btrim(p_reason),p_actor_user_id
  ) returning * into v_refund;

  return jsonb_build_object('refund',to_jsonb(v_refund),'transaction_reference',v_payment.provider_reference,
    'transaction_id',v_payment.provider_transaction_id,'currency',v_payment.currency,'reused',false);
end
$function$;


-- Draft journal lines must never affect posted debit/credit totals.
create or replace view public.reevizit_trial_balance with (security_invoker=true) as
select
  a.account_code,
  a.account_name,
  a.account_type,
  a.currency,
  sum(case when j.id is not null then l.debit else 0 end)::numeric(20,2) as debit_total,
  sum(case when j.id is not null then l.credit else 0 end)::numeric(20,2) as credit_total,
  case when a.normal_balance='debit'
    then sum(case when j.id is not null then l.debit-l.credit else 0 end)::numeric(20,2)
    else sum(case when j.id is not null then l.credit-l.debit else 0 end)::numeric(20,2)
  end as normal_balance_amount
from public.reevizit_accounts a
left join public.reevizit_journal_lines l on l.account_id=a.id
left join public.reevizit_journal_entries j
  on j.id=l.journal_entry_id and j.status in ('posted','reversed')
where a.is_active
group by a.id,a.account_code,a.account_name,a.account_type,a.currency,a.normal_balance;
