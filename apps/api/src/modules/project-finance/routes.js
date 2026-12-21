export function createProjectFinanceRoutes(deps) {
  return async function handleProjectFinanceRequest(request, response, url, user) {
    const { config, databaseGet, sendJson, sendPdf, readJson, callAdminRpc, UUID_PATTERN, parseCount } = deps;
  if(request.method==="GET"&&url.pathname==="/api/v1/admin/consultations"){
    const page=Math.max(1,Number(url.searchParams.get("page")??"1")||1);
    const limit=Math.max(1,Math.min(50,Number(url.searchParams.get("limit")??"20")||20));
    const creditStatus=url.searchParams.get("credit_status");
    const query=new URLSearchParams({select:"id,reference,client_email,selected_services,selected_packages,starting_value_usd,commitment_fee_usd,commitment_fee_ngn,fx_rate_value,fx_rate_source,fx_rate_observed_at,payment_status,credit_status,paid_at,created_at,amount_credited_usd,amount_credited_project_currency,agreed_project_id",environment:"eq."+config.paystackMode,order:"created_at.desc",limit:String(limit),offset:String((page-1)*limit)});
    if(creditStatus&&["pending","available","applied","forfeited"].includes(creditStatus))query.set("credit_status","eq."+creditStatus);
    const result=await databaseGet("reevizit_consultations?"+query.toString(),{prefer:"count=exact"});
    sendJson(response,200,{consultations:result.data,pagination:{page,limit,total:parseCount(result.contentRange)}});
    return;
  }

  const commitmentForfeitMatch=url.pathname.match(/^\/api\/v1\/admin\/consultations\/([^/]+)\/forfeit-commitment$/);
  if(request.method==="POST"&&commitmentForfeitMatch){
    if(!UUID_PATTERN.test(commitmentForfeitMatch[1])){
      sendJson(response,404,{error:{code:"CONSULTATION_NOT_FOUND",message:"Consultation not found."}});return;
    }
    const input=await readJson(request);
    if(typeof input.note!=="string"||input.note.trim().length<5||input.note.length>1000){
      sendJson(response,422,{error:{code:"INVALID_FORFEITURE_REASON",message:"Provide a reason of at least five characters."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_forfeit_consultation_commitment",{
      p_consultation_id:commitmentForfeitMatch[1],p_note:input.note.trim(),p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,result);return;
  }

  const quotePdfMatch = url.pathname.match(/^\/api\/v1\/admin\/quotes\/([^/]+)\/pdf$/);
  if (request.method === "GET" && quotePdfMatch) {
    if (!UUID_PATTERN.test(quotePdfMatch[1])) { sendJson(response,404,{error:{code:"QUOTE_NOT_FOUND",message:"Quote not found."}});return; }
    const [quotes,versions] = await Promise.all([
      databaseGet("reevizit_quotes?id=eq."+quotePdfMatch[1]+"&environment=eq."+config.paystackMode+"&select=*&limit=1"),
      databaseGet("reevizit_quote_versions?quote_id=eq."+quotePdfMatch[1]+"&environment=eq."+config.paystackMode+"&select=*&order=version_number.desc"),
    ]);
    if (!quotes.data.length || !versions.data.length) { sendJson(response,404,{error:{code:"QUOTE_NOT_FOUND",message:"Quote not found."}});return; }
    const quote=quotes.data[0],version=versions.data.find(v=>v.version_number===quote.current_version)??versions.data[0];
    const items=await databaseGet("reevizit_quote_version_items?quote_version_id=eq."+version.id+"&environment=eq."+config.paystackMode+"&select=*&order=display_order.asc");
    const lines=["REEVIZIT","QUOTATION","",quote.quote_number+" · Version "+version.version_number,
      "Client: "+quote.client_name,"Email: "+quote.client_email,"Currency: "+quote.currency,
      "Status: "+quote.status,"Valid until: "+(quote.valid_until??"Not specified"),"",
      "Title: "+version.title,"Scope:",version.scope,"","Assumptions:",version.assumptions??"None specified",
      "Exclusions:",version.exclusions??"None specified","Estimated duration:",version.estimated_duration??"Not specified",
      "Terms:",version.terms??"Not specified","","LINE ITEMS"];
    for(const item of items.data) lines.push(item.description+" | "+item.quantity+" x "+item.unit_price+" "+version.currency+" = "+(Number(item.quantity)*Number(item.unit_price)).toFixed(2));
    lines.push("","Subtotal: "+version.subtotal+" "+version.currency,"Discount: "+version.discount+" "+version.currency,...(Number(version.discount)>0?["Discount reason: "+(version.discount_reason??"Legacy reason not recorded")]:[]),"Total: "+version.total+" "+version.currency,"",
      "This document reflects the current stored quote version. Acceptance is recorded separately by Reevizit administration.");
    sendPdf(response,quote.quote_number+".pdf",lines);return;
  }

  const quoteMatch = url.pathname.match(/^\/api\/v1\/admin\/quotes(?:\/([^/]+)(?:\/(versions|issue|decision))?)?$/);
  if (quoteMatch) {
    const id = quoteMatch[1];
    const action = quoteMatch[2];
    if (request.method === "GET" && !id) {
      const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
      const limit = Math.max(1, Math.min(50, Number(url.searchParams.get("limit") ?? "20") || 20));
      const query = new URLSearchParams({ select: "*", order: "created_at.desc", limit: String(limit), offset: String((page-1)*limit) });
      const result = await databaseGet(`reevizit_quotes?${query}`, { prefer: "count=exact" });
      sendJson(response, 200, { quotes: result.data, pagination: { page, limit, total: parseCount(result.contentRange) } }); return;
    }
    if (request.method === "POST" && !id) {
      const input = await readJson(request);
      const items = input.items;
      const discount = Number(input.discount ?? 0);
      const discountReason = typeof input.discount_reason === "string" ? input.discount_reason.trim() : "";
      const subtotal = Array.isArray(items) ? items.reduce((sum, item) => sum + Number(item?.quantity) * Number(item?.unit_price), 0) : NaN;
      if (!Number.isFinite(discount) || discount < 0 || !Number.isFinite(subtotal) ||
        discount > subtotal || (discount > 0 && (discountReason.length < 10 || discountReason.length > 500))) {
        sendJson(response, 422, { error: { code: "INVALID_COMMERCIAL_DISCOUNT", message: "Discount cannot exceed the quote subtotal. A reason of 10–500 characters is required for any discount." } });
        return true;
      }
      const payload = await callAdminRpc("reevizit_admin_create_quote_full_audited_with_discount_reason", {
        p_inquiry_id: input.inquiry_id ?? null, p_client_name: input.client_name,
        p_client_email: input.client_email, p_currency: input.currency, p_title: input.title,
        p_scope: input.scope, p_assumptions: input.assumptions ?? null, p_exclusions: input.exclusions ?? null,
        p_estimated_duration: input.estimated_duration ?? null, p_terms: input.terms ?? null,
        p_items: items, p_actor_user_id: user.id,
        p_valid_until: input.valid_until ?? null, p_discount: discount,
        p_discount_reason: discount > 0 ? discountReason : null,
      });
      sendJson(response, 201, payload); return;
    }
    if (id && !UUID_PATTERN.test(id)) { sendJson(response,404,{error:{code:"QUOTE_NOT_FOUND",message:"Quote not found."}}); return; }
    if (request.method === "GET" && id && !action) {
      const [quotes, versions] = await Promise.all([
        databaseGet(`reevizit_quotes?id=eq.${id}&select=*&limit=1`),
        databaseGet(`reevizit_quote_versions?quote_id=eq.${id}&select=*&order=version_number.desc`),
      ]);
      if (!quotes.data.length) { sendJson(response,404,{error:{code:"QUOTE_NOT_FOUND",message:"Quote not found."}}); return; }
      const items = versions.data.length ? await databaseGet(`reevizit_quote_version_items?quote_version_id=in.(${versions.data.map(v=>v.id).join(",")})&select=*&order=display_order.asc`) : {data:[]};
      sendJson(response,200,{quote:quotes.data[0],versions:versions.data.map(v=>({...v,items:items.data.filter(i=>i.quote_version_id===v.id)}))}); return;
    }
    if (request.method === "POST" && id && action === "versions") {
      const input=await readJson(request);
      const previousVersion=await databaseGet(`reevizit_quote_versions?quote_id=eq.${id}&select=discount&order=version_number.desc&limit=1`);
      const previousDiscount=Number(previousVersion.data?.[0]?.discount??0);
      const discount=Number(input.discount??0);
      const discountReason=typeof input.discount_reason==="string"?input.discount_reason.trim():"";
      const subtotal=Array.isArray(input.items)?input.items.reduce((sum,item)=>sum+Number(item?.quantity)*Number(item?.unit_price),0):NaN;
      const discountChanged=previousDiscount!==discount;
      if(!Number.isFinite(discount)||discount<0||!Number.isFinite(subtotal)||discount>subtotal||
        ((discount>0||discountChanged)&&(discountReason.length<10||discountReason.length>500))){
        sendJson(response,422,{error:{code:"INVALID_COMMERCIAL_DISCOUNT",message:"Discount cannot exceed the quote subtotal. A reason of 10–500 characters is required when a discount is applied or changed."}});return;
      }
      const result=await callAdminRpc("reevizit_admin_create_quote_version_with_discount_reason",{p_quote_id:id,p_title:input.title,p_scope:input.scope,p_assumptions:input.assumptions??null,p_exclusions:input.exclusions??null,p_estimated_duration:input.estimated_duration??null,p_terms:input.terms??null,p_items:input.items,p_actor_user_id:user.id,p_discount:discount,p_discount_reason:discountReason||null});
      sendJson(response,201,result);return;
    }
    if (request.method === "POST" && id && action === "issue") {
      const result=await callAdminRpc("reevizit_admin_issue_quote_audited",{p_quote_id:id,p_actor_user_id:user.id});
      sendJson(response,200,{quote:result});return;
    }
    if (request.method === "POST" && id && action === "decision") {
      const input=await readJson(request);
      const result=await callAdminRpc("reevizit_admin_record_quote_decision_audited",{p_quote_id:id,p_decision:input.decision,p_channel:input.channel,p_note:input.note??null,p_actor_user_id:user.id});
      sendJson(response,200,{quote:result});return;
    }
  }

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
      const milestone=await callAdminRpc("reevizit_admin_update_milestone_audited",{p_project_id:id,p_milestone_id:input.milestone_id,p_status:input.status,p_target_date:input.target_date??null,p_actor_user_id:user.id,p_environment:config.paystackMode});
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
