-- Enforce bounded catalogue discounts and persist/audit authorized changes.
begin;

update public.reevizit_catalogue_packages set discount_percent=0 where discount_percent is null;
alter table public.reevizit_catalogue_packages alter column discount_percent set default 0;
alter table public.reevizit_catalogue_packages alter column discount_percent set not null;

do $constraint$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='reevizit_catalogue_packages_discount_percent_range_check'
      and conrelid='public.reevizit_catalogue_packages'::regclass
  ) then
    alter table public.reevizit_catalogue_packages
      add constraint reevizit_catalogue_packages_discount_percent_range_check
      check (discount_percent between 0 and 100);
  end if;
end
$constraint$;

create or replace function public.reevizit_admin_create_catalogue_package_audited(
 p_service_id uuid,p_payload jsonb,p_actor_user_id uuid,p_metadata jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_package public.reevizit_catalogue_packages;
begin
 if jsonb_typeof(p_payload)<>'object'
  or length(btrim(coalesce(p_payload->>'name','')))=0
  or length(btrim(coalesce(p_payload->>'summary','')))=0 then
  raise exception 'Invalid catalogue package payload' using errcode='22023';
 end if;
 if coalesce(nullif(p_payload->>'discount_percent','')::numeric,0)<0
   or coalesce(nullif(p_payload->>'discount_percent','')::numeric,0)>100 then
  raise exception 'Package discount must be between 0 and 100 percent' using errcode='22023';
 end if;

 insert into public.reevizit_catalogue_packages(
  service_id,name,summary,scope,deliverables,status,indicative_price_min,
  indicative_price_max,indicative_price_currency,display_order,published_at,discount_percent
 ) values (
  p_service_id,p_payload->>'name',p_payload->>'summary',
  coalesce(p_payload->'scope','[]'::jsonb),coalesce(p_payload->'deliverables','[]'::jsonb),
  coalesce(p_payload->>'status','draft'),
  nullif(p_payload->>'indicative_price_min','')::numeric,
  nullif(p_payload->>'indicative_price_max','')::numeric,
  p_payload->>'indicative_price_currency',coalesce((p_payload->>'display_order')::integer,0),
  nullif(p_payload->>'published_at','')::timestamptz,
  coalesce(nullif(p_payload->>'discount_percent','')::numeric,0)
 ) returning * into v_package;

 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'catalogue.package_created','catalogue_package',v_package.id::text,
  coalesce(p_metadata,'{}'::jsonb)||jsonb_build_object(
    'commercial_change',true,
    'after',jsonb_build_object('discount_percent',v_package.discount_percent,
      'price_min',v_package.indicative_price_min,'price_max',v_package.indicative_price_max,
      'price_currency',v_package.indicative_price_currency)
  ));
 return to_jsonb(v_package);
end
$function$;

create or replace function public.reevizit_admin_update_catalogue_package_audited(
 p_package_id uuid,p_payload jsonb,p_actor_user_id uuid,p_metadata jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_existing public.reevizit_catalogue_packages;v_updated public.reevizit_catalogue_packages;
begin
 select * into v_existing from public.reevizit_catalogue_packages
 where id=p_package_id for update;
 if not found then raise exception 'Catalogue package not found' using errcode='P0002'; end if;
 v_updated:=jsonb_populate_record(v_existing,p_payload);
 if v_updated.discount_percent is null or v_updated.discount_percent<0 or v_updated.discount_percent>100 then
  raise exception 'Package discount must be between 0 and 100 percent' using errcode='22023';
 end if;
 update public.reevizit_catalogue_packages set
  service_id=v_updated.service_id,name=v_updated.name,summary=v_updated.summary,
  scope=v_updated.scope,deliverables=v_updated.deliverables,status=v_updated.status,
  indicative_price_min=v_updated.indicative_price_min,
  indicative_price_max=v_updated.indicative_price_max,
  indicative_price_currency=v_updated.indicative_price_currency,
  display_order=v_updated.display_order,published_at=v_updated.published_at,
  division=v_updated.division,discount_percent=v_updated.discount_percent,updated_at=now()
 where id=p_package_id returning * into v_updated;

 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'catalogue.package_updated','catalogue_package',p_package_id::text,
  coalesce(p_metadata,'{}'::jsonb)||jsonb_build_object(
    'commercial_change',
      v_existing.discount_percent is distinct from v_updated.discount_percent
      or v_existing.indicative_price_min is distinct from v_updated.indicative_price_min
      or v_existing.indicative_price_max is distinct from v_updated.indicative_price_max
      or v_existing.indicative_price_currency is distinct from v_updated.indicative_price_currency,
    'before',jsonb_build_object('discount_percent',v_existing.discount_percent,
      'price_min',v_existing.indicative_price_min,'price_max',v_existing.indicative_price_max,
      'price_currency',v_existing.indicative_price_currency),
    'after',jsonb_build_object('discount_percent',v_updated.discount_percent,
      'price_min',v_updated.indicative_price_min,'price_max',v_updated.indicative_price_max,
      'price_currency',v_updated.indicative_price_currency)
  ));
 return to_jsonb(v_updated);
end
$function$;

notify pgrst,'reload schema';
commit;
