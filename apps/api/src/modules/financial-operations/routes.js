import { buildReceiptLines } from "../../receipt-document.js";
import { createInvoicePdf, createConsultationInvoicePdf, sendCommercialPdf } from "../../commercial-document-pdf.js";
export function createFinancialOperationsRoutes(deps) {
  return async function handleFinancialOperationsRequest(request, response, url, user) {
    const { config, databaseGet, sendJson, sendPdf, readJson, callAdminRpc, UUID_PATTERN, createHash, parseCount, sendCsv, auditDocument, writeAudit, supabaseHeaders, createFinanceExportJob, getFinanceExportJob, buildSettlementIndexes, reconcilePaystackSettlement, sendReceiptPdf = sendPdf } = deps;
  const consultationInvoicePdfMatch = url.pathname.match(/^\\/api\\/v1\\/admin\\/consultations\\/([^/]+)\\/invoice\\/pdf$/);
  if (request.method === "GET" && consultationInvoicePdfMatch) {
    const id=consultationInvoicePdfMatch[1];
    if (!UUID_PATTERN.test(id)) { sendJson(response,404,{error:{code:"CONSULTATION_INVOICE_NOT_FOUND",message:"Consultation invoice not found."}}); return; }
    const [invoices,consultations]=await Promise.all([
      databaseGet("reevizit_consultation_invoices?consultation_id=eq."+id+"&environment=eq."+config.paystackMode+"&select=*&limit=1"),
      databaseGet("reevizit_consultations?id=eq."+id+"&environment=eq."+config.paystackMode+"&select=*&limit=1")
    ]);
    const invoice=invoices.data[0], consultation=consultations.data[0];
    if (!invoice || !consultation) { sendJson(response,404,{error:{code:"CONSULTATION_INVOICE_NOT_FOUND",message:"A verified consultation invoice is not available."}}); return; }
    sendCommercialPdf(response,invoice.invoice_number+".pdf",createConsultationInvoicePdf({invoice,consultation})); return;
  }

  const invoicePdfMatch = url.pathname.match(/^\/api\/v1\/admin\/invoices\/([^/]+)\/pdf$/);
  if (request.method === "GET" && invoicePdfMatch) {
    if (!UUID_PATTERN.test(invoicePdfMatch[1])) { sendJson(response,404,{error:{code:"INVOICE_NOT_FOUND",message:"Invoice not found."}});return; }
    const [invoices,items] = await Promise.all([
      databaseGet("reevizit_invoices?id=eq."+invoicePdfMatch[1]+"&environment=eq."+config.paystackMode+"&select=*&limit=1"),
      databaseGet("reevizit_invoice_items?invoice_id=eq."+invoicePdfMatch[1]+"&select=*&order=display_order.asc"),
    ]);
    if (!invoices.data.length) { sendJson(response,404,{error:{code:"INVOICE_NOT_FOUND",message:"Invoice not found."}});return; }
    const invoice=invoices.data[0];
    const projects=await databaseGet("reevizit_projects?id=eq."+invoice.project_id+"&environment=eq."+config.paystackMode+"&select=client_name,client_email,title,project_number&limit=1");
    const project=projects.data[0];
    if(!project){sendJson(response,409,{error:{code:"INVOICE_PROJECT_INCONSISTENT",message:"The invoice project could not be verified in this payment environment."}});return;}
    const instalments=await databaseGet("reevizit_project_payment_instalments?invoice_id=eq."+invoice.id+"&select=*&order=created_at.asc");
    const pdf=createInvoicePdf({invoice,items:items.data,project,instalments:instalments.data});
    sendCommercialPdf(response,invoice.invoice_number+".pdf",pdf);return;
  }

  const receiptPdfMatch = url.pathname.match(new RegExp("^/api/v1/admin/receipts/([^/]+)/pdf$"));
  if (request.method === "GET" && receiptPdfMatch) {
    try {
      if (!UUID_PATTERN.test(receiptPdfMatch[1])) {
        sendJson(response, 404, { error: { code: "RECEIPT_NOT_FOUND", message: "Receipt not found." } });
        return;
      }
      const receipts = await databaseGet("reevizit_receipts?id=eq." + receiptPdfMatch[1] + "&environment=eq." + config.paystackMode + "&select=*&limit=1");
      const receipt = receipts.data[0];
      if (!receipt) {
        sendJson(response, 404, { error: { code: "RECEIPT_NOT_FOUND", message: "Receipt not found." } });
        return;
      }
      const payments = await databaseGet("reevizit_payments?id=eq." + receipt.payment_id + "&environment=eq." + config.paystackMode + "&select=*&limit=1");
      const payment = payments.data[0];
      if (!payment || payment.status !== "confirmed") {
        sendJson(response, 409, { error: { code: "RECEIPT_PAYMENT_UNCONFIRMED", message: "A receipt can only be issued for a confirmed payment." } });
        return;
      }
      if ((receipt.consultation_id ?? null) !== (payment.consultation_id ?? null) ||
          (receipt.invoice_id ?? null) !== (payment.invoice_id ?? null) ||
          Boolean(receipt.consultation_id) === Boolean(receipt.invoice_id)) {
        sendJson(response, 409, { error: { code: "RECEIPT_DATA_INCONSISTENT", message: "Receipt details could not be verified." } });
        return;
      }
      let customer = {}, project = {}, invoice = {}, consultation = null;
      if (receipt.consultation_id) {
        const result = await databaseGet("reevizit_consultations?id=eq." + receipt.consultation_id + "&environment=eq." + config.paystackMode + "&select=reference,client_name,client_email,client_phone,credit_status,agreed_project_id&limit=1");
        consultation = result.data[0];
        if (!consultation) {
          sendJson(response, 409, { error: { code: "RECEIPT_DATA_INCONSISTENT", message: "Receipt details could not be verified." } });
          return;
        }
        customer = { name: consultation.client_name, email: consultation.client_email, phone: consultation.client_phone };
        if (consultation.agreed_project_id) {
          const result = await databaseGet("reevizit_projects?id=eq." + consultation.agreed_project_id + "&environment=eq." + config.paystackMode + "&select=project_number,title&limit=1");
          const record = result.data[0];
          if (record) project = { number: record.project_number, title: record.title };
        }
      } else if (receipt.invoice_id) {
        const result = await databaseGet("reevizit_invoices?id=eq." + receipt.invoice_id + "&environment=eq." + config.paystackMode + "&select=invoice_number,project_id,currency,total,amount_paid&limit=1");
        const record = result.data[0];
        if (!record) {
          sendJson(response, 409, { error: { code: "RECEIPT_DATA_INCONSISTENT", message: "Receipt details could not be verified." } });
          return;
        }
        invoice = { number: record.invoice_number, currency: record.currency, total: record.total, amount_paid: record.amount_paid };
        const projectResult = await databaseGet("reevizit_projects?id=eq." + record.project_id + "&environment=eq." + config.paystackMode + "&select=project_number,title,client_name,client_email&limit=1");
        const projectRecord = projectResult.data[0];
        if (!projectRecord) {
          sendJson(response, 409, { error: { code: "RECEIPT_DATA_INCONSISTENT", message: "Receipt details could not be verified." } });
          return;
        }
        project = { number: projectRecord.project_number, title: projectRecord.title };
        customer = { name: projectRecord.client_name, email: projectRecord.client_email };
      } else {
        sendJson(response, 409, { error: { code: "RECEIPT_DATA_INCONSISTENT", message: "Receipt details could not be verified." } });
        return;
      }
      const lines = buildReceiptLines({ receipt, payment, customer, project, invoice, consultation });
      sendReceiptPdf(response, receipt.receipt_number + ".pdf", lines);
      return;
    } catch (error) {
      console.error("Admin receipt download failed.", error);
      if (!response.headersSent) sendJson(response, 500, { error: { code: "RECEIPT_DOWNLOAD_FAILED", message: "Failed to download receipt." } });
      return;
    }
  }

  const invoiceMatch=url.pathname.match(/^\/api\/v1\/admin\/invoices(?:\/([^/]+)(?:\/(issue))?)?$/);
  if(invoiceMatch){
    const id=invoiceMatch[1],action=invoiceMatch[2];
    if(request.method==="GET"&&!id){
      const page=Math.max(1,Number(url.searchParams.get("page")??"1")||1),limit=Math.max(1,Math.min(50,Number(url.searchParams.get("limit")??"20")||20));
      const query=new URLSearchParams({select:"*,project:reevizit_projects(client_email,consultation_id)",environment:"eq."+config.paystackMode,order:"created_at.desc",limit:String(limit),offset:String((page-1)*limit)});
      const result=await databaseGet(`reevizit_invoices?${query}`,{prefer:"count=exact"});
      sendJson(response,200,{invoices:result.data,pagination:{page,limit,total:parseCount(result.contentRange)}});return;
    }
    if(id&&!UUID_PATTERN.test(id)){sendJson(response,404,{error:{code:"INVOICE_NOT_FOUND",message:"Invoice not found."}});return;}
    if(id){
      const scopedInvoice=await databaseGet(`reevizit_invoices?id=eq.${id}&environment=eq.${config.paystackMode}&select=id,discount,discount_reason&limit=1`);
      if(!scopedInvoice.data.length){sendJson(response,404,{error:{code:"INVOICE_NOT_FOUND",message:"Invoice not found in this payment environment."}});return;}
    }
    if(request.method==="POST"&&!id){
      const input=await readJson(request);
      const discount=Number(input.discount??0);
      const discountReason=typeof input.discount_reason==="string"?input.discount_reason.trim():"";
      const subtotal=Array.isArray(input.items)?input.items.reduce((sum,item)=>sum+Number(item?.quantity)*Number(item?.unit_price),0):NaN;
      if(!Number.isFinite(discount)||discount<0||!Number.isFinite(subtotal)||discount>subtotal||
        (discount>0&&(discountReason.length<10||discountReason.length>500))){
        sendJson(response,422,{error:{code:"INVALID_COMMERCIAL_DISCOUNT",message:"Discount cannot exceed the invoice subtotal. A reason of 10–500 characters is required for any discount."}});return;
      }
      const projectScope=await databaseGet("reevizit_projects?id=eq."+encodeURIComponent(input.project_id??"")+"&environment=eq."+config.paystackMode+"&select=id&limit=1");
      if(!projectScope.data.length){sendJson(response,409,{error:{code:"PAYMENT_ENVIRONMENT_MISMATCH",message:"Create the invoice from a project in the current payment environment."}});return;}
      if(input.consultation_id){
        const consultationScope=await databaseGet("reevizit_consultations?id=eq."+encodeURIComponent(input.consultation_id)+"&environment=eq."+config.paystackMode+"&select=id&limit=1");
        if(!consultationScope.data.length){sendJson(response,409,{error:{code:"PAYMENT_ENVIRONMENT_MISMATCH",message:"The consultation belongs to a different payment environment."}});return;}
      }
      const rpcArgs={p_project_id:input.project_id,p_quote_id:input.quote_id??null,p_currency:input.currency,p_items:input.items,p_actor_user_id:user.id,p_due_date:input.due_date??null,p_discount:discount,p_discount_reason:discount>0?discountReason:null};
      const result=input.consultation_id
        ? await callAdminRpc("reevizit_admin_create_invoice_with_consultation_discount_reason",{...rpcArgs,p_consultation_id:input.consultation_id,p_environment:config.paystackMode})
        : await callAdminRpc("reevizit_admin_create_invoice_audited_with_discount_reason",rpcArgs);
      sendJson(response,201,result);return;
    }
    if(request.method==="GET"&&id&&!action){
      const [invoices,items,instalments]=await Promise.all([
        databaseGet(`reevizit_invoices?id=eq.${id}&environment=eq.${config.paystackMode}&select=*&limit=1`),
        databaseGet(`reevizit_invoice_items?invoice_id=eq.${id}&select=*&order=display_order.asc`),
        databaseGet(`reevizit_project_payment_instalments?invoice_id=eq.${id}&select=*&order=created_at.asc`),
      ]);
      if(!invoices.data.length){sendJson(response,404,{error:{code:"INVOICE_NOT_FOUND",message:"Invoice not found."}});return;}
      sendJson(response,200,{invoice:invoices.data[0],items:items.data,instalments:instalments.data});return;
    }
    if(request.method==="PATCH"&&id&&!action){
      const input=await readJson(request);
      const currentInvoice=await databaseGet(`reevizit_invoices?id=eq.${id}&environment=eq.${config.paystackMode}&select=id,discount,discount_reason&limit=1`);
      const discount=Number(input.discount??0);
      const discountReason=typeof input.discount_reason==="string"?input.discount_reason.trim():"";
      const subtotal=Array.isArray(input.items)?input.items.reduce((sum,item)=>sum+Number(item?.quantity)*Number(item?.unit_price),0):NaN;
      const beforeDiscount=Number(currentInvoice.data?.[0]?.discount??0);
      const discountChanged=beforeDiscount!==discount;
      if(!Number.isFinite(discount)||discount<0||!Number.isFinite(subtotal)||discount>subtotal||
        ((discount>0||discountChanged)&&(discountReason.length<10||discountReason.length>500))){
        sendJson(response,422,{error:{code:"INVALID_COMMERCIAL_DISCOUNT",message:"Discount cannot exceed the invoice subtotal. A reason of 10–500 characters is required when a discount is applied or changed."}});return;
      }
      const result=await callAdminRpc("reevizit_admin_update_draft_invoice_with_discount_reason",{p_invoice_id:id,p_due_date:input.due_date??null,p_notes:input.notes??null,p_items:input.items,p_discount:discount,p_actor_user_id:user.id,p_discount_reason:discountReason||null});
      sendJson(response,200,result);return;
    }
    if(request.method==="POST"&&id&&action==="issue"){
      const invoice=await callAdminRpc("reevizit_admin_issue_invoice_audited",{p_invoice_id:id,p_actor_user_id:user.id});
      sendJson(response,200,{invoice});return;
    }
  }

  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/reconciliation") {
    const result = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_admin_financial_reconciliation`, {
      method: "POST", headers: supabaseHeaders(), body: JSON.stringify({p_environment:config.paystackMode}), cache: "no-store",
    });
    const payload = await result.json().catch(() => ({}));
    if (!result.ok) {
      sendJson(response, 503, { error: { code: "RECONCILIATION_UNAVAILABLE", message: "The financial reconciliation report is temporarily unavailable." } });
      return;
    }
    await writeAudit(user.id, "finance.reconciliation_viewed", "finance_reconciliation", null, {
      status: payload.status, discrepancy_count: payload.summary?.discrepancies ?? 0,
    });
    sendJson(response, 200, { reconciliation: payload });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/paystack-verifications") {
    const result = await databaseGet(
      "reevizit_paystack_invoice_verifications?status=eq.pending&environment=eq."+config.paystackMode+"&select=id,provider_event_id,event_type,provider_reference,provider_transaction_id,amount,currency,received_at,created_at&order=created_at.asc&limit=100"
    );
    sendJson(response, 200, { verifications: result.data });
    return;
  }

  const paystackVerificationMatch = url.pathname.match(/^\/api\/v1\/admin\/finance\/paystack-verifications\/([0-9a-f-]{36})\/confirm$/i);
  if (request.method === "POST" && paystackVerificationMatch) {
    if (!UUID_PATTERN.test(paystackVerificationMatch[1])) {
      sendJson(response, 404, { error: { code: "PAYMENT_VERIFICATION_NOT_FOUND", message: "Payment verification record not found." } });
      return;
    }
    const result = await callAdminRpc("reevizit_admin_confirm_paystack_invoice_payment", {
      p_verification_id: paystackVerificationMatch[1],
      p_actor_user_id: user.id,p_environment:config.paystackMode,
    });
    sendJson(response, 200, { confirmation: result, environment:config.paystackMode });
    return;
  }

  if(request.method==="POST"&&url.pathname==="/api/v1/admin/finance/export-jobs"){
    const input=await readJson(request),types=Array.isArray(input.types)?[...new Set(input.types)]:[];
    const fromDate=input.from?new Date(input.from):null,toDate=input.to?new Date(input.to):null;
    const supported=["payments","expenses","invoices","receipts"];
    if(!types.length||types.length>5||types.some(type=>!supported.includes(type))||!fromDate||!toDate||
      !Number.isFinite(fromDate.getTime())||!Number.isFinite(toDate.getTime())||fromDate>=toDate||toDate-fromDate>366*86400000){
      sendJson(response,422,{error:{code:"INVALID_EXPORT_REQUEST",message:"Choose valid export types and a date range no longer than one year."}});return;
    }
    const job=await createFinanceExportJob(config,user.id,types,fromDate,toDate);
    await auditDocument("finance.export_bundle_requested","finance_export",job.id,{export_reference:job.export_reference,types,date_from:fromDate.toISOString(),date_to:toDate.toISOString()});
    sendJson(response,202,{job:{id:job.id,export_reference:job.export_reference,status:job.status,attempts:job.attempts,created_at:job.created_at}});return;
  }
  const exportJobMatch=url.pathname.match(/^\/api\/v1\/admin\/finance\/export-jobs\/([0-9a-f-]{36})$/i);
  if(request.method==="GET"&&exportJobMatch){
    if(!UUID_PATTERN.test(exportJobMatch[1])){sendJson(response,404,{error:{code:"EXPORT_NOT_FOUND",message:"Export not found."}});return;}
    const result=await getFinanceExportJob(config,exportJobMatch[1],user.id);
    if(!result){sendJson(response,404,{error:{code:"EXPORT_NOT_FOUND",message:"Export not found."}});return;}
    sendJson(response,200,result);return;
  }
  if(request.method==="GET"&&url.pathname==="/api/v1/admin/finance/export"){
    const type=url.searchParams.get("type"),from=url.searchParams.get("from"),to=url.searchParams.get("to");
    const fromDate=from?new Date(from):null,toDate=to?new Date(to):null;
    const supported=["payments","expenses","invoices","receipts"];
    if(!supported.includes(type)||!fromDate||!toDate||!Number.isFinite(fromDate.getTime())||!Number.isFinite(toDate.getTime())||fromDate>=toDate){
      sendJson(response,422,{error:{code:"INVALID_EXPORT_REQUEST",message:"Choose a supported financial export and a valid date range."}});return;
    }
    const cfg={
      payments:{table:"reevizit_payments",date:"received_at",columns:["environment","provider_reference","provider","currency","amount_received","amount_applied","status","received_at"],headers:["Environment","Reference","Provider","Currency","Received","Applied","Status","Received at"]},
      expenses:{table:"reevizit_expenses",date:"incurred_at",columns:["environment","expense_reference","description","category","currency","amount","incurred_at"],headers:["Environment","Expense reference","Description","Category","Currency","Amount","Incurred at"]},
      invoices:{table:"reevizit_invoices",date:"issued_at",columns:["environment","invoice_number","project_id","currency","subtotal","discount","total","amount_paid","status","issued_at","due_date"],headers:["Environment","Invoice number","Project ID","Currency","Subtotal","Discount","Total","Amount paid","Status","Issued at","Due date"]},
      receipts:{table:"reevizit_receipts",date:"issued_at",columns:["environment","receipt_number","payment_id","invoice_id","consultation_id","currency","amount","issued_at"],headers:["Environment","Receipt number","Payment ID","Invoice ID","Consultation ID","Currency","Amount","Issued at"]},
    }[type];
    const rows=[];
    for(let offset=0;offset<10000;offset+=1000){
      const a=type==="expenses"?fromDate.toISOString().slice(0,10):fromDate.toISOString(),b=type==="expenses"?toDate.toISOString().slice(0,10):toDate.toISOString();
      const q=new URLSearchParams({select:cfg.columns.join(","),environment:"eq."+config.paystackMode,and:"("+cfg.date+".gte."+a+","+cfg.date+".lt."+b+")",order:cfg.date+".asc",limit:"1000",offset:String(offset)});
      const result=await databaseGet(cfg.table+"?"+q);rows.push(...result.data.map(item=>cfg.columns.map(column=>item[column]??"")));
      if(result.data.length<1000)break;
    }
    await auditDocument("finance.exported","finance_export",null,{type,from:fromDate.toISOString(),to:toDate.toISOString(),rows:rows.length});
    sendCsv(response,"reevizit-"+type+"-"+fromDate.toISOString().slice(0,10)+"-to-"+toDate.toISOString().slice(0,10)+".csv",cfg.headers,rows);return;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/fx-rates") {
    const result = await databaseGet("reevizit_exchange_rates?select=*&order=observed_at.desc,recorded_at.desc&limit=50");
    sendJson(response, 200, { rates: result.data }); return;
  }
  if (request.method === "POST" && url.pathname === "/api/v1/admin/finance/fx-rates") {
    const input = await readJson(request);
    const result = await callAdminRpc("reevizit_admin_record_fx_rate", {
      p_rate: Number(input.rate), p_source: input.source, p_observed_at: input.observed_at,
      p_is_override: input.is_override === true, p_actor_user_id: user.id,
    });
    sendJson(response, 201, { rate: result }); return;
  }

  if(request.method==="GET"&&url.pathname==="/api/v1/admin/operations/tasks"){
    const status=url.searchParams.get("status");
    const limit=Math.max(1,Math.min(200,Number(url.searchParams.get("limit")??"100")||100));
    const query=new URLSearchParams({select:"*",order:"priority.desc,due_at.asc,created_at.desc",limit:String(limit)});
    if(status&&["open","in_progress","waiting","completed","cancelled"].includes(status))query.set("status","eq."+status);
    const [tasks,activity]=await Promise.all([
      databaseGet("reevizit_operations_tasks?"+query.toString()),
      databaseGet("reevizit_operations_task_activity?select=*&order=created_at.desc&limit=200")
    ]);
    sendJson(response,200,{tasks:tasks.data,activity:activity.data});return;
  }
  if(request.method==="POST"&&url.pathname==="/api/v1/admin/operations/tasks"){
    const input=await readJson(request);
    if(typeof input.title!=="string"||input.title.trim().length<3||input.title.length>180||
      !["consultation_followup","payment_followup","reconciliation","expense_review","admin","other"].includes(input.task_type)||
      !["low","normal","high","urgent"].includes(input.priority??"normal")||
      (input.description!=null&&typeof input.description!=="string")||
      (input.assigned_to!=null&&!UUID_PATTERN.test(input.assigned_to))||
      (input.linked_entity_id!=null&&!UUID_PATTERN.test(input.linked_entity_id))){
      sendJson(response,422,{error:{code:"INVALID_TASK",message:"Check the task title, type, priority, assignee and linked record."}});return;
    }
    const task=await callAdminRpc("reevizit_admin_create_operations_task",{
      p_title:input.title,p_description:input.description??null,p_task_type:input.task_type,
      p_priority:input.priority??"normal",p_due_at:input.due_at?new Date(input.due_at).toISOString():null,
      p_assigned_to:input.assigned_to??null,p_linked_entity_type:input.linked_entity_type??null,
      p_linked_entity_id:input.linked_entity_id??null,p_actor_user_id:user.id
    });
    sendJson(response,201,{task});return;
  }
  const taskMatch=url.pathname.match(/^\/api\/v1\/admin\/operations\/tasks\/([^/]+)$/);
  if(request.method==="POST"&&taskMatch){
    if(!UUID_PATTERN.test(taskMatch[1])){sendJson(response,404,{error:{code:"TASK_NOT_FOUND",message:"Task not found."}});return;}
    const input=await readJson(request);
    if((input.status!=null&&!["open","in_progress","waiting","completed","cancelled"].includes(input.status))||
      (input.priority!=null&&!["low","normal","high","urgent"].includes(input.priority))||
      (input.assigned_to!=null&&!UUID_PATTERN.test(input.assigned_to))||
      (input.note!=null&&typeof input.note!=="string")){
      sendJson(response,422,{error:{code:"INVALID_TASK_UPDATE",message:"Check the task status, priority, assignee and note."}});return;
    }
    const task=await callAdminRpc("reevizit_admin_update_operations_task",{
      p_task_id:taskMatch[1],p_status:input.status??null,p_priority:input.priority??null,
      p_due_at:input.due_at?new Date(input.due_at).toISOString():null,
      p_assigned_to:input.assigned_to??null,p_note:input.note??null,p_actor_user_id:user.id
    });
    sendJson(response,200,{task});return;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/accounting") {
    const [trialBalance,profitAndLoss,journals,integrity]=await Promise.all([
      databaseGet((config.paystackMode==="test"?"reevizit_trial_balance_test":"reevizit_trial_balance")+"?select=*&order=currency.asc,account_code.asc"),
      databaseGet((config.paystackMode==="test"?"reevizit_profit_and_loss_test":"reevizit_profit_and_loss")+"?select=*&order=currency.asc"),
      databaseGet("reevizit_journal_entries?select=id,entry_number,source_type,source_id,source_event,description,currency,environment,status,effective_at,posted_at,reversal_of&environment=eq."+config.paystackMode+"&order=effective_at.desc&limit=100"),
      callAdminRpc("reevizit_admin_accounting_reconciliation",{p_environment:config.paystackMode}),
    ]);
    sendJson(response,200,{trial_balance:trialBalance.data,profit_and_loss:profitAndLoss.data,journals:journals.data,integrity,environment:config.paystackMode});
    return;
  }
  if(request.method==="GET"&&url.pathname==="/api/v1/admin/finance/accounting/reconciliation-runs"){
    const result=await databaseGet("reevizit_accounting_reconciliation_runs?select=id,reconciliation_day,run_at,status,report,environment&environment=eq."+config.paystackMode+"&order=run_at.desc&limit=90");
    sendJson(response,200,{runs:result.data});return;
  }
  if(request.method==="GET"&&url.pathname==="/api/v1/admin/finance/accounting/reports"){
    const asOf=url.searchParams.get("as_of")??"";
    if(!/^\d{4}-\d{2}-\d{2}$/.test(asOf)||!Number.isFinite(Date.parse(asOf))){
      sendJson(response,422,{error:{code:"INVALID_REPORT_DATE",message:"Choose a valid reporting date."}});return;
    }
    const [balanceSheet,receivablesAging]=await Promise.all([
      callAdminRpc("reevizit_admin_balance_sheet",{p_as_of:asOf,p_environment:config.paystackMode}),
      callAdminRpc("reevizit_admin_accounts_receivable_aging",{p_as_of:asOf,p_environment:config.paystackMode}),
    ]);
    sendJson(response,200,{balance_sheet:balanceSheet,receivables_aging:receivablesAging});return;
  }
  if (request.method === "POST" && url.pathname === "/api/v1/admin/finance/manual-payments") {
    const input=await readJson(request);
    const idempotencyKey=request.headers["idempotency-key"]??input.idempotency_key;
    if(!UUID_PATTERN.test(input.invoice_id??"")||!Number.isFinite(Number(input.amount))||Number(input.amount)<=0||
      !["NGN","USD","USDT"].includes(input.currency)||!["bank_transfer","cash","pos","other"].includes(input.method)||
      (input.reference!=null&&typeof input.reference!=="string")||
      (input.notes!=null&&typeof input.notes!=="string")||!input.received_at||!Number.isFinite(Date.parse(input.received_at))||
      typeof idempotencyKey!=="string"||!/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)){
      sendJson(response,422,{error:{code:"INVALID_MANUAL_PAYMENT",message:"Check the invoice, amount, currency, method, reference, received date and idempotency key."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_record_manual_payment",{
      p_invoice_id:input.invoice_id,p_amount:Number(input.amount),p_currency:input.currency,p_method:input.method,
      p_reference:input.reference??null,p_received_at:new Date(input.received_at).toISOString(),
      p_notes:input.notes??null,p_actor_user_id:user.id,p_environment:config.paystackMode,
      p_idempotency_key:createHash("sha256").update(config.paystackMode+":"+idempotencyKey).digest("hex"),
    });
    sendJson(response,result.reused?200:201,result);return;
  }
  const expensePaymentMatch=url.pathname.match(/^\/api\/v1\/admin\/finance\/expenses\/([^/]+)\/payment-status$/);
  if(request.method==="POST"&&expensePaymentMatch){
    if(!UUID_PATTERN.test(expensePaymentMatch[1])){sendJson(response,404,{error:{code:"EXPENSE_NOT_FOUND",message:"Expense not found."}});return;}
    const input=await readJson(request);
    const result=await callAdminRpc("reevizit_admin_set_expense_payment_status",{
      p_expense_id:expensePaymentMatch[1],p_payment_status:input.payment_status,
      p_payment_method:input.payment_method??null,p_payment_reference:input.payment_reference??null,
      p_paid_at:input.paid_at?new Date(input.paid_at).toISOString():null,p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,{expense:result});return;
  }
  if(request.method==="POST"&&url.pathname==="/api/v1/admin/finance/bank-statements"){
    const input=await readJson(request);
    const openingBalance=input.opening_balance==null||input.opening_balance===""?null:Number(input.opening_balance);
    const closingBalance=input.closing_balance==null||input.closing_balance===""?null:Number(input.closing_balance);
    if(!["NGN","USD","USDT"].includes(input.currency)||typeof input.account_code!=="string"||
      !Array.isArray(input.lines)||input.lines.length<1||input.lines.length>10000||
      ((openingBalance===null)!==(closingBalance===null))||
      (openingBalance!==null&&(!Number.isFinite(openingBalance)||Math.round(openingBalance*100)!==openingBalance*100))||
      (closingBalance!==null&&(!Number.isFinite(closingBalance)||Math.round(closingBalance*100)!==closingBalance*100))){
      sendJson(response,422,{error:{code:"INVALID_STATEMENT_IMPORT",message:"Provide a valid account, currency, statement rows and matching optional opening/closing balances."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_import_bank_statement",{
      p_account_code:input.account_code,p_currency:input.currency,p_statement_from:input.statement_from??null,
      p_statement_to:input.statement_to??null,p_source_filename:input.source_filename??null,
      p_opening_balance:openingBalance,p_closing_balance:closingBalance,
      p_lines:input.lines,p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,201,{result});return;
  }
  if(request.method==="POST"&&url.pathname==="/api/v1/admin/finance/paystack-settlements/sync"){
    if(!config.paystackSecretKey){sendJson(response,503,{error:{code:"PAYSTACK_NOT_CONFIGURED",message:"Paystack settlement sync requires the server-side secret key."}});return;}
    const input=await readJson(request);
    const now=new Date();
    const parseDay=(value,endOfDay=false)=>{
      if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
      const parsed=new Date(value+(endOfDay?"T23:59:59.999Z":"T00:00:00.000Z"));
      return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value?parsed:null;
    };
    const fromDate=input.from?parseDay(input.from):new Date(now.getTime()-30*86400000);
    const toDate=input.to?parseDay(input.to,true):now;
    if(!fromDate||!toDate||fromDate>toDate||toDate.getTime()-fromDate.getTime()>90*86400000){
      sendJson(response,422,{error:{code:"INVALID_SETTLEMENT_SYNC_RANGE",message:"Choose real calendar dates no more than 90 days apart."}});return;
    }
    const paystackGet=async(path)=>{
      const result=await fetch("https://api.paystack.co"+path,{
        headers:{authorization:"Bearer "+config.paystackSecretKey},
        cache:"no-store",signal:AbortSignal.timeout(15000),
      });
      const payload=await result.json().catch(()=>({}));
      if(!result.ok||payload.status!==true)throw new Error("Paystack settlement data could not be retrieved.");
      return payload;
    };
    const loadAllRows=async(path,maxRows,label)=>{
      const rows=[];
      for(let offset=0;offset<maxRows;offset+=1000){
        const page=await databaseGet(path+"&limit=1000&offset="+offset);
        rows.push(...page.data);
        if(page.data.length<1000)return rows;
      }
      const probe=await databaseGet(path+"&limit=1&offset="+maxRows);
      if(probe.data.length)throw new Error("The "+label+" history exceeds the safe sync limit. Narrow the date range or reconcile older records first.");
      return rows;
    };
    const settlementRows=[];
    for(let page=1;page<=10;page++){
      const query=new URLSearchParams({perPage:"100",page:String(page),status:"success",from:fromDate.toISOString(),to:toDate.toISOString()});
      const payload=await paystackGet("/settlement?"+query.toString());
      if(Array.isArray(payload.data))settlementRows.push(...payload.data);
      const pageCount=Number(payload.meta?.pageCount??1);
      if(!Number.isInteger(pageCount)||pageCount<1||pageCount>10){
        sendJson(response,422,{error:{code:"SETTLEMENT_SYNC_TOO_LARGE",message:"The date range contains too many settlements. Narrow the date range and sync again."}});return;
      }
      if(page>=pageCount)break;
    }

    const [eligiblePayments,existingSettlements,existingAllocations,existingIngestions]=await Promise.all([
      loadAllRows("reevizit_payments?select=id,provider_reference,provider_transaction_id,amount_received,currency,status&provider=eq.paystack&currency=eq.NGN&status=in.(confirmed,exception_review)&environment=eq."+config.paystackMode+"&order=received_at.asc",20000,"Paystack payment"),
      loadAllRows("reevizit_paystack_settlements?select=id,settlement_reference&environment=eq."+config.paystackMode+"&order=settled_at.asc",10000,"settlement"),
      loadAllRows("reevizit_paystack_settlement_payments?select=payment_id&order=payment_id.asc",20000,"settlement allocation"),
      loadAllRows("reevizit_paystack_settlement_ingestions?select=provider_settlement_id,status,settlement_id&environment=eq."+config.paystackMode+"&order=imported_at.asc",10000,"settlement ingestion"),
    ]);
    const {settlementReferences,allocatedPaymentIds,ingestionByProviderId}=buildSettlementIndexes({
      settlements:existingSettlements,allocations:existingAllocations,ingestions:existingIngestions,
    });
    const results=[];
    for(const providerSettlement of settlementRows){
      const providerId=String(providerSettlement.id??"");
      if(!/^\d{1,30}$/.test(providerId))continue;
      const settlementReference=config.paystackMode+":PAYSTACK-"+providerId;
      const previous=ingestionByProviderId.get(providerId);
      if(previous?.status==="recorded"||settlementReferences.has(settlementReference)){
        results.push({provider_settlement_id:providerId,status:"already_recorded"});continue;
      }
      if(previous?.status==="skipped"){
        results.push({provider_settlement_id:providerId,settlement_reference:settlementReference,status:"skipped"});continue;
      }
      const resultBase={
        provider_settlement_id:providerId,settlement_reference:settlementReference,
        provider_status:String(providerSettlement.status??"unknown"),
        currency:String(providerSettlement.currency??"NGN"),
        settled_at:providerSettlement.settlement_date??providerSettlement.updatedAt??providerSettlement.createdAt??null,
      };
      let transactions=[];
      let reviewReason=null;
      try{
        if(resultBase.currency!=="NGN")reviewReason="This accounting integration currently supports Paystack settlements in NGN only.";
        for(let page=1;!reviewReason&&page<=50;page++){
          const payload=await paystackGet("/settlement/"+encodeURIComponent(providerId)+"/transactions?"+new URLSearchParams({perPage:"100",page:String(page)}).toString());
          if(Array.isArray(payload.data))transactions.push(...payload.data);
          const pageCount=Number(payload.meta?.pageCount??1);
          if(!Number.isInteger(pageCount)||pageCount<1||pageCount>50){reviewReason="Settlement transaction count exceeds the safe automatic ingestion limit.";break;}
          if(page>=pageCount)break;
        }
        if(!reviewReason&&transactions.length===0)reviewReason="Paystack returned no transactions for this settlement.";
        const reconciliationResult=reconcilePaystackSettlement({
          providerSettlement,transactions,payments:eligiblePayments,allocatedPaymentIds,
        });
        const transactionSummaries=reconciliationResult.transactionSummaries;
        const allocations=reconciliationResult.allocations;
        const unmatched=reconciliationResult.unmatched;
        const finalReviewReason=reviewReason??reconciliationResult.reviewReason;
        const ingestion={
          ...resultBase,
          gross_amount:reconciliationResult.gross_amount,
          fees_amount:reconciliationResult.fees_amount,
          net_amount:reconciliationResult.net_amount,
          transaction_count:transactions.length,matched_count:allocations.length,
          unmatched_count:unmatched.length||(finalReviewReason?Math.max(0,transactions.length-allocations.length):0),
          status:finalReviewReason?"needs_review":"recorded",review_reason:finalReviewReason,
          provider_payload:{
            id:providerId,status:providerSettlement.status,currency:providerSettlement.currency,
            total_processed:providerSettlement.total_processed,total_fees:providerSettlement.total_fees,
            effective_amount:providerSettlement.effective_amount,settlement_date:providerSettlement.settlement_date,
            createdAt:providerSettlement.createdAt,updatedAt:providerSettlement.updatedAt,
          },
          transaction_summary:transactionSummaries,imported_by:user.id,updated_at:new Date().toISOString(),
        };
        if(!finalReviewReason){
          try{
            if(!ingestion.settled_at||!Number.isFinite(Date.parse(ingestion.settled_at)))throw new Error("Paystack did not return a valid settlement date.");
            const created=await callAdminRpc("reevizit_admin_record_paystack_settlement",{
              p_settlement_reference:settlementReference,p_gross_amount:ingestion.gross_amount,
              p_fees_amount:ingestion.fees_amount,p_settled_at:new Date(ingestion.settled_at).toISOString(),
              p_bank_reference:null,p_payment_allocations:allocations,
              p_notes:"Imported from Paystack settlement API id "+providerId,p_actor_user_id:user.id,p_environment:config.paystackMode,
            });
            ingestion.settlement_id=created.id??created.settlement?.id??created.settlement?.settlement?.id??null;
            if(!ingestion.settlement_id){
              const stored=await databaseGet("reevizit_paystack_settlements?select=id&environment=eq."+config.paystackMode+"&settlement_reference=eq."+encodeURIComponent(settlementReference)+"&limit=1");
              ingestion.settlement_id=stored.data[0]?.id??null;
            }
            if(!ingestion.settlement_id)throw new Error("Settlement journal was created but its record could not be resolved.");
            ingestion.status="recorded";ingestion.review_reason=null;
            for(const allocation of allocations)allocatedPaymentIds.add(allocation.payment_id);
            settlementReferences.add(settlementReference);
          }catch(error){
            ingestion.status="needs_review";
            ingestion.review_reason=error instanceof Error?error.message:"Settlement recording failed.";
          }
        }
        ingestion.environment=config.paystackMode;
        await databaseUpsert("reevizit_paystack_settlement_ingestions","environment,provider_settlement_id",ingestion);
        results.push({
          provider_settlement_id:providerId,settlement_reference:settlementReference,
          status:ingestion.status,transaction_count:ingestion.transaction_count,
          matched_count:ingestion.matched_count,unmatched_count:ingestion.unmatched_count,
          review_reason:ingestion.review_reason,
        });
      }catch(error){
        const failureReason=error instanceof Error?error.message:"Settlement ingestion failed.";
        const safeTransactions=transactions.map(tx=>({
          reference:String(tx.reference??""),amount_minor:Number.isSafeInteger(Number(tx.amount))?Number(tx.amount):null,
          fees_minor:tx.fees==null?null:(Number.isSafeInteger(Number(tx.fees))?Number(tx.fees):null),
          currency:String(tx.currency??""),status:String(tx.status??""),paid_at:tx.paid_at??tx.paidAt??null,
        }));
        await databaseUpsert("reevizit_paystack_settlement_ingestions","environment,provider_settlement_id",{
          provider_settlement_id:providerId,settlement_reference:settlementReference,environment:config.paystackMode,
          provider_status:String(providerSettlement.status??"unknown"),
          currency:String(providerSettlement.currency??"NGN"),
          settled_at:providerSettlement.settlement_date??providerSettlement.updatedAt??providerSettlement.createdAt??null,
          gross_amount:Number.isSafeInteger(Number(providerSettlement.total_processed))?Number(providerSettlement.total_processed)/100:null,
          fees_amount:Number.isSafeInteger(Number(providerSettlement.total_fees))?Number(providerSettlement.total_fees)/100:null,
          net_amount:Number.isSafeInteger(Number(providerSettlement.effective_amount))?Number(providerSettlement.effective_amount)/100:null,
          transaction_count:transactions.length,matched_count:0,unmatched_count:transactions.length,
          status:"needs_review",review_reason:failureReason,
          provider_payload:{
            id:providerId,status:providerSettlement.status,currency:providerSettlement.currency,
            total_processed:providerSettlement.total_processed,total_fees:providerSettlement.total_fees,
            effective_amount:providerSettlement.effective_amount,settlement_date:providerSettlement.settlement_date,
            createdAt:providerSettlement.createdAt,updatedAt:providerSettlement.updatedAt,
          },
          transaction_summary:safeTransactions,imported_by:user.id,updated_at:new Date().toISOString(),
        });
        results.push({provider_settlement_id:providerId,settlement_reference:settlementReference,status:"needs_review",review_reason:failureReason});
      }
    }
    await writeAudit(user.id,"paystack_settlement_sync","paystack_settlement_ingestion",null,{
      from:fromDate.toISOString(),to:toDate.toISOString(),settlements_found:settlementRows.length,
      recorded:results.filter(item=>item.status==="recorded").length,
      needs_review:results.filter(item=>item.status==="needs_review").length,
    });
    sendJson(response,200,{from:fromDate.toISOString(),to:toDate.toISOString(),settlements_found:settlementRows.length,results});return;
  }
  const settlementIngestionSkip=url.pathname.match(/^\/api\/v1\/admin\/finance\/paystack-settlement-ingestions\/([^/]+)\/skip$/);
  if(request.method==="POST"&&settlementIngestionSkip){
    if(!UUID_PATTERN.test(settlementIngestionSkip[1])){sendJson(response,404,{error:{code:"SETTLEMENT_INGESTION_NOT_FOUND",message:"Settlement ingestion not found."}});return;}
    const input=await readJson(request);
    if(typeof input.reason!=="string"||input.reason.trim().length<5||input.reason.length>1000){
      sendJson(response,422,{error:{code:"INVALID_REVIEW_REASON",message:"Provide a review reason of at least five characters."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_skip_paystack_settlement_ingestion",{
      p_ingestion_id:settlementIngestionSkip[1],p_reason:input.reason.trim(),p_actor_user_id:user.id,
    });
    await writeAudit(user.id,"paystack_settlement_ingestion_skipped","paystack_settlement_ingestion",settlementIngestionSkip[1],{reason:input.reason.trim()});
    sendJson(response,200,{ingestion:result});return;
  }
  if(request.method==="GET"&&url.pathname==="/api/v1/admin/finance/cash-flow"){
    const from=url.searchParams.get("from")??"",to=url.searchParams.get("to")??"";
    if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)){
      sendJson(response,422,{error:{code:"INVALID_CASH_FLOW_RANGE",message:"Choose valid start and end dates."}});return;
    }
    const report=await callAdminRpc("reevizit_admin_cash_flow_statement",{p_from:from,p_to:to,p_environment:config.paystackMode});
    sendJson(response,200,{report});return;
  }
  if(request.method==="GET"&&url.pathname==="/api/v1/admin/finance/bank-statements"){
    const [imports,lines,settlements,settlementIngestions]=await Promise.all([
      databaseGet("reevizit_bank_statement_imports?select=*&environment=eq."+config.paystackMode+"&order=imported_at.desc&limit=50"),
      databaseGet("reevizit_bank_statement_lines?select=*&environment=eq."+config.paystackMode+"&order=transaction_date.desc&limit=200"),
      databaseGet("reevizit_paystack_settlements?select=*&environment=eq."+config.paystackMode+"&order=settled_at.desc&limit=100"),
      databaseGet("reevizit_paystack_settlement_ingestions?select=*&environment=eq."+config.paystackMode+"&order=imported_at.desc&limit=100"),
    ]);
    sendJson(response,200,{imports:imports.data,lines:lines.data,settlements:settlements.data,settlement_ingestions:settlementIngestions.data});return;
  }
  const statementAutoMatch=url.pathname.match(/^\/api\/v1\/admin\/finance\/statement-lines\/([^/]+)\/auto-match$/);
  if(request.method==="POST"&&statementAutoMatch){
    if(!UUID_PATTERN.test(statementAutoMatch[1])){sendJson(response,404,{error:{code:"STATEMENT_LINE_NOT_FOUND",message:"Statement line not found."}});return;}
    const result=await callAdminRpc("reevizit_admin_auto_match_statement_line",{
      p_statement_line_id:statementAutoMatch[1],p_actor_user_id:user.id
    });
    sendJson(response,200,{line:result});return;
  }
  const statementIgnore=url.pathname.match(/^\/api\/v1\/admin\/finance\/statement-lines\/([^/]+)\/ignore$/);
  if(request.method==="POST"&&statementIgnore){
    if(!UUID_PATTERN.test(statementIgnore[1])){sendJson(response,404,{error:{code:"STATEMENT_LINE_NOT_FOUND",message:"Statement line not found."}});return;}
    const input=await readJson(request);
    if(typeof input.reason!=="string"||input.reason.trim().length<5||input.reason.length>1000){
      sendJson(response,422,{error:{code:"INVALID_IGNORE_REASON",message:"Provide a reason of at least five characters."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_ignore_statement_line",{
      p_statement_line_id:statementIgnore[1],p_reason:input.reason.trim(),p_actor_user_id:user.id
    });
    sendJson(response,200,{line:result});return;
  }
  const statementMatch=url.pathname.match(/^\/api\/v1\/admin\/finance\/statement-lines\/([^/]+)\/match$/);
  if(request.method==="POST"&&statementMatch){
    if(!UUID_PATTERN.test(statementMatch[1])){sendJson(response,404,{error:{code:"STATEMENT_LINE_NOT_FOUND",message:"Statement line not found."}});return;}
    const input=await readJson(request);
    for(const key of ["payment_id","settlement_id"]){if(input[key]!=null&&!UUID_PATTERN.test(input[key])){sendJson(response,422,{error:{code:"INVALID_MATCH_TARGET",message:"The selected matching record is invalid."}});return;}}
    const result=await callAdminRpc("reevizit_admin_match_statement_line",{
      p_statement_line_id:statementMatch[1],p_payment_id:input.payment_id??null,
      p_settlement_id:input.settlement_id??null,p_actor_user_id:user.id,
    });
    sendJson(response,200,{line:result});return;
  }
  if(request.method==="POST"&&url.pathname==="/api/v1/admin/finance/paystack-settlements"){
    const input=await readJson(request);
    if(!Array.isArray(input.payment_allocations)||!input.payment_allocations.length||!Number.isFinite(Number(input.gross_amount))||
      !Number.isFinite(Number(input.fees_amount))||!input.settlement_reference||!input.settled_at||
      !Number.isFinite(Date.parse(input.settled_at))){
      sendJson(response,422,{error:{code:"INVALID_SETTLEMENT",message:"Check the settlement reference, amounts, date and payment allocations."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_record_paystack_settlement",{
      p_settlement_reference:input.settlement_reference,p_gross_amount:Number(input.gross_amount),
      p_fees_amount:Number(input.fees_amount),p_settled_at:new Date(input.settled_at).toISOString(),
      p_bank_reference:input.bank_reference??null,p_payment_allocations:input.payment_allocations,
      p_notes:input.notes??null,p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,201,{settlement:result});return;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/summary") {
    const from = url.searchParams.get("from"), to = url.searchParams.get("to");
    const fromDate = from ? new Date(from) : new Date(new Date().getFullYear(), 0, 1);
    const toDate = to ? new Date(to) : new Date(Date.now() + 86400000);
    if (!Number.isFinite(fromDate.getTime()) || !Number.isFinite(toDate.getTime()) || fromDate >= toDate) {
      sendJson(response, 422, { error: { code: "INVALID_DATE_RANGE", message: "Choose a valid date range." } }); return;
    }
    const summary = await callAdminRpc("reevizit_admin_finance_summary", { p_from: fromDate.toISOString(), p_to: toDate.toISOString(), p_environment: config.paystackMode });
    sendJson(response, 200, { summary, environment: config.paystackMode }); return;
  }
  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/expenses") {
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit") ?? "50") || 50));
    const path = "reevizit_expenses?select=*&environment=eq."+config.paystackMode+"&order=incurred_at.desc,created_at.desc&limit=" + limit + "&offset=" + ((page-1)*limit);
    const result = await databaseGet(path, { prefer: "count=exact" });
    sendJson(response, 200, { expenses: result.data, pagination: { page, limit, total: parseCount(result.contentRange) } }); return;
  }
  if (request.method === "POST" && url.pathname === "/api/v1/admin/finance/expenses") {
    const input = await readJson(request);
    if (!["NGN", "USD", "USDT"].includes(input.currency) ||
      !Number.isFinite(Number(input.amount)) || Number(input.amount) <= 0) {
      sendJson(response, 422, { error: { code: "INVALID_EXPENSE", message: "Choose NGN, USD or USDT and enter a positive amount." } });
      return;
    }
    const expense = await callAdminRpc("reevizit_admin_create_expense", {
      p_description: input.description, p_category: input.category, p_currency: input.currency,
      p_amount: input.amount, p_incurred_at: input.incurred_at, p_notes: input.notes ?? null, p_actor_user_id: user.id,p_environment:config.paystackMode,
    });
    sendJson(response, 201, { expense }); return;
  }
  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/payments") {
    const result = await databaseGet("reevizit_payments?select=*&environment=eq."+config.paystackMode+"&order=received_at.desc&limit=100");
    sendJson(response, 200, { payments: result.data }); return;
  }
  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/receipts") {
    const result = await databaseGet("reevizit_receipts?select=*&environment=eq."+config.paystackMode+"&order=issued_at.desc&limit=100");
    sendJson(response, 200, { receipts: result.data }); return;
  }
  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/exceptions") {
    const [exceptionResult,paymentResult,allocationResult,commitmentAllocationResult]=await Promise.all([
      databaseGet("reevizit_payment_exceptions?select=*&environment=eq."+config.paystackMode+"&order=created_at.desc&limit=100"),
      databaseGet("reevizit_payments?select=id,amount_received,amount_applied,consultation_id&environment=eq."+config.paystackMode+"&limit=500"),
      databaseGet("reevizit_payment_allocations?select=payment_id,amount&environment=eq."+config.paystackMode+"&limit=1000"),
      databaseGet("reevizit_consultation_commitment_allocations?select=payment_id,amount&environment=eq."+config.paystackMode+"&limit=500"),
    ]);
    const paymentsById=new Map(paymentResult.data.map(payment=>[payment.id,payment]));
    const allocatedByPayment=new Map();
    for(const allocation of allocationResult.data){
      allocatedByPayment.set(allocation.payment_id,(allocatedByPayment.get(allocation.payment_id)??0)+Number(allocation.amount));
    }
    const commitmentByPayment=new Map();
    for(const allocation of commitmentAllocationResult.data){
      commitmentByPayment.set(allocation.payment_id,(commitmentByPayment.get(allocation.payment_id)??0)+Number(allocation.amount));
    }
    const exceptions=exceptionResult.data.map(exception=>{
      const payment=exception.payment_id?paymentsById.get(exception.payment_id):null;
      const allocated=payment?allocatedByPayment.get(payment.id)??0:0;
      const commitmentAllocated=payment?commitmentByPayment.get(payment.id)??0:0;
      return {...exception,consultation_id:payment?.consultation_id??null,
        commitment_allocated_amount:commitmentAllocated,
        held_amount:payment?Math.max(Number(payment.amount_received)-Number(payment.amount_applied)-allocated-commitmentAllocated,0):null};
    });
    sendJson(response,200,{exceptions});return;
  }
  const consultationCommitmentAllocationMatch=url.pathname.match(/^\/api\/v1\/admin\/finance\/exceptions\/([^/]+)\/allocate-commitment$/);
  if(request.method==="POST"&&consultationCommitmentAllocationMatch){
    if(!UUID_PATTERN.test(consultationCommitmentAllocationMatch[1])){sendJson(response,404,{error:{code:"EXCEPTION_NOT_FOUND",message:"Payment exception not found."}});return;}
    const input=await readJson(request);
    const idempotencyKey=request.headers["idempotency-key"]??input.idempotency_key;
    if(typeof input.note!=="string"||input.note.trim().length<5||input.note.length>1000||
      typeof idempotencyKey!=="string"||!/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)){
      sendJson(response,422,{error:{code:"INVALID_COMMITMENT_ALLOCATION",message:"Provide a reason and a valid idempotency key."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_allocate_consultation_commitment",{
      p_exception_id:consultationCommitmentAllocationMatch[1],p_note:input.note.trim(),
      p_actor_user_id:user.id,p_idempotency_key:createHash("sha256").update(config.paystackMode+":"+idempotencyKey).digest("hex"),
      p_environment:config.paystackMode,
    });
    sendJson(response,result.reused?200:201,result);return;
  }
  const exceptionAllocationMatch=url.pathname.match(/^\/api\/v1\/admin\/finance\/exceptions\/([^/]+)\/allocate$/);
  if(request.method==="POST"&&exceptionAllocationMatch){
    if(!UUID_PATTERN.test(exceptionAllocationMatch[1])){sendJson(response,404,{error:{code:"EXCEPTION_NOT_FOUND",message:"Payment exception not found."}});return;}
    const input=await readJson(request);
    const idempotencyKey=request.headers["idempotency-key"]??input.idempotency_key;
    if(!UUID_PATTERN.test(input.target_invoice_id??"")||!Number.isFinite(Number(input.amount))||Number(input.amount)<=0||
      typeof input.note!=="string"||input.note.trim().length<5||input.note.length>1000||
      typeof idempotencyKey!=="string"||!/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)){
      sendJson(response,422,{error:{code:"INVALID_EXCEPTION_ALLOCATION",message:"Check the target invoice, amount, reason and idempotency key."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_allocate_payment_exception",{
      p_exception_id:exceptionAllocationMatch[1],p_target_invoice_id:input.target_invoice_id,
      p_amount:Number(input.amount),p_note:input.note.trim(),p_actor_user_id:user.id,
      p_idempotency_key:createHash("sha256").update(config.paystackMode+":"+idempotencyKey).digest("hex"),
      p_environment:config.paystackMode,
    });
    sendJson(response,result.reused?200:201,result);return;
  }
  const exceptionMatch = url.pathname.match(/^\/api\/v1\/admin\/finance\/exceptions\/([^/]+)$/);
  if (request.method === "POST" && exceptionMatch) {
    if (!UUID_PATTERN.test(exceptionMatch[1])) { sendJson(response, 404, { error: { code: "EXCEPTION_NOT_FOUND", message: "Payment exception not found." } }); return; }
    const input = await readJson(request);
    const result = await callAdminRpc("reevizit_admin_resolve_payment_exception", {
      p_exception_id: exceptionMatch[1], p_status: input.status, p_note: input.note, p_actor_user_id: user.id,p_environment:config.paystackMode,
    });
    sendJson(response, 200, { exception: result }); return;
  }
  const consultationTopupMatch=url.pathname.match(/^\/api\/v1\/admin\/consultations\/([^/]+)\/payment-topup-attempts$/);
  if(request.method==="POST"&&consultationTopupMatch){
    if(!UUID_PATTERN.test(consultationTopupMatch[1])){sendJson(response,404,{error:{code:"CONSULTATION_NOT_FOUND",message:"Consultation not found."}});return;}
    if(!config.paystackSecretKey){sendJson(response,503,{error:{code:"PAYSTACK_NOT_CONFIGURED",message:"Paystack server credentials are not configured."}});return;}
    const input=await readJson(request);
    const idempotencyKey=request.headers["idempotency-key"]??input.idempotency_key;
    if(typeof idempotencyKey!=="string"||!/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)){
      sendJson(response,422,{error:{code:"INVALID_TOPUP_ATTEMPT",message:"Provide a valid idempotency key."}});return;
    }
    const scopedIdempotencyKey=createHash("sha256").update(JSON.stringify({environment:config.paystackMode,consultationId:consultationTopupMatch[1],idempotencyKey})).digest("hex");
    const created=await callAdminRpc("reevizit_admin_create_paystack_consultation_topup",{
      p_consultation_id:consultationTopupMatch[1],p_idempotency_key:scopedIdempotencyKey,p_actor_user_id:user.id,
      p_environment:config.paystackMode,
    });
    if(created.conflict){
      const reviewRequired=created.reason==="review_required";
      sendJson(response,409,{error:{code:reviewRequired?"TOPUP_REVIEW_REQUIRED":"TOPUP_ATTEMPT_CONFLICT",
        message:reviewRequired?"A previous consultation top-up is under manual review. Resolve it before another payment.":"An active consultation top-up already exists. Complete or resolve it before creating another."}});return;
    }
    if(created.reused&&created.attempt.checkout_url){
      sendJson(response,200,{attempt:created.attempt,checkout_url:created.attempt.checkout_url,reused:true});return;
    }
    if(created.reused&&created.attempt.status!=="created"){
      sendJson(response,409,{error:{code:"TOPUP_ATTEMPT_NOT_REUSABLE",message:"This top-up attempt has already been processed. Create a new attempt."}});return;
    }
    const initializationClaim=await callAdminRpc("reevizit_admin_claim_paystack_attempt_initialization",{p_attempt_id:created.attempt.id});
    if(!initializationClaim.claimed){
      if(initializationClaim.state==="completed"&&initializationClaim.checkout_url){
        sendJson(response,200,{attempt:created.attempt,checkout_url:initializationClaim.checkout_url,reused:true});return;
      }
      sendJson(response,409,{error:{code:"TOPUP_INITIALIZATION_IN_PROGRESS",message:"This top-up is already being initialized or requires review."}});return;
    }
    try{
      const initialized=await fetch("https://api.paystack.co/transaction/initialize",{
        method:"POST",
        headers:{authorization:"Bearer "+config.paystackSecretKey,"content-type":"application/json"},
        body:JSON.stringify({
          email:created.email,amount:String(Math.round(Number(created.attempt.amount)*100)),currency:"NGN",
          reference:created.attempt.provider_reference,
          ...(config.paystackCallbackUrl ? {callback_url:config.paystackCallbackUrl} : {}),
          metadata:{consultation_id:consultationTopupMatch[1],attempt_id:created.attempt.id,environment:config.paystackMode,topup:true},
        }),cache:"no-store",
      });
      const providerPayload=await initialized.json().catch(()=>({}));
      if(!initialized.ok||providerPayload.status!==true||typeof providerPayload.data?.authorization_url!=="string"){
        await callAdminRpc("reevizit_admin_fail_paystack_attempt",{p_attempt_id:created.attempt.id,p_reason:"Provider initialization failed"});
        sendJson(response,502,{error:{code:"PAYSTACK_TOPUP_INITIALIZATION_FAILED",message:"Paystack could not initialize this top-up. Try a new attempt."}});return;
      }
      const attempt=await callAdminRpc("reevizit_admin_finalize_paystack_attempt",{
        p_attempt_id:created.attempt.id,p_checkout_url:providerPayload.data.authorization_url,
      });
      sendJson(response,201,{attempt,checkout_url:providerPayload.data.authorization_url,reused:false});return;
    }catch(error){
      await callAdminRpc("reevizit_admin_fail_paystack_attempt",{p_attempt_id:created.attempt.id,p_reason:"Provider initialization failed"}).catch(()=>{});
      throw error;
    }
  }

  const invoiceScheduleMatch = url.pathname.match(/^\/api\/v1\/admin\/invoices\/([^/]+)\/payment-schedule$/);
  if (request.method === "POST" && invoiceScheduleMatch) {
    if (!UUID_PATTERN.test(invoiceScheduleMatch[1])) {
      sendJson(response,404,{error:{code:"INVOICE_NOT_FOUND",message:"Invoice not found."}});
      return;
    }
    const input=await readJson(request);
    const commencement=Number(input.commencement_amount);
    const completion=Number(input.completion_amount);
    if (!Number.isFinite(commencement) || !Number.isFinite(completion) || commencement<=0 || completion<=0) {
      sendJson(response,422,{error:{code:"INVALID_PAYMENT_SCHEDULE",message:"Enter positive commencement and completion amounts."}});
      return;
    }
    const result=await callAdminRpc("reevizit_admin_set_project_payment_schedule",{
      p_invoice_id:invoiceScheduleMatch[1],
      p_commencement_amount:commencement,
      p_completion_amount:completion,
      p_actor_user_id:user.id,
      p_environment:config.paystackMode,
    });
    await writeAudit(user.id,"invoice.payment_schedule_configured","invoice",invoiceScheduleMatch[1],{
      commencement_amount:commencement,completion_amount:completion,currency:"NGN",environment:config.paystackMode,
    });
    sendJson(response,201,{schedule:result});
    return;
  }

  const paymentAttemptMatch = url.pathname.match(/^\/api\/v1\/admin\/invoices\/([^/]+)\/payment-attempts$/);
  if (request.method === "POST" && paymentAttemptMatch) {
    if (!UUID_PATTERN.test(paymentAttemptMatch[1])) { sendJson(response, 404, { error: { code: "INVOICE_NOT_FOUND", message: "Invoice not found." } }); return; }
    if (!config.paystackSecretKey) { sendJson(response, 503, { error: { code: "PAYSTACK_NOT_CONFIGURED", message: "Paystack server credentials are not configured." } }); return; }
    const input = await readJson(request);
    const amount = Number(input.amount);
    const idempotencyKey = request.headers["idempotency-key"] ?? input.idempotency_key;
    if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount*100) <= 0 ||
      typeof idempotencyKey !== "string" || !/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)) {
      sendJson(response, 422, { error: { code: "INVALID_PAYMENT_ATTEMPT", message: "Provide a valid payment amount and idempotency key." } }); return;
    }
    const scopedIdempotencyKey=createHash("sha256").update(JSON.stringify({
      environment:config.paystackMode,invoiceId:paymentAttemptMatch[1],amount,idempotencyKey,
    })).digest("hex");
    const created = await callAdminRpc("reevizit_admin_create_paystack_attempt", {
      p_invoice_id: paymentAttemptMatch[1], p_amount: amount, p_idempotency_key: scopedIdempotencyKey,
      p_actor_user_id: user.id, p_environment: config.paystackMode,
    });
    if (created.conflict) {
      const reviewRequired=created.reason==="review_required";
      sendJson(response,409,{error:{
        code:reviewRequired?"PAYMENT_REVIEW_REQUIRED":"ACTIVE_PAYMENT_ATTEMPT_CONFLICT",
        message:reviewRequired?"A previous payment attempt is under manual review. Resolve it before creating another payment.":"An active payment attempt already exists for this invoice with a different amount. Complete or resolve it before creating another."
      }});return;
    }
    if (created.reused && created.attempt.checkout_url) {
      sendJson(response, 200, { attempt: created.attempt, checkout_url: created.attempt.checkout_url, reused: true }); return;
    }
    if (created.reused && created.attempt.status !== "created") {
      sendJson(response, 409, { error: { code: "PAYMENT_ATTEMPT_NOT_REUSABLE", message: "This payment attempt has already been processed. Create a new attempt." } }); return;
    }
    const initializationClaim=await callAdminRpc("reevizit_admin_claim_paystack_attempt_initialization",{p_attempt_id:created.attempt.id});
    if(!initializationClaim.claimed){
      if(initializationClaim.state==="completed"&&initializationClaim.checkout_url){
        sendJson(response,200,{attempt:created.attempt,checkout_url:initializationClaim.checkout_url,reused:true});return;
      }
      sendJson(response,409,{error:{code:"PAYMENT_INITIALIZATION_IN_PROGRESS",message:"This payment attempt is already being initialized or requires review. Please check its status before trying again."}});return;
    }
    try {
      const initialized = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: { authorization: "Bearer " + config.paystackSecretKey, "content-type": "application/json" },
        body: JSON.stringify({
          email: created.email, amount: String(Math.round(amount*100)), currency: "NGN",
          reference: created.attempt.provider_reference,
          ...(config.paystackCallbackUrl ? { callback_url: config.paystackCallbackUrl } : {}),
          metadata: { invoice_id: paymentAttemptMatch[1], attempt_id: created.attempt.id, environment: config.paystackMode },
        }), cache: "no-store",
      });
      const providerPayload = await initialized.json().catch(() => ({}));
      if (!initialized.ok || providerPayload.status !== true || typeof providerPayload.data?.authorization_url !== "string") {
        await callAdminRpc("reevizit_admin_fail_paystack_attempt", { p_attempt_id: created.attempt.id, p_reason: "Provider initialization failed" });
        sendJson(response, 502, { error: { code: "PAYSTACK_INITIALIZATION_FAILED", message: "Paystack could not initialize this payment. Try a new attempt." } }); return;
      }
      const attempt = await callAdminRpc("reevizit_admin_finalize_paystack_attempt", {
        p_attempt_id: created.attempt.id, p_checkout_url: providerPayload.data.authorization_url,
      });
      sendJson(response, 201, { attempt, checkout_url: providerPayload.data.authorization_url, reused: false });
    } catch (error) {
      await callAdminRpc("reevizit_admin_fail_paystack_attempt", { p_attempt_id: created.attempt.id, p_reason: "Provider initialization failed" }).catch(() => {});
      throw error;
    }
    return;
  }


    return false;
  };
}
