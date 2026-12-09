-- Run after applying the accounting foundation and receipt-allocation correction migrations.
-- All fixtures are rolled back. Validates balanced posting, immutability, reversal netting,
-- and full accounting of underpaid and overpaid verified receipts.

begin;

do $$
declare
  v_source uuid:=gen_random_uuid();
  v_posted jsonb;
  v_retry jsonb;
  v_conflict boolean:=false;
  v_entry_id uuid;
  v_reversal jsonb;
  v_balance numeric(20,2);
  v_rejected boolean:=false;

  v_under_consultation_id uuid;
  v_under_payment_id uuid;
  v_under_reference text:='TEST-UNDER-'||replace(gen_random_uuid()::text,'-','');

  v_over_consultation_id uuid;
  v_over_payment_id uuid;
  v_over_reference text:='TEST-OVER-'||replace(gen_random_uuid()::text,'-','');

  v_cash numeric(20,2);
  v_unapplied numeric(20,2);
  v_commitment numeric(20,2);
begin
  v_posted:=public.reevizit_post_journal(
    'accounting_test',v_source,'balanced_test','Accounting invariant test','NGN',
    jsonb_build_array(
      jsonb_build_object('account_code','1000','debit',1250,'credit',0,'memo','test debit'),
      jsonb_build_object('account_code','4000','debit',0,'credit',1250,'memo','test credit')
    ),now(),null,'{"test":true}'::jsonb
  );
  v_entry_id:=(v_posted->'entry'->>'id')::uuid;

  -- Exact retry must reuse the original journal.
  v_retry:=public.reevizit_post_journal(
    'accounting_test',v_source,'balanced_test','Accounting invariant test','NGN',
    jsonb_build_array(
      jsonb_build_object('account_code','1000','debit',1250,'credit',0,'memo','test debit'),
      jsonb_build_object('account_code','4000','debit',0,'credit',1250,'memo','test credit')
    ),now(),null,'{"test":true}'::jsonb
  );
  if coalesce((v_retry->>'reused')::boolean,false) is not true
    or (v_retry->'entry'->>'id')::uuid<>v_entry_id then
    raise exception 'Exact journal retry did not reuse the original entry';
  end if;

  -- Same source/event with different accounting payload must fail closed.
  begin
    perform public.reevizit_post_journal(
      'accounting_test',v_source,'balanced_test','Accounting invariant test','NGN',
      jsonb_build_array(
        jsonb_build_object('account_code','1000','debit',1250,'credit',0,'memo','changed memo'),
        jsonb_build_object('account_code','4000','debit',0,'credit',1250,'memo','test credit')
      ),now(),null,'{"test":true}'::jsonb
    );
  exception when unique_violation then
    v_conflict:=true;
  end;
  if not v_conflict then
    raise exception 'Conflicting journal retry was silently accepted';
  end if;

  -- Null source IDs still deduplicate by source_type/source_event.
  v_retry:=public.reevizit_post_journal(
    'accounting_null_source_test',null,'balanced_test','Null-source idempotency test','NGN',
    jsonb_build_array(
      jsonb_build_object('account_code','1000','debit',1250,'credit',0,'memo','test debit'),
      jsonb_build_object('account_code','4000','debit',0,'credit',1250,'memo','test credit')
    ),now(),null,'{"test":true}'::jsonb
  );
  if coalesce((v_retry->>'reused')::boolean,false) then
    raise exception 'Unexpected first null-source journal was reused';
  end if;
  v_retry:=public.reevizit_post_journal(
    'accounting_null_source_test',null,'balanced_test','Null-source idempotency test','NGN',
    jsonb_build_array(
      jsonb_build_object('account_code','1000','debit',1250,'credit',0,'memo','test debit'),
      jsonb_build_object('account_code','4000','debit',0,'credit',1250,'memo','test credit')
    ),now(),null,'{"test":true}'::jsonb
  );
  if coalesce((v_retry->>'reused')::boolean,false) is not true then
    raise exception 'Null-source exact retry did not reuse the original entry';
  end if;

  v_conflict:=false;
  begin
    perform public.reevizit_post_journal(
      'accounting_null_source_test',null,'balanced_test','Null-source idempotency test','NGN',
      jsonb_build_array(
        jsonb_build_object('account_code','1000','debit',1250,'credit',0,'memo','changed memo'),
        jsonb_build_object('account_code','4000','debit',0,'credit',1250,'memo','test credit')
      ),now(),null,'{"test":true}'::jsonb
    );
  exception when unique_violation then
    v_conflict:=true;
  end;
  if not v_conflict then
    raise exception 'Conflicting null-source journal retry was silently accepted';
  end if;
  if (v_posted->>'debits')::numeric<>(v_posted->>'credits')::numeric then
    raise exception 'Balanced journal totals differ';
  end if;

  begin
    perform public.reevizit_post_journal(
      'accounting_test',gen_random_uuid(),'unbalanced_test','Unbalanced journal must fail','NGN',
      jsonb_build_array(
        jsonb_build_object('account_code','1000','debit',100,'credit',0),
        jsonb_build_object('account_code','4000','debit',0,'credit',90)
      ),now(),null,'{"test":true}'::jsonb
    );
  exception when check_violation then
    v_rejected:=true;
  end;
  if not v_rejected then raise exception 'Unbalanced journal was not rejected'; end if;

  begin
    update public.reevizit_journal_lines set memo='tampered' where journal_entry_id=v_entry_id;
    raise exception 'Posted journal lines were mutable';
  exception when sqlstate '55000' then
    null;
  end;

  v_reversal:=public.reevizit_reverse_journal(v_entry_id,'Automated invariant test',null);
  select sum(l.debit-l.credit) into v_balance
  from public.reevizit_journal_lines l
  join public.reevizit_journal_entries j on j.id=l.journal_entry_id
  where j.status in ('posted','reversed') and l.currency='NGN'
    and (j.id=v_entry_id or j.reversal_of=v_entry_id)
    and l.account_id=(select id from public.reevizit_accounts where account_code='1000');
  if coalesce(v_balance,0)<>0 then
    raise exception 'Reversal did not net the account to zero: %',v_balance;
  end if;

  insert into public.reevizit_consultations(
    reference,client_email,starting_value_usd,commitment_fee_usd,commitment_fee_ngn,
    fx_rate_value,fx_rate_source,fx_rate_observed_at
  ) values (
    'TEST-'||replace(gen_random_uuid()::text,'-',''),'accounting-under@example.invalid',
    100,10,15000,1500,'accounting_invariant_test',now()
  ) returning id into v_under_consultation_id;

  insert into public.reevizit_payments(
    invoice_id,attempt_id,provider,provider_transaction_id,provider_reference,
    currency,amount_received,amount_applied,status,received_at,confirmed_at,raw_event_id,consultation_id
  ) values (
    null,null,'paystack',null,v_under_reference,'NGN',12000,0,'exception_review',now(),now(),null,v_under_consultation_id
  ) returning id into v_under_payment_id;

  select coalesce(sum(l.debit),0) into v_cash
  from public.reevizit_journal_lines l
  join public.reevizit_journal_entries j on j.id=l.journal_entry_id
  join public.reevizit_accounts a on a.id=l.account_id
  where j.source_type='payment' and j.source_id=v_under_payment_id and a.account_code='1020';

  select coalesce(sum(l.credit),0) into v_unapplied
  from public.reevizit_journal_lines l
  join public.reevizit_journal_entries j on j.id=l.journal_entry_id
  join public.reevizit_accounts a on a.id=l.account_id
  where j.source_type='payment' and j.source_id=v_under_payment_id and a.account_code='2010';

  select coalesce(sum(l.credit),0) into v_commitment
  from public.reevizit_journal_lines l
  join public.reevizit_journal_entries j on j.id=l.journal_entry_id
  join public.reevizit_accounts a on a.id=l.account_id
  where j.source_type='payment' and j.source_id=v_under_payment_id and a.account_code='2000';

  if v_cash<>12000 or v_unapplied<>12000 or v_commitment<>0 then
    raise exception 'Underpayment accounting incorrect: cash %, unapplied %, commitment %',
      v_cash,v_unapplied,v_commitment;
  end if;

  insert into public.reevizit_consultations(
    reference,client_email,starting_value_usd,commitment_fee_usd,commitment_fee_ngn,
    fx_rate_value,fx_rate_source,fx_rate_observed_at
  ) values (
    'TEST-'||replace(gen_random_uuid()::text,'-',''),'accounting-over@example.invalid',
    100,10,10000,1000,'accounting_invariant_test',now()
  ) returning id into v_over_consultation_id;

  insert into public.reevizit_payments(
    invoice_id,attempt_id,provider,provider_transaction_id,provider_reference,
    currency,amount_received,amount_applied,status,received_at,confirmed_at,raw_event_id,consultation_id
  ) values (
    null,null,'paystack',null,v_over_reference,'NGN',12000,10000,'confirmed',now(),now(),null,v_over_consultation_id
  ) returning id into v_over_payment_id;

  select coalesce(sum(l.debit),0) into v_cash
  from public.reevizit_journal_lines l
  join public.reevizit_journal_entries j on j.id=l.journal_entry_id
  join public.reevizit_accounts a on a.id=l.account_id
  where j.source_type='payment' and j.source_id=v_over_payment_id and a.account_code='1020';

  select coalesce(sum(l.credit),0) into v_unapplied
  from public.reevizit_journal_lines l
  join public.reevizit_journal_entries j on j.id=l.journal_entry_id
  join public.reevizit_accounts a on a.id=l.account_id
  where j.source_type='payment' and j.source_id=v_over_payment_id and a.account_code='2010';

  select coalesce(sum(l.credit),0) into v_commitment
  from public.reevizit_journal_lines l
  join public.reevizit_journal_entries j on j.id=l.journal_entry_id
  join public.reevizit_accounts a on a.id=l.account_id
  where j.source_type='payment' and j.source_id=v_over_payment_id and a.account_code='2000';

  if v_cash<>12000 or v_unapplied<>2000 or v_commitment<>10000 then
    raise exception 'Overpayment accounting incorrect: cash %, unapplied %, commitment %',
      v_cash,v_unapplied,v_commitment;
  end if;
