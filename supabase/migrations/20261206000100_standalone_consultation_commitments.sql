-- Standalone consultation commitments: no inquiry, project, or project invoice is created at checkout.
create table if not exists public.reevizit_consultations (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  client_email text not null,
  service_ids uuid[] not null default '{}',
  package_ids uuid[] not null default '{}',
  selected_services jsonb not null default '[]'::jsonb,
  selected_packages jsonb not null default '[]'::jsonb,
  starting_value_usd numeric(18,2) not null check (starting_value_usd > 0),
  commitment_fee_usd numeric(18,2) not null check (commitment_fee_usd > 0),
  commitment_fee_ngn numeric(18,2) not null check (commitment_fee_ngn > 0),
  fx_rate_id uuid references public.reevizit_exchange_rates(id),
  fx_rate_value numeric(18,6) not null check (fx_rate_value > 0),
  fx_rate_source text not null,
  fx_rate_observed_at timestamptz not null,
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','review_required','failed')),
  credit_status text not null default 'pending' check (credit_status in ('pending','available','applied','forfeited')),
  amount_credited_usd numeric(18,2) not null default 0 check (amount_credited_usd >= 0),
  agreed_project_id uuid references public.reevizit_projects(id),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reevizit_consultations_credit_consistency check (
    (credit_status <> 'applied' or (agreed_project_id is not null and amount_credited_usd > 0))
  )
);

alter table public.reevizit_payment_attempts alter column invoice_id drop not null;
alter table public.reevizit_payment_attempts add column if not exists consultation_id uuid references public.reevizit_consultations(id);
alter table public.reevizit_payment_attempts add constraint reevizit_payment_attempts_owner_check
  check (num_nonnulls(invoice_id, consultation_id) = 1);

alter table public.reevizit_payments alter column invoice_id drop not null;
alter table public.reevizit_payments add column if not exists consultation_id uuid references public.reevizit_consultations(id);
alter table public.reevizit_payments add constraint reevizit_payments_owner_check
  check (num_nonnulls(invoice_id, consultation_id) = 1);

alter table public.reevizit_receipts alter column invoice_id drop not null;
alter table public.reevizit_receipts add column if not exists consultation_id uuid references public.reevizit_consultations(id);
alter table public.reevizit_receipts add constraint reevizit_receipts_owner_check
  check (num_nonnulls(invoice_id, consultation_id) = 1);

alter table public.reevizit_consultations enable row level security;
revoke all on public.reevizit_consultations from anon, authenticated;
grant all on public.reevizit_consultations to service_role;

create or replace function public.reevizit_public_create_consultation_checkout(
  p_name text, p_email text, p_phone text, p_service_ids uuid[], p_package_ids uuid[], p_idempotency_key text
) returns jsonb
language plpgsql
set search_path = ''
as $function$
declare
  v_services uuid[] := coalesce(p_service_ids, '{}'::uuid[]);
  v_packages uuid[] := coalesce(p_package_ids, '{}'::uuid[]);
  v_all_services uuid[] := '{}'::uuid[];
  v_existing public.reevizit_payment_attempts;
  v_consultation public.reevizit_consultations;
  v_attempt public.reevizit_payment_attempts;
  v_rate public.reevizit_exchange_rates;
  v_usd_total numeric(18,2);
  v_fee_usd numeric(18,2);
  v_fee_ngn numeric(18,2);
  v_reference text;
  v_selection_services jsonb;
  v_selection_packages jsonb;
