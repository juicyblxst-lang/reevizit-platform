-- Explicit sandbox/live accounting separation for Reevizit.
-- Test records remain intact, but are tagged and excluded from live financial statements.

alter table public.reevizit_projects add column if not exists environment text not null default 'test';
alter table public.reevizit_invoices add column if not exists environment text not null default 'test';
alter table public.reevizit_consultations add column if not exists environment text not null default 'test';
alter table public.reevizit_payment_attempts add column if not exists environment text not null default 'test';
alter table public.reevizit_payments add column if not exists environment text not null default 'test';
alter table public.reevizit_payment_events add column if not exists environment text not null default 'test';
alter table public.reevizit_receipts add column if not exists environment text not null default 'test';
alter table public.reevizit_payment_exceptions add column if not exists environment text not null default 'test';
alter table public.reevizit_payment_links add column if not exists environment text not null default 'test';
alter table public.reevizit_payment_allocations add column if not exists environment text not null default 'test';
alter table public.reevizit_consultation_commitment_allocations add column if not exists environment text not null default 'test';
alter table public.reevizit_journal_entries add column if not exists environment text not null default 'live';
alter table public.reevizit_paystack_settlements add column if not exists environment text not null default 'test';
alter table public.reevizit_paystack_settlement_ingestions add column if not exists environment text not null default 'test';
alter table public.reevizit_bank_statement_imports add column if not exists environment text not null default 'live';
alter table public.reevizit_bank_statement_lines add column if not exists environment text not null default 'live';
alter table public.reevizit_finance_export_jobs add column if not exists environment text not null default 'test';

-- Classify existing Paystack activity as sandbox. No payments, receipts, invoices,
-- journals or source records are deleted or rewritten.
update public.reevizit_payment_attempts set environment='test' where provider='paystack';
update public.reevizit_projects p set environment='test'
where exists(select 1 from public.reevizit_invoices i
  join public.reevizit_payment_attempts a on a.invoice_id=i.id
  where i.project_id=p.id and a.provider='paystack');
update public.reevizit_invoices i set environment='test'
where exists(select 1 from public.reevizit_payment_attempts a where a.invoice_id=i.id and a.provider='paystack');
update public.reevizit_consultations c set environment='test'
where exists(select 1 from public.reevizit_payment_attempts a where a.consultation_id=c.id and a.provider='paystack');
update public.reevizit_payments p set environment=coalesce(a.environment,'test')
from public.reevizit_payment_attempts a where p.attempt_id=a.id;
update public.reevizit_payment_events set environment='test' where provider='paystack';
update public.reevizit_receipts r set environment=p.environment
from public.reevizit_payments p where r.payment_id=p.id;
update public.reevizit_payment_exceptions e set environment=coalesce(p.environment,a.environment,'test')
from public.reevizit_payments p
full join public.reevizit_payment_attempts a on false
where e.payment_id=p.id or (e.payment_id is null and e.attempt_id=a.id);
update public.reevizit_payment_links l set environment=a.environment
from public.reevizit_payment_attempts a where l.attempt_id=a.id;
update public.reevizit_payment_allocations a set environment=p.environment
from public.reevizit_payments p where a.payment_id=p.id;
update public.reevizit_consultation_commitment_allocations a set environment=p.environment
from public.reevizit_payments p where a.payment_id=p.id;
update public.reevizit_journal_entries j set environment=p.environment
from public.reevizit_payments p
where j.source_type='payment' and j.source_id=p.id;
update public.reevizit_paystack_settlements set environment='test' where true;
update public.reevizit_paystack_settlement_ingestions set environment='test' where true;

alter table public.reevizit_projects add constraint reevizit_projects_environment_check check(environment in ('test','live'));
alter table public.reevizit_invoices add constraint reevizit_invoices_environment_check check(environment in ('test','live'));
alter table public.reevizit_consultations add constraint reevizit_consultations_environment_check check(environment in ('test','live'));
alter table public.reevizit_payment_attempts add constraint reevizit_payment_attempts_environment_check check(environment in ('test','live'));
alter table public.reevizit_payments add constraint reevizit_payments_environment_check check(environment in ('test','live'));
alter table public.reevizit_payment_events add constraint reevizit_payment_events_environment_check check(environment in ('test','live'));
alter table public.reevizit_receipts add constraint reevizit_receipts_environment_check check(environment in ('test','live'));
alter table public.reevizit_payment_exceptions add constraint reevizit_payment_exceptions_environment_check check(environment in ('test','live'));
alter table public.reevizit_payment_links add constraint reevizit_payment_links_environment_check check(environment in ('test','live'));
alter table public.reevizit_payment_allocations add constraint reevizit_payment_allocations_environment_check check(environment in ('test','live'));
alter table public.reevizit_consultation_commitment_allocations add constraint reevizit_consultation_commitment_allocations_environment_check check(environment in ('test','live'));
alter table public.reevizit_journal_entries add constraint reevizit_journal_entries_environment_check check(environment in ('test','live'));
alter table public.reevizit_paystack_settlements add constraint reevizit_paystack_settlements_environment_check check(environment in ('test','live'));
alter table public.reevizit_paystack_settlement_ingestions add constraint reevizit_paystack_settlement_ingestions_environment_check check(environment in ('test','live'));
alter table public.reevizit_bank_statement_imports add constraint reevizit_bank_statement_imports_environment_check check(environment in ('test','live'));
alter table public.reevizit_bank_statement_lines add constraint reevizit_bank_statement_lines_environment_check check(environment in ('test','live'));
alter table public.reevizit_finance_export_jobs add constraint reevizit_finance_export_jobs_environment_check check(environment in ('test','live'));

-- Provider identifiers are scoped to their environment.
alter table public.reevizit_payment_events drop constraint if exists reevizit_payment_events_provider_provider_event_id_key;
alter table public.reevizit_payment_events add constraint reevizit_payment_events_provider_env_event_key unique(provider,environment,provider_event_id);
alter table public.reevizit_payments drop constraint if exists reevizit_payments_provider_provider_reference_key;
alter table public.reevizit_payments add constraint reevizit_payments_provider_env_reference_key unique(provider,environment,provider_reference);
alter table public.reevizit_payments drop constraint if exists reevizit_payments_provider_provider_transaction_id_key;
alter table public.reevizit_payments add constraint reevizit_payments_provider_env_transaction_key unique(provider,environment,provider_transaction_id);
alter table public.reevizit_payment_attempts drop constraint if exists reevizit_payment_attempts_provider_reference_key;
alter table public.reevizit_payment_attempts add constraint reevizit_payment_attempts_provider_env_reference_key unique(provider,environment,provider_reference);
alter table public.reevizit_paystack_settlements drop constraint if exists reevizit_paystack_settlements_settlement_reference_key;
alter table public.reevizit_paystack_settlements add constraint reevizit_paystack_settlements_env_reference_key unique(environment,settlement_reference);
alter table public.reevizit_paystack_settlement_ingestions drop constraint if exists reevizit_paystack_settlement_ingesti_provider_settlement_id_key;
alter table public.reevizit_paystack_settlement_ingestions drop constraint if exists reevizit_paystack_settlement_ingestion_settlement_reference_key;
alter table public.reevizit_paystack_settlement_ingestions add constraint reevizit_paystack_settlement_ingestions_env_provider_key unique(environment,provider_settlement_id);
alter table public.reevizit_paystack_settlement_ingestions add constraint reevizit_paystack_settlement_ingestions_env_reference_key unique(environment,settlement_reference);