end
$$;


-- USDT posts only to its own chart of accounts and remains separate from USD.
do $$
declare
  v_source uuid:=gen_random_uuid();
  v_result jsonb;
  v_usdt_balance numeric(20,2);
  v_usd_balance numeric(20,2);
begin
  if public.reevizit_account_code_for_currency('1000','USDT')<>'10000'
    or public.reevizit_account_code_for_currency('1000','USD')<>'6000' then
    raise exception 'Currency account mapping is incorrect';
  end if;

  v_result:=public.reevizit_post_journal(
    'accounting_test',v_source,'usdt_separate_currency_test',
    'USDT must remain a separate accounting currency','USDT',
    jsonb_build_array(
      jsonb_build_object('account_code','10000','debit',12.34,'credit',0,'memo','USDT test debit'),
      jsonb_build_object('account_code','14000','debit',0,'credit',12.34,'memo','USDT test credit')
    ),now(),null,'{"test":true}'::jsonb
  );

  select coalesce(sum(l.debit),0) into v_usdt_balance
  from public.reevizit_journal_lines l
  join public.reevizit_journal_entries j on j.id=l.journal_entry_id
  where j.source_type='accounting_test' and j.source_id=v_source
    and j.currency='USDT' and l.account_id=(
      select id from public.reevizit_accounts where account_code='10000' and currency='USDT'
    );

  select coalesce(sum(l.debit),0) into v_usd_balance
  from public.reevizit_journal_lines l
  join public.reevizit_journal_entries j on j.id=l.journal_entry_id
  where j.source_type='accounting_test' and j.source_id=v_source and j.currency='USD';

  if v_usdt_balance<>12.34 or v_usd_balance<>0 then
    raise exception 'USDT journal leaked into USD or did not post correctly';
  end if;