begin
  if length(btrim(coalesce(p_email,''))) not between 3 and 254
    or position('@' in p_email)<=1 or position('.' in split_part(p_email,'@',2))<=1
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$'
    or cardinality(v_services)>20 or cardinality(v_packages)>10
    or cardinality(v_services)+cardinality(v_packages)=0 then
    raise exception 'Invalid consultation checkout details' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('consultation-checkout:'||p_idempotency_key,0));
  select * into v_existing from public.reevizit_payment_attempts where idempotency_key=p_idempotency_key;
  if found then
    select * into v_consultation from public.reevizit_consultations where id=v_existing.consultation_id;
    if not found then raise exception 'Existing checkout is not a consultation commitment' using errcode='22023'; end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_id',v_consultation.id,'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  if cardinality(v_services)<>(select count(distinct x) from unnest(v_services) x)
    or cardinality(v_packages)<>(select count(distinct x) from unnest(v_packages) x) then
    raise exception 'Duplicate catalogue selections are not allowed' using errcode='22023';
  end if;
  if exists(select 1 from unnest(v_services) x left join public.reevizit_catalogue_services s on s.id=x
    where s.id is null or s.status<>'published' or s.published_at>now()) then
    raise exception 'One or more selected services are unavailable' using errcode='22023';
  end if;
  if exists(select 1 from unnest(v_packages) x left join public.reevizit_catalogue_packages p on p.id=x
    where p.id is null or p.division not in ('design','technology') or p.status<>'published' or p.published_at>now()) then
    raise exception 'One or more selected packages are unavailable' using errcode='22023';
  end if;

  select coalesce(array_agg(distinct service_id),'{}'::uuid[]) into v_all_services
  from (
    select unnest(v_services) service_id
    union
    select ps.service_id from public.reevizit_catalogue_package_services ps where ps.package_id=any(v_packages)
  ) chosen;
  if exists(select 1 from public.reevizit_catalogue_package_services ps
    join public.reevizit_catalogue_services s on s.id=ps.service_id
    where ps.package_id=any(v_packages) and (s.status<>'published' or s.published_at>now())) then
    raise exception 'A selected package contains an unavailable service' using errcode='22023';
  end if;
  if exists(select 1 from public.reevizit_catalogue_services s where s.id=any(v_all_services)
    and (s.indicative_price_min is null or s.indicative_price_currency<>'USD')) then
    raise exception 'A selected service is missing a valid USD starting price' using errcode='22023';
  end if;
  if exists(select 1 from public.reevizit_catalogue_packages p where p.id=any(v_packages)
    and not exists(select 1 from public.reevizit_catalogue_package_services ps where ps.package_id=p.id)) then
    raise exception 'A selected package has no included services' using errcode='22023';
  end if;

  select coalesce((select sum(s.indicative_price_min) from public.reevizit_catalogue_services s
    where s.id=any(v_services) and not exists(
      select 1 from public.reevizit_catalogue_package_services ps
      where ps.package_id=any(v_packages) and ps.service_id=s.id)),0)
    + coalesce((select sum(x.price) from (
      select p.id,round(sum(s.indicative_price_min)*(1-coalesce(p.discount_percent,0)/100),2) price
      from public.reevizit_catalogue_packages p
      join public.reevizit_catalogue_package_services ps on ps.package_id=p.id
      join public.reevizit_catalogue_services s on s.id=ps.service_id
      where p.id=any(v_packages) group by p.id,p.discount_percent
    ) x),0) into v_usd_total;
  if v_usd_total is null or v_usd_total<=0 then raise exception 'The selected work has no payable starting value' using errcode='22023'; end if;

  select * into v_rate from public.reevizit_exchange_rates
  where base_currency='USD' and quote_currency='NGN' and observed_at>=now()-interval '72 hours'
  order by observed_at desc,recorded_at desc limit 1;
  if not found or v_rate.rate is null or v_rate.rate<=0 then
    raise exception 'A current USD to NGN reference rate is not available' using errcode='22023';
  end if;

  v_fee_usd:=round(v_usd_total*0.10,2);
  v_fee_ngn:=round((v_fee_usd*v_rate.rate)/100)*100;
  if v_fee_ngn<100 then v_fee_ngn:=100; end if;

  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) order by s.name),'[]'::jsonb)
  into v_selection_services from public.reevizit_catalogue_services s where s.id=any(v_all_services);
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) order by p.name),'[]'::jsonb)
  into v_selection_packages from public.reevizit_catalogue_packages p where p.id=any(v_packages);

  v_reference:='CON-'||to_char(now(),'YYYY')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
  insert into public.reevizit_consultations(
    reference,client_email,service_ids,package_ids,selected_services,selected_packages,
    starting_value_usd,commitment_fee_usd,commitment_fee_ngn,fx_rate_id,fx_rate_value,
    fx_rate_source,fx_rate_observed_at
  ) values (
    v_reference,lower(btrim(p_email)),v_all_services,v_packages,v_selection_services,v_selection_packages,
    v_usd_total,v_fee_usd,v_fee_ngn,v_rate.id,v_rate.rate,v_rate.source,v_rate.observed_at
  ) returning * into v_consultation;

  v_reference:='RVZPAY-'||replace(gen_random_uuid()::text,'-','');
  insert into public.reevizit_payment_attempts(
    invoice_id,consultation_id,provider,provider_reference,idempotency_key,currency,amount,status,expires_at
  ) values (null,v_consultation.id,'paystack',v_reference,p_idempotency_key,'NGN',v_fee_ngn,'created',now()+interval '24 hours')
  returning * into v_attempt;

  return jsonb_build_object('attempt',to_jsonb(v_attempt),'email',v_consultation.client_email,
    'consultation_id',v_consultation.id,'consultation_reference',v_consultation.reference,
    'usd_starting_value',v_usd_total,'usd_fee',v_fee_usd,'ngn_fee',v_fee_ngn,
    'fx_rate',v_rate.rate,'fx_rate_source',v_rate.source,'fx_rate_observed_at',v_rate.observed_at,'reused',false);
end;
$function$;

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
  if v_attempt.consultation_id is not null then
   update public.reevizit_consultations set payment_status='failed',updated_at=now() where id=v_attempt.consultation_id and payment_status='pending';
  end if;
  return jsonb_build_object('status',case when coalesce(v_event_count,0)>=3 then 'expired' else 'failed_attempt' end,'failed_attempts',coalesce(v_event_count,0));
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
