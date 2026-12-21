-- A10: Restrict direct execution of trigger-only project instalment functions.
-- Trigger invocation remains intact; only direct API-role invocation is removed.
begin;

revoke execute on function public.reevizit_capture_project_instalment_payment()
  from public, anon, authenticated;
grant execute on function public.reevizit_capture_project_instalment_payment()
  to service_role;

revoke execute on function public.reevizit_on_project_invoice_issued()
  from public, anon, authenticated;
grant execute on function public.reevizit_on_project_invoice_issued()
  to service_role;

revoke execute on function public.reevizit_sync_project_instalment_attempt_status()
  from public, anon, authenticated;
grant execute on function public.reevizit_sync_project_instalment_attempt_status()
  to service_role;

-- A16: Replace the old milestone mutation API with an explicitly scoped contract.
-- Drop the audited wrapper first because it depends on the unscoped function.
drop function if exists public.reevizit_admin_update_milestone_audited(uuid,text,date,uuid);
drop function if exists public.reevizit_admin_update_milestone(uuid,text,date,uuid);

create function public.reevizit_admin_update_milestone(
  p_project_id uuid,
  p_milestone_id uuid,
  p_status text,
  p_target_date date,
  p_actor_user_id uuid,
  p_environment text
)
returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  v_item public.reevizit_project_milestones;
  v_project_environment text;
begin
  if p_project_id is null or p_milestone_id is null or p_actor_user_id is null
    or p_environment not in ('test','live')
    or p_status not in ('pending','in_progress','awaiting_review','approved','blocked','cancelled') then
    raise exception 'Invalid milestone update request' using errcode='22023';
  end if;

  select environment into v_project_environment
  from public.reevizit_projects
  where id=p_project_id
  for update;

  if not found or v_project_environment is distinct from p_environment then
    raise exception 'Project not found in the requested payment environment' using errcode='P0002';
  end if;

  update public.reevizit_project_milestones m
  set status=p_status,
      target_date=p_target_date,
      completed_at=case when p_status='approved' then coalesce(m.completed_at,now()) else null end,
      updated_at=now()
  where m.id=p_milestone_id
    and m.project_id=p_project_id
  returning m.* into v_item;

  if not found then
    raise exception 'Milestone does not belong to the specified project' using errcode='23503';
  end if;

  insert into public.reevizit_project_activity(project_id,event_type,note,metadata,actor_user_id)
  values(v_item.project_id,'milestone_updated',v_item.title,
    jsonb_build_object('milestone_id',v_item.id,'status',p_status,'environment',p_environment),
    p_actor_user_id);

  return to_jsonb(v_item);
end
$function$;

create function public.reevizit_admin_update_milestone_audited(
  p_project_id uuid,
  p_milestone_id uuid,
  p_status text,
  p_target_date date,
  p_actor_user_id uuid,
  p_environment text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_result jsonb;
begin
  v_result:=public.reevizit_admin_update_milestone(
    p_project_id,p_milestone_id,p_status,p_target_date,p_actor_user_id,p_environment
  );
  insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
  values(p_actor_user_id,'project.milestone_updated','project',v_result->>'project_id',
    jsonb_build_object('milestone_id',v_result->>'id','environment',p_environment));
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_update_milestone(uuid,uuid,text,date,uuid,text)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_update_milestone(uuid,uuid,text,date,uuid,text)
  to service_role;
revoke all on function public.reevizit_admin_update_milestone_audited(uuid,uuid,text,date,uuid,text)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_update_milestone_audited(uuid,uuid,text,date,uuid,text)
  to service_role;

notify pgrst,'reload schema';
commit;
