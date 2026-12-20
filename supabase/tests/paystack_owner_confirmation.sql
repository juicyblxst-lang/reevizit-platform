-- Regression test for automatic Paystack invoice settlement.
-- Despite the historical filename, ordinary verified invoice payments must not
-- require owner approval. Genuine payment exceptions remain held for review.

begin;

do $$
declare
  v_project uuid;
  v_invoice uuid;
  v_attempt uuid;
  v_result jsonb;
  v_duplicate jsonb;
  v_payment uuid;
  v_amount_paid numeric(18,2);
  v_invoice_status text;
  v_payment_count integer;
  v_receipt_count integer;
  v_event_status text;
  v_case record;
  v_case_project uuid;
  v_case_invoice uuid;
  v_case_attempt uuid;
  v_case_result jsonb;
  v_case_payment uuid;
  v_case_exception text;
  v_case_amount_paid numeric(18,2);
  v_case_invoice_status text;
  v_test_project uuid;
  v_test_invoice uuid;
  v_live_project uuid;
  v_live_invoice uuid;
  v_live_attempt uuid;
  v_live_result jsonb;
  v_test_summary jsonb;
  v_live_summary jsonb;
begin
  insert into public.reevizit_projects(
    project_number,client_name,client_email,title,status
  ) values (
    'CI-PROJ-'||replace(gen_random_uuid()::text,'-',''),
    'Automatic Settlement Client','automatic-settlement@example.invalid',
    'Automatic Paystack settlement test','awaiting_payment'
  ) returning id into v_project;

  insert into public.reevizit_invoices(
    invoice_number,project_id,currency,subtotal,discount,amount_paid,status
  ) values (
    'CI-INV-'||replace(gen_random_uuid()::text,'-',''),
    v_project,'NGN',1000,0,0,'draft'
  ) returning id into v_invoice;

  update public.reevizit_invoices
  set status='issued',issued_at=now()
  where id=v_invoice;

  insert into public.reevizit_payment_attempts(
    invoice_id,consultation_id,provider,provider_reference,idempotency_key,
    currency,amount,status,expires_at
  ) values (
    v_invoice,null,'paystack','CI-AUTO-SETTLE-REF-1',
    'ci-auto-settle-attempt-0001','NGN',1000,'pending',
    now()+interval '1 hour'
  ) returning id into v_attempt;

  -- A verified successful charge must settle immediately.
  v_result:=public.reevizit_process_paystack_event_guarded(
    'CI-AUTO-SETTLE-EVENT-1','charge.success',repeat('d',64),
    'CI-AUTO-SETTLE-REF-1','CI-AUTO-SETTLE-TXN-1',
    1000,'NGN',now(),true,'test'
  );

  if v_result->>'status'<>'confirmed' then
    raise exception 'Verified invoice payment did not settle automatically: %',v_result;
  end if;
  v_payment:=(v_result->>'payment_id')::uuid;
  if v_payment is null then
    raise exception 'Automatic settlement did not return a payment ID';
  end if;

  select amount_paid,status into v_amount_paid,v_invoice_status
  from public.reevizit_invoices where id=v_invoice;
  if v_amount_paid<>1000 or v_invoice_status<>'paid' then
    raise exception 'Automatic settlement did not mark the invoice paid exactly';
  end if;

  select count(*) into v_payment_count
  from public.reevizit_payments where attempt_id=v_attempt and status='confirmed';
  select count(*) into v_receipt_count
  from public.reevizit_receipts where payment_id=v_payment;
  if v_payment_count<>1 or v_receipt_count<>1 then
    raise exception 'Automatic settlement created duplicate/missing payment or receipt';
  end if;

  select processing_status into v_event_status
  from public.reevizit_payment_events
  where provider='paystack' and provider_event_id='test:CI-AUTO-SETTLE-EVENT-1';
  if v_event_status<>'processed' then
    raise exception 'Successful event was not recorded as processed';
  end if;

  -- Exact webhook retry is idempotent.
  v_duplicate:=public.reevizit_process_paystack_event_guarded(
    'CI-AUTO-SETTLE-EVENT-1','charge.success',repeat('d',64),
    'CI-AUTO-SETTLE-REF-1','CI-AUTO-SETTLE-TXN-1',
    1000,'NGN',now(),true,'test'
  );
  if v_duplicate->>'status'<>'duplicate_event' then
    raise exception 'Exact webhook retry was not idempotent: %',v_duplicate;
  end if;

  -- Reusing an event ID with a different payload is a collision, not an exact retry.
  v_duplicate:=public.reevizit_process_paystack_event_guarded(
    'CI-AUTO-SETTLE-EVENT-1','charge.success',repeat('c',64),
    'CI-AUTO-SETTLE-REF-1','CI-AUTO-SETTLE-TXN-1',
    1000,'NGN',now(),true,'test'
  );
  if v_duplicate->>'status'<>'event_id_collision_held'
    or v_duplicate->>'payment_created'<>'false'
    or v_duplicate->>'existing_payment_id'<>v_payment::text
    or (select status from public.reevizit_payment_attempts where id=v_attempt)<>'succeeded'
    or not exists(select 1 from public.reevizit_payment_exceptions
      where payment_id=v_payment and exception_type='duplicate' and status='open'
        and note like '%event ID test:CI-AUTO-SETTLE-EVENT-1%') then
    raise exception 'Changed payload under an existing Paystack event ID was not held for review: %',v_duplicate;
  end if;

  -- A second notification for the same successful provider transaction must not
  -- create another payment, receipt, or journal.
  v_duplicate:=public.reevizit_process_paystack_event_guarded(
    'CI-AUTO-SETTLE-EVENT-2','charge.success',repeat('e',64),
    'CI-AUTO-SETTLE-REF-1','CI-AUTO-SETTLE-TXN-1',
    1000,'NGN',now(),true,'test'
  );
  if v_duplicate->>'status'<>'duplicate_transaction_notification' then
    raise exception 'Repeated transaction notification was not recognized: %',v_duplicate;
  end if;
  select count(*) into v_payment_count
  from public.reevizit_payments where attempt_id=v_attempt;
  select count(*) into v_receipt_count
  from public.reevizit_receipts where payment_id=v_payment;
  if v_payment_count<>1 or v_receipt_count<>1 then
    raise exception 'Repeated transaction notification duplicated payment or receipt';
  end if;

  -- Partial, excess and expired successful charges must be captured as exceptions,
  -- not silently marked as fully paid.
  for v_case in
    select * from (values
      ('partial',500::numeric,interval '1 hour','underpayment'),
      ('overpayment',1200::numeric,interval '1 hour','overpayment'),
      ('late',1000::numeric,interval '-1 hour','expired_invoice')
    ) as cases(case_name,received_amount,expires_after,expected_exception)
  loop
    insert into public.reevizit_projects(
      project_number,client_name,client_email,title,status
    ) values (
      'CI-PROJ-'||replace(gen_random_uuid()::text,'-',''),
      'Payment Exception Client','payment-exception-'||v_case.case_name||'@example.invalid',
      'Automatic exception test '||v_case.case_name,'awaiting_payment'
    ) returning id into v_case_project;

    insert into public.reevizit_invoices(
      invoice_number,project_id,currency,subtotal,discount,amount_paid,status
    ) values (
      'CI-INV-'||replace(gen_random_uuid()::text,'-',''),
      v_case_project,'NGN',1000,0,0,'draft'
    ) returning id into v_case_invoice;

    update public.reevizit_invoices set status='issued',issued_at=now()
    where id=v_case_invoice;

    insert into public.reevizit_payment_attempts(
      invoice_id,consultation_id,provider,provider_reference,idempotency_key,
      currency,amount,status,expires_at
    ) values (
      v_case_invoice,null,'paystack','CI-AUTO-CASE-'||upper(v_case.case_name),
      'ci-auto-case-attempt-'||v_case.case_name,'NGN',1000,'pending',
      now()+v_case.expires_after
    ) returning id into v_case_attempt;

    v_case_result:=public.reevizit_process_paystack_event_guarded(
      'CI-AUTO-CASE-EVENT-'||upper(v_case.case_name),
      'charge.success',repeat('f',64),
      'CI-AUTO-CASE-'||upper(v_case.case_name),
      'CI-AUTO-CASE-TXN-'||upper(v_case.case_name),
      v_case.received_amount,'NGN',now(),true,'test'
    );

    if v_case_result->>'status'<>'exception_review' then
      raise exception '% payment did not enter exception review: %',v_case.case_name,v_case_result;
    end if;
    v_case_payment:=(v_case_result->>'payment_id')::uuid;
    if v_case_payment is null then
      raise exception '% exception did not retain the received payment',v_case.case_name;
    end if;

    select exception_type into v_case_exception
    from public.reevizit_payment_exceptions
    where payment_id=v_case_payment and status='open';
    if v_case_exception<>v_case.expected_exception then
      raise exception '% expected exception %, got %',
        v_case.case_name,v_case.expected_exception,v_case_exception;
    end if;

    select amount_paid,status into v_case_amount_paid,v_case_invoice_status
    from public.reevizit_invoices where id=v_case_invoice;
    if v_case.case_name='overpayment' then
      if v_case_amount_paid<>1000 or v_case_invoice_status<>'paid' then
        raise exception 'Overpayment did not apply only the invoice amount due';
      end if;
    elsif v_case_amount_paid<>0 or v_case_invoice_status<>'issued' then
      raise exception '% exception incorrectly changed invoice balance',v_case.case_name;
    end if;
  end loop;

  if exists(select 1 from public.reevizit_paystack_invoice_verifications where environment<>'test') then
    raise exception 'Owner-confirmation verification records escaped the sandbox environment';
  end if;

  -- The same provider reference, transaction ID and event ID may exist in Paystack
  -- test and live environments. They must create isolated payments, events and journals.
  insert into public.reevizit_projects(
    project_number,client_name,client_email,title,status
  ) values (
    'CI-TEST-PROJ-'||replace(gen_random_uuid()::text,'-',''),
    'Test Isolation Client','test-isolation@example.invalid',
    'Test environment isolation fixture','awaiting_payment'
  ) returning id into v_test_project;

  insert into public.reevizit_invoices(
    invoice_number,project_id,currency,subtotal,discount,status
  ) values (
    'CI-TEST-INV-'||replace(gen_random_uuid()::text,'-',''),
    v_test_project,'NGN',1000,0,'issued'
  ) returning id into v_test_invoice;

  perform set_config('reevizit.paystack_environment','live',true);
  insert into public.reevizit_projects(
    project_number,client_name,client_email,title,status,environment
  ) values (
    'CI-LIVE-PROJ-'||replace(gen_random_uuid()::text,'-',''),
    'Live Isolation Client','live-isolation@example.invalid',
    'Live environment isolation fixture','awaiting_payment','live'
  ) returning id into v_live_project;

  insert into public.reevizit_invoices(
    invoice_number,project_id,currency,subtotal,discount,status
  ) values (
    'CI-LIVE-INV-'||replace(gen_random_uuid()::text,'-',''),
    v_live_project,'NGN',1000,0,'issued'
  ) returning id into v_live_invoice;

  perform set_config('reevizit.paystack_environment','test',true);
  insert into public.reevizit_payment_attempts(
    invoice_id,provider,provider_reference,idempotency_key,currency,amount,status,expires_at
  ) values (
    v_test_invoice,'paystack','CI-ENV-SHARED-REF','ci-env-test-attempt-0001',
    'NGN',1000,'pending',now()+interval '1 hour'
  ) returning id into v_attempt;

  perform set_config('reevizit.paystack_environment','live',true);
  insert into public.reevizit_payment_attempts(
    invoice_id,provider,provider_reference,idempotency_key,currency,amount,status,expires_at
  ) values (
    v_live_invoice,'paystack','CI-ENV-SHARED-REF','ci-env-live-attempt-0001',
    'NGN',1000,'pending',now()+interval '1 hour'
  ) returning id into v_live_attempt;

  v_result:=public.reevizit_process_paystack_event_guarded(
    'CI-ENV-SHARED-EVENT','charge.success',repeat('a',64),
    'CI-ENV-SHARED-REF','CI-ENV-SHARED-TXN',1000,'NGN',now(),true,'test'
  );
  v_live_result:=public.reevizit_process_paystack_event_guarded(
    'CI-ENV-SHARED-EVENT','charge.success',repeat('a',64),
    'CI-ENV-SHARED-REF','CI-ENV-SHARED-TXN',1000,'NGN',now(),true,'live'
  );

  if v_result->>'status'<>'confirmed' or v_live_result->>'status'<>'confirmed' then
    raise exception 'Same Paystack identifiers were not independently accepted in test and live: %, %',v_result,v_live_result;
  end if;
  if (select count(*) from public.reevizit_payments
      where provider_reference='CI-ENV-SHARED-REF' and environment='test')<>1
    or (select count(*) from public.reevizit_payments
      where provider_reference='CI-ENV-SHARED-REF' and environment='live')<>1 then
    raise exception 'Paystack payments were not isolated by environment';
  end if;
  if (select count(*) from public.reevizit_payment_events
      where provider_event_id='test:CI-ENV-SHARED-EVENT' and environment='test')<>1
    or (select count(*) from public.reevizit_payment_events
      where provider_event_id='live:CI-ENV-SHARED-EVENT' and environment='live')<>1 then
    raise exception 'Paystack event idempotency was not scoped by environment';
  end if;
  if (select count(*) from public.reevizit_journal_entries
      where source_id=(v_result->>'payment_id')::uuid and environment='test')<>1
    or (select count(*) from public.reevizit_journal_entries
      where source_id=(v_live_result->>'payment_id')::uuid and environment='live')<>1 then
    raise exception 'Payment journal postings did not inherit their source environment';
  end if;

  v_test_summary:=public.reevizit_admin_finance_summary(now()-interval '1 day',now()+interval '1 day','test');
  v_live_summary:=public.reevizit_admin_finance_summary(now()-interval '1 day',now()+interval '1 day','live');
  if not exists(select 1 from jsonb_array_elements(v_test_summary->'currencies') c
      where c->>'currency'='NGN' and (c->>'received')::numeric>=1000)
    or not exists(select 1 from jsonb_array_elements(v_live_summary->'currencies') c
      where c->>'currency'='NGN' and (c->>'received')::numeric=1000) then
    raise exception 'Finance summaries mixed test and live payment totals';
  end if;
end
$$;

rollback;
