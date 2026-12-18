-- Approved 10/40/50 project payment schedule, bound to the existing Paystack attempt/payment pipeline.
-- The consultation credit is already reflected in invoices.total (generated as subtotal-discount-credit).
-- This migration does not change consultation checkout or webhook verification.

create table if not exists public.reevizit_project_payment_instalments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.reevizit_invoices(id) on delete restrict,
  project_id uuid not null references public.reevizit_projects(id) on delete restrict,
  instalment_type text not null check (instalment_type in ('commencement','completion')),
  amount numeric(20,2) not null check (amount>0 and amount=round(amount,2)),
  currency text not null default 'NGN' check (currency='NGN'),
  status text not null default 'pending' check (status in ('pending','paid','cancelled')),
  payment_id uuid unique references public.reevizit_payments(id) on delete restrict,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  unique(invoice_id,instalment_type)
);
create index if not exists reevizit_project_payment_instalments_project_idx
  on public.reevizit_project_payment_instalments(project_id,status);

create table if not exists public.reevizit_project_instalment_attempts (
  id uuid primary key default gen_random_uuid(),
  instalment_id uuid not null references public.reevizit_project_payment_instalments(id) on delete restrict,
  attempt_id uuid not null unique references public.reevizit_payment_attempts(id) on delete restrict,
  idempotency_key text not null unique,
  requested_amount numeric(20,2) not null check (requested_amount>0 and requested_amount=round(requested_amount,2)),
  status text not null default 'pending' check (status in ('pending','paid','failed','exception_review')),
  created_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  paid_payment_id uuid unique references public.reevizit_payments(id) on delete restrict
);
create unique index if not exists reevizit_project_instalment_one_pending_attempt_uidx
  on public.reevizit_project_instalment_attempts(instalment_id)
  where status='pending';

