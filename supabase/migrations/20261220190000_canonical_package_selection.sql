-- Canonical customer selection model for general inquiries:
-- standalone service IDs and package IDs are separate; package components are
-- resolved by the database and never stored as separately selected services.

begin;

create or replace function public.reevizit_submit_inquiry(
  p_name text,
  p_email text,
  p_phone text,
  p_brief text,
  p_service_ids uuid[] default '{}'::uuid[],
  p_package_ids uuid[] default '{}'::uuid[]
)
returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  v_inquiry_id uuid;
  v_reference text;
  v_services uuid[]:=coalesce(p_service_ids,'{}'::uuid[]);
  v_packages uuid[]:=coalesce(p_package_ids,'{}'::uuid[]);
  v_standalone_services uuid[];
  v_requested_count integer:=coalesce(cardinality(p_service_ids),0);
  v_requested_package_count integer:=coalesce(cardinality(p_package_ids),0);
begin
  if v_requested_count>20 then
    raise exception 'Too many services selected' using errcode='22023';
  end if;
  if v_requested_package_count>10 then
    raise exception 'Too many packages selected' using errcode='22023';
  end if;
  if v_requested_count+v_requested_package_count=0 then
    raise exception 'Select at least one service or package' using errcode='22023';
  end if;

  if cardinality(v_services)<>(select count(distinct id) from unnest(v_services) selected(id))
    or cardinality(v_packages)<>(select count(distinct id) from unnest(v_packages) selected(id)) then
    raise exception 'Duplicate catalogue selections are not allowed' using errcode='22023';
  end if;

  select coalesce(array_agg(selected.id order by selected.id),'{}'::uuid[])
    into v_standalone_services
  from unnest(v_services) selected(id)
  where not exists(
    select 1 from public.reevizit_catalogue_package_services ps
    where ps.package_id=any(v_packages) and ps.service_id=selected.id
  )
  and not exists(
    select 1 from public.reevizit_catalogue_packages p
    where p.id=any(v_packages) and p.service_id=selected.id
  );

  if exists(
    select 1
    from unnest(v_standalone_services) selected(id)
    left join public.reevizit_catalogue_services s on s.id=selected.id
    where s.id is null or s.status<>'published'
      or s.published_at is null or s.published_at>now()
  ) then
    raise exception 'One or more selected standalone services are unavailable' using errcode='22023';
  end if;

  if exists(
    select 1
    from unnest(v_packages) selected(id)
    left join public.reevizit_catalogue_packages p on p.id=selected.id
    where p.id is null
      or coalesce(
        p.division,
        (select parent_service.division from public.reevizit_catalogue_services parent_service where parent_service.id=p.service_id),
        (select component_service.division
          from public.reevizit_catalogue_package_services ps
          join public.reevizit_catalogue_services component_service on component_service.id=ps.service_id
          where ps.package_id=p.id order by component_service.id limit 1)
      ) not in ('design','technology')
      or p.status<>'published' or p.published_at is null or p.published_at>now()
  ) then
    raise exception 'One or more selected packages are unavailable' using errcode='22023';
  end if;

  if exists(
    select 1 from public.reevizit_catalogue_packages p
    where p.id=any(v_packages) and p.service_id is not null
    group by p.service_id having count(*)>1
  ) then
    raise exception 'Choose only one package for each service' using errcode='22023';
  end if;

  v_reference:='RVQ-'||to_char(current_date,'YYYY')||'-'||
    lpad(nextval('public.reevizit_inquiry_ref_seq')::text,6,'0');

  insert into public.reevizit_inquiries(reference,name,email,phone,brief)
  values(v_reference,trim(p_name),lower(trim(p_email)),
    nullif(trim(coalesce(p_phone,'')),''),trim(p_brief))
  returning id into v_inquiry_id;

  insert into public.reevizit_inquiry_services(
    inquiry_id,service_id,service_name_snapshot,service_slug_snapshot,
    service_price_min_snapshot,service_price_max_snapshot,service_currency_snapshot
  )
  select v_inquiry_id,s.id,s.name,s.slug,
    case when s.indicative_price_currency='NGN' then s.indicative_price_min else null end,
    case when s.indicative_price_currency='NGN' then s.indicative_price_max else null end,
    case when s.indicative_price_currency='NGN' then 'NGN' else null end
  from public.reevizit_catalogue_services s
  where s.id=any(v_standalone_services);

  insert into public.reevizit_inquiry_packages(
    inquiry_id,package_id,package_name_snapshot,package_summary_snapshot,
    package_price_snapshot,package_currency_snapshot
  )
  select
    v_inquiry_id,p.id,p.name,p.summary,
    case
      when p.indicative_price_min is not null and p.indicative_price_currency='NGN'
        then p.indicative_price_min
      when p.indicative_price_min is null
        and count(component.service_id)>0
        and count(s.indicative_price_min)=count(component.service_id)
        and count(s.indicative_price_max)=count(component.service_id)
        and count(*)=count(*) filter(where s.indicative_price_currency='NGN')
        and bool_and(s.status='published' and s.published_at is not null and s.published_at<=now())
        then round(sum(s.indicative_price_min)*(1-coalesce(p.discount_percent,0)/100),2)
      else null
    end,
    case
      when p.indicative_price_min is not null and p.indicative_price_currency='NGN' then 'NGN'
      when p.indicative_price_min is null
        and count(component.service_id)>0
        and count(s.indicative_price_min)=count(component.service_id)
        and count(s.indicative_price_max)=count(component.service_id)
        and count(*)=count(*) filter(where s.indicative_price_currency='NGN')
        and bool_and(s.status='published' and s.published_at is not null and s.published_at<=now())
        then 'NGN'
      else null
    end
  from public.reevizit_catalogue_packages p
  left join lateral unnest(public.reevizit_package_component_service_ids(p.id)) component(service_id) on true
  left join public.reevizit_catalogue_services s on s.id=component.service_id
  where p.id=any(v_packages)
  group by p.id;

  insert into public.reevizit_inquiry_activity(inquiry_id,event_type,to_status)
  values(v_inquiry_id,'submitted','pending_review');

  return jsonb_build_object(
    'id',v_inquiry_id,
    'reference',v_reference,
    'status','pending_review',
    'selected_service_count',cardinality(v_standalone_services),
    'selected_package_count',v_requested_package_count
  );