end
$$;


-- Refund functionality and its schema are absent from Reevizit.
do $$
declare
  v_reconciliation jsonb;
  v_finance jsonb;
begin
  if to_regprocedure('public.reevizit_admin_record_manual_refund(uuid,numeric,text,text,text,timestamptz,uuid,text)') is not null
    or to_regprocedure('public.reevizit_admin_create_paystack_refund(uuid,numeric,text,uuid,text)') is not null
    or to_regprocedure('public.reevizit_process_paystack_refund_event(text,text,text,text,text,numeric,text,text)') is not null then
    raise exception 'A refund RPC remains installed';
  end if;
  if to_regclass('public.reevizit_refunds') is not null then
    raise exception 'Refund table must be absent from Reevizit';
  end if;
  if exists(select 1 from information_schema.columns
    where table_schema='public' and column_name='matched_refund_id') then
    raise exception 'Refund-specific statement matching column remains';
  end if;
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prokind='f' and pg_get_functiondef(p.oid) ilike '%refund%') then
    raise exception 'A database function still contains refund workflow or policy logic';
  end if;
  v_reconciliation:=public.reevizit_admin_financial_reconciliation('test');
  if v_reconciliation->'summary' ? 'refunds' or v_reconciliation->'summary' ? 'pending_refunds' then
    raise exception 'Financial reconciliation still reports refunds';
  end if;
  v_finance:=public.reevizit_admin_finance_summary(now()-interval '1 day',now()+interval '1 day','test');
  if exists(select 1 from jsonb_array_elements(v_finance->'currencies') c where c ? 'refunded') then
    raise exception 'Finance summary still reports refunds';
  end if;
