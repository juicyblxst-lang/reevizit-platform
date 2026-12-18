-- Reevizit Part 2: professional assignments, payable instalments and payout controls.
-- Additive only. Does not alter consultation checkout, client payment webhooks or settlement ingestion.

insert into public.reevizit_accounts(account_code,account_name,account_type,normal_balance,currency,is_control_account)
values ('5030','Professional service costs - NGN','expense','debit','NGN',false)
on conflict (account_code) do nothing;

create sequence if not exists public.reevizit_professional_ref_seq;
create sequence if not exists public.reevizit_professional_payout_ref_seq;

create table if not exists public.reevizit_professionals (
  id uuid primary key default gen_random_uuid(),
  professional_reference text not null unique,
  full_name text not null check (length(btrim(full_name)) between 2 and 160),
  email text not null,
  phone text,
  service_categories text[] not null default '{}',
  status text not null default 'active' check (status in ('active','suspended','archived')),
  created_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reevizit_professionals_email_format check (email=lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);
create unique index if not exists reevizit_professionals_email_uidx on public.reevizit_professionals(lower(email));

create table if not exists public.reevizit_project_professional_assignments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.reevizit_projects(id) on delete restrict,
  professional_id uuid not null references public.reevizit_professionals(id) on delete restrict,
  agreed_fee numeric(20,2) not null check (agreed_fee>0 and agreed_fee=round(agreed_fee,2)),
  currency text not null default 'NGN' check (currency='NGN'),
  scope_snapshot jsonb not null default '{}'::jsonb,
  status text not null default 'offered' check (status in ('offered','accepted','declined','released','completed')),
  availability_confirmed_at timestamptz,
  accepted_at timestamptz,
  completed_at timestamptz,
  completed_by uuid references auth.users(id) on delete restrict,
  completion_note text,
  assigned_by uuid references auth.users(id) on delete restrict,
  environment text not null default 'test' check (environment in ('test','live')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reevizit_project_professional_assignments_project_idx
  on public.reevizit_project_professional_assignments(project_id,environment,status);
create index if not exists reevizit_project_professional_assignments_professional_idx
  on public.reevizit_project_professional_assignments(professional_id,status);

create unique index if not exists reevizit_project_professional_active_pair_uidx
  on public.reevizit_project_professional_assignments(project_id,professional_id,environment)
  where status in ('offered','accepted');

create table if not exists public.reevizit_professional_payables (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.reevizit_project_professional_assignments(id) on delete restrict,
  project_id uuid not null references public.reevizit_projects(id) on delete restrict,
  milestone text not null check (milestone in ('commencement','completion')),
  amount numeric(20,2) not null check (amount>0 and amount=round(amount,2)),
  currency text not null default 'NGN' check (currency='NGN'),
  status text not null default 'pending' check (status in ('pending','due','paid','cancelled')),
  due_at timestamptz,
  recognized_at timestamptz,
  journal_entry_id uuid references public.reevizit_journal_entries(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(assignment_id,milestone)
);
create index if not exists reevizit_professional_payables_due_idx
  on public.reevizit_professional_payables(status,due_at);

create table if not exists public.reevizit_professional_payouts (
  id uuid primary key default gen_random_uuid(),
  payout_reference text not null unique,
  payable_id uuid not null references public.reevizit_professional_payables(id) on delete restrict,
  amount numeric(20,2) not null check (amount>0 and amount=round(amount,2)),
  currency text not null default 'NGN' check (currency='NGN'),
  method text not null default 'manual_bank_transfer' check (method='manual_bank_transfer'),
  funding_source text not null check (funding_source in ('client_settled_funds','working_capital')),
  settlement_id uuid references public.reevizit_paystack_settlements(id) on delete restrict,
  working_capital_reason text,
  status text not null default 'initiated' check (status in ('initiated','confirmed','failed','cancelled')),
  idempotency_key text not null unique,
  bank_reference text,
  evidence_note text,
  initiated_by uuid not null references auth.users(id) on delete restrict,
  confirmed_by uuid references auth.users(id) on delete restrict,
  initiated_at timestamptz not null default now(),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  environment text not null default 'test' check (environment in ('test','live')),
  constraint reevizit_professional_payout_funding_source_check check (
    (funding_source='client_settled_funds' and settlement_id is not null and working_capital_reason is null)
    or
    (funding_source='working_capital' and settlement_id is null and length(btrim(coalesce(working_capital_reason,'')))>=5)
  ),
  constraint reevizit_professional_payout_confirmation_check check (
    (status='confirmed' and confirmed_at is not null and confirmed_by is not null and bank_reference is not null)
    or status<>'confirmed'
  )
);
create unique index if not exists reevizit_professional_payout_one_active_uidx
  on public.reevizit_professional_payouts(payable_id)
  where status in ('initiated','confirmed');
create index if not exists reevizit_professional_payouts_status_idx
  on public.reevizit_professional_payouts(status,initiated_at desc);

create table if not exists public.reevizit_professional_payout_statement_matches (
  id uuid primary key default gen_random_uuid(),
  payout_id uuid not null unique references public.reevizit_professional_payouts(id) on delete restrict,
  statement_line_id uuid not null unique references public.reevizit_bank_statement_lines(id) on delete restrict,
  matched_by uuid not null references auth.users(id) on delete restrict,
  matched_at timestamptz not null default now(),
  note text
);

create table if not exists public.reevizit_professional_financial_events (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('professional','assignment','payable','payout')),
  entity_id uuid not null,
  event_type text not null,
  metadata jsonb not null default '{}'::jsonb,
  actor_user_id uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index if not exists reevizit_professional_financial_events_entity_idx
  on public.reevizit_professional_financial_events(entity_type,entity_id,created_at desc);

create or replace function public.reevizit_reject_professional_financial_event_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Professional financial events are immutable' using errcode='55000';
end $$;
drop trigger if exists reevizit_professional_financial_events_immutable on public.reevizit_professional_financial_events;
create trigger reevizit_professional_financial_events_immutable
before update or delete on public.reevizit_professional_financial_events
for each row execute function public.reevizit_reject_professional_financial_event_mutation();

create or replace function public.reevizit_admin_create_professional(
  p_full_name text,p_email text,p_phone text,p_service_categories text[],p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_professional public.reevizit_professionals;
begin
  if length(btrim(coalesce(p_full_name,''))) not between 2 and 160
    or length(btrim(coalesce(p_email,''))) not between 5 and 254
    or lower(btrim(p_email)) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or (p_phone is not null and length(p_phone)>40)
    or p_actor_user_id is null
    or coalesce(cardinality(p_service_categories),0)>30 then
    raise exception 'Invalid professional details' using errcode='22023';
  end if;
  insert into public.reevizit_professionals(
    professional_reference,full_name,email,phone,service_categories,created_by
  ) values (
    'RV-PRO-'||lpad(nextval('public.reevizit_professional_ref_seq')::text,6,'0'),
    btrim(p_full_name),lower(btrim(p_email)),nullif(btrim(p_phone),''),coalesce(p_service_categories,'{}'),p_actor_user_id
  ) returning * into v_professional;
  insert into public.reevizit_professional_financial_events(entity_type,entity_id,event_type,metadata,actor_user_id)
  values('professional',v_professional.id,'professional_created',
    jsonb_build_object('professional_reference',v_professional.professional_reference),p_actor_user_id);
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('professional_created','professional',v_professional.id::text,
    jsonb_build_object('professional_reference',v_professional.professional_reference),p_actor_user_id);
  return to_jsonb(v_professional);
end $$;

create or replace function public.reevizit_admin_assign_professional_to_project(
  p_project_id uuid,p_professional_id uuid,p_agreed_fee numeric,p_scope_snapshot jsonb,
  p_actor_user_id uuid,p_environment text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_project public.reevizit_projects;
  v_professional public.reevizit_professionals;
  v_assignment public.reevizit_project_professional_assignments;
begin
  if p_project_id is null or p_professional_id is null or p_actor_user_id is null
    or p_environment is null or p_environment not in ('test','live')
    or p_agreed_fee is null or p_agreed_fee<=0 or p_agreed_fee<>round(p_agreed_fee,2)
    or jsonb_typeof(coalesce(p_scope_snapshot,'{}'::jsonb))<>'object' then
    raise exception 'Invalid professional assignment details' using errcode='22023';
  end if;
  select * into v_project from public.reevizit_projects
    where id=p_project_id and environment=p_environment for update;
  if not found or v_project.status not in ('awaiting_payment','in_progress') then
    raise exception 'Project is not available for professional assignment' using errcode='23514';
  end if;
  if v_project.quote_id is not null and exists (
    select 1 from public.reevizit_quotes q where q.id=v_project.quote_id and q.currency<>'NGN'
  ) then
    raise exception 'Professional assignments in Financial Operations V1 require an NGN project quote' using errcode='23514';
  end if;
  if exists (
    select 1 from public.reevizit_invoices i
    where i.project_id=v_project.id and i.environment=p_environment and i.currency<>'NGN'
  ) then
    raise exception 'Professional assignments in Financial Operations V1 require NGN project invoices' using errcode='23514';
  end if;
  select * into v_professional from public.reevizit_professionals
    where id=p_professional_id and status='active' for update;
  if not found then raise exception 'Active professional not found' using errcode='23503'; end if;

  insert into public.reevizit_project_professional_assignments(
    project_id,professional_id,agreed_fee,currency,scope_snapshot,assigned_by,environment
  ) values (
    p_project_id,p_professional_id,p_agreed_fee,'NGN',coalesce(p_scope_snapshot,'{}'::jsonb),p_actor_user_id,p_environment
  ) returning * into v_assignment;

  insert into public.reevizit_professional_financial_events(entity_type,entity_id,event_type,metadata,actor_user_id)
  values('assignment',v_assignment.id,'professional_assignment_offered',
    jsonb_build_object('project_id',p_project_id,'professional_id',p_professional_id,'agreed_fee',p_agreed_fee,'currency','NGN'),p_actor_user_id);
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('professional_assignment_offered','professional_assignment',v_assignment.id::text,
    jsonb_build_object('project_id',p_project_id,'professional_id',p_professional_id,'agreed_fee',p_agreed_fee,'currency','NGN'),p_actor_user_id);
  return to_jsonb(v_assignment);
end $$;

create or replace function public.reevizit_admin_accept_professional_assignment(
  p_assignment_id uuid,p_availability_confirmed_at timestamptz,p_actor_user_id uuid,p_environment text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_assignment public.reevizit_project_professional_assignments;
  v_first public.reevizit_professional_payables;
  v_second public.reevizit_professional_payables;
begin
  select * into v_assignment from public.reevizit_project_professional_assignments
    where id=p_assignment_id and environment=p_environment for update;
  if not found or v_assignment.status<>'offered' or p_availability_confirmed_at is null
    or p_actor_user_id is null then
    raise exception 'Assignment is not awaiting professional acceptance and availability confirmation' using errcode='23514';
  end if;
  update public.reevizit_project_professional_assignments
    set status='accepted',availability_confirmed_at=p_availability_confirmed_at,
        accepted_at=now(),updated_at=now()
    where id=v_assignment.id returning * into v_assignment;

  insert into public.reevizit_professional_payables(assignment_id,project_id,milestone,amount,currency)
  values(v_assignment.id,v_assignment.project_id,'commencement',floor(v_assignment.agreed_fee*100/2)/100,'NGN')
  returning * into v_first;
  insert into public.reevizit_professional_payables(assignment_id,project_id,milestone,amount,currency)
  values(v_assignment.id,v_assignment.project_id,'completion',v_assignment.agreed_fee-floor(v_assignment.agreed_fee*100/2)/100,'NGN')
  returning * into v_second;

  insert into public.reevizit_professional_financial_events(entity_type,entity_id,event_type,metadata,actor_user_id)
  values('assignment',v_assignment.id,'professional_assignment_accepted',
    jsonb_build_object('availability_confirmed_at',p_availability_confirmed_at,
      'commencement_payable_id',v_first.id,'completion_payable_id',v_second.id,
      'professional_fee',v_assignment.agreed_fee,'currency','NGN'),p_actor_user_id);
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('professional_assignment_accepted','professional_assignment',v_assignment.id::text,
    jsonb_build_object('commencement_payable_id',v_first.id,'completion_payable_id',v_second.id),p_actor_user_id);
  return jsonb_build_object('assignment',to_jsonb(v_assignment),
    'payables',jsonb_build_array(to_jsonb(v_first),to_jsonb(v_second)));
end $$;

create or replace function public.reevizit_admin_complete_professional_assignment(
  p_assignment_id uuid,p_completion_note text,p_actor_user_id uuid,p_environment text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_assignment public.reevizit_project_professional_assignments;
begin
  if p_assignment_id is null or p_actor_user_id is null
    or p_environment not in ('test','live')
    or length(btrim(coalesce(p_completion_note,'')))<5 then
    raise exception 'A valid assignment, environment and completion evidence note are required' using errcode='22023';
  end if;
  select * into v_assignment from public.reevizit_project_professional_assignments
    where id=p_assignment_id and environment=p_environment for update;
  if not found or v_assignment.status<>'accepted' then
    raise exception 'Only an accepted professional assignment can be marked completed' using errcode='23514';
  end if;
  update public.reevizit_project_professional_assignments
    set status='completed',completed_at=now(),completed_by=p_actor_user_id,
        completion_note=btrim(p_completion_note),updated_at=now()
    where id=v_assignment.id returning * into v_assignment;
  insert into public.reevizit_professional_financial_events(entity_type,entity_id,event_type,metadata,actor_user_id)
  values('assignment',v_assignment.id,'professional_work_completed',
    jsonb_build_object('project_id',v_assignment.project_id,'professional_id',v_assignment.professional_id,
      'completed_at',v_assignment.completed_at,'completion_note',v_assignment.completion_note),p_actor_user_id);
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('professional_work_completed','professional_assignment',v_assignment.id::text,
    jsonb_build_object('project_id',v_assignment.project_id,'completed_at',v_assignment.completed_at,
      'completion_note',v_assignment.completion_note),p_actor_user_id);
  return to_jsonb(v_assignment);
end $$;

create or replace function public.reevizit_admin_mark_professional_payable_due(
  p_payable_id uuid,p_actor_user_id uuid,p_environment text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_payable public.reevizit_professional_payables;
  v_assignment public.reevizit_project_professional_assignments;
  v_project public.reevizit_projects;
  v_journal jsonb;
begin
  select * into v_payable from public.reevizit_professional_payables where id=p_payable_id for update;
  if not found or v_payable.status<>'pending' then
    raise exception 'Professional payable is not pending' using errcode='23514';
  end if;
  select * into v_assignment from public.reevizit_project_professional_assignments
    where id=v_payable.assignment_id and environment=p_environment;
  select * into v_project from public.reevizit_projects
    where id=v_payable.project_id and environment=p_environment;
  if not found then
    raise exception 'Project not found in the selected payment environment' using errcode='23514';
  end if;
  if v_assignment.id is null or v_assignment.status not in ('accepted','completed') then
    raise exception 'Accepted professional assignment and matching project are required' using errcode='23514';
  end if;
  if v_payable.milestone='commencement' then
    if v_project.status<>'in_progress' then
      raise exception 'Commencement payable becomes due only when the project is activated' using errcode='23514';
    end if;
    if not exists (
      select 1
      from public.reevizit_project_payment_instalments inst
      join public.reevizit_payments pay on pay.id=inst.payment_id
      join public.reevizit_paystack_settlement_payments sp on sp.payment_id=pay.id
      join public.reevizit_paystack_settlements s on s.id=sp.settlement_id
      where inst.project_id=v_project.id
        and inst.instalment_type='commencement' and inst.status='paid'
        and pay.status='confirmed' and pay.environment=p_environment
        and pay.amount_received=inst.amount and pay.amount_applied=inst.amount
        and s.status in ('recorded','matched') and s.settled_at is not null
        and s.environment=p_environment and s.currency='NGN'
      group by inst.id
      having coalesce(sum(
        sp.allocated_gross*s.net_amount/nullif(s.gross_amount,0)
      ),0)>=v_payable.amount
    ) then
      raise exception 'A matched settlement for the exact paid commencement instalment must cover the payable amount' using errcode='23514';
    end if;
  end if;
  if v_payable.milestone='completion' and v_assignment.status<>'completed' then
    raise exception 'Completion payable requires the professional work milestone to be marked completed' using errcode='23514';
  end if;

  v_journal:=public.reevizit_post_journal(
    'professional_payable',v_payable.id,'payable_recognized',
    'Professional service payable for project '||v_project.project_number,'NGN',
    jsonb_build_array(
      jsonb_build_object('account_code','5030','debit',v_payable.amount,'credit',0,'memo','Professional service cost'),
      jsonb_build_object('account_code','2020','debit',0,'credit',v_payable.amount,'memo','Professional payable')
    ),now(),p_actor_user_id,
    jsonb_build_object('project_id',v_payable.project_id,'assignment_id',v_assignment.id,
      'professional_id',v_assignment.professional_id,'milestone',v_payable.milestone)
  );
  update public.reevizit_professional_payables set status='due',due_at=now(),
    recognized_at=now(),journal_entry_id=(v_journal->'entry'->>'id')::uuid,updated_at=now()
  where id=v_payable.id returning * into v_payable;

  insert into public.reevizit_professional_financial_events(entity_type,entity_id,event_type,metadata,actor_user_id)
  values('payable',v_payable.id,'professional_payable_due',
    jsonb_build_object('assignment_id',v_assignment.id,'project_id',v_payable.project_id,
      'milestone',v_payable.milestone,'amount',v_payable.amount,'journal_entry_id',v_payable.journal_entry_id),p_actor_user_id);
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('professional_payable_due','professional_payable',v_payable.id::text,
    jsonb_build_object('project_id',v_payable.project_id,'milestone',v_payable.milestone,
      'amount',v_payable.amount,'journal_entry_id',v_payable.journal_entry_id),p_actor_user_id);
  return jsonb_build_object('payable',to_jsonb(v_payable),'journal',v_journal);
end $$;

create or replace function public.reevizit_admin_initiate_professional_payout(
  p_payable_id uuid,p_funding_source text,p_settlement_id uuid,p_working_capital_reason text,
  p_idempotency_key text,p_actor_user_id uuid,p_environment text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_payable public.reevizit_professional_payables;
  v_assignment public.reevizit_project_professional_assignments;
  v_project public.reevizit_projects;
  v_settlement public.reevizit_paystack_settlements;
  v_payout public.reevizit_professional_payouts;
  v_fingerprint text;
  v_settled_project_gross numeric(20,2);
  v_project_net_available numeric(20,2);
  v_project_already_allocated numeric(20,2);
  v_already_allocated numeric(20,2);
begin
  if p_funding_source is null or p_funding_source not in ('client_settled_funds','working_capital')
    or p_environment is null or p_environment not in ('test','live')
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$'
    or p_actor_user_id is null or p_environment not in ('test','live') then
    raise exception 'Invalid professional payout request' using errcode='22023';
  end if;
  v_fingerprint:=encode(extensions.digest(convert_to(jsonb_build_object(
    'payable_id',p_payable_id,'funding_source',p_funding_source,'settlement_id',p_settlement_id,
    'working_capital_reason',nullif(btrim(p_working_capital_reason),'')
  )::text,'UTF8'),'sha256'),'hex');
  perform pg_advisory_xact_lock(hashtextextended('professional-payout:'||p_idempotency_key,0));
  select * into v_payout from public.reevizit_professional_payouts where idempotency_key=p_idempotency_key for update;
  if found then
    if v_payout.payable_id<>p_payable_id
      or v_payout.funding_source<>p_funding_source
      or v_payout.settlement_id is distinct from p_settlement_id
      or coalesce(v_payout.working_capital_reason,'')<>coalesce(nullif(btrim(p_working_capital_reason),''),'') then
      raise exception 'Payout idempotency key was reused with different details' using errcode='23505';
    end if;
    return jsonb_build_object('payout',to_jsonb(v_payout),'reused',true);
  end if;

  select * into v_payable from public.reevizit_professional_payables where id=p_payable_id for update;
  if not found or v_payable.status<>'due' then
    raise exception 'Only a due professional payable can be paid' using errcode='23514';
  end if;
  select * into v_assignment from public.reevizit_project_professional_assignments
    where id=v_payable.assignment_id and environment=p_environment;
  select * into v_project from public.reevizit_projects
    where id=v_payable.project_id and environment=p_environment;
  if not found then raise exception 'Project not found in the selected payment environment' using errcode='23514'; end if;
  if v_assignment.id is null then raise exception 'Professional assignment not found in the selected payment environment' using errcode='23514'; end if;

  if p_funding_source='client_settled_funds' then
    if p_settlement_id is null or nullif(btrim(p_working_capital_reason),'') is not null then
      raise exception 'Choose a provider-settled client settlement as the payout funding source' using errcode='22023';
    end if;
    select * into v_settlement from public.reevizit_paystack_settlements
      where id=p_settlement_id and environment=p_environment and status in ('recorded','matched')
        and settled_at is not null and currency='NGN' for update;
    if not found then raise exception 'A recorded provider-settled NGN Paystack settlement is required; bank reconciliation is tracked separately' using errcode='23514'; end if;
    select coalesce(sum(sp.allocated_gross),0) into v_settled_project_gross
    from public.reevizit_paystack_settlement_payments sp
    join public.reevizit_payments pay on pay.id=sp.payment_id
    join public.reevizit_invoices inv on inv.id=pay.invoice_id
    where sp.settlement_id=v_settlement.id and inv.project_id=v_project.id
      and inv.environment=p_environment and pay.status='confirmed';
    if v_settled_project_gross<=0 or v_settlement.gross_amount<=0 then
      raise exception 'Selected settlement has no attributable project receipts' using errcode='23514';
    end if;
    v_project_net_available:=round(
      v_settled_project_gross*v_settlement.net_amount/nullif(v_settlement.gross_amount,0),2
    );
    select coalesce(sum(p.amount),0) into v_project_already_allocated
    from public.reevizit_professional_payouts p
    join public.reevizit_professional_payables pp on pp.id=p.payable_id
    where p.settlement_id=v_settlement.id and pp.project_id=v_project.id
      and p.status in ('initiated','confirmed');
    if v_project_already_allocated+v_payable.amount>v_project_net_available then
      raise exception 'Selected settlement has insufficient remaining net funds attributable to this project' using errcode='23514';
    end if;
    select coalesce(sum(amount),0) into v_already_allocated
    from public.reevizit_professional_payouts
    where settlement_id=v_settlement.id and status in ('initiated','confirmed');
    if v_already_allocated+v_payable.amount>v_settlement.net_amount then
      raise exception 'Selected settlement has insufficient unallocated net funds for this payout' using errcode='23514';
    end if;
  else
    if p_settlement_id is not null or length(btrim(coalesce(p_working_capital_reason,'')))<5 then
      raise exception 'Working-capital payout requires a reason and no client settlement reference' using errcode='22023';
    end if;
  end if;

  insert into public.reevizit_professional_payouts(
    payout_reference,payable_id,amount,currency,method,funding_source,settlement_id,
    working_capital_reason,idempotency_key,initiated_by,environment
  ) values (
    'RV-PO-'||to_char(now(),'YYYY')||'-'||lpad(nextval('public.reevizit_professional_payout_ref_seq')::text,6,'0'),
    v_payable.id,v_payable.amount,'NGN','manual_bank_transfer',p_funding_source,p_settlement_id,
    nullif(btrim(p_working_capital_reason),''),p_idempotency_key,p_actor_user_id,p_environment
  ) returning * into v_payout;

  insert into public.reevizit_professional_financial_events(entity_type,entity_id,event_type,metadata,actor_user_id)
  values('payout',v_payout.id,'professional_payout_initiated',
    jsonb_build_object('payable_id',v_payable.id,'amount',v_payout.amount,'funding_source',p_funding_source,
      'settlement_id',p_settlement_id,'payout_reference',v_payout.payout_reference),p_actor_user_id);
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('professional_payout_initiated','professional_payout',v_payout.id::text,
    jsonb_build_object('payable_id',v_payable.id,'amount',v_payout.amount,'funding_source',p_funding_source,
      'settlement_id',p_settlement_id,'payout_reference',v_payout.payout_reference),p_actor_user_id);
  return jsonb_build_object('payout',to_jsonb(v_payout),'reused',false);
end $$;

create or replace function public.reevizit_admin_confirm_professional_payout(
  p_payout_id uuid,p_bank_reference text,p_evidence_note text,p_actor_user_id uuid,p_environment text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_payout public.reevizit_professional_payouts;
  v_payable public.reevizit_professional_payables;
  v_journal jsonb;
begin
  select * into v_payout from public.reevizit_professional_payouts
    where id=p_payout_id and environment=p_environment for update;
  if not found or v_payout.status<>'initiated'
    or length(btrim(coalesce(p_bank_reference,''))) not between 3 and 160
    or (p_evidence_note is not null and length(p_evidence_note)>1000)
    or p_actor_user_id is null then
    raise exception 'Payout is not awaiting confirmation or confirmation evidence is invalid' using errcode='23514';
  end if;
  select * into v_payable from public.reevizit_professional_payables where id=v_payout.payable_id for update;
  if not found or v_payable.status<>'due' then raise exception 'Professional payable is no longer due' using errcode='23514'; end if;

  v_journal:=public.reevizit_post_journal(
    'professional_payout',v_payout.id,'payout_confirmed',
    'Professional payout '||v_payout.payout_reference,'NGN',
    jsonb_build_array(
      jsonb_build_object('account_code','2020','debit',v_payout.amount,'credit',0,'memo','Settle professional payable'),
      jsonb_build_object('account_code','1010','debit',0,'credit',v_payout.amount,'memo','Professional bank transfer')
    ),now(),p_actor_user_id,
    jsonb_build_object('payable_id',v_payable.id,'project_id',v_payable.project_id,
      'payout_reference',v_payout.payout_reference,'bank_reference',btrim(p_bank_reference),
      'funding_source',v_payout.funding_source,'settlement_id',v_payout.settlement_id)
  );

  update public.reevizit_professional_payouts set status='confirmed',
    bank_reference=btrim(p_bank_reference),evidence_note=nullif(btrim(p_evidence_note),''),
    confirmed_by=p_actor_user_id,confirmed_at=now()
  where id=v_payout.id returning * into v_payout;
  update public.reevizit_professional_payables set status='paid',updated_at=now()
    where id=v_payable.id returning * into v_payable;

  insert into public.reevizit_professional_financial_events(entity_type,entity_id,event_type,metadata,actor_user_id)
  values('payout',v_payout.id,'professional_payout_confirmed',
    jsonb_build_object('payable_id',v_payable.id,'amount',v_payout.amount,
      'bank_reference',v_payout.bank_reference,'journal_entry_id',v_journal->'entry'->>'id'),p_actor_user_id);
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('professional_payout_confirmed','professional_payout',v_payout.id::text,
    jsonb_build_object('payable_id',v_payable.id,'amount',v_payout.amount,
      'bank_reference',v_payout.bank_reference,'journal_entry_id',v_journal->'entry'->>'id'),p_actor_user_id);
  return jsonb_build_object('payout',to_jsonb(v_payout),'payable',to_jsonb(v_payable),'journal',v_journal);
end $$;

create or replace function public.reevizit_admin_fail_professional_payout(
  p_payout_id uuid,p_reason text,p_actor_user_id uuid,p_environment text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_payout public.reevizit_professional_payouts;
begin
  if length(btrim(coalesce(p_reason,''))) not between 5 and 1000 or p_actor_user_id is null then
    raise exception 'A payout failure reason is required' using errcode='22023';
  end if;
  select * into v_payout from public.reevizit_professional_payouts
    where id=p_payout_id and environment=p_environment for update;
  if not found or v_payout.status<>'initiated' then
    raise exception 'Only an initiated payout can be marked failed' using errcode='23514';
  end if;
  update public.reevizit_professional_payouts set status='failed',evidence_note=btrim(p_reason)
    where id=v_payout.id returning * into v_payout;
  insert into public.reevizit_professional_financial_events(entity_type,entity_id,event_type,metadata,actor_user_id)
  values('payout',v_payout.id,'professional_payout_failed',
    jsonb_build_object('payable_id',v_payout.payable_id,'reason',btrim(p_reason)),p_actor_user_id);
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('professional_payout_failed','professional_payout',v_payout.id::text,
    jsonb_build_object('payable_id',v_payout.payable_id,'reason',btrim(p_reason)),p_actor_user_id);
  return to_jsonb(v_payout);
end $$;

create or replace function public.reevizit_admin_match_professional_payout_statement_line(
  p_payout_id uuid,p_statement_line_id uuid,p_note text,p_actor_user_id uuid,p_environment text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_payout public.reevizit_professional_payouts;
  v_line public.reevizit_bank_statement_lines;
  v_match public.reevizit_professional_payout_statement_matches;
begin
  select * into v_payout from public.reevizit_professional_payouts
    where id=p_payout_id and environment=p_environment and status='confirmed' for update;
  if not found then raise exception 'Confirmed professional payout not found' using errcode='23503'; end if;
  select * into v_line from public.reevizit_bank_statement_lines
    where id=p_statement_line_id and environment=p_environment for update;
  if not found or v_line.match_status<>'unmatched' or v_line.direction<>'debit'
    or v_line.currency<>'NGN' or v_line.account_code is distinct from '1010' or v_line.amount<>v_payout.amount
    or (v_line.reference is not null and v_line.reference not in (v_payout.bank_reference,v_payout.payout_reference)) then
    raise exception 'Bank statement debit does not match this professional payout' using errcode='23514';
  end if;
  insert into public.reevizit_professional_payout_statement_matches(payout_id,statement_line_id,matched_by,note)
  values(v_payout.id,v_line.id,p_actor_user_id,nullif(btrim(p_note),'')) returning * into v_match;
  update public.reevizit_bank_statement_lines set match_status='matched',matched_at=now(),matched_by=p_actor_user_id
    where id=v_line.id;
  insert into public.reevizit_professional_financial_events(entity_type,entity_id,event_type,metadata,actor_user_id)
  values('payout',v_payout.id,'professional_payout_bank_reconciled',
    jsonb_build_object('statement_line_id',v_line.id,'amount',v_line.amount,'currency',v_line.currency),p_actor_user_id);
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('professional_payout_bank_reconciled','professional_payout',v_payout.id::text,
    jsonb_build_object('statement_line_id',v_line.id,'amount',v_line.amount,'currency',v_line.currency),p_actor_user_id);
  return to_jsonb(v_match);
end $$;

alter table public.reevizit_professionals enable row level security;
alter table public.reevizit_project_professional_assignments enable row level security;
alter table public.reevizit_professional_payables enable row level security;
alter table public.reevizit_professional_payouts enable row level security;
alter table public.reevizit_professional_payout_statement_matches enable row level security;
alter table public.reevizit_professional_financial_events enable row level security;

revoke all on public.reevizit_professionals,public.reevizit_project_professional_assignments,
  public.reevizit_professional_payables,public.reevizit_professional_payouts,
  public.reevizit_professional_payout_statement_matches,public.reevizit_professional_financial_events
  from anon,authenticated;
grant all on public.reevizit_professionals,public.reevizit_project_professional_assignments,
  public.reevizit_professional_payables,public.reevizit_professional_payouts,
  public.reevizit_professional_payout_statement_matches,public.reevizit_professional_financial_events
  to service_role;

revoke all on function public.reevizit_admin_create_professional(text,text,text,text[],uuid) from public,anon,authenticated;
revoke all on function public.reevizit_admin_assign_professional_to_project(uuid,uuid,numeric,jsonb,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_accept_professional_assignment(uuid,timestamptz,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_complete_professional_assignment(uuid,text,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_mark_professional_payable_due(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_initiate_professional_payout(uuid,text,uuid,text,text,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_confirm_professional_payout(uuid,text,text,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_fail_professional_payout(uuid,text,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_match_professional_payout_statement_line(uuid,uuid,text,uuid,text) from public,anon,authenticated;

grant execute on function public.reevizit_admin_create_professional(text,text,text,text[],uuid) to service_role;
grant execute on function public.reevizit_admin_assign_professional_to_project(uuid,uuid,numeric,jsonb,uuid,text) to service_role;
grant execute on function public.reevizit_admin_accept_professional_assignment(uuid,timestamptz,uuid,text) to service_role;
grant execute on function public.reevizit_admin_complete_professional_assignment(uuid,text,uuid,text) to service_role;
grant execute on function public.reevizit_admin_mark_professional_payable_due(uuid,uuid,text) to service_role;
grant execute on function public.reevizit_admin_initiate_professional_payout(uuid,text,uuid,text,text,uuid,text) to service_role;
grant execute on function public.reevizit_admin_confirm_professional_payout(uuid,text,text,uuid,text) to service_role;
grant execute on function public.reevizit_admin_fail_professional_payout(uuid,text,uuid,text) to service_role;
grant execute on function public.reevizit_admin_match_professional_payout_statement_line(uuid,uuid,text,uuid,text) to service_role;

grant usage,select on sequence public.reevizit_professional_ref_seq,public.reevizit_professional_payout_ref_seq to service_role;
