-- Add USDT as an independent ledger currency. No FX conversion or opening balances are created.
-- Existing currencies and records remain unchanged.

do $$
declare
  v_table text;
  v_constraint record;
  v_tables text[] := array[
    'reevizit_accounts','reevizit_journal_entries','reevizit_journal_lines',
    'reevizit_quotes','reevizit_invoices','reevizit_payments','reevizit_receipts',
    'reevizit_refunds','reevizit_expenses','reevizit_bank_statement_imports',
    'reevizit_bank_statement_lines','reevizit_payment_allocations'
  ];
begin
  foreach v_table in array v_tables loop
    if to_regclass('public.'||v_table) is not null then
      for v_constraint in
        select conname from pg_constraint
        where conrelid=to_regclass('public.'||v_table)
          and contype='c'
          and position('currency' in lower(pg_get_constraintdef(oid)))>0
          and position('NGN' in pg_get_constraintdef(oid))>0
          and position('USD' in pg_get_constraintdef(oid))>0
      loop
        execute format('alter table public.%I drop constraint %I',v_table,v_constraint.conname);
      end loop;
      execute format(
        'alter table public.%I add constraint %I check (currency in (''NGN'',''USD'',''USDT''))',
        v_table,v_table||'_currency_supported_check'
      );
    end if;
  end loop;
end $$;

-- USDT has its own account codes and balances; no USDT value is stored in USD accounts.
insert into public.reevizit_accounts(
  account_code,account_name,account_type,normal_balance,currency,is_control_account
)
select mapping.usdt_code,
  case when position('NGN' in a.account_name)>0 then replace(a.account_name,'NGN','USDT') else a.account_name||' - USDT' end,
  a.account_type,a.normal_balance,'USDT',a.is_control_account
from (values
  ('1000','10000'),('1010','10010'),('1020','10020'),('1030','10030'),('1040','10040'),
  ('2000','11000'),('2010','11010'),('2020','11020'),('2030','11030'),('2050','11050'),
  ('3000','12000'),('3010','12010'),('4000','14000'),('4010','14010'),('4020','14020'),
  ('5000','15000'),('5010','15010'),('5020','15020')
) as mapping(ngn_code,usdt_code)
join public.reevizit_accounts a on a.account_code=mapping.ngn_code and a.currency='NGN'
on conflict(account_code) do nothing;

-- Consultation commitment value is currently denominated in NGN/USD. USDT is
-- enabled for invoice-linked receipts only until a separately approved USDT
-- commitment valuation and credit policy exists.
alter table public.reevizit_payments
  drop constraint if exists reevizit_payments_usdt_invoice_only_check;
alter table public.reevizit_payments
  add constraint reevizit_payments_usdt_invoice_only_check
  check (currency<>'USDT' or consultation_id is null);

-- Existing consultation credit is valued in NGN/USD. USDT invoices may be issued,
-- but cannot absorb a commitment valued in another currency.
alter table public.reevizit_invoices
  drop constraint if exists reevizit_invoices_usdt_no_consultation_credit;
alter table public.reevizit_invoices
  add constraint reevizit_invoices_usdt_no_consultation_credit
  check (currency<>'USDT' or coalesce(consultation_credit_applied,0)=0);

create or replace function public.reevizit_account_code_for_currency(
  p_ngn_account_code text,
  p_currency text
) returns text
language sql immutable strict
set search_path = ''
as $$
  select case p_currency
    when 'NGN' then p_ngn_account_code
    when 'USD' then case p_ngn_account_code
      when '1000' then '6000' when '1010' then '6010' when '1020' then '6020'
      when '1030' then '6030' when '1040' then '6040' when '2000' then '7000'
      when '2010' then '7010' when '2020' then '7020' when '2030' then '7030'
      when '2050' then '6050' when '3000' then '8000' when '3010' then '8010'
      when '4000' then '9000' when '4010' then '9010' when '4020' then '9020'
      when '5000' then '9100' when '5010' then '9110' when '5020' then '9120'
      else null end
    when 'USDT' then case p_ngn_account_code
      when '1000' then '10000' when '1010' then '10010' when '1020' then '10020'
      when '1030' then '10030' when '1040' then '10040' when '2000' then '11000'
      when '2010' then '11010' when '2020' then '11020' when '2030' then '11030'
      when '2050' then '11050' when '3000' then '12000' when '3010' then '12010'
      when '4000' then '14000' when '4010' then '14010' when '4020' then '14020'
      when '5000' then '15000' when '5010' then '15010' when '5020' then '15020'
      else null end
    else null
  end;
