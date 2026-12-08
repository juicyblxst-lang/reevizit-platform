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


-- Refund and provider-event controls are present after the complete finance migration set.
do $$
declare
  v_manual_refund_definition text;
  v_paystack_definition text;
  v_provider_constraint text;
begin
  if to_regprocedure('public.reevizit_admin_record_manual_refund(uuid,numeric,text,text,text,timestamptz,uuid,text)') is null then
    raise exception 'Offline refund RPC is missing';
  end if;
  if not exists(
    select 1 from pg_trigger t
    join pg_class c on c.oid=t.tgrelid
    join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='reevizit_refunds'
      and t.tgname='reevizit_refunds_accounting_post' and not t.tgisinternal
  ) then
    raise exception 'Refund accounting trigger is missing';
  end if;

  select pg_get_functiondef('public.reevizit_admin_record_manual_refund(uuid,numeric,text,text,text,timestamptz,uuid,text)'::regprocedure)
    into v_manual_refund_definition;
  if position('v_payment.consultation_id is not null' in v_manual_refund_definition)=0
    or position('request_fingerprint' in v_manual_refund_definition)=0 then
    raise exception 'Offline refund RPC does not enforce commitment protection and idempotency';
  end if;

  select pg_get_functiondef('public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamptz,boolean)'::regprocedure)
    into v_paystack_definition;
  if position('duplicate_transaction_notification' in v_paystack_definition)=0
    or position('duplicate_payment_held' in v_paystack_definition)=0
    or position('expired_invoice' in v_paystack_definition)=0 then
    raise exception 'Paystack duplicate/late-payment handling is incomplete';
  end if;

  select pg_get_constraintdef(oid) into v_provider_constraint
  from pg_constraint
  where conrelid='public.reevizit_refunds'::regclass
    and conname='reevizit_refunds_provider_check';
  if v_provider_constraint is null
    or position('manual_bank_transfer' in v_provider_constraint)=0
    or position('manual_cash' in v_provider_constraint)=0 then
    raise exception 'Manual refund providers are not enabled';
  end if;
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
  if to_regprocedure('public.reevizit_admin_cash_flow_statement(date,date)') is null then
    raise exception 'Cash-flow statement function is missing';
  end if;
  v_cash_flow:=public.reevizit_admin_cash_flow_statement(current_date-30,current_date);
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
    'public.reevizit_admin_record_paystack_settlement(text,numeric,numeric,timestamptz,text,jsonb,text,uuid)'::regprocedure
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

  if position('refunded_partially' in v_settlement_function)=0
    or position('refunded_fully' in v_settlement_function)=0 then
    raise exception 'Verified refunded payments cannot be assigned to their original settlement';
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
  if to_regprocedure('public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text)') is null then
    raise exception 'Consultation checkout does not require the versioned commitment acceptance';
  end if;
  if to_regprocedure('public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text)') is not null then
    raise exception 'Legacy consultation checkout signature remains callable';
  end if;
end $$;