end
$function$;

-- Paid consultation inquiries retain the canonical package-only selection model,
-- but their service detail must expand package components as included deliverables.
do $paid_package_components$
declare
  v_definition text;
  v_old text := 'v_inquiry_id := (v_inquiry->>''id'')::uuid;';
  v_new text := $inject$
v_inquiry_id := (v_inquiry->>'id')::uuid;
       insert into public.reevizit_inquiry_services(
         inquiry_id,service_id,service_name_snapshot,service_slug_snapshot,
         service_price_min_snapshot,service_price_max_snapshot,service_currency_snapshot
       )
       select v_inquiry_id,s.id,s.name,s.slug,
         case when s.indicative_price_currency='NGN' then s.indicative_price_min else null end,
         case when s.indicative_price_currency='NGN' then s.indicative_price_max else null end,
         case when s.indicative_price_currency='NGN' then 'NGN' else null end
       from public.reevizit_catalogue_services s
       where s.id in (
         select component.service_id
         from unnest(coalesce(v_consultation.package_ids,'{}'::uuid[])) selected_package(package_id)
         cross join lateral unnest(public.reevizit_package_component_service_ids(selected_package.package_id)) component(service_id)
       )
       and not exists(
         select 1 from public.reevizit_inquiry_services existing
         where existing.inquiry_id=v_inquiry_id and existing.service_id=s.id
       );
$inject$;
begin
  v_definition:=pg_get_functiondef(
    'public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamp with time zone,boolean)'::regprocedure
  );
  if position(v_old in v_definition)=0 then
    raise exception 'Could not locate paid inquiry creation point for package component expansion';
  end if;
  v_definition:=replace(v_definition,v_old,v_new);
  if position('from unnest(coalesce(v_consultation.package_ids' in v_definition)=0 then
    raise exception 'Paid inquiry package component expansion was not installed';
  end if;
  execute v_definition;
end
$paid_package_components$;

revoke all on function public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[]) to service_role;

create or replace function public.reevizit_guard_inquiry_selection_snapshot()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  raise exception 'Inquiry selection and price snapshots are immutable' using errcode='23514';
end
$function$;

drop trigger if exists reevizit_inquiry_service_snapshot_immutable on public.reevizit_inquiry_services;
create trigger reevizit_inquiry_service_snapshot_immutable
before update on public.reevizit_inquiry_services
for each row execute function public.reevizit_guard_inquiry_selection_snapshot();

drop trigger if exists reevizit_inquiry_package_snapshot_immutable on public.reevizit_inquiry_packages;
create trigger reevizit_inquiry_package_snapshot_immutable
before update on public.reevizit_inquiry_packages
for each row execute function public.reevizit_guard_inquiry_selection_snapshot();

notify pgrst,'reload schema';
commit;