end
$$;

-- Paystack test/live accounting separation is enforced in storage and reports.
do $$
begin
  if not exists(select 1 from information_schema.columns
    where table_schema='public' and table_name='reevizit_payments' and column_name='environment')
    or not exists(select 1 from information_schema.columns
    where table_schema='public' and table_name='reevizit_payment_attempts' and column_name='environment')
    or not exists(select 1 from information_schema.columns
    where table_schema='public' and table_name='reevizit_payment_events' and column_name='environment')
    or not exists(select 1 from information_schema.columns
    where table_schema='public' and table_name='reevizit_receipts' and column_name='environment')
    or not exists(select 1 from information_schema.columns
    where table_schema='public' and table_name='reevizit_journal_entries' and column_name='environment')
    or not exists(select 1 from information_schema.columns
    where table_schema='public' and table_name='reevizit_invoices' and column_name='environment')
    or not exists(select 1 from information_schema.columns
    where table_schema='public' and table_name='reevizit_expenses' and column_name='environment')
    or not exists(select 1 from information_schema.columns
    where table_schema='public' and table_name='reevizit_paystack_invoice_verifications' and column_name='environment') then
    raise exception 'Environment tagging is missing from one or more financial source tables';
  end if;
  if to_regclass('public.reevizit_trial_balance_test') is null
    or to_regclass('public.reevizit_profit_and_loss_test') is null then
    raise exception 'Sandbox trial balance and P&L views are missing';
  end if;
  if to_regprocedure('public.reevizit_admin_finance_summary(timestamptz,timestamptz,text)') is null
    or to_regprocedure('public.reevizit_admin_cash_flow_statement(date,date,text)') is null
    or to_regprocedure('public.reevizit_admin_balance_sheet(date,text)') is null
    or to_regprocedure('public.reevizit_admin_accounts_receivable_aging(date,text)') is null
    or to_regprocedure('public.reevizit_admin_accounting_reconciliation(text)') is null
    or to_regprocedure('public.reevizit_admin_financial_reconciliation(text)') is null then
    raise exception 'Environment-aware finance report functions are missing';
  end if;
  if has_function_privilege('service_role','public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamptz,boolean)','EXECUTE')
    or has_function_privilege('service_role','public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text)','EXECUTE') then
    raise exception 'A legacy unscoped Paystack RPC remains executable by the service role';
  end if;
end
$$;

-- Environment provenance cannot be changed after a record is created.
do $$
declare v_project_id uuid; v_rejected boolean:=false;
begin
  insert into public.reevizit_projects(project_number,client_name,client_email,title,status)
  values('CI-ENV-IMMUTABLE-'||replace(gen_random_uuid()::text,'-',''),
    'Environment Test','environment-test@example.invalid','Environment immutability fixture','awaiting_payment')
  returning id into v_project_id;
  begin
    update public.reevizit_projects set environment='live' where id=v_project_id;
  exception when check_violation then
    v_rejected:=true;
  end;
  if not v_rejected then raise exception 'A financial record environment could be reclassified after creation'; end if;