create or replace function public.reevizit_sync_financial_environment()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  v_environment text;
  v_request_environment text:=nullif(current_setting('reevizit.paystack_environment',true),'');
begin
  if tg_table_name='reevizit_projects' then
    new.environment:=coalesce(v_request_environment,new.environment,'test');
  elsif tg_table_name='reevizit_invoices' then
    select environment into v_environment from public.reevizit_projects where id=new.project_id;
    new.environment:=coalesce(v_environment,v_request_environment,new.environment,'test');
  elsif tg_table_name='reevizit_consultations' then
    if new.agreed_project_id is not null then
      select environment into v_environment from public.reevizit_projects where id=new.agreed_project_id;
    end if;
    new.environment:=coalesce(v_environment,v_request_environment,new.environment,'test');
  elsif tg_table_name='reevizit_payment_attempts' then
    if new.invoice_id is not null then
      select environment into v_environment from public.reevizit_invoices where id=new.invoice_id;
    elsif new.consultation_id is not null then
      select environment into v_environment from public.reevizit_consultations where id=new.consultation_id;
    end if;
    v_environment:=coalesce(v_environment,v_request_environment,new.environment,'test');
    if v_request_environment is not null and v_request_environment<>v_environment then
      raise exception 'Payment attempt environment does not match the active Paystack environment' using errcode='23514';
    end if;
    new.environment:=v_environment;
  elsif tg_table_name='reevizit_payments' then
    if new.attempt_id is not null then
      select environment into v_environment from public.reevizit_payment_attempts where id=new.attempt_id;
    elsif new.invoice_id is not null then
      select environment into v_environment from public.reevizit_invoices where id=new.invoice_id;
    elsif new.consultation_id is not null then
      select environment into v_environment from public.reevizit_consultations where id=new.consultation_id;
    end if;
    v_environment:=coalesce(v_environment,v_request_environment,new.environment,'test');
    if v_request_environment is not null and v_request_environment<>v_environment then
      raise exception 'Payment environment does not match its source attempt or document' using errcode='23514';
    end if;
    new.environment:=v_environment;
  elsif tg_table_name='reevizit_payment_events' then
    new.environment:=coalesce(v_request_environment,new.environment,'test');
  elsif tg_table_name='reevizit_receipts' then
    select environment into v_environment from public.reevizit_payments where id=new.payment_id;
    new.environment:=coalesce(v_environment,new.environment,'test');
  elsif tg_table_name='reevizit_payment_exceptions' then
    if new.payment_id is not null then
      select environment into v_environment from public.reevizit_payments where id=new.payment_id;
    elsif new.attempt_id is not null then
      select environment into v_environment from public.reevizit_payment_attempts where id=new.attempt_id;
    end if;
    new.environment:=coalesce(v_environment,v_request_environment,new.environment,'test');
  elsif tg_table_name='reevizit_payment_links' then
    select environment into v_environment from public.reevizit_payment_attempts where id=new.attempt_id;
    new.environment:=coalesce(v_environment,new.environment,'test');
  elsif tg_table_name='reevizit_payment_allocations' then
    select environment into v_environment from public.reevizit_payments where id=new.payment_id;
    new.environment:=coalesce(v_environment,new.environment,'test');
  elsif tg_table_name='reevizit_consultation_commitment_allocations' then
    select environment into v_environment from public.reevizit_payments where id=new.payment_id;
    new.environment:=coalesce(v_environment,new.environment,'test');
  elsif tg_table_name='reevizit_journal_entries' then
    if new.source_type='payment' and new.source_id is not null then
      select environment into v_environment from public.reevizit_payments where id=new.source_id;
    elsif new.source_type='paystack_settlement' and new.source_id is not null then
      select environment into v_environment from public.reevizit_paystack_settlements where id=new.source_id;
    elsif new.source_type='invoice' and new.source_id is not null then
      select environment into v_environment from public.reevizit_invoices where id=new.source_id;
    elsif new.source_type='consultation_commitment_allocation' and new.source_id is not null then
      select p.environment into v_environment
      from public.reevizit_payment_exceptions e
      join public.reevizit_payments p on p.id=e.payment_id
      where e.id=new.source_id;
    elsif new.source_type in ('payment_allocation','payment_exception_allocation') and new.source_id is not null then
      select environment into v_environment from public.reevizit_payment_allocations where id=new.source_id;
      if v_environment is null then
        select p.environment into v_environment
        from public.reevizit_payment_exceptions e
        join public.reevizit_payments p on p.id=e.payment_id
        where e.id=new.source_id;
      end if;
    elsif new.metadata ? 'environment' then
      v_environment:=new.metadata->>'environment';
    end if;
    new.environment:=coalesce(v_environment,new.environment,'live');
  elsif tg_table_name='reevizit_paystack_settlements' then
    new.environment:=coalesce(v_request_environment,new.environment,'test');
  elsif tg_table_name='reevizit_paystack_settlement_ingestions' then
    new.environment:=coalesce(v_request_environment,new.environment,'test');
  elsif tg_table_name='reevizit_bank_statement_lines' then
    select environment into v_environment from public.reevizit_bank_statement_imports where id=new.import_id;
    new.environment:=coalesce(v_environment,new.environment,'live');
  end if;
  return new;
end
$$;

create trigger reevizit_projects_environment before insert or update of environment on public.reevizit_projects
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_invoices_environment before insert or update of environment on public.reevizit_invoices
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_consultations_environment before insert or update of environment on public.reevizit_consultations
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_payment_attempts_environment before insert or update of environment on public.reevizit_payment_attempts
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_payments_environment before insert or update of environment on public.reevizit_payments
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_payment_events_environment before insert or update of environment on public.reevizit_payment_events
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_receipts_environment before insert or update of environment on public.reevizit_receipts
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_payment_exceptions_environment before insert or update of environment on public.reevizit_payment_exceptions
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_payment_links_environment before insert or update of environment on public.reevizit_payment_links
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_payment_allocations_environment before insert or update of environment on public.reevizit_payment_allocations
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_commitment_allocations_environment before insert or update of environment on public.reevizit_consultation_commitment_allocations
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_journal_entries_environment before insert or update of environment on public.reevizit_journal_entries
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_paystack_settlements_environment before insert or update of environment on public.reevizit_paystack_settlements
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_settlement_ingestions_environment before insert or update of environment on public.reevizit_paystack_settlement_ingestions
for each row execute function public.reevizit_sync_financial_environment();
create trigger reevizit_bank_statement_lines_environment before insert or update of environment on public.reevizit_bank_statement_lines
for each row execute function public.reevizit_sync_financial_environment();

create or replace function public.reevizit_assert_environment_match()
returns trigger language plpgsql set search_path='' as $$
declare v_environment text;
begin
  if new.matched_payment_id is not null then
    select environment into v_environment from public.reevizit_payments where id=new.matched_payment_id;
  elsif new.matched_settlement_id is not null then
    select environment into v_environment from public.reevizit_paystack_settlements where id=new.matched_settlement_id;
  end if;
  if v_environment is not null and new.environment<>v_environment then
    raise exception 'Bank statement line and matched financial record belong to different environments' using errcode='23514';
  end if;
  return new;
end
$$;
create trigger reevizit_statement_environment_match before insert or update of matched_payment_id,matched_settlement_id,environment
on public.reevizit_bank_statement_lines for each row execute function public.reevizit_assert_environment_match();

