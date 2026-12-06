-- Reevizit manual receipt capture and statement/settlement reconciliation foundation.
-- No existing payment, expense or statement history is backfilled.

alter table public.reevizit_payments
  drop constraint if exists reevizit_payments_provider_check;
alter table public.reevizit_payments
  add constraint reevizit_payments_provider_check
  check (provider in ('paystack','crypto_manual','manual_bank_transfer','manual_cash','manual_pos','manual_other'));

create table if not exists public.reevizit_bank_statement_imports (
  id uuid primary key default gen_random_uuid(),
  import_reference text not null unique,
  account_code text not null references public.reevizit_accounts(account_code),
  currency text not null check (currency in ('NGN','USD')),
  statement_from date,
  statement_to date,
  source_filename text,
  imported_by uuid,
  imported_at timestamptz not null default now(),
  row_count integer not null default 0 check (row_count>=0),
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.reevizit_bank_statement_lines (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references public.reevizit_bank_statement_imports(id) on delete restrict,
  transaction_date timestamptz not null,
  currency text not null check (currency in ('NGN','USD')),
  direction text not null check (direction in ('credit','debit')),
  amount numeric(20,2) not null check (amount>0),
  reference text,
  description text,
  external_transaction_id text,
  match_status text not null default 'unmatched' check (match_status in ('unmatched','matched','ignored')),
  matched_payment_id uuid references public.reevizit_payments(id),
  matched_refund_id uuid references public.reevizit_refunds(id),
  matched_at timestamptz,
  matched_by uuid,
  created_at timestamptz not null default now(),
  constraint reevizit_statement_line_one_match check (
    not (matched_payment_id is not null and matched_refund_id is not null)
  )
);

create unique index if not exists reevizit_statement_external_tx_unique
 on public.reevizit_bank_statement_lines(import_id,external_transaction_id)
 where external_transaction_id is not null;
create index if not exists reevizit_statement_unmatched_idx
 on public.reevizit_bank_statement_lines(match_status,transaction_date);
create index if not exists reevizit_statement_reference_idx
 on public.reevizit_bank_statement_lines(reference);

create table if not exists public.reevizit_paystack_settlements (
  id uuid primary key default gen_random_uuid(),
  settlement_reference text not null unique,
  currency text not null check (currency='NGN'),
  gross_amount numeric(20,2) not null check (gross_amount>0),
  fees_amount numeric(20,2) not null default 0 check (fees_amount>=0),
  net_amount numeric(20,2) not null check (net_amount>=0),
  settled_at timestamptz not null,
  bank_reference text,
  bank_statement_line_id uuid references public.reevizit_bank_statement_lines(id),
  status text not null default 'recorded' check (status in ('recorded','matched','review_required')),
  recorded_by uuid,
  created_at timestamptz not null default now(),
  notes text,
  constraint reevizit_settlement_net_check check (gross_amount-fees_amount=net_amount)
);

create table if not exists public.reevizit_paystack_settlement_payments (
  settlement_id uuid not null references public.reevizit_paystack_settlements(id) on delete restrict,
  payment_id uuid not null references public.reevizit_payments(id) on delete restrict,
  allocated_gross numeric(20,2) not null check (allocated_gross>0),
  primary key(settlement_id,payment_id)
);

create unique index if not exists reevizit_settlement_payment_once_uidx
  on public.reevizit_paystack_settlement_payments(payment_id);

create or replace function public.reevizit_admin_record_manual_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_currency text,
  p_method text,
  p_reference text,
  p_received_at timestamptz,
  p_notes text default null,
  p_actor_user_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_invoice public.reevizit_invoices;
  v_payment public.reevizit_payments;
  v_receipt public.reevizit_receipts;
  v_provider text;
  v_reference text;
  v_balance numeric(20,2);
begin
  if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2)
    or p_currency is null or p_currency not in ('NGN','USD')
    or p_method is null or p_method not in ('bank_transfer','cash','pos','other')
    or (p_reference is not null and length(btrim(p_reference))>160)
    or (p_notes is not null and length(p_notes)>2000)
    or p_received_at is null then
    raise exception 'Invalid manual payment details' using errcode='22023';
  end if;
  select * into v_invoice from public.reevizit_invoices where id=p_invoice_id for update;
  if not found or v_invoice.status not in ('issued','partially_paid','overdue') then
    raise exception 'Invoice is not open for payment' using errcode='23514';
  end if;
  if v_invoice.currency<>p_currency then
    raise exception 'Payment currency must match invoice currency' using errcode='23514';
  end if;
  v_balance:=v_invoice.total-v_invoice.amount_paid;
  if p_amount>v_balance then
    raise exception 'Payment exceeds the outstanding invoice balance' using errcode='23514';
  end if;
  v_provider:='manual_'||p_method;
  v_reference:=coalesce(nullif(btrim(p_reference),''),'MANUAL-'||replace(gen_random_uuid()::text,'-',''));
  if exists(select 1 from public.reevizit_payments where provider=v_provider and provider_reference=v_reference) then
    raise exception 'This manual payment reference has already been recorded' using errcode='23505';
  end if;

  insert into public.reevizit_payments(
    invoice_id,attempt_id,provider,provider_transaction_id,provider_reference,currency,
    amount_received,amount_applied,status,received_at,confirmed_at,raw_event_id
  ) values (
    p_invoice_id,null,v_provider,null,v_reference,p_currency,p_amount,p_amount,
    'confirmed',p_received_at,p_received_at,null
  ) returning * into v_payment;

  update public.reevizit_invoices
    set amount_paid=amount_paid+p_amount,
      status=case when amount_paid+p_amount>=total then 'paid' else 'partially_paid' end,
      updated_at=now()
    where id=p_invoice_id;

  insert into public.reevizit_receipts(
    receipt_number,payment_id,invoice_id,consultation_id,currency,amount,issued_by
  ) values (
    'RCT-'||to_char(p_received_at,'YYYY')||'-'||lpad(nextval('public.reevizit_receipt_ref_seq')::text,6,'0'),
    v_payment.id,p_invoice_id,null,p_currency,p_amount,p_actor_user_id
  ) returning * into v_receipt;

  insert into public.reevizit_financial_activity(entity_type,entity_id,event_type,metadata,actor_user_id)
  values('payment',v_payment.id,'manual_payment_recorded',
    jsonb_build_object('method',p_method,'reference',v_reference,'notes',p_notes,'amount',p_amount,'currency',p_currency),
    p_actor_user_id);

  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('manual_payment_recorded','payment',v_payment.id::text,
    jsonb_build_object('invoice_id',p_invoice_id,'receipt_number',v_receipt.receipt_number,'amount',p_amount,'currency',p_currency,'method',p_method),
    p_actor_user_id);

  return jsonb_build_object('payment',to_jsonb(v_payment),'receipt',to_jsonb(v_receipt));
