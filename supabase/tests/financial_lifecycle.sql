-- Isolated database lifecycle tests. All fixtures roll back at the end.
-- Run only after the schema baseline and all 20261207* migrations have been applied.

begin;

do $$
declare
  v_actor uuid:=gen_random_uuid();
  v_project uuid;
  v_discount_inquiry uuid;
  v_quote jsonb;
  v_quote_id uuid;
  v_quote_version_id uuid;
  v_discount_invoice jsonb;
  v_discount_invoice_id uuid;
  v_discount_update jsonb;
  v_discount_rejected boolean:=false;
  v_invoice uuid;
  v_invoice_two uuid;
  v_invoice_attempt jsonb;
  v_invoice_attempt_repeat jsonb;
  v_invoice_attempt_conflict jsonb;
  v_invoice_attempt_id uuid;
  v_invoice_claim jsonb;
  v_invoice_claim_repeat jsonb;
  v_invoice_finalized jsonb;
  v_manual jsonb;
  v_manual_repeat jsonb;
  v_payment uuid;
  v_receipt_count integer;
  v_ps_event_result jsonb;
  v_ps_event_retry jsonb;
  v_ps_event_result_count integer;
  v_statement jsonb;
  v_import_id uuid;
  v_statement_line uuid;
  v_settlement_payment uuid;
  v_settlement jsonb;
  v_settlement_id uuid;
  v_ingestion_id uuid;
  v_skipped jsonb;
  v_forfeit jsonb;
  v_balance_sheet jsonb;
  v_aging jsonb;
  v_cash_flow jsonb;
  v_consultation uuid;
  v_commitment_payment uuid;
  v_commitment_attempt uuid;
  v_commitment_event jsonb;
  v_allocation_source_invoice uuid;
  v_allocation_target_invoice uuid;
  v_allocation_payment uuid;
  v_allocation_exception uuid;
  v_allocation_result jsonb;
  v_allocation_repeat jsonb;
  v_allocation_count integer;
  v_rejected boolean:=false;
  v_debits numeric(20,2);
  v_credits numeric(20,2);
  v_amount_paid numeric(20,2);
  v_status text;