create or replace function public.reevizit_assert_settlement_payment_environment()
returns trigger language plpgsql set search_path='' as $$
declare v_settlement_environment text; v_payment_environment text;
begin
  select environment into v_settlement_environment from public.reevizit_paystack_settlements where id=new.settlement_id;
  select environment into v_payment_environment from public.reevizit_payments where id=new.payment_id;
  if v_settlement_environment is null or v_payment_environment is null or v_settlement_environment<>v_payment_environment then
    raise exception 'Paystack settlement and payment belong to different environments' using errcode='23514';
  end if;
  return new;
end
$$;
create trigger reevizit_settlement_payment_environment before insert or update on public.reevizit_paystack_settlement_payments
for each row execute function public.reevizit_assert_settlement_payment_environment();

-- Scope the existing Paystack event deduplication and duplicate-transaction lookup to the active environment.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamp with time zone,boolean)'::regprocedure);
  v_definition:=replace(v_definition,
    'where provider_reference=p_reference and provider=''paystack'' for update',
    'where provider_reference=p_reference and provider=''paystack'' and environment=coalesce(nullif(current_setting(''reevizit.paystack_environment'',true),''''),''test'') for update');
  v_definition:=replace(v_definition,
    'where provider=''paystack'' and (provider_transaction_id=p_transaction_id or provider_reference=p_reference) limit 1',
    'where provider=''paystack'' and environment=coalesce(nullif(current_setting(''reevizit.paystack_environment'',true),''''),''test'') and (provider_transaction_id=p_transaction_id or provider_reference=p_reference) limit 1');
  if position('current_setting(''reevizit.paystack_environment''' in v_definition)=0 then
    raise exception 'Paystack event processor environment scoping was not applied';
  end if;
  execute v_definition;
end
$$;

-- Environment-aware RPC wrappers. The legacy function bodies remain internal implementation details.
create or replace function public.reevizit_admin_create_project_from_quote_audited(
  p_quote_id uuid,p_title text,p_target_date date,p_actor_user_id uuid,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid project environment' using errcode='22023'; end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_create_project_from_quote_audited(p_quote_id,p_title,p_target_date,p_actor_user_id);
  return v_result;
end
$$;

create or replace function public.reevizit_public_create_consultation_checkout(
  p_name text,p_email text,p_phone text,p_service_ids uuid[],p_package_ids uuid[],
  p_idempotency_key text,p_commitment_terms_accepted boolean,p_commitment_terms_version text,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid checkout environment' using errcode='22023'; end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_public_create_consultation_checkout(
    p_name,p_email,p_phone,p_service_ids,p_package_ids,p_idempotency_key,
    p_commitment_terms_accepted,p_commitment_terms_version
  );
  return v_result;
end
$$;

create or replace function public.reevizit_admin_create_paystack_attempt(
  p_invoice_id uuid,p_amount numeric,p_idempotency_key text,p_actor_user_id uuid,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_invoice_environment text; v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid payment environment' using errcode='22023'; end if;
  select environment into v_invoice_environment from public.reevizit_invoices where id=p_invoice_id;
  if v_invoice_environment is null or v_invoice_environment<>p_environment then
    raise exception 'Invoice belongs to a different payment environment' using errcode='23514';
  end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_create_paystack_attempt(p_invoice_id,p_amount,p_idempotency_key,p_actor_user_id);
  return v_result;
end
$$;

create or replace function public.reevizit_admin_create_paystack_consultation_topup(
  p_consultation_id uuid,p_idempotency_key text,p_actor_user_id uuid,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_consultation_environment text; v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid top-up environment' using errcode='22023'; end if;
  select environment into v_consultation_environment from public.reevizit_consultations where id=p_consultation_id;
  if v_consultation_environment is null or v_consultation_environment<>p_environment then
    raise exception 'Consultation belongs to a different payment environment' using errcode='23514';
  end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_create_paystack_consultation_topup(p_consultation_id,p_idempotency_key,p_actor_user_id);
  return v_result;
end
$$;

create or replace function public.reevizit_process_paystack_event(
  p_event_id text,p_event_type text,p_payload_hash text,p_reference text,p_transaction_id text,
  p_amount numeric,p_currency text,p_received_at timestamptz,p_success boolean,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_attempt_environment text; v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid webhook environment' using errcode='22023'; end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  select environment into v_attempt_environment from public.reevizit_payment_attempts
  where provider='paystack' and provider_reference=p_reference and environment=p_environment;
  if v_attempt_environment is not null and v_attempt_environment<>p_environment then
    raise exception 'Webhook environment does not match its payment attempt' using errcode='23514';
  end if;
  v_result:=public.reevizit_process_paystack_event(
    p_environment||':'||p_event_id,p_event_type,p_payload_hash,p_reference,p_transaction_id,
    p_amount,p_currency,p_received_at,p_success
  );
  return v_result;
end
$$;

create or replace function public.reevizit_admin_record_paystack_settlement(
  p_settlement_reference text,p_gross_amount numeric,p_fees_amount numeric,p_settled_at timestamptz,
  p_bank_reference text,p_payment_allocations jsonb,p_notes text,p_actor_user_id uuid,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid settlement environment' using errcode='22023'; end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_record_paystack_settlement(
    case when left(p_settlement_reference,length(p_environment)+1)=p_environment||':'
      then p_settlement_reference else p_environment||':'||p_settlement_reference end,
    p_gross_amount,p_fees_amount,p_settled_at,p_bank_reference,p_payment_allocations,p_notes,p_actor_user_id
  );
  return v_result;
end
$$;

-- Revoke the legacy overloads so all application traffic must supply an environment.
revoke all on function public.reevizit_admin_create_project_from_quote_audited(uuid,text,date,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamptz,boolean) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_record_paystack_settlement(text,numeric,numeric,timestamptz,text,jsonb,text,uuid) from public,anon,authenticated,service_role;

grant execute on function public.reevizit_admin_create_project_from_quote_audited(uuid,text,date,uuid,text) to service_role;
grant execute on function public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text,text) to service_role;
grant execute on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) to service_role;
grant execute on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) to service_role;
grant execute on function public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamptz,boolean,text) to service_role;
grant execute on function public.reevizit_admin_record_paystack_settlement(text,numeric,numeric,timestamptz,text,jsonb,text,uuid,text) to service_role;

-- Live finance statements exclude sandbox postings by default. Explicit environment overloads
-- keep the preview dashboard useful without allowing test balances into production totals.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_admin_finance_summary(timestamptz,timestamptz)'::regprocedure);
  v_definition:=replace(v_definition,
    'public.reevizit_admin_finance_summary(p_from timestamp with time zone, p_to timestamp with time zone)',
    'public.reevizit_admin_finance_summary(p_from timestamp with time zone, p_to timestamp with time zone, p_environment text)');
  v_definition:=replace(v_definition,
    'where status in (''confirmed'',''exception_review'') and received_at>=p_from and received_at<p_to',
    'where environment=p_environment and status in (''confirmed'',''exception_review'') and received_at>=p_from and received_at<p_to');
  v_definition:=replace(v_definition,
    'where incurred_at>=p_from::date and incurred_at<p_to::date',
    'where p_environment=''live'' and incurred_at>=p_from::date and incurred_at<p_to::date');
  v_definition:=replace(v_definition,
    'where status in (''issued'',''partially_paid'',''overdue'')',
    'where environment=p_environment and status in (''issued'',''partially_paid'',''overdue'')');
  execute v_definition;
end
$$;

create or replace function public.reevizit_admin_finance_summary(p_from timestamptz,p_to timestamptz)
returns jsonb language sql stable set search_path='' as $$
  select public.reevizit_admin_finance_summary(p_from,p_to,'live');
$$;

