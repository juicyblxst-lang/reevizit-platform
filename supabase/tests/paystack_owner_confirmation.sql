-- Isolated regression test for owner-confirmed Paystack invoice settlement.
-- Run after the schema baseline and all 20261207* migrations.

begin;

do $$
declare
  v_actor uuid:=gen_random_uuid();
  v_project uuid;
  v_invoice uuid;
  v_attempt uuid;
  v_event jsonb;
  v_duplicate jsonb;
  v_confirmation jsonb;
  v_confirmation_repeat jsonb;
  v_verification uuid;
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
  v_case_event jsonb;
  v_case_confirmation jsonb;
  v_case_payment uuid;
  v_case_exception text;
  v_case_amount_paid numeric(18,2);
  v_case_invoice_status text;
  v_case_payment_count integer;
begin
  insert into auth.users(id) values(v_actor);

  insert into public.reevizit_projects(
    project_number,client_name,client_email,title,status
  ) values (
    'CI-PROJ-'||replace(gen_random_uuid()::text,'-',''),
    'Owner Verification Client','owner-verification@example.invalid',
    'Owner verification lifecycle test','awaiting_payment'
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
    currency,amount,status,expires_at,created_by
  ) values (
    v_invoice,null,'paystack','CI-OWNER-CONFIRM-REF-1',
    'ci-owner-confirm-attempt-0001','NGN',1000,'pending',
    now()+interval '1 hour',v_actor
  ) returning id into v_attempt;

  v_event:=public.reevizit_process_paystack_event(
    'CI-OWNER-CONFIRM-EVENT-1','charge.success',repeat('d',64),
    'CI-OWNER-CONFIRM-REF-1','CI-OWNER-CONFIRM-TXN-1',
    1000,'NGN',now(),true
  );

  if v_event->>'status'<>'pending_verification' then
    raise exception 'Successful invoice webhook did not await owner verification: %',v_event;
  end if;

  v_verification:=(v_event->>'verification_id')::uuid;
  if v_verification is null then
    raise exception 'Pending verification record ID was not returned';
  end if;

  select amount_paid,status into v_amount_paid,v_invoice_status
  from public.reevizit_invoices where id=v_invoice;
  if v_amount_paid<>0 or v_invoice_status<>'issued' then
    raise exception 'Webhook alone changed invoice settlement state';
  end if;

  select count(*) into v_payment_count
  from public.reevizit_payments where attempt_id=v_attempt;
  select count(*) into v_receipt_count
  from public.reevizit_receipts r
  join public.reevizit_payments p on p.id=r.payment_id
  where p.attempt_id=v_attempt;
  if v_payment_count<>0 or v_receipt_count<>0 then
    raise exception 'Webhook alone created a posted payment or receipt';
  end if;

  select status into v_event_status
  from public.reevizit_paystack_invoice_verifications
  where id=v_verification;
  if v_event_status<>'pending' then
    raise exception 'Provider receipt was not retained as pending owner verification';
  end if;
  if exists(select 1 from public.reevizit_payment_events
    where provider='paystack' and provider_event_id='CI-OWNER-CONFIRM-EVENT-1') then
    raise exception 'Pending provider receipt was prematurely written to the immutable event ledger';
  end if;

  v_duplicate:=public.reevizit_process_paystack_event(
    'CI-OWNER-CONFIRM-EVENT-1','charge.success',repeat('d',64),
    'CI-OWNER-CONFIRM-REF-1','CI-OWNER-CONFIRM-TXN-1',
    1000,'NGN',now(),true
  );
  if v_duplicate->>'status'<>'pending_verification'
    or (v_duplicate->>'verification_id')::uuid<>v_verification then
    raise exception 'Repeated pending webhook did not reuse the original verification record';
  end if;
  select count(*) into v_payment_count
  from public.reevizit_paystack_invoice_verifications
  where provider_event_id='CI-OWNER-CONFIRM-EVENT-1';
  if v_payment_count<>1 then
    raise exception 'Repeated pending webhook created duplicate verification records';
  end if;

  v_confirmation:=public.reevizit_admin_confirm_paystack_invoice_payment(
    v_verification,v_actor
  );
  v_payment:=(v_confirmation->>'payment_id')::uuid;
  if v_confirmation->>'status'<>'confirmed' or v_payment is null then
    raise exception 'Owner confirmation did not settle the payment: %',v_confirmation;
  end if;

  select amount_paid,status into v_amount_paid,v_invoice_status
  from public.reevizit_invoices where id=v_invoice;
  if v_amount_paid<>1000 or v_invoice_status<>'paid' then
    raise exception 'Owner confirmation did not settle the invoice exactly';
  end if;

  select count(*) into v_payment_count
  from public.reevizit_payments where attempt_id=v_attempt;
  select count(*) into v_receipt_count
  from public.reevizit_receipts where payment_id=v_payment;
  if v_payment_count<>1 or v_receipt_count<>1 then
    raise exception 'Owner confirmation created duplicate/missing payment or receipt';
  end if;

  v_confirmation_repeat:=public.reevizit_admin_confirm_paystack_invoice_payment(
    v_verification,v_actor
  );
  if v_confirmation_repeat->>'status'<>'already_confirmed'
    or (v_confirmation_repeat->>'payment_id')::uuid<>v_payment then
    raise exception 'Repeated owner confirmation was not idempotent';
  end if;

  select amount_paid,status into v_amount_paid,v_invoice_status
  from public.reevizit_invoices where id=v_invoice;
  select count(*) into v_payment_count
  from public.reevizit_payments where attempt_id=v_attempt;
  select count(*) into v_receipt_count
  from public.reevizit_receipts where payment_id=v_payment;
  if v_amount_paid<>1000 or v_invoice_status<>'paid'
    or v_payment_count<>1 or v_receipt_count<>1 then
    raise exception 'Repeated owner confirmation changed settled totals or duplicated records';
  end if;

  if not exists(
    select 1 from public.reevizit_audit_log
    where action='paystack_invoice_payment_owner_confirmed'
      and entity_id=v_payment::text and actor_user_id=v_actor
  ) then
    raise exception 'Owner confirmation audit event is missing';
  end if;

  -- Partial, overpayment and late provider receipts must remain pending until
  -- the owner confirms; confirmation then routes them to the existing exception logic.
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
      'Owner Exception Client','owner-exception-'||v_case.case_name||'@example.invalid',
      'Owner exception test '||v_case.case_name,'awaiting_payment'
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
      currency,amount,status,expires_at,created_by
    ) values (
      v_case_invoice,null,'paystack','CI-OWNER-CASE-'||upper(v_case.case_name),
      'ci-owner-case-attempt-'||v_case.case_name,'NGN',1000,'pending',
      now()+v_case.expires_after,v_actor
    ) returning id into v_case_attempt;

    v_case_event:=public.reevizit_process_paystack_event(
      'CI-OWNER-CASE-EVENT-'||upper(v_case.case_name),
      'charge.success',repeat('e',64),
      'CI-OWNER-CASE-'||upper(v_case.case_name),
      'CI-OWNER-CASE-TXN-'||upper(v_case.case_name),
      v_case.received_amount,'NGN',now(),true
    );

    if v_case_event->>'status'<>'pending_verification' then
      raise exception '% webhook did not wait for owner verification: %',v_case.case_name,v_case_event;
    end if;

    select amount_paid,status into v_case_amount_paid,v_case_invoice_status
    from public.reevizit_invoices where id=v_case_invoice;
    select count(*) into v_case_payment_count
    from public.reevizit_payments where attempt_id=v_case_attempt;
    if v_case_amount_paid<>0 or v_case_invoice_status<>'issued' or v_case_payment_count<>0 then
      raise exception '% webhook changed invoice/payment state before owner confirmation',v_case.case_name;
    end if;

    v_case_confirmation:=public.reevizit_admin_confirm_paystack_invoice_payment(
      (v_case_event->>'verification_id')::uuid,v_actor
    );
    v_case_payment:=(v_case_confirmation->>'payment_id')::uuid;
    if v_case_confirmation->>'status'<>'exception_review' or v_case_payment is null then
      raise exception '% confirmation did not route to exception review: %',v_case.case_name,v_case_confirmation;
    end if;

    select exception_type into v_case_exception
    from public.reevizit_payment_exceptions
    where payment_id=v_case_payment and status='open';
    if v_case_exception<>v_case.expected_exception then
      raise exception '% confirmation expected exception %, got %',
        v_case.case_name,v_case.expected_exception,v_case_exception;
    end if;

    select amount_paid,status into v_case_amount_paid,v_case_invoice_status
    from public.reevizit_invoices where id=v_case_invoice;
    if v_case.case_name='overpayment' then
      if v_case_amount_paid<>1000 or v_case_invoice_status<>'paid' then
        raise exception 'Confirmed overpayment did not apply only the invoice due amount';
      end if;
    elsif v_case_amount_paid<>0 or v_case_invoice_status<>'issued' then
      raise exception 'Confirmed % exception incorrectly changed invoice balance',v_case.case_name;
    end if;
  end loop;
end
$$;

rollback;