begin
  insert into auth.users(id) values(v_actor);

  insert into public.reevizit_projects(
    project_number,client_name,client_email,title,status
  ) values (
    'CI-PROJ-'||replace(gen_random_uuid()::text,'-',''),
    'Reevizit CI Client','ci-client@example.invalid','Finance lifecycle test','awaiting_payment'
  ) returning id into v_project;

  insert into public.reevizit_inquiries(reference,name,email,brief,status)
  values('CI-INQ-'||replace(gen_random_uuid()::text,'-',''),
    'Discount Test Client','discount-client@example.invalid',
    'A controlled commercial discount test inquiry with a sufficiently detailed project brief.',
    'approved')
  returning id into v_discount_inquiry;

  -- A quote discount requires an explicit reason and persists that reason on
  -- the immutable quote version with an actor-attributed audit event.
  v_discount_rejected:=false;
  begin
    perform public.reevizit_admin_create_quote_full_audited_with_discount_reason(
      v_discount_inquiry,'Discount Test Client','discount-client@example.invalid','NGN',
      'Discount authorization test','Test scope',null,null,null,null,
      jsonb_build_array(jsonb_build_object('description','Test delivery','quantity',1,'unit_price',1000)),
      v_actor,current_date+30,100,null
    );
  exception when sqlstate '22023' then
    v_discount_rejected:=true;
  end;
  if not v_discount_rejected then
    raise exception 'Quote discount without a reason was accepted';
  end if;

  v_quote:=public.reevizit_admin_create_quote_full_audited_with_discount_reason(
    v_discount_inquiry,'Discount Test Client','discount-client@example.invalid','NGN',
    'Discount authorization test','Test scope',null,null,null,null,
    jsonb_build_array(jsonb_build_object('description','Test delivery','quantity',1,'unit_price',1000)),
    v_actor,current_date+30,100,'Approved launch incentive for the initial engagement'
  );
  v_quote_id:=(v_quote->'quote'->>'id')::uuid;
  v_quote_version_id:=(v_quote->'version'->>'id')::uuid;
  if v_quote_version_id is null
    or (select discount_reason from public.reevizit_quote_versions where id=v_quote_version_id)<>'Approved launch incentive for the initial engagement'
    or not exists(select 1 from public.reevizit_audit_log
      where entity_type='quote_version' and entity_id=v_quote_version_id::text
        and action='quote.discount_authorized' and actor_user_id=v_actor
        and (metadata->'before'->>'discount')::numeric=0
        and (metadata->'after'->>'discount')::numeric=100
        and (metadata->'before'->>'total')::numeric=0
        and (metadata->'after'->>'total')::numeric=900
        and metadata->>'discount_reason'='Approved launch incentive for the initial engagement') then
    raise exception 'Quote discount reason, actor or before/after audit evidence was not persisted';
  end if;

  -- The database must reject a direct quote-version write that exceeds subtotal.
  v_discount_rejected:=false;
  begin
    insert into public.reevizit_quote_versions(
      quote_id,version_number,title,scope,subtotal,discount,currency,created_by
    ) values(v_quote_id,99,'Invalid discount ceiling','Test scope',100,101,'NGN',v_actor);
  exception when check_violation then
    v_discount_rejected:=true;
  end;
  if not v_discount_rejected then
    raise exception 'Database accepted a quote discount above its subtotal';
  end if;

  v_quote:=public.reevizit_admin_create_quote_version_with_discount_reason(
    v_quote_id,'Discount authorization test revised','Revised scope',null,null,null,null,
    jsonb_build_array(jsonb_build_object('description','Test delivery','quantity',1,'unit_price',1000)),
    v_actor,0,'Discount removed after updated commercial approval'
  );
  v_quote_version_id:=(v_quote->'version'->>'id')::uuid;
  if v_quote_version_id is null
    or (select discount from public.reevizit_quote_versions where id=v_quote_version_id)<>0
    or (select discount_reason from public.reevizit_quote_versions where id=v_quote_version_id)<>'Discount removed after updated commercial approval'
    or not exists(select 1 from public.reevizit_audit_log where entity_type='quote_version' and entity_id=v_quote_version_id::text and action='quote.discount_changed'
      and actor_user_id=v_actor
      and (metadata->'before'->>'discount')::numeric=100
      and (metadata->'after'->>'discount')::numeric=0
      and (metadata->'before'->>'total')::numeric=900
      and (metadata->'after'->>'total')::numeric=1000
      and (metadata->>'before_discount')::numeric=100 and (metadata->>'after_discount')::numeric=0) then
    raise exception 'Quote discount removal reason, actor or before/after audit entry was not persisted';
  end if;

  v_discount_rejected:=false;
  begin
    perform public.reevizit_admin_create_invoice_audited_with_discount_reason(
      v_project,null,'NGN',
      jsonb_build_array(jsonb_build_object('description','Invoice discount test','quantity',1,'unit_price',1000)),
      v_actor,current_date+14,100,null
    );
  exception when sqlstate '22023' then
    v_discount_rejected:=true;
  end;
  if not v_discount_rejected then
    raise exception 'Invoice discount without a reason was accepted';
  end if;

  v_discount_invoice:=public.reevizit_admin_create_invoice_audited_with_discount_reason(
    v_project,null,'NGN',
    jsonb_build_array(jsonb_build_object('description','Invoice discount test','quantity',1,'unit_price',1000)),
    v_actor,current_date+14,100,'Approved commercial adjustment for the pilot'
  );
  v_discount_invoice_id:=(v_discount_invoice->'invoice'->>'id')::uuid;
  if v_discount_invoice_id is null
    or (select discount_reason from public.reevizit_invoices where id=v_discount_invoice_id)<>'Approved commercial adjustment for the pilot'
    or not exists(select 1 from public.reevizit_audit_log where entity_type='invoice' and entity_id=v_discount_invoice_id::text
      and action='invoice.discount_authorized' and actor_user_id=v_actor
      and (metadata->'before'->>'discount')::numeric=0
      and (metadata->'after'->>'discount')::numeric=100
      and (metadata->'before'->>'total')::numeric=0
      and (metadata->'after'->>'total')::numeric=900
      and metadata->>'discount_reason'='Approved commercial adjustment for the pilot') then
    raise exception 'Invoice discount reason, actor or before/after audit evidence was not persisted';
  end if;

  v_discount_update:=public.reevizit_admin_update_draft_invoice_with_discount_reason(
    v_discount_invoice_id,current_date+21,'Discount removed after scope revision',
    jsonb_build_array(jsonb_build_object('description','Invoice discount test','quantity',1,'unit_price',1000)),
    0,v_actor,'Discount removed after revised scope approval'
  );
  if (v_discount_update->'invoice'->>'discount')::numeric<>0
    or (v_discount_update->'invoice'->>'discount_reason')<>'Discount removed after revised scope approval'
    or not exists(select 1 from public.reevizit_audit_log where entity_type='invoice' and entity_id=v_discount_invoice_id::text and action='invoice.discount_changed'
      and actor_user_id=v_actor
      and (metadata->'before'->>'discount')::numeric=100
      and (metadata->'after'->>'discount')::numeric=0
      and (metadata->'before'->>'total')::numeric=900
      and (metadata->'after'->>'total')::numeric=1000
      and (metadata->>'before_discount')::numeric=100 and (metadata->>'after_discount')::numeric=0) then
    raise exception 'Invoice discount removal assertion failed: returned_discount=%, returned_reason=%, audit_before=%, audit_after=%',
      v_discount_update->'invoice'->>'discount',
      v_discount_update->'invoice'->>'discount_reason',
      (select metadata->>'before_discount' from public.reevizit_audit_log where entity_type='invoice' and entity_id=v_discount_invoice_id::text and action='invoice.discount_changed' order by created_at desc limit 1),
      (select metadata->>'after_discount' from public.reevizit_audit_log where entity_type='invoice' and entity_id=v_discount_invoice_id::text and action='invoice.discount_changed' order by created_at desc limit 1);
  end if;

  -- Direct invoice writes must obey the same discount ceiling as the RPC.
  v_discount_rejected:=false;
  begin
    insert into public.reevizit_invoices(
      invoice_number,project_id,currency,subtotal,discount,amount_paid,status,created_by
    ) values(
      'CI-INV-INVALID-'||replace(gen_random_uuid()::text,'-',''),
      v_project,'NGN',100,101,0,'draft',v_actor
    );
  exception when check_violation then
    v_discount_rejected:=true;
  end;
  if not v_discount_rejected then
    raise exception 'Database accepted an invoice discount above its subtotal';
  end if;

  -- Quote versions and their authorization evidence are immutable records.
  v_discount_rejected:=false;
  begin
    update public.reevizit_quote_versions set discount=1 where id=v_quote_version_id;
  exception when sqlstate '55000' then
    v_discount_rejected:=true;
  end;
  if not v_discount_rejected then
    raise exception 'Database allowed mutation of an immutable quote version';
  end if;

  v_discount_rejected:=false;
  begin
    update public.reevizit_audit_log
      set metadata=metadata||jsonb_build_object('tampered',true)
      where entity_type='quote_version' and entity_id=v_quote_version_id::text
        and action='quote.discount_changed';
  exception when sqlstate 'P0001' or sqlstate '55000' then
    v_discount_rejected:=true;
  end;
  if not v_discount_rejected then
    raise exception 'Database allowed mutation of immutable discount authorization evidence';
  end if;

  insert into public.reevizit_invoices(
    invoice_number,project_id,currency,subtotal,discount,amount_paid,status
  ) values (
    'CI-INV-'||replace(gen_random_uuid()::text,'-',''),
    v_project,'NGN',1000,0,0,'draft'
  ) returning id into v_invoice;

  update public.reevizit_invoices
  set status='issued',issued_at=now()
  where id=v_invoice;

  v_invoice_attempt:=public.reevizit_admin_create_paystack_attempt(
    v_invoice,100,'ci-invoice-attempt-key-0001',v_actor,'test'
  );
  v_invoice_attempt_id:=(v_invoice_attempt->'attempt'->>'id')::uuid;
  if v_invoice_attempt_id is null or coalesce((v_invoice_attempt->>'reused')::boolean,true) then
    raise exception 'First invoice Paystack attempt was not created';
  end if;
  v_invoice_attempt_repeat:=public.reevizit_admin_create_paystack_attempt(
    v_invoice,100,'ci-invoice-attempt-key-0002',v_actor,'test'
  );
  if coalesce((v_invoice_attempt_repeat->>'reused')::boolean,false) is not true
    or (v_invoice_attempt_repeat->'attempt'->>'id')::uuid<>v_invoice_attempt_id then
    raise exception 'A second idempotency key created another active invoice attempt';
  end if;
  v_invoice_attempt_conflict:=public.reevizit_admin_create_paystack_attempt(
    v_invoice,50,'ci-invoice-attempt-key-0003',v_actor,'test'
  );
  if coalesce((v_invoice_attempt_conflict->>'conflict')::boolean,false) is not true
    or (v_invoice_attempt_conflict->'attempt'->>'id')::uuid<>v_invoice_attempt_id
    or (select count(*) from public.reevizit_payment_attempts where invoice_id=v_invoice and status in ('created','pending'))<>1 then
    raise exception 'A different concurrent invoice amount was not blocked';
  end if;
  v_invoice_claim:=public.reevizit_admin_claim_paystack_attempt_initialization(v_invoice_attempt_id);
  v_invoice_claim_repeat:=public.reevizit_admin_claim_paystack_attempt_initialization(v_invoice_attempt_id);
  if v_invoice_claim->>'claimed'<>'true'
    or v_invoice_claim_repeat->>'claimed'<>'false'
    or v_invoice_claim_repeat->>'state'<>'in_progress' then
    raise exception 'Invoice provider initialization was not atomically claimed';
  end if;
  v_invoice_finalized:=public.reevizit_admin_finalize_paystack_attempt(
    v_invoice_attempt_id,'https://checkout.paystack.com/ci-invoice-attempt'
  );
  if v_invoice_finalized->>'provider_initialization_state'<>'completed'
    or v_invoice_finalized->>'status'<>'pending' then
    raise exception 'Invoice provider initialization did not finalize exactly once';
  end if;
  perform public.reevizit_admin_fail_paystack_attempt(v_invoice_attempt_id,'Lifecycle test cleanup');

  v_manual:=public.reevizit_admin_record_manual_payment(
    v_invoice,500,'NGN','bank_transfer','CI-MANUAL-PAY-1',now(),
    'Automated lifecycle test',v_actor,'test','ci-manual-payment-0001'
  );
  v_payment:=(v_manual->'payment'->>'id')::uuid;
  if v_payment is null or coalesce((v_manual->>'reused')::boolean,true) then
    raise exception 'First manual payment was not created';
  end if;
  if (select environment from public.reevizit_payments where id=v_payment)<>'test'
    or (select environment from public.reevizit_receipts where payment_id=v_payment)<>'test'
    or (select environment from public.reevizit_journal_entries where source_type='payment' and source_id=v_payment)<>'test' then
    raise exception 'Manual payment, receipt and journal did not inherit the sandbox environment';
  end if;

  v_manual_repeat:=public.reevizit_admin_record_manual_payment(
    v_invoice,500,'NGN','bank_transfer','CI-MANUAL-PAY-1',
    (v_manual->'payment'->>'received_at')::timestamptz,
    'Automated lifecycle test',v_actor,'test','ci-manual-payment-0001'
  );
  if coalesce((v_manual_repeat->>'reused')::boolean,false) is not true
    or (v_manual_repeat->'payment'->>'id')::uuid<>v_payment then
    raise exception 'Manual payment retry was not idempotent';
  end if;

  -- Financial fields and payment status are immutable.
  v_rejected:=false;
  begin
    update public.reevizit_payments set amount_received=501 where id=v_payment;
  exception when sqlstate '55000' then
    v_rejected:=true;
  end;
  if not v_rejected then
    raise exception 'Payment amount mutation was not blocked';
  end if;

  select count(*) into v_receipt_count from public.reevizit_receipts where payment_id=v_payment;
  select amount_paid into v_amount_paid from public.reevizit_invoices where id=v_invoice;
  if v_receipt_count<>1 or v_amount_paid<>500 then
    raise exception 'Manual payment receipt or invoice allocation is incorrect';
  end if;

  -- Match a real bank statement credit against the verified manual payment.
  v_statement:=public.reevizit_admin_import_bank_statement(
    '1010','NGN',current_date,current_date,'ci-payment-statement.csv',
    jsonb_build_array(
      jsonb_build_object('transaction_date',now(),'direction','credit','amount',500,
        'reference','CI-MANUAL-PAY-1','description','Manual payment test',
        'external_transaction_id','CI-BANK-PAY-1'),
      jsonb_build_object('transaction_date',now(),'direction','credit','amount',500,
        'reference','CI-MANUAL-PAY-1','description','Duplicate row',
        'external_transaction_id','CI-BANK-PAY-1')
    ),v_actor,'test'
  );
  v_import_id:=(v_statement->'import'->>'id')::uuid;
  if (v_statement->>'inserted_lines')::integer<>1
    or (v_statement->>'skipped_duplicates')::integer<>1 then
    raise exception 'Statement import duplicate protection failed';
  end if;
  select id into v_statement_line from public.reevizit_bank_statement_lines
  where import_id=v_import_id and external_transaction_id='CI-BANK-PAY-1';
  perform public.reevizit_admin_match_statement_line(v_statement_line,v_payment,null,v_actor);
  if not exists(select 1 from public.reevizit_bank_statement_lines
    where id=v_statement_line and match_status='matched' and matched_payment_id=v_payment) then
    raise exception 'Bank statement payment matching failed';
  end if;

  -- Reevizit does not support refunds or record offline refunds.
  v_rejected:=false;
  begin
    update public.reevizit_payments set status='refunded_partially' where id=v_payment;
  exception when sqlstate '55000' or check_violation then
    v_rejected:=true;
  end;
  if not v_rejected then
    raise exception 'A refund status was accepted by the payment ledger';
  end if;
  if to_regclass('public.reevizit_refunds') is not null then
    raise exception 'Refund table must not exist in the Reevizit schema';
  end if;

  -- Allocate held overpayment funds to another open invoice for the same client.
  insert into public.reevizit_projects(
    project_number,client_name,client_email,title,status
  ) values (
    'CI-PROJ-'||replace(gen_random_uuid()::text,'-',''),
    'Reevizit CI Allocation Client','allocation@example.invalid','Held funds allocation test','awaiting_payment'
  ) returning id into v_project;

  insert into public.reevizit_invoices(
    invoice_number,project_id,currency,subtotal,discount,amount_paid,status
  ) values (
    'CI-INV-'||replace(gen_random_uuid()::text,'-',''),
    v_project,'NGN',300,0,0,'draft'
  ) returning id into v_allocation_source_invoice;
  update public.reevizit_invoices set status='issued',issued_at=now()
  where id=v_allocation_source_invoice;

  insert into public.reevizit_invoices(
    invoice_number,project_id,currency,subtotal,discount,amount_paid,status
  ) values (
    'CI-INV-'||replace(gen_random_uuid()::text,'-',''),
    v_project,'NGN',500,0,0,'draft'
  ) returning id into v_allocation_target_invoice;
  update public.reevizit_invoices set status='issued',issued_at=now()
  where id=v_allocation_target_invoice;

  insert into public.reevizit_payments(
    invoice_id,attempt_id,provider,provider_transaction_id,provider_reference,
    currency,amount_received,amount_applied,status,received_at,confirmed_at,raw_event_id,consultation_id
  ) values (
    v_allocation_source_invoice,null,'paystack','CI-ALLOC-TXN-1','CI-ALLOC-REF-1',
    'NGN',500,300,'exception_review',now(),now(),null,null
  ) returning id into v_allocation_payment;

  update public.reevizit_invoices set amount_paid=300,status='paid',updated_at=now()
  where id=v_allocation_source_invoice;

  insert into public.reevizit_payment_exceptions(
    invoice_id,payment_id,attempt_id,exception_type,status,amount_difference,currency,note
  ) values (
    v_allocation_source_invoice,v_allocation_payment,null,'overpayment','open',200,'NGN',
    'Automated held funds allocation test'
  ) returning id into v_allocation_exception;

  v_allocation_result:=public.reevizit_admin_allocate_payment_exception(
    v_allocation_exception,v_allocation_target_invoice,200,
    'Allocate verified excess funds to the same client invoice',v_actor,'ci-payment-allocation-0001'
  );
  if coalesce((v_allocation_result->>'reused')::boolean,true)
    or (v_allocation_result->>'remaining_held')::numeric<>0
    or v_allocation_result->>'exception_status'<>'resolved' then
    raise exception 'Held funds allocation did not fully resolve the overpayment';
  end if;

  v_allocation_repeat:=public.reevizit_admin_allocate_payment_exception(
    v_allocation_exception,v_allocation_target_invoice,200,
    'Allocate verified excess funds to the same client invoice',v_actor,'ci-payment-allocation-0001'
  );
  if coalesce((v_allocation_repeat->>'reused')::boolean,false) is not true then
    raise exception 'Held funds allocation retry was not idempotent';
  end if;

  select amount_paid into v_amount_paid
  from public.reevizit_invoices where id=v_allocation_target_invoice;
  select count(*) into v_allocation_count
  from public.reevizit_payment_allocations where payment_id=v_allocation_payment;
  if v_amount_paid<>200 or v_allocation_count<>1 then
    raise exception 'Held funds were not allocated exactly once to the target invoice';
  end if;

  -- Create a second invoice and a verified Paystack payment for settlement testing.
  insert into public.reevizit_projects(
    project_number,client_name,client_email,title,status
  ) values (
    'CI-PROJ-'||replace(gen_random_uuid()::text,'-',''),
    'Reevizit CI Settlement Client','settlement@example.invalid','Settlement test','awaiting_payment'
  ) returning id into v_project;

  insert into public.reevizit_invoices(
    invoice_number,project_id,currency,subtotal,discount,amount_paid,status
  ) values (
    'CI-INV-'||replace(gen_random_uuid()::text,'-',''),
    v_project,'NGN',300,0,0,'draft'
  ) returning id into v_invoice_two;
  update public.reevizit_invoices set status='issued',issued_at=now() where id=v_invoice_two;

  insert into public.reevizit_payments(
    invoice_id,attempt_id,provider,provider_transaction_id,provider_reference,
    currency,amount_received,amount_applied,status,received_at,confirmed_at,raw_event_id,consultation_id
  ) values (
    v_invoice_two,null,'paystack','CI-PS-TXN-1','CI-PS-REF-1',
    'NGN',300,300,'confirmed',now(),now(),null,null
  ) returning id into v_settlement_payment;

  update public.reevizit_invoices set amount_paid=300,status='paid',updated_at=now()
  where id=v_invoice_two;

  v_rejected:=false;
  begin
    update public.reevizit_payments set status='refunded_partially'
    where id=v_settlement_payment;
  exception when sqlstate '55000' then
    v_rejected:=true;
  end;
  if not v_rejected then
    raise exception 'A refund status mutation was accepted';
  end if;

  v_settlement:=public.reevizit_admin_record_paystack_settlement(
    'CI-SETTLEMENT-1',300,10,now(),'CI-BANK-SETTLEMENT-1',
    jsonb_build_array(jsonb_build_object('payment_id',v_settlement_payment,'allocated_gross',300)),
    'Automated settlement test',v_actor,'test'
  );
  v_settlement_id:=(v_settlement->>'id')::uuid;
  if v_settlement_id is null then
    raise exception 'Paystack settlement was not recorded';
  end if;
  if (select environment from public.reevizit_paystack_settlements where id=v_settlement_id)<>'test' then
    raise exception 'Paystack settlement did not retain its sandbox environment';
  end if;

  select sum(l.debit),sum(l.credit) into v_debits,v_credits
  from public.reevizit_journal_entries j
  join public.reevizit_journal_lines l on l.journal_entry_id=j.id
  where j.source_type='paystack_settlement' and j.source_id=v_settlement_id
    and j.status='posted';
  if v_debits<>300 or v_credits<>300 then
    raise exception 'Paystack settlement journal is not balanced';
  end if;
  if not exists(
    select 1 from public.reevizit_journal_entries j
    join public.reevizit_journal_lines l on l.journal_entry_id=j.id
    join public.reevizit_accounts a on a.id=l.account_id
    where j.source_type='paystack_settlement' and j.source_id=v_settlement_id
      and a.account_code='1010' and l.debit=290
  ) or not exists(
    select 1 from public.reevizit_journal_entries j
    join public.reevizit_journal_lines l on l.journal_entry_id=j.id
    join public.reevizit_accounts a on a.id=l.account_id
    where j.source_type='paystack_settlement' and j.source_id=v_settlement_id
      and a.account_code='5010' and l.debit=10
  ) or not exists(
    select 1 from public.reevizit_journal_entries j
    join public.reevizit_journal_lines l on l.journal_entry_id=j.id
    join public.reevizit_accounts a on a.id=l.account_id
    where j.source_type='paystack_settlement' and j.source_id=v_settlement_id
      and a.account_code='1020' and l.credit=300
  ) then
    raise exception 'Settlement did not post net bank, fees and gross clearing correctly';
  end if;

  v_statement:=public.reevizit_admin_import_bank_statement(
    '1010','NGN',current_date,current_date,'ci-settlement-statement.csv',
    jsonb_build_array(jsonb_build_object('transaction_date',now(),'direction','credit',
      'amount',290,'reference','CI-BANK-SETTLEMENT-1','description','Settlement net deposit',
      'external_transaction_id','CI-BANK-SETTLEMENT-1')),v_actor,'test'
  );
  v_import_id:=(v_statement->'import'->>'id')::uuid;
  select id into v_statement_line from public.reevizit_bank_statement_lines
  where import_id=v_import_id and external_transaction_id='CI-BANK-SETTLEMENT-1';
  perform public.reevizit_admin_match_statement_line(v_statement_line,null,v_settlement_id,v_actor);
  if not exists(select 1 from public.reevizit_paystack_settlements
    where id=v_settlement_id and status='matched' and bank_statement_line_id=v_statement_line) then
    raise exception 'Paystack settlement bank statement matching failed';
  end if;

  -- Refund provider events are outside the Reevizit payment lifecycle.
  if to_regprocedure('public.reevizit_process_paystack_refund_event(text,text,text,text,text,numeric,text,text)') is not null
    or to_regprocedure('public.reevizit_admin_create_paystack_refund(uuid,numeric,text,uuid,text)') is not null
    or to_regprocedure('public.reevizit_admin_record_manual_refund(uuid,numeric,text,text,text,timestamptz,uuid,text)') is not null then
    raise exception 'A refund workflow RPC remains installed';
  end if;
  if to_regclass('public.reevizit_refunds') is not null then
    raise exception 'Refund table remains in the Reevizit schema';
  end if;

  -- An ingestion exception can be closed with an audit reason without posting a journal.
  insert into public.reevizit_paystack_settlement_ingestions(
    provider_settlement_id,settlement_reference,provider_status,currency,settled_at,
    gross_amount,fees_amount,net_amount,transaction_count,matched_count,unmatched_count,
    status,review_reason,provider_payload,transaction_summary
  ) values (
    'CI-PROVIDER-SETTLEMENT-UNMATCHED','CI-UNMATCHED-SETTLEMENT','settled','NGN',now(),
    100,0,100,1,0,1,'needs_review','Unmatched test fixture','{}','[]'
  ) returning id into v_ingestion_id;
  v_skipped:=public.reevizit_admin_skip_paystack_settlement_ingestion(
    v_ingestion_id,'Not part of the verified settlement test',v_actor
  );
  if v_skipped->>'status'<>'skipped'
    or (v_skipped->>'reviewed_by')::uuid<>v_actor
    or exists(select 1 from public.reevizit_paystack_settlements
      where settlement_reference='CI-UNMATCHED-SETTLEMENT') then
    raise exception 'Settlement exception skip incorrectly posted or failed to audit';
  end if;

  -- Consultation commitments continue through the ordinary payment and credit lifecycle.
  insert into public.reevizit_consultations(
    reference,client_email,starting_value_usd,commitment_fee_usd,commitment_fee_ngn,
    fx_rate_value,fx_rate_source,fx_rate_observed_at
  ) values (
    'CI-CONSULT-'||replace(gen_random_uuid()::text,'-',''),
    'commitment@example.invalid',100,10,15000,1500,'ci_test',now()
  ) returning id into v_consultation;

  insert into public.reevizit_payment_attempts(
    invoice_id,consultation_id,provider,provider_reference,idempotency_key,
    currency,amount,status,expires_at,created_by
  ) values (
    null,v_consultation,'paystack','CI-COMMIT-REF-1','ci-commitment-attempt-0001',
    'NGN',15000,'pending',now()+interval '1 hour',v_actor
  ) returning id into v_commitment_attempt;

  v_commitment_event:=public.reevizit_process_paystack_event_guarded(
    'CI-COMMIT-EVENT-1','charge.success',repeat('c',64),
    'CI-COMMIT-REF-1','CI-COMMIT-TXN-1',15000,'NGN',now(),true,'test'
  );
  v_commitment_payment:=(v_commitment_event->>'payment_id')::uuid;
  if v_commitment_event->>'status'<>'confirmed' or v_commitment_payment is null then
    raise exception 'Verified commitment payment webhook did not complete: %',v_commitment_event;
  end if;

  -- There is no commitment-specific refund path because the product has no refund workflow.

  -- Journal-derived financial statements must balance and keep currencies separate.
  v_balance_sheet:=public.reevizit_admin_balance_sheet(current_date,'test');
  if jsonb_typeof(v_balance_sheet->'currencies')<>'array'
    or jsonb_array_length(v_balance_sheet->'currencies')=0
    or exists(
      select 1 from jsonb_array_elements(v_balance_sheet->'currencies') c
      where coalesce((c->>'balanced')::boolean,false) is not true
    ) then
    raise exception 'Balance sheet is not balanced by currency';
  end if;

  v_aging:=public.reevizit_admin_accounts_receivable_aging(current_date,'test');
  if jsonb_typeof(v_aging->'currencies')<>'array'
    or not exists(
      select 1 from jsonb_array_elements(v_aging->'invoices') i
      where i->>'invoice_id'=v_invoice::text
        and (i->>'outstanding')::numeric=500
    ) then
    raise exception 'Accounts receivable aging did not reflect the first invoice outstanding balance';
  end if;

  v_cash_flow:=public.reevizit_admin_cash_flow_statement(
    (now() at time zone 'Africa/Lagos')::date,
    (now() at time zone 'Africa/Lagos')::date,'test'
  );
  if v_cash_flow->>'basis'<>'posted_journal_cash_accounts'
    or jsonb_typeof(v_cash_flow->'currencies')<>'array'
    or not exists(
      select 1 from jsonb_array_elements(v_cash_flow->'currencies') c
      where c->>'currency'='NGN' and (c->>'cash_inflows')::numeric>0
    ) then
    raise exception 'Cash-flow statement did not report journal-derived NGN activity';
  end if;

  -- A paid, unapplied commitment can be explicitly forfeited with an audit reason.
  if not exists(
    select 1 from public.reevizit_consultations
    where id=v_consultation and payment_status='paid' and credit_status='available'
  ) then
    raise exception 'Verified commitment payment did not become an available client credit';
  end if;

  v_forfeit:=public.reevizit_admin_forfeit_consultation_commitment(
    v_consultation,'Client decided not to proceed after consultation',v_actor,'test'
  );
  if v_forfeit->'consultation'->>'credit_status'<>'forfeited' then
    raise exception 'Commitment forfeiture did not update the consultation credit status';
  end if;

  select sum(l.debit),sum(l.credit) into v_debits,v_credits
  from public.reevizit_journal_entries j
  join public.reevizit_journal_lines l on l.journal_entry_id=j.id
  where j.source_type='consultation' and j.source_id=v_consultation
    and j.source_event='commitment_forfeited' and j.status='posted';
  if v_debits<>15000 or v_credits<>15000 then
    raise exception 'Commitment forfeiture did not post a balanced liability-to-income journal';
  end if;

  v_rejected:=false;
  begin
    perform public.reevizit_admin_forfeit_consultation_commitment(
      v_consultation,'Duplicate forfeiture must be rejected',v_actor,'test'
    );
  exception when check_violation then
    v_rejected:=true;
  end;
  if not v_rejected then
    raise exception 'A previously forfeited commitment was forfeited a second time';
  end if;

  if not exists(
    select 1 from cron.job
    where jobname='reevizit-accounting-reconciliation-daily'
      and schedule='0 1 * * *'
      and command like '%reevizit_run_scheduled_accounting_reconciliation%'
  ) then
    raise exception 'Daily reconciliation was not scheduled for 02:00 Africa/Lagos';
  end if;

  -- The scheduled reconciliation entry point must execute and persist its run.
  perform public.reevizit_run_scheduled_accounting_reconciliation();
  if not exists(
    select 1 from public.reevizit_accounting_reconciliation_runs
    where reconciliation_day=(now() at time zone 'Africa/Lagos')::date
  ) then
    raise exception 'Scheduled accounting reconciliation did not persist its run';
  end if;
end
$$;

rollback;