do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_admin_cash_flow_statement(date,date)'::regprocedure);
  v_definition:=replace(v_definition,
    'public.reevizit_admin_cash_flow_statement(p_from date, p_to date)',
    'public.reevizit_admin_cash_flow_statement(p_from date, p_to date, p_environment text)');
  v_definition:=replace(v_definition,
    'where j.status in (''posted'',''reversed'')',
    'where j.environment=p_environment and j.status in (''posted'',''reversed'')');
  execute v_definition;
end
$$;
create or replace function public.reevizit_admin_cash_flow_statement(p_from date,p_to date)
returns jsonb language sql stable security definer set search_path='' as $$
  select public.reevizit_admin_cash_flow_statement(p_from,p_to,'live');
$$;

do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_admin_balance_sheet(date)'::regprocedure);
  v_definition:=replace(v_definition,
    'public.reevizit_admin_balance_sheet(p_as_of date)',
    'public.reevizit_admin_balance_sheet(p_as_of date, p_environment text)');
  v_definition:=replace(v_definition,
    'and j.status in (''posted'',''reversed'')',
    'and j.environment=p_environment and j.status in (''posted'',''reversed'')');
  execute v_definition;
end
$$;
create or replace function public.reevizit_admin_balance_sheet(p_as_of date)
returns jsonb language sql stable security definer set search_path='' as $$
  select public.reevizit_admin_balance_sheet(p_as_of,'live');
$$;

do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_admin_accounts_receivable_aging(date)'::regprocedure);
  v_definition:=replace(v_definition,
    'public.reevizit_admin_accounts_receivable_aging(p_as_of date)',
    'public.reevizit_admin_accounts_receivable_aging(p_as_of date, p_environment text)');
  v_definition:=replace(v_definition,
    'where i.status in (''issued'',''partially_paid'',''overdue'')',
    'where i.environment=p_environment and i.status in (''issued'',''partially_paid'',''overdue'')');
  execute v_definition;
end
$$;
create or replace function public.reevizit_admin_accounts_receivable_aging(p_as_of date)
returns jsonb language sql stable security definer set search_path='' as $$
  select public.reevizit_admin_accounts_receivable_aging(p_as_of,'live');
$$;

-- Keep the general ledger reconciliation report scoped to live entries; test journals
-- remain immutable and separately inspectable via environment-tagged journal rows.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_admin_accounting_reconciliation()'::regprocedure);
  v_definition:=replace(v_definition,
    'where j.status in (''posted'',''reversed'')',
    'where j.environment=''live'' and j.status in (''posted'',''reversed'')');
  v_definition:=replace(v_definition,
    'from public.reevizit_journal_entries where status=''draft''',
    'from public.reevizit_journal_entries where environment=''live'' and status=''draft''');
  v_definition:=replace(v_definition,
    'where p.created_at>=c.ledger_enabled_at',
    'where p.environment=''live'' and p.created_at>=c.ledger_enabled_at');
  v_definition:=replace(v_definition,
    'where i.status=''issued'' and i.issued_at>=c.ledger_enabled_at',
    'where i.environment=''live'' and i.status=''issued'' and i.issued_at>=c.ledger_enabled_at');
  v_definition:=replace(v_definition,
    'where a.account_code in (''2010'',''7010'',''11010'') and j.status',
    'where a.account_code in (''2010'',''7010'',''11010'') and j.environment=''live'' and j.status');
  v_definition:=replace(v_definition,
    'where a.account_code in (''1020'',''6020'') and j.status',
    'where a.account_code in (''1020'',''6020'') and j.environment=''live'' and j.status');
  v_definition:=replace(v_definition,
    'where a.account_code=''2050'' and j.status',
    'where a.account_code=''2050'' and j.environment=''live'' and j.status');
  v_definition:=replace(v_definition,
    'where a.account_code=''6050'' and j.status',
    'where a.account_code=''6050'' and j.environment=''live'' and j.status');
  v_definition:=replace(v_definition,
    'and j.status in (''posted'',''reversed'')',
    'and j.environment=''live'' and j.status in (''posted'',''reversed'')');
  execute v_definition;
end
$$;

-- Preserve cross-environment invoice integrity: payment and receipt totals only reconcile
-- against records from the same environment as their invoice/consultation.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_admin_financial_reconciliation()'::regprocedure);
  v_definition:=replace(v_definition,
    'select invoice_id,currency,sum(amount_applied)::numeric(18,2) applied',
    'select invoice_id,currency,environment,sum(amount_applied)::numeric(18,2) applied');
  v_definition:=replace(v_definition,
    'group by invoice_id,currency',
    'group by invoice_id,currency,environment');
  v_definition:=replace(v_definition,
    'select invoice_id,currency,sum(amount)::numeric(18,2) receipted,count(*)::integer receipt_count',
    'select invoice_id,currency,environment,sum(amount)::numeric(18,2) receipted,count(*)::integer receipt_count');
  v_definition:=replace(v_definition,
    'left join payment_totals p on p.invoice_id=i.id and p.currency=i.currency',
    'left join payment_totals p on p.invoice_id=i.id and p.currency=i.currency and p.environment=i.environment');
  v_definition:=replace(v_definition,
    'left join receipt_totals r on r.invoice_id=i.id and r.currency=i.currency',
    'left join receipt_totals r on r.invoice_id=i.id and r.currency=i.currency and r.environment=i.environment');
  v_definition:=replace(v_definition,
    'select consultation_id,sum(amount_applied) filter(where status=''confirmed'')::numeric(18,2) applied_payments',
    'select consultation_id,environment,sum(amount_applied) filter(where status=''confirmed'')::numeric(18,2) applied_payments');
  v_definition:=replace(v_definition,
    'select consultation_id,sum(amount)::numeric(18,2) issued_receipts',
    'select consultation_id,environment,sum(amount)::numeric(18,2) issued_receipts');
  v_definition:=replace(v_definition,
    'group by consultation_id',
    'group by consultation_id,environment');
  v_definition:=replace(v_definition,
    'left join consultation_payment_totals p on p.consultation_id=c.id',
    'left join consultation_payment_totals p on p.consultation_id=c.id and p.environment=c.environment');
  v_definition:=replace(v_definition,
    'left join consultation_receipt_totals r on r.consultation_id=c.id',
    'left join consultation_receipt_totals r on r.consultation_id=c.id and r.environment=c.environment');
  execute v_definition;
end
$$;

-- Finance exports carry an environment and cannot mix test rows into live exports.
grant execute on function public.reevizit_admin_finance_summary(timestamptz,timestamptz,text) to service_role;
grant execute on function public.reevizit_admin_cash_flow_statement(date,date,text) to service_role;
grant execute on function public.reevizit_admin_balance_sheet(date,text) to service_role;
grant execute on function public.reevizit_admin_accounts_receivable_aging(date,text) to service_role;


-- Separate the trial balance and P&L views by environment. Existing view names are
-- production/live by default; the *_test views are used only by a test-mode API deployment.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_viewdef('public.reevizit_trial_balance'::regclass,true);
  v_definition:=replace(v_definition,
    'j.status = ANY (ARRAY[''posted''::text, ''reversed''::text])',
    'j.environment = ''live'' AND j.status = ANY (ARRAY[''posted''::text, ''reversed''::text])');
  execute 'create or replace view public.reevizit_trial_balance as '||v_definition;
  v_definition:=replace(v_definition,'j.environment = ''live''','j.environment = ''test''');
  execute 'create or replace view public.reevizit_trial_balance_test as '||v_definition;

  v_definition:=pg_get_viewdef('public.reevizit_profit_and_loss'::regclass,true);
  v_definition:=replace(v_definition,
    'j.status = ANY (ARRAY[''posted''::text, ''reversed''::text])',
    'j.environment = ''live'' AND j.status = ANY (ARRAY[''posted''::text, ''reversed''::text])');
  execute 'create or replace view public.reevizit_profit_and_loss as '||v_definition;
  v_definition:=replace(v_definition,'j.environment = ''live''','j.environment = ''test''');
  execute 'create or replace view public.reevizit_profit_and_loss_test as '||v_definition;
