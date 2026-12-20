-- Centralize consultation pricing in one database-owned NGN pricing function.
-- NGN catalogue prices are authoritative. USD-only and unpriced selections are
-- deliberately rejected until an NGN commercial price is approved.
-- Existing consultations, payment attempts, invoices, receipts and ledger rows
-- are not rewritten.

begin;

alter table public.reevizit_consultations
  add column if not exists starting_value_ngn numeric(18,2);

-- Existing USD and FX columns remain populated as derived compatibility snapshots.
-- They support the current project-credit conversion path but never determine
-- the NGN starting value, commitment fee, or Paystack amount.

create or replace function public.reevizit_package_component_service_ids(p_package_id uuid)
returns uuid[]
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(array_agg(component.service_id order by component.service_id), '{}'::uuid[])
  from (
    select p.service_id
    from public.reevizit_catalogue_packages p
    where p.id=p_package_id and p.service_id is not null
    union
    select ps.service_id
    from public.reevizit_catalogue_package_services ps
    where ps.package_id=p_package_id
  ) component;
$function$;

revoke all on function public.reevizit_package_component_service_ids(uuid) from public,anon,authenticated;
grant execute on function public.reevizit_package_component_service_ids(uuid) to service_role;

create or replace function public.reevizit_calculate_consultation_pricing(
  p_service_ids uuid[],
  p_package_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_services uuid[] := coalesce(p_service_ids, '{}'::uuid[]);
  v_packages uuid[] := coalesce(p_package_ids, '{}'::uuid[]);
  v_service_total numeric(18,2) := 0;
  v_package_total numeric(18,2) := 0;
  v_total numeric(18,2) := 0;
  v_fee numeric(18,2) := 0;
  v_services_json jsonb := '[]'::jsonb;
  v_packages_json jsonb := '[]'::jsonb;
begin
  if cardinality(v_services) > 20 or cardinality(v_packages) > 10
    or cardinality(v_services) + cardinality(v_packages) = 0 then
    raise exception 'Select at least one service or package within the selection limits' using errcode='22023';
  end if;

  if cardinality(v_services) <> (select count(distinct x) from unnest(v_services) x)
    or cardinality(v_packages) <> (select count(distinct x) from unnest(v_packages) x) then
    raise exception 'Duplicate catalogue selections are not allowed' using errcode='22023';
  end if;

  if exists (
    select 1 from unnest(v_services) selected(id)
    left join public.reevizit_catalogue_services s on s.id=selected.id
    where s.id is null or s.status<>'published' or s.published_at is null or s.published_at>now()
  ) then
    raise exception 'One or more selected services are unavailable' using errcode='22023';
  end if;

  if exists (
    select 1 from unnest(v_packages) selected(id)
    left join public.reevizit_catalogue_packages p on p.id=selected.id
    where p.id is null
      or coalesce(
        p.division,
        (select parent_service.division from public.reevizit_catalogue_services parent_service where parent_service.id=p.service_id),
        (select component_service.division
          from public.reevizit_catalogue_package_services ps
          join public.reevizit_catalogue_services component_service on component_service.id=ps.service_id
          where ps.package_id=p.id order by component_service.id limit 1)
      ) is null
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

  -- Archived services may remain valid package components. They are no
  -- longer independently sellable, but a package with an explicit NGN price
  -- owns its commercial scope. Component availability is required only when
  -- component prices are used as a fallback.
  if exists (
    select 1
    from public.reevizit_catalogue_packages p
    cross join lateral unnest(public.reevizit_package_component_service_ids(p.id)) component(service_id)
    join public.reevizit_catalogue_services s on s.id=component.service_id
    where p.id=any(v_packages) and p.indicative_price_min is null
      and (s.status<>'published' or s.published_at is null or s.published_at>now())
  ) then
    raise exception 'An unpriced package contains an unavailable component service' using errcode='22023';
  end if;

  if exists (
    select 1 from public.reevizit_catalogue_services s
    where s.id=any(v_services)
      and not exists (
        select 1 from public.reevizit_catalogue_packages p
        where p.id=any(v_packages)
          and s.id=any(public.reevizit_package_component_service_ids(p.id))
      )
      and (s.indicative_price_min is null or s.indicative_price_max is null
        or s.indicative_price_min<=0 or s.indicative_price_max<s.indicative_price_min or s.indicative_price_currency<>'NGN')
  ) then
    raise exception 'A selected standalone service needs an approved NGN starting price' using errcode='22023';
  end if;

  if exists (
    select 1 from public.reevizit_catalogue_packages p
    where p.id=any(v_packages)
      and (p.discount_percent is not null and (p.discount_percent<0 or p.discount_percent>100))
  ) then
    raise exception 'Package discount must be between 0 and 100 percent' using errcode='22023';
  end if;

  if exists (
    select 1
    from public.reevizit_catalogue_packages p
    where p.id=any(v_packages)
      and p.indicative_price_min is null
      and cardinality(public.reevizit_package_component_service_ids(p.id))=0
  ) then
    raise exception 'A selected package has no included services' using errcode='22023';
  end if;

  if exists (
    select 1
    from public.reevizit_catalogue_packages p
    where p.id=any(v_packages)
      and (
        (p.indicative_price_min is not null and
          (p.indicative_price_max is null or p.indicative_price_min<=0
            or p.indicative_price_max<p.indicative_price_min
            or p.indicative_price_currency<>'NGN'))
        or
        (p.indicative_price_min is null and (
          p.indicative_price_max is not null or p.indicative_price_currency is not null
          or exists (
            select 1
            from unnest(public.reevizit_package_component_service_ids(p.id)) component(service_id)
            left join public.reevizit_catalogue_services s on s.id=component.service_id
            where s.id is null or s.indicative_price_min is null
              or s.indicative_price_max is null or s.indicative_price_min<=0
              or s.indicative_price_max<s.indicative_price_min
              or s.indicative_price_currency<>'NGN'
              or s.status<>'published' or s.published_at is null or s.published_at>now()
          )
        ))
      )
  )then
    raise exception 'A selected package needs an explicit NGN price or consistently NGN-priced included services' using errcode='22023';
  end if;

  select coalesce(sum(s.indicative_price_min),0)
    into v_service_total
  from public.reevizit_catalogue_services s
  where s.id=any(v_services)
    and not exists (
      select 1 from public.reevizit_catalogue_packages p
      where p.id=any(v_packages)
        and s.id=any(public.reevizit_package_component_service_ids(p.id))
    );

  select coalesce(sum(
    case when p.indicative_price_min is not null then p.indicative_price_min
      else component_total.amount_ngn end
  ),0)
  into v_package_total
  from public.reevizit_catalogue_packages p
  left join lateral (
    select round(sum(s.indicative_price_min)*(1-coalesce(p.discount_percent,0)/100),2) as amount_ngn
    from unnest(public.reevizit_package_component_service_ids(p.id)) component(service_id)
    join public.reevizit_catalogue_services s on s.id=component.service_id
  ) component_total on true
  where p.id=any(v_packages);

  v_total := v_service_total + v_package_total;
  if v_total<=0 then
    raise exception 'The selected work has no payable NGN starting value' using errcode='22023';
  end if;
  v_fee := round(v_total*0.10,2);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',s.id,'name',s.name,'currency','NGN','amount_ngn',s.indicative_price_min,'amount_max_ngn',s.indicative_price_max
  ) order by s.name),'[]'::jsonb)
  into v_services_json
  from public.reevizit_catalogue_services s
  where s.id=any(v_services)
    and not exists (
      select 1 from public.reevizit_catalogue_packages p
      where p.id=any(v_packages)
        and s.id=any(public.reevizit_package_component_service_ids(p.id))
    );

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.name,'currency','NGN',
    'amount_ngn',case when p.indicative_price_min is not null then p.indicative_price_min
      else component_total.amount_ngn end,
    'amount_max_ngn',case when p.indicative_price_max is not null then p.indicative_price_max
      else component_total.amount_max_ngn end,
    'pricing_source',case when p.indicative_price_min is not null then 'package' else 'components' end
  ) order by p.name),'[]'::jsonb)
  into v_packages_json
  from public.reevizit_catalogue_packages p
  left join lateral (
    select
      round(sum(s.indicative_price_min)*(1-coalesce(p.discount_percent,0)/100),2) as amount_ngn,
      case when count(s.indicative_price_max)=count(*) then
        round(sum(s.indicative_price_max)*(1-coalesce(p.discount_percent,0)/100),2)
        else null end as amount_max_ngn
    from unnest(public.reevizit_package_component_service_ids(p.id)) component(service_id)
    join public.reevizit_catalogue_services s on s.id=component.service_id
  ) component_total on true
  where p.id=any(v_packages);

  return jsonb_build_object(
    'currency','NGN',
    'starting_value_ngn',v_total,
    'commitment_rate',0.10,
    'commitment_fee_ngn',v_fee,
    'services',v_services_json,
    'packages',v_packages_json
  );
