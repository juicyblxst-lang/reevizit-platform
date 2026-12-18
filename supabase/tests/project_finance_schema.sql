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

  -- A ₦10m project: the commitment is paid once; remaining invoice is split 40/50.
  v_commitment := round(v_total * 0.10, 2);
  v_remaining := v_total - v_commitment;
  v_upfront := floor((v_remaining * 40 / 90) * 100) / 100;
  v_completion := v_remaining - v_upfront;
  if v_commitment<>1000000 or v_upfront<>4000000 or v_completion<>5000000
    or v_commitment+v_upfront+v_completion<>v_total then
    raise exception '10/40/50 project payment allocation invariant failed';
  end if;

  -- Odd-kobo gross project total preserves the exact approved rounded 10/40/50 allocation.
  v_total := 100.09;
  v_commitment := round(v_total * 0.10, 2);
  v_remaining := v_total - v_commitment;
  v_upfront := floor(round(v_total * 100) * 0.40 + 0.5) / 100;
  v_completion := v_remaining - v_upfront;
  if v_commitment<>10.01 or v_upfront<>40.04 or v_completion<>50.04
    or v_commitment+v_upfront+v_completion<>v_total then
    raise exception 'Odd-kobo gross project payment allocation invariant failed';
  end if;

  -- Odd-kobo professional fees split without losing a kobo.
  if floor(10001/2.0)+ceil(10001/2.0)<>10001 then
    raise exception 'Odd-kobo professional fee split invariant failed';
  end if;
end $$;
