export function createProfessionalManagementRoutes(deps) {
  return async function handleProfessionalManagementRequest(request, response, url, user) {
    const { config, databaseGet, sendJson, readJson, callAdminRpc, UUID_PATTERN, parseNgnKobo, createHash } = deps;
  // Part 2 — professional finance. Additive admin APIs; the consultation checkout is untouched.
  if (request.method === "GET" && url.pathname === "/api/v1/admin/professionals") {
    const status=url.searchParams.get("status");
    if(status&&!["active","suspended","archived"].includes(status)){sendJson(response,422,{error:{code:"INVALID_PROFESSIONAL_STATUS",message:"Choose a valid status."}});return;}
    const query=new URLSearchParams({select:"id,professional_reference,full_name,email,phone,service_categories,status,created_at,updated_at",order:"created_at.desc",limit:"200"});
    if(status)query.set("status","eq."+status);
    const result=await databaseGet("reevizit_professionals?"+query.toString());
    sendJson(response,200,{professionals:result.data});return;
  }
  if(request.method==="POST"&&url.pathname==="/api/v1/admin/professionals"){
    const input=await readJson(request);
    if(typeof input.full_name!=="string"||typeof input.email!=="string"||
      (input.phone!=null&&typeof input.phone!=="string")||
      (input.service_categories!=null&&(!Array.isArray(input.service_categories)||!input.service_categories.every(x=>typeof x==="string")))){
      sendJson(response,422,{error:{code:"INVALID_PROFESSIONAL",message:"Provide a name, email, optional phone and service categories."}});return;
    }
    const professional=await callAdminRpc("reevizit_admin_create_professional",{
      p_full_name:input.full_name,p_email:input.email,p_phone:input.phone??null,
      p_service_categories:input.service_categories??[],p_actor_user_id:user.id,
    });
    sendJson(response,201,{professional});return;
  }
  const projectProfessionalFinanceMatch=url.pathname.match(new RegExp("^/api/v1/admin/projects/([0-9a-f-]{36})/professional-finance$","i"));
  if(request.method==="GET"&&projectProfessionalFinanceMatch){
    const projectId=projectProfessionalFinanceMatch[1];
    const scope=await databaseGet("reevizit_projects?id=eq."+projectId+"&environment=eq."+config.paystackMode+"&select=id&limit=1");
    if(!scope.data.length){sendJson(response,404,{error:{code:"PROJECT_NOT_FOUND",message:"Project not found in this payment environment."}});return;}
    const [assignments,payables,instalments]=await Promise.all([
      databaseGet("reevizit_project_professional_assignments?project_id=eq."+projectId+"&environment=eq."+config.paystackMode+"&select=*&order=created_at.desc"),
      databaseGet("reevizit_professional_payables?project_id=eq."+projectId+"&select=*&order=created_at.asc"),
      databaseGet("reevizit_project_payment_instalments?project_id=eq."+projectId+"&select=*&order=created_at.asc"),
    ]);
    const payableIds=payables.data.map(x=>x.id);
    const payouts=payableIds.length?await databaseGet("reevizit_professional_payouts?payable_id=in.("+payableIds.join(",")+")&environment=eq."+config.paystackMode+"&select=*&order=initiated_at.desc"):{data:[]};
    const professionalIds=[...new Set(assignments.data.map(x=>x.professional_id))];
    const professionals=professionalIds.length?await databaseGet("reevizit_professionals?id=in.("+professionalIds.join(",")+")&select=id,professional_reference,full_name,email,phone,status"):{data:[]};
    sendJson(response,200,{assignments:assignments.data.map(x=>({...x,professional:professionals.data.find(p=>p.id===x.professional_id)??null})),payables:payables.data,payouts:payouts.data,instalments:instalments.data});return;
  }
  const projectAssignmentMatch=url.pathname.match(new RegExp("^/api/v1/admin/projects/([0-9a-f-]{36})/professional-assignments$","i"));
  if(request.method==="POST"&&projectAssignmentMatch){
    const input=await readJson(request),fee=Number(input.agreed_fee);
    if(!UUID_PATTERN.test(input.professional_id??"")||!Number.isFinite(fee)||fee<=0||
      (input.scope_snapshot!=null&&(typeof input.scope_snapshot!=="object"||Array.isArray(input.scope_snapshot)))){
      sendJson(response,422,{error:{code:"INVALID_PROFESSIONAL_ASSIGNMENT",message:"Provide a valid professional, NGN fee and optional scope snapshot."}});return;
    }
    try{parseNgnKobo(input.agreed_fee);}catch{sendJson(response,422,{error:{code:"INVALID_PROFESSIONAL_FEE",message:"Fee must be a positive NGN amount with at most two decimal places."}});return;}
    const assignment=await callAdminRpc("reevizit_admin_assign_professional_to_project",{
      p_project_id:projectAssignmentMatch[1],p_professional_id:input.professional_id,p_agreed_fee:fee,
      p_scope_snapshot:input.scope_snapshot??{},p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,201,{assignment});return;
  }
  const acceptAssignmentMatch=url.pathname.match(new RegExp("^/api/v1/admin/professional-assignments/([0-9a-f-]{36})/accept$","i"));
  if(request.method==="POST"&&acceptAssignmentMatch){
    const input=await readJson(request),confirmedAt=input.availability_confirmed_at?new Date(input.availability_confirmed_at):new Date();
    if(!Number.isFinite(confirmedAt.getTime())){sendJson(response,422,{error:{code:"INVALID_AVAILABILITY_CONFIRMATION",message:"Provide a valid availability confirmation date."}});return;}
    const result=await callAdminRpc("reevizit_admin_accept_professional_assignment",{
      p_assignment_id:acceptAssignmentMatch[1],p_availability_confirmed_at:confirmedAt.toISOString(),
      p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,result);return;
  }
  const completeAssignmentMatch=url.pathname.match(new RegExp("^/api/v1/admin/professional-assignments/([0-9a-f-]{36})/complete$","i"));
  if(request.method==="POST"&&completeAssignmentMatch){
    const input=await readJson(request);
    if(typeof input.completion_note!=="string"||input.completion_note.trim().length<5||input.completion_note.length>2000){
      sendJson(response,422,{error:{code:"INVALID_COMPLETION_EVIDENCE",message:"Provide a completion evidence note of at least five characters."}});return;
    }
    const assignment=await callAdminRpc("reevizit_admin_complete_professional_assignment",{
      p_assignment_id:completeAssignmentMatch[1],p_completion_note:input.completion_note,
      p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,{assignment});return;
  }
  const payableDueMatch=url.pathname.match(new RegExp("^/api/v1/admin/professional-payables/([0-9a-f-]{36})/mark-due$","i"));
  if(request.method==="POST"&&payableDueMatch){
    const result=await callAdminRpc("reevizit_admin_mark_professional_payable_due",{
      p_payable_id:payableDueMatch[1],p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,result);return;
  }
  const payoutInitiateMatch=url.pathname.match(new RegExp("^/api/v1/admin/professional-payables/([0-9a-f-]{36})/payouts$","i"));
  if(request.method==="POST"&&payoutInitiateMatch){
    const input=await readJson(request),key=request.headers["idempotency-key"]??input.idempotency_key;
    if(typeof key!=="string"||!/^[A-Za-z0-9._:-]{16,128}$/.test(key)||
      !["client_settled_funds","working_capital"].includes(input.funding_source)||
      (input.settlement_id!=null&&!UUID_PATTERN.test(input.settlement_id))||
      (input.working_capital_reason!=null&&typeof input.working_capital_reason!=="string")){
      sendJson(response,422,{error:{code:"INVALID_PROFESSIONAL_PAYOUT",message:"Provide funding source, idempotency key and settlement or working-capital reason."}});return;
    }
    const scoped=createHash("sha256").update(config.paystackMode+":"+key).digest("hex");
    const result=await callAdminRpc("reevizit_admin_initiate_professional_payout",{
      p_payable_id:payoutInitiateMatch[1],p_funding_source:input.funding_source,p_settlement_id:input.settlement_id??null,
      p_working_capital_reason:input.working_capital_reason??null,p_idempotency_key:scoped,
      p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,result.reused?200:201,result);return;
  }
  const payoutConfirmMatch=url.pathname.match(new RegExp("^/api/v1/admin/professional-payouts/([0-9a-f-]{36})/confirm$","i"));
  if(request.method==="POST"&&payoutConfirmMatch){
    const input=await readJson(request);
    if(typeof input.bank_reference!=="string"||input.bank_reference.trim().length<3||
      (input.evidence_note!=null&&typeof input.evidence_note!=="string")){
      sendJson(response,422,{error:{code:"INVALID_PAYOUT_CONFIRMATION",message:"Provide the bank transfer reference and optional evidence note."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_confirm_professional_payout",{
      p_payout_id:payoutConfirmMatch[1],p_bank_reference:input.bank_reference,p_evidence_note:input.evidence_note??null,
      p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,result);return;
  }
  const payoutFailMatch=url.pathname.match(new RegExp("^/api/v1/admin/professional-payouts/([0-9a-f-]{36})/fail$","i"));
  if(request.method==="POST"&&payoutFailMatch){
    const input=await readJson(request);
    if(typeof input.reason!=="string"||input.reason.trim().length<5||input.reason.length>1000){
      sendJson(response,422,{error:{code:"INVALID_PAYOUT_FAILURE",message:"Provide a failure reason of at least five characters."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_fail_professional_payout",{
      p_payout_id:payoutFailMatch[1],p_reason:input.reason,p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,{payout:result});return;
  }
  const payoutStatementMatch=url.pathname.match(new RegExp("^/api/v1/admin/professional-payouts/([0-9a-f-]{36})/statement-match$","i"));
  if(request.method==="POST"&&payoutStatementMatch){
    const input=await readJson(request);
    if(!UUID_PATTERN.test(input.statement_line_id??"")){sendJson(response,422,{error:{code:"INVALID_PAYOUT_STATEMENT_MATCH",message:"Choose a valid bank statement line."}});return;}
    const result=await callAdminRpc("reevizit_admin_match_professional_payout_statement_line",{
      p_payout_id:payoutStatementMatch[1],p_statement_line_id:input.statement_line_id,p_note:input.note??null,
      p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,{match:result});return;
  }
  if(request.method==="GET"&&url.pathname==="/api/v1/admin/finance/professional-payouts"){
    const result=await databaseGet("reevizit_professional_payouts?environment=eq."+config.paystackMode+"&select=*&order=initiated_at.desc&limit=200");
    sendJson(response,200,{payouts:result.data});return;
  }


    return false;
  };
}
