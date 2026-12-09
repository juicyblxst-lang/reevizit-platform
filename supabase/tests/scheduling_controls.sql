-- Deterministic verification of the daily accounting reconciliation schedule.
begin;

do $$
declare
  v_first jsonb;
  v_second jsonb;
  v_first_id uuid;
  v_second_id uuid;
  v_day date:=(now() at time zone 'Africa/Lagos')::date;
  v_count integer;
begin
  if not exists(
    select 1 from cron.job
    where jobname='reevizit-accounting-reconciliation-daily'
      and schedule='0 1 * * *'
      and command='select public.reevizit_run_scheduled_accounting_reconciliation();'
  ) then
    raise exception 'Daily accounting reconciliation cron job is missing or misconfigured';
  end if;

  v_first:=public.reevizit_run_scheduled_accounting_reconciliation();
  v_second:=public.reevizit_run_scheduled_accounting_reconciliation();
  v_first_id:=(v_first->>'run_id')::uuid;
  v_second_id:=(v_second->>'run_id')::uuid;

  if v_first_id is null or v_first_id<>v_second_id then
    raise exception 'Repeated same-day reconciliation did not reuse its daily run record';
  end if;

  select count(*) into v_count
  from public.reevizit_accounting_reconciliation_runs
  where reconciliation_day=v_day;
  if v_count<>1 then
    raise exception 'Daily reconciliation schedule created duplicate run history rows';
  end if;
end
$$;

rollback;
