-- Expire issued quotes once per day after the local date boundary.
-- Africa/Lagos is UTC+1; 01:10 UTC is 02:10 local time.
-- The expiry function only expires issued quotes whose valid_until is before today.

do $$
begin
  if exists(select 1 from cron.job where jobname='reevizit-quote-expiry-daily') then
    perform cron.unschedule(jobid)
    from cron.job
    where jobname='reevizit-quote-expiry-daily';
  end if;
end
$$;

select cron.schedule(
  'reevizit-quote-expiry-daily',
  '10 1 * * *',
  'select public.reevizit_admin_expire_quotes();'
);
