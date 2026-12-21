-- Verify the approved A10 least-privilege and A16 milestone ownership controls.
begin;

do $test$
declare
  v_signature text;
  v_old_core regprocedure;
  v_old_audited regprocedure;
  v_new_core regprocedure;
  v_new_audited regprocedure;
  v_definition text;
begin
  foreach v_signature in array array[
    'public.reevizit_capture_project_instalment_payment()',
    'public.reevizit_on_project_invoice_issued()',
    'public.reevizit_sync_project_instalment_attempt_status()'
  ] loop
    if to_regprocedure(v_signature) is null then
      raise exception 'Expected A10 trigger function is missing: %',v_signature;
    end if;
    if has_function_privilege('anon',to_regprocedure(v_signature),'EXECUTE')
      or has_function_privilege('authenticated',to_regprocedure(v_signature),'EXECUTE') then
      raise exception 'A10 trigger function remains directly executable by anon/authenticated: %',v_signature;
    end if;
    if not has_function_privilege('service_role',to_regprocedure(v_signature),'EXECUTE') then
      raise exception 'A10 service_role execution grant is missing: %',v_signature;
    end if;
  end loop;

  v_old_core:=to_regprocedure('public.reevizit_admin_update_milestone(uuid,text,date,uuid)');
  v_old_audited:=to_regprocedure('public.reevizit_admin_update_milestone_audited(uuid,text,date,uuid)');
  if v_old_core is not null or v_old_audited is not null then
    raise exception 'Unscoped legacy milestone RPC overloads must not remain available';
  end if;

  v_new_core:=to_regprocedure('public.reevizit_admin_update_milestone(uuid,uuid,text,date,uuid,text)');
  v_new_audited:=to_regprocedure('public.reevizit_admin_update_milestone_audited(uuid,uuid,text,date,uuid,text)');
  if v_new_core is null or v_new_audited is null then
    raise exception 'A16 project/environment-scoped milestone RPCs are missing';
  end if;
  if has_function_privilege('anon',v_new_core,'EXECUTE')
    or has_function_privilege('authenticated',v_new_core,'EXECUTE')
    or has_function_privilege('anon',v_new_audited,'EXECUTE')
    or has_function_privilege('authenticated',v_new_audited,'EXECUTE') then
    raise exception 'A16 milestone RPCs must not be directly executable by anon/authenticated';
  end if;
  if not has_function_privilege('service_role',v_new_audited,'EXECUTE') then
    raise exception 'A16 audited milestone RPC must be executable by service_role';
  end if;

  v_definition:=pg_get_functiondef(v_new_core);
  if position('p.environment = p_environment' in v_definition)=0
    and position('v_project_environment is distinct from p_environment' in v_definition)=0 then
    raise exception 'A16 milestone mutation does not validate the project environment';
  end if;
  if position('m.project_id = p_project_id' in v_definition)=0
    and position('m.project_id=p_project_id' in v_definition)=0 then
    raise exception 'A16 milestone mutation does not bind the milestone to the requested project';
  end if;

  begin
    perform public.reevizit_admin_update_milestone(
      '00000000-0000-4000-8000-000000000001'::uuid,
      '00000000-0000-4000-8000-000000000002'::uuid,
      'in_progress',null,
      '00000000-0000-4000-8000-000000000003'::uuid,'test'
    );
    raise exception 'A16 accepted a milestone update for a non-existent project';
  exception when no_data_found then
    null;
  end;
end
$test$;

rollback;
