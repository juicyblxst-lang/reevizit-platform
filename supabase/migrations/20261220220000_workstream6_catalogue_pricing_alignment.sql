begin;

-- Keep checkout pricing and post-payment inquiry validation aligned: every
-- selected package must have at least one component, even when it has a fixed
-- explicit NGN price. Apply this as a forward-only function replacement so an
-- already-applied authoritative pricing migration is never edited in place.
do $workstream6_catalogue_pricing$
declare
  v_definition text;
  v_updated text;
begin
  select pg_get_functiondef(
    'public.reevizit_calculate_consultation_pricing(uuid[],uuid[])'::regprocedure
  ) into v_definition;

  v_updated:=regexp_replace(
    v_definition,
    'where[[:space:]]+p\.id[[:space:]]*=[[:space:]]*any[[:space:]]*\([[:space:]]*v_packages[[:space:]]*\)[[:space:]]+and[[:space:]]+p\.indicative_price_min[[:space:]]+is[[:space:]]+null[[:space:]]+and[[:space:]]+cardinality[[:space:]]*\([[:space:]]*public\.reevizit_package_component_service_ids[[:space:]]*\([[:space:]]*p\.id[[:space:]]*\)[[:space:]]*\)[[:space:]]*=[[:space:]]*0',
    'where p.id=any(v_packages) and cardinality(public.reevizit_package_component_service_ids(p.id))=0',
    'g'
  );

  if v_updated=v_definition then
    if v_definition ~ 'where[[:space:]]+p\.id[[:space:]]*=[[:space:]]*any[[:space:]]*\([[:space:]]*v_packages[[:space:]]*\)[[:space:]]+and[[:space:]]+cardinality[[:space:]]*\([[:space:]]*public\.reevizit_package_component_service_ids[[:space:]]*\([[:space:]]*p\.id[[:space:]]*\)[[:space:]]*\)[[:space:]]*=[[:space:]]*0' then
      return;
    end if;
    raise exception 'Could not safely align authoritative package pricing with paid inquiry component requirements';
  end if;

  execute v_updated;
end
$workstream6_catalogue_pricing$;

commit;
