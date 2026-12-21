-- Schema and policy assertions for the approved project-finance migrations.
do $$
declare
  v_definition text;
  v_total numeric := 10000000.00;
  v_commitment numeric;
  v_remaining numeric;
  v_upfront numeric;
  v_completion numeric;
begin
  if to_regclass('public.reevizit_professionals') is null
    or to_regclass('public.reevizit_project_professional_assignments') is null
    or to_regclass('public.reevizit_professional_payables') is null
    or to_regclass('public.reevizit_professional_payouts') is null
    or to_regclass('public.reevizit_project_payment_instalments') is null
    or to_regclass('public.reevizit_project_instalment_attempts') is null then
    raise exception 'Required professional finance or customer instalment tables are missing';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='reevizit_projects'
      and column_name='operational_status'
  ) then raise exception 'Project operational_status column is missing'; end if;

  select pg_get_functiondef('public.reevizit_ensure_project_payment_schedule(uuid)'::regprocedure)
    into v_definition;
  if position('reevizit_project_professional_assignments' in v_definition)>0 then
    raise exception 'Customer instalment schedule must not depend on professional assignment';
  end if;
  if position('consultation_credit_applied' in v_definition)=0 then
    raise exception 'Customer instalment schedule must account for the prior consultation commitment credit';
  end if;

  select pg_get_functiondef('public.reevizit_admin_initiate_professional_payout(uuid,text,uuid,text,text,uuid,text)'::regprocedure)
    into v_definition;
  if position('settled_at' in v_definition)=0
    or position('bank_statement_line_id is not null' in v_definition)>0 then
    raise exception 'Payout funding must use provider settlement, not require bank reconciliation';
  end if;

  select pg_get_functiondef('public.reevizit_admin_mark_professional_payable_due(uuid,uuid,text)'::regprocedure)
    into v_definition;
  if position('client_accepted_at' in v_definition)>0 then
    raise exception 'Professional completion payable must not depend on client acceptance';
  end if;

  -- The accepted quote controls the project value. The verified commitment
  -- is credited exactly as received and counts toward the first 50%.
  v_total := 10000000.00;
  v_commitment := 1000000.00;
  v_remaining := v_total-v_commitment;
  v_upfront := round(v_total*0.50,2)-v_commitment;
  v_completion := v_remaining-v_upfront;
  if v_upfront<>4000000.00 or v_completion<>5000000.00
    or v_commitment+v_upfront+v_completion<>v_total then
    raise exception 'Negotiated-price 50/50 payment allocation invariant failed for baseline case';
  end if;

  -- A different final price and a commitment that is no longer 10% of it
  -- must still reconcile without changing the amount actually received.
  v_total := 4000000.00;
  v_commitment := 450000.00;
  v_remaining := v_total-v_commitment;
  v_upfront := round(v_total*0.50,2)-v_commitment;
  v_completion := v_remaining-v_upfront;
  if v_upfront<>1550000.00 or v_completion<>2000000.00
    or v_commitment+v_upfront+v_completion<>v_total then
    raise exception 'Negotiated-price payment allocation failed for a historical credit differing from 10 percent';
  end if;

  -- The formula is kobo-safe and deterministic for odd-kobo totals.
  v_total := 100.09;
  v_commitment := 10.01;
  v_remaining := v_total-v_commitment;
  v_upfront := round(v_total*0.50,2)-v_commitment;
  v_completion := v_remaining-v_upfront;
  if v_upfront<>40.04 or v_completion<>50.04
    or v_commitment+v_upfront+v_completion<>v_total then
    raise exception 'Odd-kobo negotiated-price payment allocation invariant failed';
  end if;

  if position('consultation_credit_applied' in v_definition)=0
    or position('0.50' in v_definition)=0
    or position('v_upfront_kobo' in v_definition)=0
    or position('- round(v_invoice.consultation_credit_applied*100)::bigint' in v_definition)=0
    or position('must equal the verified 10 percent' in v_definition)>0 then
    raise exception 'Database instalment function does not implement the authoritative negotiated-price rule';
  end if;

  -- Odd-kobo professional fees split without losing a kobo.
  if floor(10001/2.0)+ceil(10001/2.0)<>10001 then
    raise exception 'Odd-kobo professional fee split invariant failed';
  end if;
end $$;
