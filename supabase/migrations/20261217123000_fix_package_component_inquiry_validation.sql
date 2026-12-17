-- Count package components separately from independently selected services.
-- Package components may be archived internal delivery records; standalone services may not.
begin;
do $migration$
declare
  v_definition text;
  v_old text := $old$if v_valid_count <> v_requested_count then$old$;
  v_new text := $new$if v_valid_count <> (
      select count(*)
      from unnest(coalesce(p_service_ids, '{}'::uuid[])) selected(id)
      where not exists (
        select 1
        from public.reevizit_catalogue_package_services ps
        where ps.package_id = any(coalesce(p_package_ids, '{}'::uuid[]))
          and ps.service_id = selected.id
      )
    ) then$new$;
begin
  v_definition := pg_get_functiondef(
    'public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[])'::regprocedure
  );
  if position(v_old in v_definition) = 0 then
    raise exception 'Expected six-argument inquiry validation guard not found; stopped safely.';
  end if;
  v_definition := replace(v_definition, v_old, v_new);
  execute v_definition;
end
$migration$;
commit;
