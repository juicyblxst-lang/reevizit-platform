-- Shared, atomic inquiry throttling. Only a keyed email digest is stored; raw customer email is never copied here.
create table public.reevizit_inquiry_rate_limits (
  email_hash text primary key check (email_hash ~ '^[0-9a-f]{64}$'),
  attempts timestamptz[] not null default '{}'::timestamptz[],
  updated_at timestamptz not null default now(),
  constraint reevizit_inquiry_rate_limits_attempts_cap check (cardinality(attempts) <= 6)
);

create index reevizit_inquiry_rate_limits_updated_idx
  on public.reevizit_inquiry_rate_limits (updated_at);

alter table public.reevizit_inquiry_rate_limits enable row level security;
revoke all on public.reevizit_inquiry_rate_limits from public, anon, authenticated, service_role;

create or replace function public.reevizit_consume_inquiry_rate_limit(p_email_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_attempt_count integer;
begin
  if p_email_hash is null or p_email_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid inquiry rate-limit key' using errcode = '22023';
  end if;

  insert into public.reevizit_inquiry_rate_limits as existing_limit (email_hash, attempts, updated_at)
  values (p_email_hash, array[v_now], v_now)
  on conflict (email_hash) do update
    set attempts = (
      select case
        when cardinality(recent.attempts) >= 6 then recent.attempts
        else array_append(recent.attempts, v_now)
      end
      from (
        select coalesce(
          array_agg(attempt.attempt_at order by attempt.attempt_at),
          array[]::timestamptz[]
        ) as attempts
        from unnest(existing_limit.attempts) as attempt(attempt_at)
        where attempt.attempt_at > v_now - interval '15 minutes'
      ) as recent
    ),
    updated_at = v_now
  returning cardinality(attempts) into v_attempt_count;

  return v_attempt_count <= 5;
end;
$$;

revoke all on function public.reevizit_consume_inquiry_rate_limit(text) from public, anon, authenticated;
grant execute on function public.reevizit_consume_inquiry_rate_limit(text) to service_role;

create or replace function public.reevizit_cleanup_inquiry_rate_limits()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.reevizit_inquiry_rate_limits
  where updated_at < clock_timestamp() - interval '1 day';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.reevizit_cleanup_inquiry_rate_limits() from public, anon, authenticated, service_role;
-- pg_cron is optional at the project level. Do not make inquiry submission
-- unavailable merely because scheduled maintenance has not been enabled.
-- The cleanup RPC remains available for a later scheduled job once pg_cron
-- is enabled through the Supabase Integrations dashboard.
do $schedule$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule(
      'reevizit-inquiry-rate-limit-cleanup',
      '15 2 * * *',
      'select public.reevizit_cleanup_inquiry_rate_limits();'
    );
  else
    raise notice 'pg_cron is not enabled; inquiry rate-limit cleanup was not scheduled';
  end if;
end;
$schedule$;