create or replace function public.reevizit_ensure_project_payment_schedule(p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.reevizit_invoices;
  v_project public.reevizit_projects;
  v_total_kobo bigint;
  v_gross_kobo bigint;
  v_commitment numeric(20,2);
  v_upfront numeric(20,2);
  v_completion numeric(20,2);
begin
  select * into v_invoice from public.reevizit_invoices where id=p_invoice_id for update;
  if not found or v_invoice.status<>'issued' then return; end if;
  select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
  if not found then raise exception 'Project invoice has no matching project' using errcode='23503'; end if;
  if v_invoice.currency<>'NGN' then
    raise exception 'New Reevizit project payment plans are NGN-only in V1' using errcode='23514';
  end if;
  if v_invoice.total is null or v_invoice.total<=0
    or v_invoice.total<>round(v_invoice.total,2) then
    raise exception 'Project invoice total must be a positive NGN amount with two-decimal precision' using errcode='23514';
  end if;
  -- The 10% commitment was already paid and applied as invoice consultation credit.
  -- Invoice total is therefore the remaining 90%: 40% of gross at quote acceptance
  -- and 50% of gross at completion. Do not create or charge the commitment again.
  if v_invoice.consultation_credit_applied is null or v_invoice.consultation_credit_applied<=0 then
    -- Preserve legacy invoices created before commitment-linked project records existed.
    -- New commitment-linked projects must always carry the verified 10% credit.
    if v_project.consultation_id is not null then
      raise exception 'A verified consultation commitment credit must be applied before creating the project instalment schedule' using errcode='23514';
    end if;
    return;
  end if;
  v_total_kobo:=round(v_invoice.total*100)::bigint;
  v_gross_kobo:=round((v_invoice.total+v_invoice.consultation_credit_applied)*100)::bigint;
  if v_total_kobo<=0 or v_gross_kobo<=v_total_kobo then
    raise exception 'Remaining project invoice balance and credited gross project value must be positive' using errcode='23514';
  end if;
  v_commitment:=round(v_gross_kobo*0.10)::numeric/100;
  if round(v_invoice.consultation_credit_applied*100)::bigint<>round(v_commitment*100)::bigint then
    raise exception 'Applied consultation credit must equal the verified 10 percent project commitment' using errcode='23514';
  end if;
  v_upfront:=floor(v_gross_kobo*0.40+0.5)/100;
  v_completion:=(v_total_kobo::numeric/100)-v_upfront;
  if exists(select 1 from public.reevizit_project_payment_instalments where invoice_id=v_invoice.id) then
    return;
  end if;
  insert into public.reevizit_project_payment_instalments(
    invoice_id,project_id,instalment_type,amount,currency
  ) values
    (v_invoice.id,v_project.id,'commencement',v_upfront,'NGN'),
    (v_invoice.id,v_project.id,'completion',v_completion,'NGN');
end
$$;

create or replace function public.reevizit_on_project_invoice_issued()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status='issued' and (tg_op='INSERT' or old.status is distinct from 'issued') then
    perform public.reevizit_ensure_project_payment_schedule(new.id);
  end if;
  return new;
end
$$;
drop trigger if exists reevizit_project_invoice_instalments_on_issue on public.reevizit_invoices;
create trigger reevizit_project_invoice_instalments_on_issue
after insert or update of status on public.reevizit_invoices
for each row execute function public.reevizit_on_project_invoice_issued();

create or replace function public.reevizit_sync_project_instalment_attempt_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('failed','expired','underpaid','overpaid','review_required') then
    update public.reevizit_project_instalment_attempts
      set status=case when new.status in ('underpaid','overpaid','review_required') then 'exception_review' else 'failed' end
    where attempt_id=new.id and status='pending';
  end if;
  return new;
end
$$;
drop trigger if exists reevizit_project_instalment_attempt_status_sync on public.reevizit_payment_attempts;
create trigger reevizit_project_instalment_attempt_status_sync
after update of status on public.reevizit_payment_attempts
for each row execute function public.reevizit_sync_project_instalment_attempt_status();

create or replace function public.reevizit_capture_project_instalment_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.reevizit_project_instalment_attempts;
  v_instalment public.reevizit_project_payment_instalments;
begin
  if new.attempt_id is null then return new; end if;
  select * into v_attempt from public.reevizit_project_instalment_attempts
    where attempt_id=new.attempt_id for update;
  if not found then return new; end if;
  select * into v_instalment from public.reevizit_project_payment_instalments
    where id=v_attempt.instalment_id for update;
  if not found then raise exception 'Project instalment mapping is missing' using errcode='23503'; end if;

  if new.status='confirmed' and new.invoice_id=v_instalment.invoice_id
    and new.currency='NGN' and new.amount_received=v_instalment.amount
    and new.amount_applied=v_instalment.amount and v_instalment.status='pending' then
    update public.reevizit_project_payment_instalments
      set status='paid',payment_id=new.id,paid_at=coalesce(new.confirmed_at,new.received_at,now())
      where id=v_instalment.id;
    update public.reevizit_project_instalment_attempts
      set status='paid',paid_payment_id=new.id where id=v_attempt.id;
  elsif new.status='exception_review' then
    update public.reevizit_project_instalment_attempts
      set status='exception_review' where id=v_attempt.id and status='pending';
  elsif new.status='confirmed' then
    raise exception 'Confirmed project instalment payment does not exactly match its immutable request' using errcode='23514';
  end if;
  return new;
end
$$;
drop trigger if exists reevizit_project_instalment_payment_capture on public.reevizit_payments;
create trigger reevizit_project_instalment_payment_capture
after insert on public.reevizit_payments
for each row execute function public.reevizit_capture_project_instalment_payment();

create or replace function public.reevizit_admin_create_project_instalment_attempt(
  p_instalment_id uuid,p_idempotency_key text,p_actor_user_id uuid,p_environment text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_instalment public.reevizit_project_payment_instalments;
  v_invoice public.reevizit_invoices;
  v_project public.reevizit_projects;
  v_mapping public.reevizit_project_instalment_attempts;
  v_created jsonb;
begin
  if p_instalment_id is null or p_actor_user_id is null
    or p_environment is null or p_environment not in ('test','live')
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$' then
    raise exception 'Invalid project instalment payment request' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('project-instalment:'||p_idempotency_key,0));

  select * into v_mapping from public.reevizit_project_instalment_attempts
    where idempotency_key=p_idempotency_key for update;
  if found then
    if v_mapping.instalment_id<>p_instalment_id then
      raise exception 'Instalment idempotency key was reused for a different payment request' using errcode='23505';
    end if;
    select * into v_instalment from public.reevizit_project_payment_instalments
      where id=v_mapping.instalment_id;
    select * into v_invoice from public.reevizit_invoices where id=v_instalment.invoice_id;
    return jsonb_build_object('attempt',
      (select to_jsonb(pa) from public.reevizit_payment_attempts pa where pa.id=v_mapping.attempt_id),
      'email',(select client_email from public.reevizit_projects where id=v_invoice.project_id),
      'instalment_id',v_instalment.id,'mapping',to_jsonb(v_mapping),'reused',true);
  end if;

  select * into v_instalment from public.reevizit_project_payment_instalments
    where id=p_instalment_id for update;
  if not found or v_instalment.status<>'pending' or v_instalment.currency<>'NGN' then
    raise exception 'Project instalment is not open for payment' using errcode='23514';
  end if;
  select * into v_invoice from public.reevizit_invoices
    where id=v_instalment.invoice_id and environment=p_environment for update;
  if not found or v_invoice.status not in ('issued','partially_paid','overdue')
    or v_invoice.currency<>'NGN' or v_invoice.total-v_invoice.amount_paid<v_instalment.amount then
    raise exception 'Project invoice is not payable for this instalment' using errcode='23514';
  end if;
  select * into v_project from public.reevizit_projects
    where id=v_instalment.project_id and environment=p_environment;
  if not found then raise exception 'Project belongs to a different payment environment' using errcode='23514'; end if;

  if v_instalment.instalment_type='commencement' then
    if v_project.status<>'awaiting_payment' or v_invoice.amount_paid<>0 then
      raise exception 'Commencement payment can only be requested before project activation' using errcode='23514';
    end if;
  else
    if not exists (
      select 1 from public.reevizit_project_payment_instalments first_instalment
      where first_instalment.invoice_id=v_invoice.id
        and first_instalment.instalment_type='commencement'
        and first_instalment.status='paid'
        and first_instalment.amount=v_invoice.amount_paid
    ) then
      raise exception 'Final payment can only be requested after client acceptance and the commencement instalment' using errcode='23514';
    end if;
  end if;

  if exists(select 1 from public.reevizit_project_instalment_attempts
    where instalment_id=v_instalment.id and status in ('pending','exception_review')) then
    raise exception 'An active payment request or unresolved payment exception exists for this instalment' using errcode='23514';
  end if;

  v_created:=public.reevizit_admin_create_paystack_attempt(
    v_invoice.id,v_instalment.amount,p_idempotency_key,p_actor_user_id,p_environment
  );
  insert into public.reevizit_project_instalment_attempts(
    instalment_id,attempt_id,idempotency_key,requested_amount,status,created_by
  ) values (
    v_instalment.id,(v_created->'attempt'->>'id')::uuid,p_idempotency_key,
    v_instalment.amount,'pending',p_actor_user_id
  ) returning * into v_mapping;
  return jsonb_build_object('attempt',v_created->'attempt','email',v_created->>'email',
    'instalment',to_jsonb(v_instalment),'mapping',to_jsonb(v_mapping),'reused',false);
end
$$;

alter table public.reevizit_project_payment_instalments enable row level security;
alter table public.reevizit_project_instalment_attempts enable row level security;
revoke all on public.reevizit_project_payment_instalments,public.reevizit_project_instalment_attempts from anon,authenticated;
grant all on public.reevizit_project_payment_instalments,public.reevizit_project_instalment_attempts to service_role;

revoke all on function public.reevizit_ensure_project_payment_schedule(uuid) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_project_instalment_attempt(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_ensure_project_payment_schedule(uuid) to service_role;
grant execute on function public.reevizit_admin_create_project_instalment_attempt(uuid,text,uuid,text) to service_role;