end
$$;

-- Provider settlement ingestion and journal-derived cash-flow reporting are installed.
do $$
declare
  v_cash_flow jsonb;
begin
  if to_regclass('public.reevizit_paystack_settlement_ingestions') is null then
    raise exception 'Paystack settlement ingestion register is missing';
  end if;
  if to_regprocedure('public.reevizit_admin_cash_flow_statement(date,date,text)') is null then
    raise exception 'Cash-flow statement function is missing';
  end if;
  v_cash_flow:=public.reevizit_admin_cash_flow_statement(current_date-30,current_date,'test');
  if v_cash_flow->>'basis'<>'posted_journal_cash_accounts'
    or jsonb_typeof(v_cash_flow->'currencies')<>'array'
    or jsonb_typeof(v_cash_flow->'categories')<>'array'
    or jsonb_typeof(v_cash_flow->'monthly')<>'array'
    or coalesce(v_cash_flow->>'opening_balance_note','')='' then
    raise exception 'Cash-flow report is missing required ledger-derived sections';
  end if;
end
$$;

-- Settlement review closure is available and remains separate from accounting posting.
do $$
begin
  if to_regprocedure('public.reevizit_admin_skip_paystack_settlement_ingestion(uuid,text,uuid)') is null then
    raise exception 'Settlement ingestion review closure function is missing';
  end if;
  if not exists(
    select 1 from information_schema.columns
    where table_schema='public' and table_name='reevizit_paystack_settlement_ingestions'
      and column_name='reviewed_by'
  ) or not exists(
    select 1 from information_schema.columns
    where table_schema='public' and table_name='reevizit_paystack_settlement_ingestions'
      and column_name='reviewed_at'
  ) then
    raise exception 'Settlement ingestion review metadata is missing';
  end if;
end
$$;

-- A recorded Paystack settlement must have exactly one journal writer: its AFTER INSERT trigger.
do $settlement_trigger_test$
declare
  v_settlement_function text;
  v_trigger_function text;
begin
  select pg_get_functiondef(
    'public.reevizit_admin_record_paystack_settlement(text,numeric,numeric,timestamptz,text,jsonb,text,uuid,text)'::regprocedure
  ) into v_settlement_function;
  select pg_get_functiondef(
    'public.reevizit_account_for_paystack_settlement()'::regprocedure
  ) into v_trigger_function;

  if position('reevizit_post_journal' in v_settlement_function)>0 then
    raise exception 'Settlement RPC must not duplicate the journal written by its insert trigger';
  end if;
  if position('reevizit_post_journal' in v_trigger_function)=0
    or position('paystack_settlement' in v_trigger_function)=0
    or position('1010' in v_trigger_function)=0
    or position('5010' in v_trigger_function)=0
    or position('1020' in v_trigger_function)=0 then
    raise exception 'Paystack settlement accounting trigger does not post bank, fee and clearing lines';
  end if;
  if not exists (
    select 1 from pg_trigger
    where tgrelid='public.reevizit_paystack_settlements'::regclass
      and tgfoid='public.reevizit_account_for_paystack_settlement()'::regprocedure
      and not tgisinternal and tgenabled<>'D'
  ) then
    raise exception 'Paystack settlement accounting trigger is missing or disabled';
  end if;

  if position('refunded_partially' in v_settlement_function)>0
    or position('refunded_fully' in v_settlement_function)>0 then
    raise exception 'Refunded payment statuses remain eligible for Paystack settlement';
  end if;
end
$settlement_trigger_test$;

rollback;


-- Consultation checkout must persist the exact terms version accepted by the customer.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='reevizit_payment_attempts'
      and column_name='commitment_terms_version'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='reevizit_payment_attempts'
      and column_name='commitment_terms_accepted_at'
  ) then
    raise exception 'Consultation commitment acceptance evidence columns are missing';
  end if;
  if to_regprocedure('public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text,text)') is null then
    raise exception 'Consultation checkout does not require the versioned commitment acceptance';
  end if;
  if has_function_privilege('service_role','public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text)','EXECUTE') then
    raise exception 'Legacy consultation checkout signature remains callable';
  end if;
end $$;
