create or replace function public.reevizit_admin_create_paystack_refund(
 p_payment_id uuid,p_amount numeric,p_reason text,p_actor_user_id uuid,p_idempotency_key text
) returns jsonb language plpgsql set search_path=''
as $function$
declare v_payment public.reevizit_payments;v_refund public.reevizit_refunds;v_reserved numeric(18,2);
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
 if not found or v_payment.provider<>'paystack' or v_payment.status not in ('confirmed','refunded_partially')
  or v_payment.currency<>'NGN' or v_payment.amount_applied<=0 then
  raise exception 'Payment is not eligible for a Paystack refund' using errcode='23514';
 end if;
 if v_payment.consultation_id is not null then
  raise exception 'Consultation commitment refund requests require manual review and are not available in the invoice refund workflow' using errcode='23514';
 end if;
 select coalesce(sum(amount),0) into v_reserved from public.reevizit_refunds
 where payment_id=p_payment_id and status in ('requested','processing','succeeded');
 if p_amount>v_payment.amount_applied-v_reserved then
  raise exception 'Refund exceeds the remaining refundable amount' using errcode='22023';
 end if;
 insert into public.reevizit_refunds(payment_id,invoice_id,provider,provider_refund_reference,idempotency_key,currency,amount,status,reason,requested_by)
 values(v_payment.id,v_payment.invoice_id,'paystack','RVZRFND-'||replace(gen_random_uuid()::text,'-',''),p_idempotency_key,'NGN',p_amount,'requested',btrim(p_reason),p_actor_user_id)
 returning * into v_refund;
 return jsonb_build_object('refund',to_jsonb(v_refund),'transaction_reference',v_payment.provider_reference,
  'transaction_id',v_payment.provider_transaction_id,'currency',v_payment.currency,'reused',false);
end $function$;