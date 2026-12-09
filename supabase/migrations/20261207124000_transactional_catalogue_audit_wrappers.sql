-- Transactional audit wrappers for owner-managed catalogue CRUD.
-- API validation remains in servicePayload/packagePayload; the SQL transaction
-- couples each persisted catalogue change to its general audit event.

create or replace function public.reevizit_admin_create_catalogue_service_audited(
 p_payload jsonb,p_actor_user_id uuid,p_metadata jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_service public.reevizit_catalogue_services;
begin
 if jsonb_typeof(p_payload)<>'object'
  or length(btrim(coalesce(p_payload->>'division','')))=0
  or length(btrim(coalesce(p_payload->>'name','')))=0
  or length(btrim(coalesce(p_payload->>'slug','')))=0
  or length(btrim(coalesce(p_payload->>'summary','')))=0 then
  raise exception 'Invalid catalogue service payload' using errcode='22023';
 end if;

 insert into public.reevizit_catalogue_services(
  division,service_category,display_order,exclusions,name,slug,summary,description,
  deliverables,process,status,indicative_price_min,indicative_price_max,
  indicative_price_currency,indicative_price_note,published_at
 ) values (
  p_payload->>'division',coalesce(p_payload->>'service_category','Other'),
  coalesce((p_payload->>'display_order')::integer,100),
  coalesce(p_payload->'exclusions','[]'::jsonb),p_payload->>'name',p_payload->>'slug',
  p_payload->>'summary',p_payload->>'description',
  coalesce(p_payload->'deliverables','[]'::jsonb),coalesce(p_payload->'process','[]'::jsonb),
  coalesce(p_payload->>'status','draft'),
  nullif(p_payload->>'indicative_price_min','')::numeric,
  nullif(p_payload->>'indicative_price_max','')::numeric,
  p_payload->>'indicative_price_currency',p_payload->>'indicative_price_note',
  nullif(p_payload->>'published_at','')::timestamptz
 ) returning * into v_service;

 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'catalogue.service_created','catalogue_service',v_service.id::text,
  coalesce(p_metadata,'{}'::jsonb));
 return to_jsonb(v_service);
end
$function$;

create or replace function public.reevizit_admin_update_catalogue_service_audited(
 p_service_id uuid,p_payload jsonb,p_actor_user_id uuid,p_metadata jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_existing public.reevizit_catalogue_services;v_updated public.reevizit_catalogue_services;
begin
 select * into v_existing from public.reevizit_catalogue_services
 where id=p_service_id for update;
 if not found then raise exception 'Catalogue service not found' using errcode='P0002'; end if;
 v_updated:=jsonb_populate_record(v_existing,p_payload);
 update public.reevizit_catalogue_services set
  division=v_updated.division,service_category=v_updated.service_category,
  display_order=v_updated.display_order,exclusions=v_updated.exclusions,
  name=v_updated.name,slug=v_updated.slug,summary=v_updated.summary,
  description=v_updated.description,deliverables=v_updated.deliverables,
  process=v_updated.process,status=v_updated.status,
  indicative_price_min=v_updated.indicative_price_min,
  indicative_price_max=v_updated.indicative_price_max,
  indicative_price_currency=v_updated.indicative_price_currency,
  indicative_price_note=v_updated.indicative_price_note,
  published_at=v_updated.published_at,updated_at=now()
 where id=p_service_id returning * into v_updated;

 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'catalogue.service_updated','catalogue_service',p_service_id::text,
  coalesce(p_metadata,'{}'::jsonb));
 return to_jsonb(v_updated);
end
$function$;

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

 insert into public.reevizit_catalogue_packages(
  service_id,name,summary,scope,deliverables,status,indicative_price_min,
  indicative_price_max,indicative_price_currency,display_order,published_at
 ) values (
  p_service_id,p_payload->>'name',p_payload->>'summary',
  coalesce(p_payload->'scope','[]'::jsonb),coalesce(p_payload->'deliverables','[]'::jsonb),
  coalesce(p_payload->>'status','draft'),
  nullif(p_payload->>'indicative_price_min','')::numeric,
  nullif(p_payload->>'indicative_price_max','')::numeric,
  p_payload->>'indicative_price_currency',coalesce((p_payload->>'display_order')::integer,0),
  nullif(p_payload->>'published_at','')::timestamptz
 ) returning * into v_package;

 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'catalogue.package_created','catalogue_package',v_package.id::text,
  coalesce(p_metadata,'{}'::jsonb));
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
  coalesce(p_metadata,'{}'::jsonb));
 return to_jsonb(v_updated);
end
$function$;

revoke all on function public.reevizit_admin_create_catalogue_service_audited(jsonb,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.reevizit_admin_update_catalogue_service_audited(uuid,jsonb,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_catalogue_package_audited(uuid,jsonb,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.reevizit_admin_update_catalogue_package_audited(uuid,jsonb,uuid,jsonb) from public,anon,authenticated;

grant execute on function public.reevizit_admin_create_catalogue_service_audited(jsonb,uuid,jsonb) to service_role;
grant execute on function public.reevizit_admin_update_catalogue_service_audited(uuid,jsonb,uuid,jsonb) to service_role;
grant execute on function public.reevizit_admin_create_catalogue_package_audited(uuid,jsonb,uuid,jsonb) to service_role;
grant execute on function public.reevizit_admin_update_catalogue_package_audited(uuid,jsonb,uuid,jsonb) to service_role;