$$;

-- Update currency-aware function bodies without changing their business rules.
-- Account-code CASE expressions are translated through the explicit three-currency map.
do $$
declare
  r record;
  v_definition text;
  v_updated text;
begin
  for r in
    select p.oid
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prokind='f'
      and left(p.proname,9)='reevizit_'
  loop
    v_definition:=pg_get_functiondef(r.oid);
    v_updated:=v_definition;

    v_updated:=regexp_replace(
      v_updated,
      'case[[:space:]]+when[[:space:]]+([a-zA-Z0-9_.]+)[[:space:]]*=[[:space:]]*''NGN''[[:space:]]+then[[:space:]]*''([0-9]+)''[[:space:]]+else[[:space:]]*''([0-9]+)''[[:space:]]+end',
      'public.reevizit_account_code_for_currency(''\2'',\1)',
      'gi'
    );

    v_updated:=replace(v_updated,
      'case
    when v_expense.currency=''NGN'' and p_payment_method=''cash'' then ''1000''
    when v_expense.currency=''USD'' and p_payment_method=''cash'' then ''6000''
    when v_expense.currency=''NGN'' then ''1010'' else ''6010'' end',
      'case when p_payment_method=''cash'' then public.reevizit_account_code_for_currency(''1000'',v_expense.currency) else public.reevizit_account_code_for_currency(''1010'',v_expense.currency) end');

    v_updated:=replace(v_updated,
      'if p_consultation_id is not null then',
      'if p_consultation_id is not null and p_currency in (''NGN'',''USD'') then');

    v_updated:=replace(v_updated,
      'p_currency not in (''NGN'',''USD'')',
      'p_currency not in (''NGN'',''USD'',''USDT'')');
    v_updated:=replace(v_updated,
      'p_currency not in (''NGN'', ''USD'')',
      'p_currency not in (''NGN'', ''USD'', ''USDT'')');
    v_updated:=replace(v_updated,
      'currency in (''NGN'',''USD'')',
      'currency in (''NGN'',''USD'',''USDT'')');
    v_updated:=replace(v_updated,
      'currency in (''NGN'', ''USD'')',
      'currency in (''NGN'', ''USD'', ''USDT'')');
    v_updated:=replace(v_updated,
      'array[''NGN'',''USD'']::text[]',
      'array[''NGN'',''USD'',''USDT'']::text[]');
    v_updated:=replace(v_updated,
      'array[''NGN'', ''USD'']::text[]',
      'array[''NGN'', ''USD'', ''USDT'']::text[]');
    v_updated:=replace(v_updated,
      'a.account_code in (''2010'',''7010'')',
      'a.account_code in (''2010'',''7010'',''11010'')');
    v_updated:=replace(v_updated,
      'account_code in (''1000'',''1010'',''1020'',''6000'',''6010'',''6020'')',
      'account_code in (''1000'',''1010'',''1020'',''6000'',''6010'',''6020'',''10000'',''10010'',''10020'')');

    if v_updated<>v_definition then
      execute v_updated;
    end if;
  end loop;
end $$;

-- Protect the helper from direct client invocation; backend RPCs use service_role.
revoke all on function public.reevizit_account_code_for_currency(text,text) from public,anon,authenticated;
grant execute on function public.reevizit_account_code_for_currency(text,text) to service_role;

-- The USDT ledger is independent. Do not imply an FX rate or cross-currency netting.
comment on function public.reevizit_account_code_for_currency(text,text) is
'Maps a NGN chart-of-accounts code to its explicit NGN, USD, or USDT account code. Does not convert amounts.';
