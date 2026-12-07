-- Daily accounting reconciliation history and 02:00 Africa/Lagos schedule.
-- pg_cron runs on UTC by default; 01:00 UTC is 02:00 in Nigeria (UTC+1).

create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create table if not exists public.reevizit_accounting_reconciliation_runs (
  id uuid primary key default gen_random_uuid(),
  reconciliation_day date not null unique,
  run_at timestamptz not null default now(),
  status text not null check (status in ('reconciled','pending_reconciliation','needs_review')),
  report jsonb not null check (jsonb_typeof(report)='object'),
  created_at timestamptz not null default now()
);

alter table public.reevizit_accounting_reconciliation_runs enable row level security;
revoke all on public.reevizit_accounting_reconciliation_runs from anon,authenticated;
grant all on public.reevizit_accounting_reconciliation_runs to service_role,postgres;

create or replace function public.reevizit_run_scheduled_accounting_reconciliation()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report jsonb;
  v_day date := (now() at time zone 'Africa/Lagos')::date;
  v_run public.reevizit_accounting_reconciliation_runs;
begin
  v_report := public.reevizit_admin_accounting_reconciliation();

  insert into public.reevizit_accounting_reconciliation_runs(
    reconciliation_day,run_at,status,report
  ) values (
    v_day,now(),coalesce(v_report->>'status','needs_review'),v_report
  )
  on conflict (reconciliation_day) do update
    set run_at=excluded.run_at,
        status=excluded.status,
        report=excluded.report
  returning * into v_run;

  return jsonb_build_object('run_id',v_run.id,'reconciliation_day',v_run.reconciliation_day,
    'run_at',v_run.run_at,'status',v_run.status,'report',v_run.report);
end
$$;

revoke all on function public.reevizit_run_scheduled_accounting_reconciliation()
  from public,anon,authenticated;
grant execute on function public.reevizit_run_scheduled_accounting_reconciliation()
  to service_role,postgres;

select cron.schedule(
  'reevizit-accounting-reconciliation-daily',
  '0 1 * * *',
  'select public.reevizit_run_scheduled_accounting_reconciliation();'
);
