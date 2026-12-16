-- Isolated Part 2 professional finance lifecycle test. Run after 20261216090000 migration.
begin;

do $$
declare
  v_actor uuid:=gen_random_uuid();
  v_project uuid;
  v_invoice uuid;
  v_first_instalment_id uuid;
  v_attempt_id uuid;
  v_attempt_result jsonb;
  v_payment_result jsonb;
  v_payment_id uuid;
  v_professional jsonb;
  v_professional_id uuid;
  v_assignment jsonb;
  v_assignment_id uuid;
  v_accepted jsonb;
  v_commencement_payable uuid;
  v_completion_payable uuid;
  v_payable_result jsonb;
  v_payout_result jsonb;
  v_payout_repeat jsonb;
  v_payout_id uuid;
  v_payout_reference text;
  v_settlement uuid;
  v_credit_line uuid;
  v_debit_line uuid;
  v_import_id uuid;
  v_journal jsonb;
  v_rejected boolean:=false;
  v_debits numeric(20,2);
  v_credits numeric(20,2);
begin
  insert into auth.users(id) values(v_actor);

  insert into public.reevizit_projects(
    project_number,client_name,client_email,title,status,environment
  ) values (
    'CI-PRO-'||replace(gen_random_uuid()::text,'-',''),
    'Professional Finance CI','professional-ci@example.invalid',
    'Professional finance lifecycle','awaiting_payment','test'
  ) returning id into v_project;

  v_professional:=public.reevizit_admin_create_professional(
    'CI Professional','ci-professional@example.invalid','08000000000',
    array['Brand Design'],v_actor
  );
  v_professional_id:=(v_professional->>'id')::uuid;
  if v_professional_id is null then raise exception 'Professional record was not created'; end if;

  v_assignment:=public.reevizit_admin_assign_professional_to_project(
    v_project,v_professional_id,700,'{"deliverables":["CI deliverable"]}'::jsonb,
    v_actor,'test'
  );
  v_assignment_id:=(v_assignment->>'id')::uuid;
  v_accepted:=public.reevizit_admin_accept_professional_assignment(
    v_assignment_id,now(),v_actor,'test'
  );
  v_commencement_payable:=(v_accepted->'payables'->0->>'id')::uuid;
  v_completion_payable:=(v_accepted->'payables'->1->>'id')::uuid;
  if (v_accepted->'payables'->0->>'amount')::numeric<>350
    or (v_accepted->'payables'->1->>'amount')::numeric<>350 then
    raise exception 'Professional fee was not split into two exact 50 percent obligations';
  end if;

  insert into public.reevizit_invoices(
    invoice_number,project_id,currency,subtotal,discount,amount_paid,status,environment,issued_at,created_by
  ) values (
    'CI-PRO-INV-'||replace(gen_random_uuid()::text,'-',''),
    v_project,'NGN',1000,0,0,'issued','test',now(),v_actor
  ) returning id into v_invoice;

  if (select count(*) from public.reevizit_project_payment_instalments
      where invoice_id=v_invoice and amount=500 and currency='NGN')<>2 then
    raise exception 'Issued project invoice did not produce two exact 50/50 instalments';
  end if;
  select id into v_first_instalment_id from public.reevizit_project_payment_instalments
    where invoice_id=v_invoice and instalment_type='commencement';
  v_attempt_result:=public.reevizit_admin_create_project_instalment_attempt(
    v_first_instalment_id,'ci-project-instalment-attempt-0001',v_actor,'test'
  );
  v_attempt_id:=(v_attempt_result->'attempt'->>'id')::uuid;
  if v_attempt_id is null or (v_attempt_result->'attempt'->>'amount')::numeric<>500
    or v_attempt_result->'attempt'->>'currency'<>'NGN' then
    raise exception 'Fixed commencement instalment did not create an exact NGN Paystack attempt';
  end if;

  perform public.reevizit_admin_finalize_paystack_attempt(
    v_attempt_id,'https://checkout.paystack.com/ci-professional-finance'
  );
  v_payment_result:=public.reevizit_process_paystack_event(
    'CI-PRO-EVENT-'||replace(gen_random_uuid()::text,'-',''),
    'charge.success',repeat('a',64),
    (select provider_reference from public.reevizit_payment_attempts where id=v_attempt_id),
    'CI-PRO-TXN-'||replace(gen_random_uuid()::text,'-',''),
    500,'NGN',now(),true,'test'
  );
  v_payment_id:=(v_payment_result->>'payment_id')::uuid;
  if v_payment_result->>'status'<>'confirmed' or v_payment_id is null then
    raise exception 'Existing Paystack event processor did not confirm the fixed instalment payment';
  end if;
  if (select amount_paid from public.reevizit_invoices where id=v_invoice)<>500 then
    raise exception 'Existing Paystack event processor did not update the invoice balance exactly once';
  end if;

  if not exists(select 1 from public.reevizit_project_payment_instalments
      where id=v_first_instalment_id and status='paid')
    or not exists(select 1 from public.reevizit_project_instalment_attempts
      where attempt_id=v_attempt_id and status='paid') then
    raise exception 'Confirmed payment did not mark the linked fixed instalment as paid';
  end if;

  insert into public.reevizit_bank_statement_imports(
    import_reference,account_code,currency,statement_from,statement_to,source_filename,
    imported_by,row_count,environment
  ) values (
    'CI-PRO-IMPORT-'||replace(gen_random_uuid()::text,'-',''),
    '1010','NGN',current_date,current_date,'professional-finance-ci.csv',
    v_actor,2,'test'
  ) returning id into v_import_id;

  insert into public.reevizit_bank_statement_lines(
    import_id,transaction_date,currency,direction,amount,reference,description,
    external_transaction_id,match_status,account_code,environment
  ) values (
    v_import_id,
    now(),'NGN','credit',490,'CI-PRO-SETTLEMENT','CI project client settlement',
    'CI-PRO-BANK-CREDIT-'||replace(gen_random_uuid()::text,'-',''),'unmatched','1010','test'
  ) returning id into v_credit_line;

  insert into public.reevizit_paystack_settlements(
    settlement_reference,currency,gross_amount,fees_amount,net_amount,settled_at,
    bank_reference,bank_statement_line_id,status,environment
  ) values (
    'CI-PRO-SET-'||replace(gen_random_uuid()::text,'-',''),
    'NGN',500,10,490,now(),'CI-PRO-BANK-CREDIT',v_credit_line,'matched','test'
  ) returning id into v_settlement;

  insert into public.reevizit_paystack_settlement_payments(settlement_id,payment_id,allocated_gross)
  values (v_settlement,v_payment_id,500);

  update public.reevizit_bank_statement_lines
    set match_status='matched',matched_at=now(),matched_by=v_actor,
        matched_settlement_id=v_settlement
    where id=v_credit_line;

  update public.reevizit_projects set status='in_progress' where id=v_project;
  v_payable_result:=public.reevizit_admin_mark_professional_payable_due(
    v_commencement_payable,v_actor,'test'
  );
  if v_payable_result->'payable'->>'status'<>'due'
    or v_payable_result->'payable'->>'journal_entry_id' is null then
    raise exception 'Commencement payable was not recognized when the project started';
  end if;

  v_payout_result:=public.reevizit_admin_initiate_professional_payout(
    v_commencement_payable,'client_settled_funds',v_settlement,null,
    'ci-prof-payout-first-0001',v_actor,'test'
  );
  v_payout_id:=(v_payout_result->'payout'->>'id')::uuid;
  v_payout_reference:=v_payout_result->'payout'->>'payout_reference';
  if v_payout_id is null or v_payout_result->'payout'->>'status'<>'initiated' then
    raise exception 'Client-funded professional payout was not initiated';
  end if;

  v_payout_repeat:=public.reevizit_admin_initiate_professional_payout(
    v_commencement_payable,'client_settled_funds',v_settlement,null,
    'ci-prof-payout-first-0001',v_actor,'test'
  );
  if coalesce((v_payout_repeat->>'reused')::boolean,false) is not true
    or (v_payout_repeat->'payout'->>'id')::uuid<>v_payout_id then
    raise exception 'Professional payout retry was not idempotent';
  end if;

  v_journal:=public.reevizit_admin_confirm_professional_payout(
    v_payout_id,'CI-PRO-BANK-DEBIT-1','Manual bank transfer verified',v_actor,'test'
  );
  if v_journal->'payable'->>'status'<>'paid'
    or v_journal->'payout'->>'status'<>'confirmed' then
    raise exception 'Professional payout confirmation did not settle the payable';
  end if;

  insert into public.reevizit_bank_statement_lines(
    import_id,transaction_date,currency,direction,amount,reference,description,
    external_transaction_id,match_status,account_code,environment
  ) values (
    (select id from public.reevizit_bank_statement_imports limit 1),
    now(),'NGN','debit',350,'CI-PRO-BANK-DEBIT-1','Professional payout',
    'CI-PRO-BANK-DEBIT-ROW-1','unmatched','1010','test'
  ) returning id into v_debit_line;

  perform public.reevizit_admin_match_professional_payout_statement_line(
    v_payout_id,v_debit_line,'Matched to bank statement',v_actor,'test'
  );
  if not exists(
    select 1 from public.reevizit_professional_payout_statement_matches
    where payout_id=v_payout_id and statement_line_id=v_debit_line
  ) then raise exception 'Professional payout bank reconciliation failed'; end if;

  -- A real payout cannot be confirmed twice or paid twice.
  v_rejected:=false;
  begin
    perform public.reevizit_admin_confirm_professional_payout(
      v_payout_id,'CI-PRO-BANK-DEBIT-1','Duplicate confirmation',v_actor,'test'
    );
  exception when others then v_rejected:=true;
  end;
  if not v_rejected then raise exception 'Duplicate professional payout confirmation was accepted'; end if;

  update public.reevizit_projects
    set status='final_payment',client_accepted_at=now()
    where id=v_project;
  v_payable_result:=public.reevizit_admin_mark_professional_payable_due(
    v_completion_payable,v_actor,'test'
  );
  if v_payable_result->'payable'->>'status'<>'due' then
    raise exception 'Completion payable did not become due after client acceptance';
  end if;

  -- The same project's net settlement proceeds cannot fund both 50% payables
  -- when the first payout has already consumed most of the attributable net.
  v_rejected:=false;
  begin
    perform public.reevizit_admin_initiate_professional_payout(
      v_completion_payable,'client_settled_funds',v_settlement,null,
      'ci-prof-payout-project-cap-01',v_actor,'test'
    );
  exception when check_violation then
    v_rejected:=true;
  end;
  if not v_rejected then
    raise exception 'Project settlement net was over-allocated across professional payouts';
  end if;

  -- Working capital is an explicit, auditable exception when client funds are not the payout source.
  v_payout_result:=public.reevizit_admin_initiate_professional_payout(
    v_completion_payable,'working_capital',null,
    'Approved to avoid an unreasonable professional payout delay',
    'ci-prof-payout-final-0001',v_actor,'test'
  );
  v_payout_id:=(v_payout_result->'payout'->>'id')::uuid;
  v_journal:=public.reevizit_admin_confirm_professional_payout(
    v_payout_id,'CI-PRO-BANK-DEBIT-2','Working-capital transfer verified',v_actor,'test'
  );
  if v_journal->'payable'->>'status'<>'paid' then
    raise exception 'Working-capital payout did not settle the completion payable';
  end if;

  select sum(l.debit),sum(l.credit) into v_debits,v_credits
  from public.reevizit_journal_entries j
  join public.reevizit_journal_lines l on l.journal_entry_id=j.id
  where j.source_type in ('professional_payable','professional_payout')
    and j.source_id in (
      select id from public.reevizit_professional_payables where assignment_id=v_assignment_id
      union all
      select id from public.reevizit_professional_payouts
        where payable_id in (select id from public.reevizit_professional_payables where assignment_id=v_assignment_id)
    )
    and j.status='posted';
  if v_debits<>1400 or v_credits<>1400 then
    raise exception 'Professional payable/payout journals do not balance to the full professional fee';
  end if;

  if (select count(*) from public.reevizit_professional_financial_events
      where entity_type='payout' and entity_id=v_payout_id and event_type='professional_payout_confirmed')<>1 then
    raise exception 'Professional financial event audit history is incomplete';
  end if;
end
$$;

rollback;
