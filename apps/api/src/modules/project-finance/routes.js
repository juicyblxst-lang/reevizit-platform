export function createProjectFinanceRoutes(deps) {
  return async function handleProjectFinanceRequest(request, response, url, user) {
    const { config, databaseGet, sendJson, readJson, callAdminRpc, UUID_PATTERN, parseCount } = deps;
  const projectMatch=url.pathname.match(/^\/api\/v1\/admin\/projects(?:\/([^/]+)(?:\/(status|milestones|acceptance|revisions|deliverables))?)?$/);
  if(projectMatch){
    const id=projectMatch[1],action=projectMatch[2];
    if(request.method==="GET"&&!id){
      const page=Math.max(1,Number(url.searchParams.get("page")??"1")||1),limit=Math.max(1,Math.min(50,Number(url.searchParams.get("limit")??"20")||20));
      const query=new URLSearchParams({select:"*",environment:"eq."+config.paystackMode,order:"updated_at.desc",limit:String(limit),offset:String((page-1)*limit)});
      const result=await databaseGet(`reevizit_projects?${query}`,{prefer:"count=exact"});
      sendJson(response,200,{projects:result.data,pagination:{page,limit,total:parseCount(result.contentRange)}});return;
    }
    if(id&&!UUID_PATTERN.test(id)){sendJson(response,404,{error:{code:"PROJECT_NOT_FOUND",message:"Project not found."}});return;}
    if(id){
      const scopedProject=await databaseGet(`reevizit_projects?id=eq.${id}&environment=eq.${config.paystackMode}&select=id&limit=1`);
      if(!scopedProject.data.length){sendJson(response,404,{error:{code:"PROJECT_NOT_FOUND",message:"Project not found in this payment environment."}});return;}
    }
    if(request.method==="POST"&&!id){
      const input=await readJson(request);
      const project=await callAdminRpc("reevizit_admin_create_project_from_quote_audited",{p_quote_id:input.quote_id,p_title:input.title,p_target_date:input.target_date??null,p_actor_user_id:user.id,p_environment:config.paystackMode});
      sendJson(response,201,{project});return;
    }
    if(request.method==="GET"&&id&&!action){
      const [projects,milestones,activity]=await Promise.all([
        databaseGet(`reevizit_projects?id=eq.${id}&environment=eq.${config.paystackMode}&select=*&limit=1`),
        databaseGet(`reevizit_project_milestones?project_id=eq.${id}&select=*&order=display_order.asc`),
        databaseGet(`reevizit_project_activity?project_id=eq.${id}&select=*&order=created_at.desc`),
      ]);
      if(!projects.data.length){sendJson(response,404,{error:{code:"PROJECT_NOT_FOUND",message:"Project not found."}});return;}
      sendJson(response,200,{project:projects.data[0],milestones:milestones.data,activity:activity.data});return;
    }
    if(request.method==="POST"&&id&&action==="status"){
      const input=await readJson(request);
      const project=await callAdminRpc("reevizit_admin_update_project_status",{p_project_id:id,p_status:input.status,p_note:input.note??null,p_actor_user_id:user.id});
      // The database RPC writes project.status_changed in the same transaction as the status mutation.
      sendJson(response,200,{project});return;
    }
    if(request.method==="POST"&&id&&action==="milestones"){
      const input=await readJson(request);
      const milestone=await callAdminRpc("reevizit_admin_create_milestone_audited",{p_project_id:id,p_title:input.title,p_description:input.description??null,p_target_date:input.target_date??null,p_display_order:input.display_order??0,p_actor_user_id:user.id});
      sendJson(response,201,{milestone});return;
    }
    if(request.method==="PATCH"&&id&&action==="milestones"){
      const input=await readJson(request);
      const milestone=await callAdminRpc("reevizit_admin_update_milestone_audited",{p_milestone_id:input.milestone_id,p_status:input.status,p_target_date:input.target_date??null,p_actor_user_id:user.id});
      sendJson(response,200,{milestone});return;
    }
    if(request.method==="POST"&&id&&action==="acceptance"){
      const input=await readJson(request);
      const project=await callAdminRpc("reevizit_admin_record_client_acceptance",{p_project_id:id,p_note:input.note??null,p_actor_user_id:user.id});
      // The database RPC writes project.client_acceptance_recorded atomically with the acceptance update.
      sendJson(response,200,{project});return;
    }
    if(request.method==="POST"&&id&&action==="revisions"){
      const input=await readJson(request);
      const project=await callAdminRpc("reevizit_admin_add_project_revision",{p_project_id:id,p_note:input.note,p_actor_user_id:user.id});
      sendJson(response,201,{project});return;
    }
    if(request.method==="PUT"&&id&&action==="deliverables"){
      const input=await readJson(request);
      const project=await callAdminRpc("reevizit_admin_set_deliverable_links",{p_project_id:id,p_links:input.links,p_actor_user_id:user.id});
      sendJson(response,200,{project});return;
    }
  }


    return false;
  };
}
