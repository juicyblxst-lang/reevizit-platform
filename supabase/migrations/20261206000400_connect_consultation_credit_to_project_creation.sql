create or replace function public.reevizit_admin_create_project_from_quote_with_consultation(
 p_quote_id uuid,p_title text,p_target_date date,p_actor_user_id uuid,p_consultation_id uuid default null
) returns jsonb language plpgsql set search_path=''
as $function$
declare v_project jsonb; v_project_id uuid; v_credit jsonb;
begin
 v_project:=public.reevizit_admin_create_project_from_quote(p_quote_id,p_title,p_target_date,p_actor_user_id);
 v_project_id:=(v_project->>'id')::uuid;
 if p_consultation_id is not null then
  v_credit:=public.reevizit_admin_apply_consultation_credit(p_consultation_id,v_project_id,p_actor_user_id);
 end if;
 return jsonb_build_object('project',v_project,'consultation_credit',v_credit);
end $function$;
revoke all on function public.reevizit_admin_create_project_from_quote_with_consultation(uuid,text,date,uuid,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_project_from_quote_with_consultation(uuid,text,date,uuid,uuid) to service_role;
