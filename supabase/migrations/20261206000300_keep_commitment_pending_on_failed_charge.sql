create or replace function public.reevizit_process_paystack_event(
 p_event_id text,p_event_type text,p_payload_hash text,p_reference text,p_transaction_id text,
 p_amount numeric,p_currency text,p_received_at timestamptz,p_success boolean
) returns jsonb
language plpgsql
set search_path=''
as $function$
declare
 v_attempt public.reevizit_payment_attempts;
 v_invoice public.reevizit_invoices;
 v_consultation public.reevizit_consultations;
 v_existing public.reevizit_payments;
 v_payment public.reevizit_payments;
 v_receipt public.reevizit_receipts;
 v_due numeric(18,2);
 v_applied numeric(18,2):=0;
 v_exception text;
 v_status text;
 v_event_count integer;
begin
 if length(coalesce(p_event_id,'')) not between 1 and 200 or length(coalesce(p_payload_hash,''))<>64
  or length(coalesce(p_reference,'')) not between 1 and 200 or p_amount is null or p_amount<=0
  or p_amount<>round(p_amount,2) then raise exception 'Invalid webhook event envelope' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('paystack-event:'||p_event_id,0));
 if exists(select 1 from public.reevizit_payment_events where provider='paystack' and provider_event_id=p_event_id)
  then return jsonb_build_object('status','duplicate_event'); end if;
 select * into v_attempt from public.reevizit_payment_attempts where provider_reference=p_reference and provider='paystack' for update;
 if not found then
  insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
  values('paystack',p_event_id,p_event_type,true,p_payload_hash,'ignored',now());
  insert into public.reevizit_payment_exceptions(exception_type,status,note,currency)
  values('unmatched','open','Verified Paystack event did not match a known payment reference.',p_currency);
  return jsonb_build_object('status','ignored');
 end if;
 perform pg_advisory_xact_lock(hashtextextended('paystack-tx:'||coalesce(p_transaction_id,''),0));
 select * into v_existing from public.reevizit_payments
 where provider='paystack' and (provider_transaction_id=p_transaction_id or provider_reference=p_reference) limit 1;
 if not p_success then
  update public.reevizit_payment_links set failed_attempts=least(failed_attempts+1,3),
   failure_reason=left(coalesce(p_event_type,'Payment failed'),200),
   status=case when failed_attempts+1>=3 then 'expired' else status end
  where attempt_id=v_attempt.id and status='active';
  select failed_attempts into v_event_count from public.reevizit_payment_links where attempt_id=v_attempt.id;
  update public.reevizit_payment_attempts set status=case when coalesce(v_event_count,0)>=3 then 'expired' else 'pending' end,updated_at=now()
  where id=v_attempt.id;
  insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
  values('paystack',p_event_id,p_event_type,true,p_payload_hash,'processed',now());
  -- A failed charge is not a forfeiture. Keep the paid-commitment workflow pending so the client can retry.
  return jsonb_build_object('status',case when coalesce(v_event_count,0)>=3 then 'expired' else 'failed_attempt' end,
   'failed_attempts',coalesce(v_event_count,0));
 end if;
 if v_existing.id is not null then
  insert into public.reevizit_payment_exceptions(invoice_id,payment_id,attempt_id,exception_type,status,amount_difference,currency,note)
  values(v_attempt.invoice_id,v_existing.id,v_attempt.id,'duplicate','open',p_amount,p_currency,'Provider transaction or reference was already recorded.');
  update public.reevizit_payment_attempts set status='review_required',updated_at=now() where id=v_attempt.id;
  insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
  values('paystack',p_event_id,p_event_type,true,p_payload_hash,'review_required',now());
  return jsonb_build_object('status','duplicate_payment');
 end if;

 if v_attempt.consultation_id is not null then
  select * into v_consultation from public.reevizit_consultations where id=v_attempt.consultation_id for update;
  if not found then raise exception 'Consultation commitment not found' using errcode='23503'; end if;
  if p_currency<>'NGN' or v_attempt.currency<>'NGN' then v_exception:='wrong_currency';
  elsif v_attempt.status not in ('pending','created') or v_attempt.expires_at<=coalesce(p_received_at,now()) then v_exception:='expired_invoice';
  elsif p_amount<v_attempt.amount then v_exception:='underpayment';
  elsif p_amount>v_attempt.amount then v_exception:='overpayment';
  elsif v_consultation.payment_status<>'pending' then v_exception:='duplicate';
  end if;
  v_applied:=case when v_exception is null then p_amount else 0 end;
  v_status:=case when v_exception is null then 'confirmed' else 'exception_review' end;
  insert into public.reevizit_payments(invoice_id,consultation_id,attempt_id,provider,provider_transaction_id,provider_reference,currency,amount_received,amount_applied,status,received_at,raw_event_id)
  values(null,v_consultation.id,v_attempt.id,'paystack',p_transaction_id,p_reference,'NGN',p_amount,v_applied,v_status,coalesce(p_received_at,now()),p_event_id)
  returning * into v_payment;
  update public.reevizit_payment_attempts set status=case when v_exception='underpayment' then 'underpaid'
    when v_exception='overpayment' then 'overpaid' when v_exception is null then 'succeeded' else 'review_required' end,updated_at=now()
  where id=v_attempt.id;
  update public.reevizit_consultations set payment_status=case when v_exception is null then 'paid' else 'review_required' end,
    credit_status=case when v_exception is null then 'available' else 'pending' end,
    paid_at=case when v_exception is null then coalesce(p_received_at,now()) else null end,
    updated_at=now() where id=v_consultation.id;
  if v_exception is null then
   insert into public.reevizit_receipts(receipt_number,payment_id,invoice_id,consultation_id,currency,amount)
   values('RCT-'||to_char(coalesce(p_received_at,now()),'YYYY')||'-'||lpad(nextval('public.reevizit_receipt_ref_seq')::text,6,'0'),
    v_payment.id,null,v_consultation.id,'NGN',p_amount) returning * into v_receipt;
  else
   insert into public.reevizit_payment_exceptions(invoice_id,payment_id,attempt_id,exception_type,status,amount_difference,currency,note)
   values(null,v_payment.id,v_attempt.id,v_exception,'open',
    case when v_exception='underpayment' then v_attempt.amount-p_amount when v_exception='overpayment' then p_amount-v_attempt.amount else null end,
    p_currency,'Consultation commitment payment captured and requires administrator review.');
  end if;
  insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
  values('paystack',p_event_id,p_event_type,true,p_payload_hash,case when v_exception is null then 'processed' else 'review_required' end,now());
  insert into public.reevizit_financial_activity(entity_type,entity_id,event_type,metadata)
  values('consultation',v_consultation.id,case when v_exception is null then 'commitment_payment_confirmed' else 'commitment_payment_exception' end,
    jsonb_build_object('payment_id',v_payment.id,'amount_received',p_amount,'amount_credited_usd',v_consultation.commitment_fee_usd,'currency',p_currency,'exception',v_exception));
  return jsonb_build_object('status',v_status,'payment_id',v_payment.id,'receipt',case when v_receipt.id is null then null else to_jsonb(v_receipt) end,'exception',v_exception);
 end if;

 select * into v_invoice from public.reevizit_invoices where id=v_attempt.invoice_id for update;
 if p_currency<>'NGN' or v_attempt.currency<>'NGN' or v_invoice.currency<>'NGN' then v_exception:='wrong_currency';
 elsif v_attempt.status not in ('pending','created') or v_attempt.expires_at<=coalesce(p_received_at,now()) then v_exception:='expired_invoice';
 elsif p_amount<v_attempt.amount then v_exception:='underpayment';
 elsif p_amount>v_attempt.amount then v_exception:='overpayment';
 elsif v_invoice.status not in ('issued','partially_paid','overdue') then v_exception:='cancelled_invoice'; end if;
 v_due:=greatest(v_invoice.total-v_invoice.amount_paid,0);
 if v_exception is null then v_applied:=least(p_amount,v_due); if v_applied<p_amount then v_exception:='overpayment'; end if;
 elsif v_exception='overpayment' then v_applied:=least(p_amount,v_attempt.amount,v_due); else v_applied:=0; end if;
 v_status:=case when v_exception is null then 'confirmed' else 'exception_review' end;
 insert into public.reevizit_payments(invoice_id,consultation_id,attempt_id,provider,provider_transaction_id,provider_reference,currency,amount_received,amount_applied,status,received_at,raw_event_id)
 values(v_attempt.invoice_id,null,v_attempt.id,'paystack',p_transaction_id,p_reference,'NGN',p_amount,v_applied,v_status,coalesce(p_received_at,now()),p_event_id)
 returning * into v_payment;
 if v_applied>0 then
  update public.reevizit_invoices set amount_paid=amount_paid+v_applied,status=case when amount_paid+v_applied>=total then 'paid' else 'partially_paid' end,updated_at=now()
  where id=v_invoice.id;
  insert into public.reevizit_receipts(receipt_number,payment_id,invoice_id,consultation_id,currency,amount)
  values('RCT-'||to_char(coalesce(p_received_at,now()),'YYYY')||'-'||lpad(nextval('public.reevizit_receipt_ref_seq')::text,6,'0'),
   v_payment.id,v_invoice.id,null,'NGN',v_applied) returning * into v_receipt;
 end if;
 update public.reevizit_payment_attempts set status=case when v_exception='underpayment' then 'underpaid' when v_exception='overpayment' then 'overpaid' when v_exception is null then 'succeeded' else 'review_required' end,updated_at=now()
 where id=v_attempt.id;
 update public.reevizit_payment_links set status='used' where attempt_id=v_attempt.id and status='active';
 if v_exception is not null then
  insert into public.reevizit_payment_exceptions(invoice_id,payment_id,attempt_id,exception_type,status,amount_difference,currency,note)
  values(v_invoice.id,v_payment.id,v_attempt.id,v_exception,'open',
   case when v_exception='underpayment' then v_attempt.amount-p_amount when v_exception='overpayment' then p_amount-v_applied else null end,
   p_currency,'Payment captured and requires administrator review.');
 end if;
 insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
 values('paystack',p_event_id,p_event_type,true,p_payload_hash,case when v_exception is null then 'processed' else 'review_required' end,now());
 insert into public.reevizit_financial_activity(entity_type,entity_id,event_type,metadata)
 values('payment',v_payment.id,case when v_exception is null then 'payment_confirmed' else 'payment_exception' end,
  jsonb_build_object('invoice_id',v_invoice.id,'amount_received',p_amount,'amount_applied',v_applied,'currency',p_currency,'exception',v_exception));
 return jsonb_build_object('status',v_status,'payment_id',v_payment.id,'receipt',case when v_receipt.id is null then null else to_jsonb(v_receipt) end,'exception',v_exception);
end;
$function$;