end
$$;
grant select on public.reevizit_trial_balance_test,public.reevizit_profit_and_loss_test to service_role;

-- Environment-aware accounting integrity report. The no-argument function remains
-- a live-only compatibility entry point for the scheduled production reconciliation.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_admin_accounting_reconciliation()'::regprocedure);
  v_definition:=replace(v_definition,
    'public.reevizit_admin_accounting_reconciliation()',
    'public.reevizit_admin_accounting_reconciliation(p_environment text)');
  v_definition:=replace(v_definition,'environment=''live''','environment=p_environment');
  v_definition:=replace(v_definition,
    E'from public.reevizit_payment_allocations a\n  where not exists',
    E'from public.reevizit_payment_allocations a\n  where a.environment=p_environment and not exists');
  v_definition:=replace(v_definition,
    E'from public.reevizit_consultation_commitment_allocations a\n  where not exists',
    E'from public.reevizit_consultation_commitment_allocations a\n  where a.environment=p_environment and not exists');
  v_definition:=replace(v_definition,
    'from public.reevizit_bank_statement_imports\n  where statement_to is not null',
    'from public.reevizit_bank_statement_imports\n  where environment=p_environment and statement_to is not null');
  execute v_definition;
end
$$;
create or replace function public.reevizit_admin_accounting_reconciliation()
returns jsonb language sql stable security definer set search_path='' as $$
  select public.reevizit_admin_accounting_reconciliation('live');
$$;

-- Environment-aware payment/receipt reconciliation, with live as the compatibility default.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_admin_financial_reconciliation()'::regprocedure);
  v_definition:=replace(v_definition,
    'public.reevizit_admin_financial_reconciliation()',
    'public.reevizit_admin_financial_reconciliation(p_environment text)');
  v_definition:=replace(v_definition,
    'left join receipt_totals r on r.invoice_id=i.id and r.currency=i.currency and r.environment=i.environment',
    'left join receipt_totals r on r.invoice_id=i.id and r.currency=i.currency and r.environment=i.environment where i.environment=p_environment');
  v_definition:=replace(v_definition,
    'left join consultation_receipt_totals r on r.consultation_id=c.id and r.environment=c.environment',
    'left join consultation_receipt_totals r on r.consultation_id=c.id and r.environment=c.environment where c.environment=p_environment');
  v_definition:=replace(v_definition,
    'from public.reevizit_payment_exceptions where status=''open''',
    'from public.reevizit_payment_exceptions where environment=p_environment and status=''open''');
  v_definition:=replace(v_definition,
    'from public.reevizit_payment_events where processing_status not in',
    'from public.reevizit_payment_events where environment=p_environment and processing_status not in');
  v_definition:=replace(v_definition,
    '(select count(*)::integer from public.reevizit_invoices) invoices',
    '(select count(*)::integer from public.reevizit_invoices where environment=p_environment) invoices');
  v_definition:=replace(v_definition,
    '(select count(*)::integer from public.reevizit_payments) payments',
    '(select count(*)::integer from public.reevizit_payments where environment=p_environment) payments');
  v_definition:=replace(v_definition,
    '(select count(*)::integer from public.reevizit_receipts) receipts',
    '(select count(*)::integer from public.reevizit_receipts where environment=p_environment) receipts');
  v_definition:=replace(v_definition,
    '(select count(*)::integer from public.reevizit_payment_events) events',
    '(select count(*)::integer from public.reevizit_payment_events where environment=p_environment) events');
  v_definition:=replace(v_definition,
    '(select count(*)::integer from public.reevizit_expenses) expenses',
    '(select case when p_environment=''live'' then count(*) else 0 end::integer from public.reevizit_expenses) expenses');
  v_definition:=replace(v_definition,
    '(select count(*)::integer from public.reevizit_consultations) consultations',
    '(select count(*)::integer from public.reevizit_consultations where environment=p_environment) consultations');
  execute v_definition;
end
$$;
create or replace function public.reevizit_admin_financial_reconciliation()
returns jsonb language sql stable security definer set search_path='' as $$
  select public.reevizit_admin_financial_reconciliation('live');
$$;

grant execute on function public.reevizit_admin_accounting_reconciliation(text) to service_role;
grant execute on function public.reevizit_admin_financial_reconciliation(text) to service_role;


