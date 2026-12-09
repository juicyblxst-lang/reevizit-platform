-- Isolated quote expiry scheduler and expiry-function regression.
begin;

do $$
declare
  v_actor uuid:=gen_random_uuid();
  v_created jsonb;
  v_quote_id uuid;
  v_expired_count integer;
  v_status text;
begin
  if not exists (
    select 1 from cron.job
    where jobname='reevizit-quote-expiry-daily'
      and schedule='10 1 * * *'
      and command='select public.reevizit_admin_expire_quotes();'
  ) then
    raise exception 'Daily quote-expiry cron job is missing or incorrectly configured';
  end if;

  insert into auth.users(id) values(v_actor);

  v_created:=public.reevizit_admin_create_quote_full(
    null,'Quote Expiry CI','quote-expiry-ci@example.invalid','NGN',
    'Expiry scheduler test','Verify issued quote expiry',null,null,null,null,
    '[{"description":"Test item","quantity":1,"unit_price":100}]'::jsonb,
    v_actor,current_date,0
  );
  v_quote_id:=(v_created->'quote'->>'id')::uuid;
  perform public.reevizit_admin_issue_quote(v_quote_id,v_actor);

  update public.reevizit_quotes
  set valid_until=current_date-1
  where id=v_quote_id;

  v_expired_count:=public.reevizit_admin_expire_quotes(v_actor);
  select status into v_status from public.reevizit_quotes where id=v_quote_id;

  if v_status<>'expired' or v_expired_count<1 then
    raise exception 'Expired issued quote was not transitioned by the expiry function';
  end if;

  if not exists(
    select 1 from public.reevizit_document_activity
    where document_type='quote' and document_id=v_quote_id
      and event_type='quote_expired'
  ) then
    raise exception 'Quote expiry activity event was not recorded';
  end if;
end
$$;

rollback;
