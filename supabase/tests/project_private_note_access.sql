-- Verify project owner notes and activity are not directly readable by public/client roles.
-- Admin access is mediated by the authenticated API's requireAdmin guard.

begin;

do $$
declare
  v_projects_rls boolean;
  v_activity_rls boolean;
  v_private_notes_column boolean;
  v_activity_immutable boolean;
begin
  select relrowsecurity into v_projects_rls
  from pg_class where oid='public.reevizit_projects'::regclass;
  select relrowsecurity into v_activity_rls
  from pg_class where oid='public.reevizit_project_activity'::regclass;

  select exists(
    select 1 from pg_attribute
    where attrelid='public.reevizit_projects'::regclass
      and attname='admin_notes' and not attisdropped
  ) into v_private_notes_column;

  select exists(
    select 1 from pg_trigger
    where tgrelid='public.reevizit_project_activity'::regclass
      and tgname='reevizit_project_activity_immutable'
      and not tgisinternal
  ) into v_activity_immutable;

  if not coalesce(v_projects_rls,false) or not coalesce(v_activity_rls,false) then
    raise exception 'Project and activity tables must have row-level security enabled';
  end if;
  if not v_private_notes_column then
    raise exception 'Owner-only admin_notes column is missing from project records';
  end if;
  if not v_activity_immutable then
    raise exception 'Project activity immutability trigger is missing';
  end if;

  if has_table_privilege('anon','public.reevizit_projects','SELECT')
    or has_table_privilege('authenticated','public.reevizit_projects','SELECT')
    or has_table_privilege('anon','public.reevizit_project_activity','SELECT')
    or has_table_privilege('authenticated','public.reevizit_project_activity','SELECT') then
    raise exception 'Public or authenticated client role has direct read privileges on private project records';
  end if;
end
$$;

rollback;