-- Manual payment and bank statement entry inherit the deployment environment too.
create or replace function public.reevizit_admin_record_manual_payment(
  p_invoice_id uuid,p_amount numeric,p_currency text,p_method text,p_reference text,
  p_received_at timestamptz,p_notes text,p_actor_user_id uuid,p_environment text,p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_invoice_environment text; v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid manual payment environment' using errcode='22023'; end if;
  select environment into v_invoice_environment from public.reevizit_invoices where id=p_invoice_id;
  if v_invoice_environment is null or v_invoice_environment<>p_environment then
    raise exception 'Invoice belongs to a different payment environment' using errcode='23514';
  end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_record_manual_payment(
    p_invoice_id,p_amount,p_currency,p_method,p_reference,p_received_at,p_notes,p_actor_user_id,p_idempotency_key
  );
  return v_result;
end
$$;

create or replace function public.reevizit_set_bank_statement_import_environment()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_environment text:=nullif(current_setting('reevizit.paystack_environment',true),'');
begin
  new.environment:=coalesce(v_environment,new.environment,'live');
  return new;
end
$$;
create trigger reevizit_bank_statement_import_environment
before insert or update of environment on public.reevizit_bank_statement_imports
for each row execute function public.reevizit_set_bank_statement_import_environment();

create or replace function public.reevizit_admin_import_bank_statement(
  p_account_code text,p_currency text,p_statement_from date,p_statement_to date,p_source_filename text,
  p_opening_balance numeric,p_closing_balance numeric,p_lines jsonb,p_actor_user_id uuid,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid statement environment' using errcode='22023'; end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_import_bank_statement(
    p_account_code,p_currency,p_statement_from,p_statement_to,p_source_filename,
    p_opening_balance,p_closing_balance,p_lines,p_actor_user_id
  );
  return v_result;
end
$$;

revoke all on function public.reevizit_admin_record_manual_payment(uuid,numeric,text,text,text,timestamptz,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_record_manual_payment(uuid,numeric,text,text,text,timestamptz,text,uuid,text) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_record_manual_payment(uuid,numeric,text,text,text,timestamptz,text,uuid,text,text) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_import_bank_statement(text,text,date,date,text,numeric,numeric,jsonb,uuid) from public,anon,authenticated,service_role;
grant execute on function public.reevizit_admin_record_manual_payment(uuid,numeric,text,text,text,timestamptz,text,uuid,text,text) to service_role;
grant execute on function public.reevizit_admin_import_bank_statement(text,text,date,date,text,numeric,numeric,jsonb,uuid,text) to service_role;


-- New SECURITY DEFINER entry points are service-role only; trigger helpers are not RPCs.
revoke all on function public.reevizit_sync_financial_environment() from public,anon,authenticated,service_role;
revoke all on function public.reevizit_assert_environment_match() from public,anon,authenticated,service_role;
revoke all on function public.reevizit_assert_settlement_payment_environment() from public,anon,authenticated,service_role;
revoke all on function public.reevizit_set_bank_statement_import_environment() from public,anon,authenticated,service_role;

revoke all on function public.reevizit_admin_create_project_from_quote_audited(uuid,text,date,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_paystack_attempt(uuid,numeric,text,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamptz,boolean,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_record_paystack_settlement(text,numeric,numeric,timestamptz,text,jsonb,text,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_record_manual_payment(uuid,numeric,text,text,text,timestamptz,text,uuid,text,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_import_bank_statement(text,text,date,date,text,numeric,numeric,jsonb,uuid,text) from public,anon,authenticated;

revoke all on function public.reevizit_admin_finance_summary(timestamptz,timestamptz) from public,anon,authenticated;
revoke all on function public.reevizit_admin_finance_summary(timestamptz,timestamptz,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_cash_flow_statement(date,date) from public,anon,authenticated;
revoke all on function public.reevizit_admin_cash_flow_statement(date,date,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_balance_sheet(date) from public,anon,authenticated;
revoke all on function public.reevizit_admin_balance_sheet(date,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_accounts_receivable_aging(date) from public,anon,authenticated;
revoke all on function public.reevizit_admin_accounts_receivable_aging(date,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_accounting_reconciliation() from public,anon,authenticated;
revoke all on function public.reevizit_admin_accounting_reconciliation(text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_financial_reconciliation() from public,anon,authenticated;
revoke all on function public.reevizit_admin_financial_reconciliation(text) from public,anon,authenticated;

revoke all on public.reevizit_trial_balance,public.reevizit_profit_and_loss,
  public.reevizit_trial_balance_test,public.reevizit_profit_and_loss_test from public,anon,authenticated;
grant select on public.reevizit_trial_balance,public.reevizit_profit_and_loss,
  public.reevizit_trial_balance_test,public.reevizit_profit_and_loss_test to service_role;


-- Expenses are also environment-scoped so test-mode admin actions cannot create live costs.
alter table public.reevizit_expenses add column if not exists environment text not null default 'live';
alter table public.reevizit_expenses add constraint reevizit_expenses_environment_check check(environment in ('test','live'));

create or replace function public.reevizit_set_expense_environment()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_environment text:=nullif(current_setting('reevizit.paystack_environment',true),'');
begin
  new.environment:=coalesce(v_environment,new.environment,'live');
  return new;
end
$$;
create trigger reevizit_expenses_environment before insert or update of environment
on public.reevizit_expenses for each row execute function public.reevizit_set_expense_environment();

create or replace function public.reevizit_admin_create_expense(
  p_description text,p_category text,p_currency text,p_amount numeric,p_incurred_at date,
  p_notes text,p_actor_user_id uuid,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid expense environment' using errcode='22023'; end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_create_expense(
    p_description,p_category,p_currency,p_amount,p_incurred_at,p_notes,p_actor_user_id
  );
  return v_result;
end
$$;

create or replace function public.reevizit_admin_set_expense_payment_status(
  p_expense_id uuid,p_payment_status text,p_payment_method text,p_payment_reference text,
  p_paid_at timestamptz,p_actor_user_id uuid,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_environment text; v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid expense environment' using errcode='22023'; end if;
  select environment into v_environment from public.reevizit_expenses where id=p_expense_id;
  if v_environment is null or v_environment<>p_environment then
    raise exception 'Expense belongs to a different payment environment' using errcode='23514';
  end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_set_expense_payment_status(
    p_expense_id,p_payment_status,p_payment_method,p_payment_reference,p_paid_at,p_actor_user_id
  );
  return v_result;
end
$$;

-- The journal trigger tags expense-originated entries from the source expense.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_sync_financial_environment()'::regprocedure);
  v_definition:=replace(v_definition,
    'elsif new.source_type=''invoice'' and new.source_id is not null then',
    'elsif new.source_type=''expense'' and new.source_id is not null then
      select environment into v_environment from public.reevizit_expenses where id=new.source_id;
    elsif new.source_type=''invoice'' and new.source_id is not null then');
  execute v_definition;
end
$$;

-- Scope expense queries in every finance report to the selected environment.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_admin_finance_summary(timestamptz,timestamptz,text)'::regprocedure);
  v_definition:=replace(v_definition,
    'where p_environment=''live'' and incurred_at>=p_from::date and incurred_at<p_to::date',
    'where environment=p_environment and incurred_at>=p_from::date and incurred_at<p_to::date');
  execute v_definition;

  v_definition:=pg_get_functiondef('public.reevizit_admin_financial_reconciliation(text)'::regprocedure);
  v_definition:=replace(v_definition,
    '(select case when p_environment=''live'' then count(*) else 0 end::integer from public.reevizit_expenses) expenses',
    '(select count(*)::integer from public.reevizit_expenses where environment=p_environment) expenses');
  execute v_definition;

  v_definition:=pg_get_functiondef('public.reevizit_admin_accounting_reconciliation(text)'::regprocedure);
  v_definition:=replace(v_definition,
    'where e.created_at>=c.ledger_enabled_at',
    'where e.environment=p_environment and e.created_at>=c.ledger_enabled_at');
  execute v_definition;
end
$$;

revoke all on function public.reevizit_admin_create_expense(text,text,text,numeric,date,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_set_expense_payment_status(uuid,text,text,text,timestamptz,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_expense(text,text,text,numeric,date,text,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_set_expense_payment_status(uuid,text,text,text,timestamptz,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_set_expense_environment() from public,anon,authenticated,service_role;
grant execute on function public.reevizit_admin_create_expense(text,text,text,numeric,date,text,uuid,text) to service_role;
grant execute on function public.reevizit_admin_set_expense_payment_status(uuid,text,text,text,timestamptz,uuid,text) to service_role;


-- Compatibility wrapper for statement imports that omit opening/closing balances.
create or replace function public.reevizit_admin_import_bank_statement(
  p_account_code text,p_currency text,p_statement_from date,p_statement_to date,
  p_source_filename text,p_lines jsonb,p_actor_user_id uuid,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid statement environment' using errcode='22023'; end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_import_bank_statement(
    p_account_code,p_currency,p_statement_from,p_statement_to,p_source_filename,p_lines,p_actor_user_id
  );
  return v_result;
end
$$;
revoke all on function public.reevizit_admin_import_bank_statement(text,text,date,date,text,jsonb,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_import_bank_statement(text,text,date,date,text,jsonb,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_import_bank_statement(text,text,date,date,text,jsonb,uuid,text) to service_role;


-- Consultation credit and forfeiture accounting must use the same environment as the
-- underlying commitment payment and the project receiving its credit.
create or replace function public.reevizit_admin_forfeit_consultation_commitment(
  p_consultation_id uuid,p_note text,p_actor_user_id uuid,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_environment text; v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid consultation environment' using errcode='22023'; end if;
  select environment into v_environment from public.reevizit_consultations where id=p_consultation_id;
  if v_environment is null or v_environment<>p_environment then
    raise exception 'Consultation belongs to a different payment environment' using errcode='23514';
  end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_forfeit_consultation_commitment(p_consultation_id,p_note,p_actor_user_id);
  return v_result;
end
$$;

create or replace function public.reevizit_admin_allocate_consultation_commitment(
  p_exception_id uuid,p_note text,p_actor_user_id uuid,p_idempotency_key text,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_environment text; v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid commitment environment' using errcode='22023'; end if;
  select environment into v_environment from public.reevizit_payment_exceptions where id=p_exception_id;
  if v_environment is null or v_environment<>p_environment then
    raise exception 'Payment exception belongs to a different payment environment' using errcode='23514';
  end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_allocate_consultation_commitment(p_exception_id,p_note,p_actor_user_id,p_idempotency_key);
  return v_result;
end
$$;

create or replace function public.reevizit_admin_create_invoice_with_consultation_audited(
  p_project_id uuid,p_quote_id uuid,p_currency text,p_items jsonb,p_actor_user_id uuid,
  p_due_date date,p_discount numeric,p_consultation_id uuid,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_project_environment text; v_consultation_environment text; v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid invoice environment' using errcode='22023'; end if;
  select environment into v_project_environment from public.reevizit_projects where id=p_project_id;
  select environment into v_consultation_environment from public.reevizit_consultations where id=p_consultation_id;
  if v_project_environment is null or v_project_environment<>p_environment
    or v_consultation_environment is null or v_consultation_environment<>p_environment then
    raise exception 'Project and consultation must belong to the active payment environment' using errcode='23514';
  end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_create_invoice_with_consultation_audited(
    p_project_id,p_quote_id,p_currency,p_items,p_actor_user_id,p_due_date,p_discount,p_consultation_id
  );
  return v_result;
end
$$;

-- Ensure consultation-derived journals inherit the consultation environment.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_sync_financial_environment()'::regprocedure);
  v_definition:=replace(v_definition,
    'elsif new.metadata ? ''environment'' then',
    'elsif new.source_type ilike ''%consultation%'' and new.source_id is not null then
      select environment into v_environment from public.reevizit_consultations where id=new.source_id;
    elsif new.metadata ? ''environment'' then');
  execute v_definition;
end
$$;

revoke all on function public.reevizit_admin_forfeit_consultation_commitment(uuid,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_allocate_consultation_commitment(uuid,text,uuid,text) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_create_invoice_with_consultation_audited(uuid,uuid,text,jsonb,uuid,date,numeric,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_forfeit_consultation_commitment(uuid,text,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_allocate_consultation_commitment(uuid,text,uuid,text,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_invoice_with_consultation_audited(uuid,uuid,text,jsonb,uuid,date,numeric,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_forfeit_consultation_commitment(uuid,text,uuid,text) to service_role;
grant execute on function public.reevizit_admin_allocate_consultation_commitment(uuid,text,uuid,text,text) to service_role;
grant execute on function public.reevizit_admin_create_invoice_with_consultation_audited(uuid,uuid,text,jsonb,uuid,date,numeric,uuid,text) to service_role;


-- Automatic bank matching searches only records from the statement line's environment.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.reevizit_admin_auto_match_statement_line(uuid,uuid)'::regprocedure);
  v_definition:=replace(v_definition,
    'where currency=v_line.currency and amount_received=v_line.amount',
    'where environment=v_line.environment and currency=v_line.currency and amount_received=v_line.amount');
  v_definition:=replace(v_definition,
    'where currency=v_line.currency and net_amount=v_line.amount',
    'where environment=v_line.environment and currency=v_line.currency and net_amount=v_line.amount');
  if position('environment=v_line.environment' in v_definition)=0 then
    raise exception 'Automatic statement matching was not environment-scoped';
  end if;
  execute v_definition;
end
$$;

create or replace function public.reevizit_assert_settlement_ingestion_environment()
returns trigger language plpgsql set search_path='' as $$
declare v_environment text;
begin
  if new.settlement_id is not null then
    select environment into v_environment from public.reevizit_paystack_settlements where id=new.settlement_id;
    if v_environment is null or v_environment<>new.environment then
      raise exception 'Settlement ingestion and settlement belong to different environments' using errcode='23514';
    end if;
  end if;
  return new;
end
$$;
create trigger reevizit_settlement_ingestion_environment_match
before insert or update of settlement_id,environment on public.reevizit_paystack_settlement_ingestions
for each row execute function public.reevizit_assert_settlement_ingestion_environment();
revoke all on function public.reevizit_assert_settlement_ingestion_environment() from public,anon,authenticated,service_role;


create or replace function public.reevizit_admin_allocate_payment_exception(
  p_exception_id uuid,p_target_invoice_id uuid,p_amount numeric,p_note text,
  p_actor_user_id uuid,p_idempotency_key text,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_exception_environment text; v_invoice_environment text; v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid exception allocation environment' using errcode='22023'; end if;
  select environment into v_exception_environment from public.reevizit_payment_exceptions where id=p_exception_id;
  select environment into v_invoice_environment from public.reevizit_invoices where id=p_target_invoice_id;
  if v_exception_environment is null or v_invoice_environment is null
    or v_exception_environment<>p_environment or v_invoice_environment<>p_environment then
    raise exception 'Payment exception and target invoice must belong to the active environment' using errcode='23514';
  end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_allocate_payment_exception(
    p_exception_id,p_target_invoice_id,p_amount,p_note,p_actor_user_id,p_idempotency_key
  );
  return v_result;
end
$$;

create or replace function public.reevizit_admin_resolve_payment_exception(
  p_exception_id uuid,p_status text,p_note text,p_actor_user_id uuid,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_environment text; v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid exception environment' using errcode='22023'; end if;
  select environment into v_environment from public.reevizit_payment_exceptions where id=p_exception_id;
  if v_environment is null or v_environment<>p_environment then
    raise exception 'Payment exception belongs to a different environment' using errcode='23514';
  end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_resolve_payment_exception(p_exception_id,p_status,p_note,p_actor_user_id);
  return v_result;
end
$$;

revoke all on function public.reevizit_admin_allocate_payment_exception(uuid,uuid,numeric,text,uuid,text) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_resolve_payment_exception(uuid,text,text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_allocate_payment_exception(uuid,uuid,numeric,text,uuid,text,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_resolve_payment_exception(uuid,text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_allocate_payment_exception(uuid,uuid,numeric,text,uuid,text,text) to service_role;
grant execute on function public.reevizit_admin_resolve_payment_exception(uuid,text,text,uuid,text) to service_role;


-- An environment is a provenance label, not a switch. Once a record is created,
-- it cannot be reclassified from sandbox to live or vice versa.
create or replace function public.reevizit_guard_financial_environment_immutable()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.environment is distinct from old.environment then
    raise exception 'Financial environment is immutable after record creation' using errcode='23514';
  end if;
  return new;
end
$$;
do $$
declare v_table text;
begin
  foreach v_table in array array[
    'reevizit_projects','reevizit_invoices','reevizit_consultations',
    'reevizit_payment_attempts','reevizit_payments','reevizit_payment_events',
    'reevizit_receipts','reevizit_payment_exceptions','reevizit_payment_links',
    'reevizit_payment_allocations','reevizit_consultation_commitment_allocations',
    'reevizit_journal_entries','reevizit_paystack_settlements',
    'reevizit_paystack_settlement_ingestions','reevizit_bank_statement_imports',
    'reevizit_bank_statement_lines','reevizit_finance_export_jobs','reevizit_expenses'
  ] loop
    execute format('drop trigger if exists reevizit_environment_immutable on public.%I',v_table);
    execute format('create trigger reevizit_environment_immutable before update of environment on public.%I for each row execute function public.reevizit_guard_financial_environment_immutable()',v_table);
  end loop;
end
$$;
revoke all on function public.reevizit_guard_financial_environment_immutable() from public,anon,authenticated,service_role;


-- Environment derivation is insert-time only; updates to business fields never
-- re-run provenance assignment.
do $$
declare v_table text;
begin
  foreach v_table in array array[
    'reevizit_projects','reevizit_invoices','reevizit_consultations',
    'reevizit_payment_attempts','reevizit_payments','reevizit_payment_events',
    'reevizit_receipts','reevizit_payment_exceptions','reevizit_payment_links',
    'reevizit_payment_allocations','reevizit_consultation_commitment_allocations',
    'reevizit_journal_entries','reevizit_paystack_settlements',
    'reevizit_paystack_settlement_ingestions','reevizit_bank_statement_lines'
  ] loop
    execute format('drop trigger if exists %I on public.%I',
      case v_table
        when 'reevizit_projects' then 'reevizit_projects_environment'
        when 'reevizit_invoices' then 'reevizit_invoices_environment'
        when 'reevizit_consultations' then 'reevizit_consultations_environment'
        when 'reevizit_payment_attempts' then 'reevizit_payment_attempts_environment'
        when 'reevizit_payments' then 'reevizit_payments_environment'
        when 'reevizit_payment_events' then 'reevizit_payment_events_environment'
        when 'reevizit_receipts' then 'reevizit_receipts_environment'
        when 'reevizit_payment_exceptions' then 'reevizit_payment_exceptions_environment'
        when 'reevizit_payment_links' then 'reevizit_payment_links_environment'
        when 'reevizit_payment_allocations' then 'reevizit_payment_allocations_environment'
        when 'reevizit_consultation_commitment_allocations' then 'reevizit_commitment_allocations_environment'
        when 'reevizit_journal_entries' then 'reevizit_journal_entries_environment'
        when 'reevizit_paystack_settlements' then 'reevizit_paystack_settlements_environment'
        when 'reevizit_paystack_settlement_ingestions' then 'reevizit_settlement_ingestions_environment'
        else 'reevizit_bank_statement_lines_environment'
      end,v_table);
    execute format('create trigger %I before insert on public.%I for each row execute function public.reevizit_sync_financial_environment()',
      case v_table
        when 'reevizit_projects' then 'reevizit_projects_environment'
        when 'reevizit_invoices' then 'reevizit_invoices_environment'
        when 'reevizit_consultations' then 'reevizit_consultations_environment'
        when 'reevizit_payment_attempts' then 'reevizit_payment_attempts_environment'
        when 'reevizit_payments' then 'reevizit_payments_environment'
        when 'reevizit_payment_events' then 'reevizit_payment_events_environment'
        when 'reevizit_receipts' then 'reevizit_receipts_environment'
        when 'reevizit_payment_exceptions' then 'reevizit_payment_exceptions_environment'
        when 'reevizit_payment_links' then 'reevizit_payment_links_environment'
        when 'reevizit_payment_allocations' then 'reevizit_payment_allocations_environment'
        when 'reevizit_consultation_commitment_allocations' then 'reevizit_commitment_allocations_environment'
        when 'reevizit_journal_entries' then 'reevizit_journal_entries_environment'
        when 'reevizit_paystack_settlements' then 'reevizit_paystack_settlements_environment'
        when 'reevizit_paystack_settlement_ingestions' then 'reevizit_settlement_ingestions_environment'
        else 'reevizit_bank_statement_lines_environment'
      end,v_table);
  end loop;
end
$$;
drop trigger if exists reevizit_bank_statement_import_environment on public.reevizit_bank_statement_imports;
create trigger reevizit_bank_statement_import_environment before insert on public.reevizit_bank_statement_imports
for each row execute function public.reevizit_set_bank_statement_import_environment();
drop trigger if exists reevizit_expenses_environment on public.reevizit_expenses;
create trigger reevizit_expenses_environment before insert on public.reevizit_expenses
for each row execute function public.reevizit_set_expense_environment();


-- Owner-confirmation queue entries are payment records too; isolate their queue and
-- ensure confirmation invokes the environment-scoped payment processor.
alter table public.reevizit_paystack_invoice_verifications
  add column if not exists environment text not null default 'test';
update public.reevizit_paystack_invoice_verifications v
set environment=coalesce((
  select a.environment from public.reevizit_payment_attempts a
  where a.provider='paystack' and a.provider_reference=v.provider_reference
  order by a.created_at desc limit 1
),'test');

create or replace function public.reevizit_set_paystack_verification_environment()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_environment text:=nullif(current_setting('reevizit.paystack_environment',true),'');
begin
  new.environment:=coalesce(v_environment,new.environment,'test');
  if new.payment_id is not null then
    if not exists(select 1 from public.reevizit_payments p
      where p.id=new.payment_id and p.environment=new.environment) then
      raise exception 'Verification and payment belong to different environments' using errcode='23514';
    end if;
  end if;
  return new;
end
$$;
create trigger reevizit_paystack_verification_environment
before insert on public.reevizit_paystack_invoice_verifications
for each row execute function public.reevizit_set_paystack_verification_environment();

-- The owner-confirmation RPC retains the already namespaced provider event ID and
-- calls the legacy processor directly. The wrapper below sets the environment GUC first,
-- so the processor's environment-scoped lookup and insert triggers remain authoritative.

create or replace function public.reevizit_admin_confirm_paystack_invoice_payment(
  p_verification_id uuid,p_actor_user_id uuid,p_environment text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_environment text; v_result jsonb;
begin
  if p_environment not in ('test','live') then raise exception 'Invalid verification environment' using errcode='22023'; end if;
  select environment into v_environment from public.reevizit_paystack_invoice_verifications where id=p_verification_id;
  if v_environment is null or v_environment<>p_environment then
    raise exception 'Verification belongs to a different payment environment' using errcode='23514';
  end if;
  perform set_config('reevizit.paystack_environment',p_environment,true);
  v_result:=public.reevizit_admin_confirm_paystack_invoice_payment(p_verification_id,p_actor_user_id);
  return v_result;
end
$$;

revoke all on function public.reevizit_admin_confirm_paystack_invoice_payment(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_confirm_paystack_invoice_payment(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_confirm_paystack_invoice_payment(uuid,uuid,text) to service_role;
revoke all on function public.reevizit_set_paystack_verification_environment() from public,anon,authenticated,service_role;

drop trigger if exists reevizit_environment_immutable on public.reevizit_paystack_invoice_verifications;
create trigger reevizit_environment_immutable before update of environment
on public.reevizit_paystack_invoice_verifications for each row
execute function public.reevizit_guard_financial_environment_immutable();

alter table public.reevizit_paystack_invoice_verifications
  add constraint reevizit_paystack_invoice_verifications_environment_check
  check(environment in ('test','live'));


create or replace function public.reevizit_assert_paystack_verification_payment_environment()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.payment_id is not null and not exists(
    select 1 from public.reevizit_payments p
    where p.id=new.payment_id and p.environment=new.environment
  ) then
    raise exception 'Owner-confirmation payment belongs to a different environment' using errcode='23514';
  end if;
  return new;
end
$$;
create trigger reevizit_paystack_verification_payment_match
before update of payment_id on public.reevizit_paystack_invoice_verifications
for each row execute function public.reevizit_assert_paystack_verification_payment_environment();
revoke all on function public.reevizit_assert_paystack_verification_payment_environment() from public,anon,authenticated,service_role;

alter table public.reevizit_accounting_reconciliation_runs
  add column if not exists environment text not null default 'live';
alter table public.reevizit_accounting_reconciliation_runs
  add constraint reevizit_accounting_reconciliation_runs_environment_check
  check(environment in ('test','live'));
drop trigger if exists reevizit_environment_immutable on public.reevizit_accounting_reconciliation_runs;
create trigger reevizit_environment_immutable before update of environment
on public.reevizit_accounting_reconciliation_runs for each row
execute function public.reevizit_guard_financial_environment_immutable();