end $$;

create or replace function public.reevizit_admin_match_statement_line(
  p_statement_line_id uuid,
  p_payment_id uuid,
  p_refund_id uuid,
  p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_line public.reevizit_bank_statement_lines;
  v_payment public.reevizit_payments;
  v_refund public.reevizit_refunds;
begin
  select * into v_line from public.reevizit_bank_statement_lines where id=p_statement_line_id for update;
  if not found or v_line.match_status<>'unmatched' then
    raise exception 'Statement line is not available for matching' using errcode='23514';
  end if;
  if (p_payment_id is null)=(p_refund_id is null) then
    raise exception 'Choose exactly one payment or refund' using errcode='22023';
  end if;
  if p_payment_id is not null then
    select * into v_payment from public.reevizit_payments where id=p_payment_id;
    if not found or v_line.direction<>'credit' or v_line.currency<>v_payment.currency
      or v_line.amount<>v_payment.amount_received
      or (v_line.reference is not null and v_line.reference not in (v_payment.provider_reference, v_payment.provider_transaction_id)) then
      raise exception 'Statement line does not match the selected payment' using errcode='23514';
    end if;
  else
    select * into v_refund from public.reevizit_refunds where id=p_refund_id;
    if not found or v_line.direction<>'debit' or v_line.currency<>v_refund.currency
      or v_line.amount<>v_refund.amount
      or (v_line.reference is not null and v_line.reference not in (v_refund.provider_refund_reference,v_refund.provider_refund_id)) then
      raise exception 'Statement line does not match the selected refund' using errcode='23514';
    end if;
  end if;
  update public.reevizit_bank_statement_lines set
    match_status='matched',matched_payment_id=p_payment_id,matched_refund_id=p_refund_id,
    matched_at=now(),matched_by=p_actor_user_id
  where id=p_statement_line_id returning * into v_line;
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('bank_statement_line_matched','bank_statement_line',v_line.id::text,
    jsonb_build_object('payment_id',p_payment_id,'refund_id',p_refund_id,'amount',v_line.amount,'currency',v_line.currency),
    p_actor_user_id);
  return to_jsonb(v_line);
end $$;

create or replace function public.reevizit_admin_record_paystack_settlement(
  p_settlement_reference text,
  p_gross_amount numeric,
  p_fees_amount numeric,
  p_settled_at timestamptz,
  p_bank_reference text,
  p_payment_allocations jsonb,
  p_notes text,
  p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_settlement public.reevizit_paystack_settlements;
  v_item jsonb;
  v_payment public.reevizit_payments;
  v_total numeric(20,2):=0;
begin
  if length(btrim(coalesce(p_settlement_reference,''))) not between 3 and 160
    or p_gross_amount is null or p_gross_amount<=0 or p_gross_amount<>round(p_gross_amount,2)
    or p_fees_amount is null or p_fees_amount<0 or p_fees_amount>p_gross_amount
    or p_fees_amount<>round(p_fees_amount,2) or p_settled_at is null
    or jsonb_typeof(p_payment_allocations)<>'array'
    or jsonb_array_length(p_payment_allocations)=0 or jsonb_array_length(p_payment_allocations)>500
    or (p_notes is not null and length(p_notes)>2000) then
    raise exception 'Invalid Paystack settlement details' using errcode='22023';
  end if;
  if exists(select 1 from public.reevizit_paystack_settlements where settlement_reference=p_settlement_reference) then
    raise exception 'Settlement reference already exists' using errcode='23505';
  end if;

  insert into public.reevizit_paystack_settlements(
    settlement_reference,currency,gross_amount,fees_amount,net_amount,settled_at,bank_reference,recorded_by,notes
  ) values (
    btrim(p_settlement_reference),'NGN',p_gross_amount,p_fees_amount,p_gross_amount-p_fees_amount,
    p_settled_at,nullif(btrim(p_bank_reference),''),p_actor_user_id,p_notes
  ) returning * into v_settlement;

  for v_item in select value from jsonb_array_elements(p_payment_allocations) loop
    select * into v_payment from public.reevizit_payments
      where id=(v_item->>'payment_id')::uuid and provider='paystack'
        and currency='NGN' and status in ('confirmed','exception_review');
    if not found then raise exception 'Settlement contains an unknown or ineligible payment' using errcode='23503'; end if;
    if (v_item->>'allocated_gross')::numeric<=0
      or (v_item->>'allocated_gross')::numeric<>round((v_item->>'allocated_gross')::numeric,2)
      or (v_item->>'allocated_gross')::numeric>v_payment.amount_received
      or exists(select 1 from public.reevizit_paystack_settlement_payments where payment_id=v_payment.id) then
      raise exception 'Invalid or already allocated settlement payment' using errcode='23514';
    end if;
    insert into public.reevizit_paystack_settlement_payments(settlement_id,payment_id,allocated_gross)
      values(v_settlement.id,v_payment.id,(v_item->>'allocated_gross')::numeric);
    v_total:=v_total+(v_item->>'allocated_gross')::numeric;
  end loop;
  if v_total<>p_gross_amount then
    raise exception 'Settlement payment allocations (%) must equal gross amount (%)',v_total,p_gross_amount using errcode='23514';
  end if;
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('paystack_settlement_recorded','paystack_settlement',v_settlement.id::text,
    jsonb_build_object('gross_amount',p_gross_amount,'fees_amount',p_fees_amount,'net_amount',v_settlement.net_amount,'payment_count',jsonb_array_length(p_payment_allocations)),
    p_actor_user_id);
  return to_jsonb(v_settlement);
end $$;

alter table public.reevizit_bank_statement_imports enable row level security;
alter table public.reevizit_bank_statement_lines enable row level security;
alter table public.reevizit_paystack_settlements enable row level security;
alter table public.reevizit_paystack_settlement_payments enable row level security;
revoke all on public.reevizit_bank_statement_imports,public.reevizit_bank_statement_lines,
  public.reevizit_paystack_settlements,public.reevizit_paystack_settlement_payments from anon,authenticated;
grant all on public.reevizit_bank_statement_imports,public.reevizit_bank_statement_lines,
  public.reevizit_paystack_settlements,public.reevizit_paystack_settlement_payments to service_role;

revoke all on function public.reevizit_admin_record_manual_payment(uuid,numeric,text,text,text,timestamptz,text,uuid) from public,anon,authenticated;
revoke all on function public.reevizit_admin_match_statement_line(uuid,uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.reevizit_admin_record_paystack_settlement(text,numeric,numeric,timestamptz,text,jsonb,text,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_record_manual_payment(uuid,numeric,text,text,text,timestamptz,text,uuid) to service_role;
grant execute on function public.reevizit_admin_match_statement_line(uuid,uuid,uuid,uuid) to service_role;
grant execute on function public.reevizit_admin_record_paystack_settlement(text,numeric,numeric,timestamptz,text,jsonb,text,uuid) to service_role;


-- Expense accounting is explicit: historical/current expenses stay unposted until an admin
-- identifies whether they are unpaid or already paid. No cash movement is inferred.
alter table public.reevizit_expenses
  add column if not exists payment_status text not null default 'unrecorded'
    check (payment_status in ('unrecorded','unpaid','paid')),
  add column if not exists payment_method text,
  add column if not exists payment_reference text,
  add column if not exists paid_at timestamptz;

create or replace function public.reevizit_admin_set_expense_payment_status(
  p_expense_id uuid,
  p_payment_status text,
  p_payment_method text,
  p_payment_reference text,
  p_paid_at timestamptz,
  p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_expense public.reevizit_expenses;
  v_expense_account text;
  v_payable_account text;
  v_cash_account text;
  v_lines jsonb;
  v_event text;
begin
  if p_payment_status not in ('unpaid','paid')
    or (p_payment_status='paid' and p_payment_method not in ('bank_transfer','cash','pos','other'))
    or (p_payment_status='paid' and p_paid_at is null)
    or (p_payment_reference is not null and length(p_payment_reference)>160) then
    raise exception 'Invalid expense settlement details' using errcode='22023';
  end if;
  select * into v_expense from public.reevizit_expenses where id=p_expense_id for update;
  if not found then raise exception 'Expense not found' using errcode='P0002'; end if;
  if v_expense.payment_status='paid' then
    raise exception 'A paid expense cannot be changed; record a correcting journal entry' using errcode='55000';
  end if;
  if v_expense.payment_status=p_payment_status then
    raise exception 'Expense already has this payment status' using errcode='23505';
  end if;

  v_expense_account:=case when v_expense.currency='NGN' then '5000' else '9100' end;
  v_payable_account:=case when v_expense.currency='NGN' then '2020' else '7020' end;
  v_cash_account:=case
    when v_expense.currency='NGN' and p_payment_method='cash' then '1000'
    when v_expense.currency='USD' and p_payment_method='cash' then '6000'
    when v_expense.currency='NGN' then '1010' else '6010' end;

  if v_expense.payment_status='unrecorded' and p_payment_status='unpaid' then
    v_lines:=jsonb_build_array(
      jsonb_build_object('account_code',v_expense_account,'debit',v_expense.amount,'credit',0,'memo',v_expense.description),
      jsonb_build_object('account_code',v_payable_account,'debit',0,'credit',v_expense.amount,'memo','Expense payable')
    );
    v_event:='expense_accrued';
  elsif v_expense.payment_status='unrecorded' and p_payment_status='paid' then
    v_lines:=jsonb_build_array(
      jsonb_build_object('account_code',v_expense_account,'debit',v_expense.amount,'credit',0,'memo',v_expense.description),
      jsonb_build_object('account_code',v_cash_account,'debit',0,'credit',v_expense.amount,'memo','Expense paid')
    );
    v_event:='expense_paid';
  elsif v_expense.payment_status='unpaid' and p_payment_status='paid' then
    v_lines:=jsonb_build_array(
      jsonb_build_object('account_code',v_payable_account,'debit',v_expense.amount,'credit',0,'memo','Settle expense payable'),
      jsonb_build_object('account_code',v_cash_account,'debit',0,'credit',v_expense.amount,'memo','Expense payment')
    );
    v_event:='expense_payable_settled';
  else
    raise exception 'Unsupported expense payment transition' using errcode='23514';
  end if;

  perform public.reevizit_post_journal(
    'expense',v_expense.id,v_event,'Expense: '||v_expense.description,
    v_expense.currency,v_lines,
    case when p_payment_status='paid' then p_paid_at else (v_expense.incurred_at::timestamptz) end,
    p_actor_user_id,
    jsonb_build_object('expense_reference',v_expense.expense_reference,'category',v_expense.category,
      'payment_status',p_payment_status,'payment_method',p_payment_method,'payment_reference',p_payment_reference)
  );

  update public.reevizit_expenses set payment_status=p_payment_status,
    payment_method=case when p_payment_status='paid' then p_payment_method else null end,
    payment_reference=case when p_payment_status='paid' then nullif(btrim(p_payment_reference),'') else null end,
    paid_at=case when p_payment_status='paid' then p_paid_at else null end
  where id=p_expense_id returning * into v_expense;

  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('expense_payment_status_changed','expense',v_expense.id::text,
    jsonb_build_object('payment_status',p_payment_status,'payment_method',p_payment_method,'payment_reference',p_payment_reference),
    p_actor_user_id);
  return to_jsonb(v_expense);
end $$;

-- A Paystack settlement clears gross processor funds, records fees as an expense,
-- and recognizes the net deposit in the NGN bank account.
create or replace function public.reevizit_account_for_paystack_settlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_lines jsonb;
begin
  v_lines:=jsonb_build_array(
    jsonb_build_object('account_code','1010','debit',new.net_amount,'credit',0,'memo','Paystack settlement deposited'),
    jsonb_build_object('account_code','5010','debit',new.fees_amount,'credit',0,'memo','Paystack processing fees'),
    jsonb_build_object('account_code','1020','debit',0,'credit',new.gross_amount,'memo','Paystack clearing released')
  );
  -- A zero-fee settlement needs only the two non-zero lines.
  if new.fees_amount=0 then
    v_lines:=jsonb_build_array(
      jsonb_build_object('account_code','1010','debit',new.net_amount,'credit',0,'memo','Paystack settlement deposited'),
      jsonb_build_object('account_code','1020','debit',0,'credit',new.gross_amount,'memo','Paystack clearing released')
    );
  end if;
  perform public.reevizit_post_journal(
    'paystack_settlement',new.id,'settlement_recorded',
    'Paystack settlement '||new.settlement_reference,'NGN',v_lines,new.settled_at,new.recorded_by,
    jsonb_build_object('settlement_reference',new.settlement_reference,'gross_amount',new.gross_amount,
      'fees_amount',new.fees_amount,'net_amount',new.net_amount,'bank_reference',new.bank_reference)
  );
  return new;
end $$;

drop trigger if exists reevizit_paystack_settlement_accounting_post on public.reevizit_paystack_settlements;
create trigger reevizit_paystack_settlement_accounting_post
after insert on public.reevizit_paystack_settlements
for each row execute function public.reevizit_account_for_paystack_settlement();

revoke all on function public.reevizit_admin_set_expense_payment_status(uuid,text,text,text,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_set_expense_payment_status(uuid,text,text,text,timestamptz,uuid) to service_role;
grant all on public.reevizit_expenses to service_role;


alter table public.reevizit_paystack_settlements
  drop constraint if exists reevizit_settlement_net_check;
alter table public.reevizit_paystack_settlements
  add constraint reevizit_settlement_net_check
  check (gross_amount-fees_amount=net_amount and net_amount>0 and fees_amount<gross_amount);

alter table public.reevizit_bank_statement_lines
  add column if not exists matched_settlement_id uuid references public.reevizit_paystack_settlements(id);
alter table public.reevizit_bank_statement_lines
  drop constraint if exists reevizit_statement_line_one_match;
alter table public.reevizit_bank_statement_lines
  add constraint reevizit_statement_line_one_match check (
    num_nonnulls(matched_payment_id,matched_refund_id,matched_settlement_id)<=1
  );

create or replace function public.reevizit_admin_import_bank_statement(
  p_account_code text,
  p_currency text,
  p_statement_from date,
  p_statement_to date,
  p_source_filename text,
  p_lines jsonb,
  p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_import public.reevizit_bank_statement_imports;
  v_line jsonb;
  v_count integer:=0;
  v_amount numeric(20,2);
  v_date timestamptz;
begin
  if p_currency not in ('NGN','USD') or jsonb_typeof(p_lines)<>'array'
    or jsonb_array_length(p_lines)<1 or jsonb_array_length(p_lines)>10000
    or (p_source_filename is not null and length(p_source_filename)>255)
    or (p_statement_from is not null and p_statement_to is not null and p_statement_to<p_statement_from) then
    raise exception 'Invalid bank statement import' using errcode='22023';
  end if;
  if not exists(select 1 from public.reevizit_accounts where account_code=p_account_code and currency=p_currency and account_type='asset') then
    raise exception 'Statement account code does not match currency or an asset account' using errcode='22023';
  end if;
  insert into public.reevizit_bank_statement_imports(
    import_reference,account_code,currency,statement_from,statement_to,source_filename,imported_by,row_count
  ) values (
    'STMT-'||to_char(now(),'YYYY')||'-'||replace(gen_random_uuid()::text,'-',''),
    p_account_code,p_currency,p_statement_from,p_statement_to,p_source_filename,p_actor_user_id,jsonb_array_length(p_lines)
  ) returning * into v_import;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_amount:=(v_line->>'amount')::numeric;
    v_date:=(v_line->>'transaction_date')::timestamptz;
    if v_amount is null or v_amount<=0 or v_amount<>round(v_amount,2)
      or v_date is null or v_line->>'direction' not in ('credit','debit')
      or (v_line->>'reference' is not null and length(v_line->>'reference')>200)
      or (v_line->>'description' is not null and length(v_line->>'description')>1000)
      or (v_line->>'external_transaction_id' is not null and length(v_line->>'external_transaction_id')>200) then
      raise exception 'Invalid bank statement line at row %',v_count+1 using errcode='22023';
    end if;
    insert into public.reevizit_bank_statement_lines(
      import_id,transaction_date,currency,direction,amount,reference,description,external_transaction_id
    ) values (
      v_import.id,v_date,p_currency,v_line->>'direction',v_amount,
      nullif(btrim(v_line->>'reference'),''),nullif(btrim(v_line->>'description'),''),
      nullif(btrim(v_line->>'external_transaction_id'),'')
    );
    v_count:=v_count+1;
  end loop;
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('bank_statement_imported','bank_statement_import',v_import.id::text,
    jsonb_build_object('account_code',p_account_code,'currency',p_currency,'row_count',v_count,'source_filename',p_source_filename),
    p_actor_user_id);
  return jsonb_build_object('import',to_jsonb(v_import),'inserted_lines',v_count);
end $$;

drop function if exists public.reevizit_admin_match_statement_line(uuid,uuid,uuid,uuid);
create or replace function public.reevizit_admin_match_statement_line(
  p_statement_line_id uuid,
  p_payment_id uuid,
  p_refund_id uuid,
  p_settlement_id uuid,
  p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_line public.reevizit_bank_statement_lines;
  v_payment public.reevizit_payments;
  v_refund public.reevizit_refunds;
  v_settlement public.reevizit_paystack_settlements;
begin
  select * into v_line from public.reevizit_bank_statement_lines where id=p_statement_line_id for update;
  if not found or v_line.match_status<>'unmatched' then
    raise exception 'Statement line is not available for matching' using errcode='23514';
  end if;
  if num_nonnulls(p_payment_id,p_refund_id,p_settlement_id)<>1 then
    raise exception 'Choose exactly one payment, refund or settlement' using errcode='22023';
  end if;

  if p_payment_id is not null then
    select * into v_payment from public.reevizit_payments where id=p_payment_id;
    if not found or v_line.direction<>'credit' or v_line.currency<>v_payment.currency
      or v_line.amount<>v_payment.amount_received
      or (v_line.reference is not null and v_line.reference not in (v_payment.provider_reference,v_payment.provider_transaction_id)) then
      raise exception 'Statement line does not match the selected payment' using errcode='23514';
    end if;
  elsif p_refund_id is not null then
    select * into v_refund from public.reevizit_refunds where id=p_refund_id;
    if not found or v_line.direction<>'debit' or v_line.currency<>v_refund.currency
      or v_line.amount<>v_refund.amount
      or (v_line.reference is not null and v_line.reference not in (v_refund.provider_refund_reference,v_refund.provider_refund_id)) then
      raise exception 'Statement line does not match the selected refund' using errcode='23514';
    end if;
  else
    select * into v_settlement from public.reevizit_paystack_settlements where id=p_settlement_id;
    if not found or v_line.direction<>'credit' or v_line.currency<>v_settlement.currency
      or v_line.amount<>v_settlement.net_amount
      or (v_line.reference is not null and v_line.reference not in (v_settlement.bank_reference,v_settlement.settlement_reference)) then
      raise exception 'Statement line does not match the selected settlement' using errcode='23514';
    end if;
    if v_settlement.bank_statement_line_id is not null then
      raise exception 'Settlement is already matched to a bank statement line' using errcode='23505';
    end if;
  end if;

  update public.reevizit_bank_statement_lines set
    match_status='matched',matched_payment_id=p_payment_id,matched_refund_id=p_refund_id,
    matched_settlement_id=p_settlement_id,matched_at=now(),matched_by=p_actor_user_id
  where id=p_statement_line_id returning * into v_line;
  if p_settlement_id is not null then
    update public.reevizit_paystack_settlements set
      bank_statement_line_id=v_line.id,status='matched' where id=p_settlement_id;
  end if;
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('bank_statement_line_matched','bank_statement_line',v_line.id::text,
    jsonb_build_object('payment_id',p_payment_id,'refund_id',p_refund_id,'settlement_id',p_settlement_id,
      'amount',v_line.amount,'currency',v_line.currency),p_actor_user_id);
  return to_jsonb(v_line);
end $$;

revoke all on function public.reevizit_admin_import_bank_statement(text,text,date,date,text,jsonb,uuid) from public,anon,authenticated;
revoke all on function public.reevizit_admin_match_statement_line(uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_import_bank_statement(text,text,date,date,text,jsonb,uuid) to service_role;
grant execute on function public.reevizit_admin_match_statement_line(uuid,uuid,uuid,uuid,uuid) to service_role;