end;
$function$;

revoke all on function public.reevizit_calculate_consultation_pricing(uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.reevizit_calculate_consultation_pricing(uuid[],uuid[]) to service_role;

-- Patch the existing eight-argument checkout implementation in-place so the
-- transaction uses the same pricing function as the preview endpoint. Assertions
-- make the migration fail closed if the expected source implementation has drifted.
do $migration$
declare
  v_definition text;
  v_replacement text := $replacement$
  v_pricing := public.reevizit_calculate_consultation_pricing(v_services,v_packages);
  v_ngn_total := (v_pricing->>'starting_value_ngn')::numeric;
  v_fee_ngn := (v_pricing->>'commitment_fee_ngn')::numeric;

  -- service_ids records only standalone customer selections. Package components
  -- remain represented by package_ids and are expanded once when creating the inquiry.
  v_all_services := v_services;

  select * into v_rate
  from public.reevizit_exchange_rates
  where base_currency='USD' and quote_currency='NGN'
    and observed_at >= now()-interval '36 hours'
  order by observed_at desc, recorded_at desc
  limit 1;

  if not found or v_rate.rate is null or v_rate.rate<=0 then
    raise exception 'A current USD to NGN reference rate is required for the legacy project-credit snapshot' using errcode='22023';
  end if;
  -- These USD equivalents are compatibility snapshots only. The authoritative
  -- NGN values above are the sole inputs to the fee and payment amount.
  v_usd_total := round(v_ngn_total/v_rate.rate,2);
  v_fee_usd := round(v_fee_ngn/v_rate.rate,2);

  $replacement$;
begin
  v_definition := pg_get_functiondef(
    'public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text)'::regprocedure
  );

  if position('  v_fee_ngn numeric(18,2);' in v_definition)=0
    or position('  starting_value_usd,commitment_fee_usd,commitment_fee_ngn,fx_rate_id,fx_rate_value,' in v_definition)=0
    or position('  v_usd_total,v_fee_usd,v_fee_ngn,v_rate.id,v_rate.rate,v_rate.source,v_rate.observed_at,' in v_definition)=0 then
    raise exception 'Consultation checkout source has drifted; pricing migration aborted';
  end if;

  v_definition := replace(v_definition,
    '  v_fee_ngn numeric(18,2);',
    '  v_fee_ngn numeric(18,2);'||chr(10)||'  v_ngn_total numeric(18,2);'||chr(10)||'  v_pricing jsonb;'
  );

  v_definition := regexp_replace(
    v_definition,
    E'  if exists \\(\\s*select 1 from public\\.reevizit_catalogue_services s\\s+where s\\.id=any\\(v_services\\).*?  select coalesce\\(jsonb_agg',
    v_replacement||'  select coalesce(jsonb_agg',
    's'
  );

  if position('reevizit_calculate_consultation_pricing(v_services,v_packages)' in v_definition)=0 then
    raise exception 'Could not replace the legacy USD checkout calculation; migration aborted';
  end if;

  v_definition := replace(v_definition,
    'starting_value_usd,commitment_fee_usd,commitment_fee_ngn,fx_rate_id,fx_rate_value,',
    'starting_value_usd,starting_value_ngn,commitment_fee_usd,commitment_fee_ngn,fx_rate_id,fx_rate_value,'
  );
  v_definition := replace(v_definition,
    'v_usd_total,v_fee_usd,v_fee_ngn,v_rate.id,v_rate.rate,v_rate.source,v_rate.observed_at,',
    'v_usd_total,v_ngn_total,v_fee_usd,v_fee_ngn,v_rate.id,v_rate.rate,v_rate.source,v_rate.observed_at,'
  );
  v_definition := replace(v_definition,
    '''usd_starting_value'',v_usd_total,''usd_fee'',v_fee_usd,''ngn_fee'',v_fee_ngn,',
    '''usd_starting_value'',v_usd_total,''ngn_starting_value'',v_ngn_total,''usd_fee'',v_fee_usd,''ngn_fee'',v_fee_ngn,''price_breakdown'',v_pricing,'
  );

  if position('starting_value_ngn' in v_definition)=0
    or position('ngn_starting_value' in v_definition)=0 then
    raise exception 'Could not attach NGN price snapshots to consultation checkout; migration aborted';
  end if;

  -- Reassert both selection JSON snapshots after the calculation block replacement.
  -- This keeps the existing consultation record contract intact.
  v_definition := replace(
    v_definition,
    '  v_reference := ''CON-''',
    '  select coalesce(jsonb_agg(jsonb_build_object(''id'',s.id,''name'',s.name) order by s.name),''[]''::jsonb) into v_selection_services from public.reevizit_catalogue_services s where s.id=any(v_all_services);'||chr(10)||
    '  select coalesce(jsonb_agg(jsonb_build_object(''id'',p.id,''name'',p.name) order by p.name),''[]''::jsonb) into v_selection_packages from public.reevizit_catalogue_packages p where p.id=any(v_packages);'||chr(10)||
    '  v_reference := ''CON-'''
  );

  execute v_definition;
end
$migration$;

-- Keep consultation credit allocation aligned with the authoritative currency:
-- NGN projects receive the exact NGN commitment; USD values remain only as
-- compatibility equivalents for pre-existing USD quote workflows.
do $credit_migration$
declare
  v_definition text;
begin
  v_definition := pg_get_functiondef(
    'public.reevizit_admin_apply_consultation_credit(uuid,uuid,uuid)'::regprocedure
  );
  if position('v_credit:=round(v_consultation.commitment_fee_usd*v_quote.fx_rate_value,2)' in v_definition)=0 then
    raise exception 'Consultation credit function source has drifted; NGN credit migration aborted';
  end if;
  v_definition := replace(
    v_definition,
    'elsif v_quote.currency=''NGN'' and coalesce(v_quote.fx_rate_value,0)>0 then'||chr(10)||
    '   v_credit:=round(v_consultation.commitment_fee_usd*v_quote.fx_rate_value,2);',
    'elsif v_quote.currency=''NGN'' then'||chr(10)||
    '   v_credit:=v_consultation.commitment_fee_ngn;'
  );
  v_definition := replace(
    v_definition,
    'else'||chr(10)||'  v_credit:=v_consultation.commitment_fee_usd;'||chr(10)||' end if;',
    'else'||chr(10)||'  v_credit:=v_consultation.commitment_fee_ngn;'||chr(10)||' end if;'
  );
  v_definition := replace(v_definition,
    'coalesce(v_quote.currency,''USD'')',
    'coalesce(v_quote.currency,''NGN'')'
  );
  if position('v_credit:=v_consultation.commitment_fee_ngn' in v_definition)=0 then
    raise exception 'Could not update NGN consultation credit allocation; migration aborted';
  end if;
  execute v_definition;

  v_definition := pg_get_functiondef(
    'public.reevizit_admin_apply_consultation_credit(uuid,uuid,uuid,text)'::regprocedure
  );
  if position('round(v_consultation.commitment_fee_usd*v_quote.fx_rate_value,2)' in v_definition)=0 then
    raise exception 'Currency-aware consultation credit wrapper has drifted; migration aborted';
  end if;
  v_definition := replace(
    v_definition,
    'if p_project_currency=''USD'' then v_credit:=v_consultation.commitment_fee_usd;'||chr(10)||
    ' else'||chr(10)||
    '  if v_project.quote_id is not null then v_credit:=round(v_consultation.commitment_fee_usd*v_quote.fx_rate_value,2);'||chr(10)||
    '  else v_credit:=round(v_consultation.commitment_fee_usd*v_consultation.fx_rate_value,2); end if;'||chr(10)||
    ' end if;',
    'if p_project_currency=''USD'' then v_credit:=v_consultation.commitment_fee_usd;'||chr(10)||
    ' else v_credit:=v_consultation.commitment_fee_ngn;'||chr(10)||
    ' end if;'
  );
  v_definition := replace(
    v_definition,
    ' if not found then raise exception ''Project not found'' using errcode=''23503''; end if;',
    ' if not found then raise exception ''Project not found'' using errcode=''23503''; end if;'||chr(10)||
    ' if v_project.quote_id is null and p_project_currency<>''NGN'' then raise exception ''Projects without an accepted quote must use NGN currency'' using errcode=''23514''; end if;'
  );
  if position('v_credit:=v_consultation.commitment_fee_ngn' in v_definition)=0
    or position('Projects without an accepted quote must use NGN currency' in v_definition)=0 then
    raise exception 'Could not update currency-aware consultation credit wrapper; migration aborted';
  end if;
  execute v_definition;
end
$credit_migration$;

-- The nine-argument environment wrapper remains the public API entry point and
-- delegates to the patched eight-argument function under its selected environment.

notify pgrst, 'reload schema';
commit;
