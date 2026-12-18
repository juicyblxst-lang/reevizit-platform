"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import styles from "../../admin.module.css";

type Professional={id:string;professional_reference:string;full_name:string;email:string;phone:string|null;service_categories:string[];status:string};
type ProjectOption={id:string;project_number:string;title:string;status:string;client_name?:string|null};
type Assignment={id:string;project_id:string;professional_id:string;agreed_fee:number;currency:string;status:string;availability_confirmed_at:string|null;accepted_at:string|null;completed_at?:string|null;completion_note?:string|null;professional?:Professional|null};
type Payable={id:string;assignment_id:string;project_id:string;milestone:string;amount:number;currency:string;status:string;due_at:string|null;journal_entry_id:string|null};
type Payout={id:string;payout_reference:string;payable_id:string;amount:number;currency:string;funding_source:string;settlement_id:string|null;status:string;bank_reference:string|null;initiated_at:string;confirmed_at:string|null};
type Instalment={id:string;invoice_id:string;project_id:string;instalment_type:string;amount:number;currency:string;status:string;payment_id:string|null;paid_at:string|null};
type ProjectFinance={assignments:Assignment[];payables:Payable[];payouts:Payout[];instalments:Instalment[]};

async function api(path:string,init:RequestInit={}){
 const response=await fetch("/api/v1/admin"+path,{...init,credentials:"include",cache:"no-store",headers:{"content-type":"application/json",...init.headers}});
 const body=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(body?.error?.message??"The request could not be completed.");
 return body;
}
const money=(amount:number,currency="NGN")=>new Intl.NumberFormat("en-NG",{style:"currency",currency,maximumFractionDigits:2}).format(Number(amount)||0);
const statusLabel=(value:string)=>value.replaceAll("_"," ");
const dateLabel=(value:string|null|undefined)=>value?new Intl.DateTimeFormat("en-NG",{dateStyle:"medium"}).format(new Date(value)):"—";

export default function ProfessionalFinancePage(){
 const [professionals,setProfessionals]=useState<Professional[]>([]);
 const [projects,setProjects]=useState<ProjectOption[]>([]);
 const [projectId,setProjectId]=useState("");
 const [projectFinance,setProjectFinance]=useState<ProjectFinance|null>(null);
 const [payoutQueue,setPayoutQueue]=useState<Payout[]>([]);
 const [paymentEnvironment,setPaymentEnvironment]=useState<"test"|"live"|null>(null);
 const [checkoutUrl,setCheckoutUrl]=useState("");
 const [name,setName]=useState("");
 const [email,setEmail]=useState("");
 const [phone,setPhone]=useState("");
 const [categories,setCategories]=useState("");
 const [professionalId,setProfessionalId]=useState("");
 const [fee,setFee]=useState("");
 const [scope,setScope]=useState("");
 const [fundingSource,setFundingSource]=useState("client_settled_funds");
 const [settlementId,setSettlementId]=useState("");
 const [workingCapitalReason,setWorkingCapitalReason]=useState("");
 const [bankReferences,setBankReferences]=useState<Record<string,string>>({});
 const [statementLines,setStatementLines]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");

 const loadProfessionals=useCallback(async()=>{
  const result=await api("/professionals");
  setProfessionals(result.professionals??[]);
  if(!professionalId&&result.professionals?.length)setProfessionalId(result.professionals[0].id);
 },[professionalId]);

 const loadProjectFinance=useCallback(async()=>{
  if(!projectId.trim()){setProjectFinance(null);return;}
  const result=await api("/projects/"+encodeURIComponent(projectId.trim())+"/professional-finance");
  setProjectFinance(result);
 },[projectId]);

 const loadPayoutQueue=useCallback(async()=>{
  const result=await api("/finance/professional-payouts");
  setPayoutQueue(result.payouts??[]);
 },[]);

 const refreshProjectAndQueue=useCallback(async()=>{
  await Promise.all([loadProjectFinance(),loadPayoutQueue()]);
 },[loadProjectFinance,loadPayoutQueue]);

 useEffect(()=>{
  let active=true;
  void Promise.all([api("/professionals"),api("/projects?limit=50"),api("/finance/professional-payouts"),api("/finance/summary")])
   .then(([professionalData,projectData,payoutData,financeData])=>{
    if(!active)return;
    const list=professionalData.professionals??[];
    setProfessionals(list);
    setProfessionalId(list[0]?.id??"");
    setProjects(projectData.projects??[]);
    setPayoutQueue(payoutData.payouts??[]);
    setPaymentEnvironment(financeData.environment==="live"?"live":"test");
   })
   .catch(cause=>{if(active)setError(cause instanceof Error?cause.message:"Unable to load the professional-finance workspace.");})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[]);

 async function run(action:()=>Promise<void>,success:string){
  setBusy(true);setError("");setNotice("");
  try{await action();setNotice(success);}
  catch(cause){setError(cause instanceof Error?cause.message:"The operation failed.");}
  finally{setBusy(false);}
 }

 async function createProfessional(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  await run(async()=>{
   await api("/professionals",{method:"POST",body:JSON.stringify({full_name:name,email,phone:phone||null,service_categories:categories.split(",").map(x=>x.trim()).filter(Boolean)})});
   setName("");setEmail("");setPhone("");setCategories("");await loadProfessionals();
  },"Professional profile created.");
 }

 async function loadProject(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  await run(async()=>{await loadProjectFinance();},"Project professional-finance records loaded.");
 }

 async function assignProfessional(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!projectId.trim())return;
  await run(async()=>{
   let scopeSnapshot:Record<string,unknown>={};
   if(scope.trim()){try{scopeSnapshot=JSON.parse(scope);}catch{throw new Error("Scope snapshot must be valid JSON.");}}
   await api("/projects/"+encodeURIComponent(projectId.trim())+"/professional-assignments",{method:"POST",body:JSON.stringify({professional_id:professionalId,agreed_fee:fee,scope_snapshot:scopeSnapshot})});
   setFee("");setScope("");await loadProjectFinance();
  },"Professional assignment offer recorded.");
 }

 async function acceptAssignment(id:string){
  if(!window.confirm("Have you received the professional's explicit acceptance of this scope and fee, and confirmed their availability? Continue only if both are confirmed."))return;
  await run(async()=>{
   await api("/professional-assignments/"+id+"/accept",{method:"POST",body:JSON.stringify({availability_confirmed_at:new Date().toISOString()})});
   await loadProjectFinance();
  },"Professional acceptance and availability recorded; payable instalments created.");
 }

 async function completeAssignment(id:string){
  const note=window.prompt("Record the professional's completed work milestone and evidence (not client acceptance):");
  if(!note||note.trim().length<5)return;
  await run(async()=>{
   await api("/professional-assignments/"+id+"/complete",{method:"POST",body:JSON.stringify({completion_note:note.trim()})});
   await loadProjectFinance();
  },"Professional work completion recorded with an audit trail.");
 }

 async function markDue(payable:Payable){
  if(!window.confirm("Recognize this "+payable.milestone.replaceAll("_"," ")+" payable only if its contractual milestone has actually been met. Continue?"))return;
  await run(async()=>{await api("/professional-payables/"+payable.id+"/mark-due",{method:"POST",body:JSON.stringify({})});await loadProjectFinance();},"Professional payable recognized in the ledger.");
 }

 async function createInstalmentPaymentRequest(instalment:Instalment){
  await run(async()=>{
   const result=await api("/project-instalments/"+instalment.id+"/payment-attempts",{
    method:"POST",headers:{"idempotency-key":crypto.randomUUID()},body:JSON.stringify({}),
   });
   setCheckoutUrl(result.checkout_url??"");
   await loadProjectFinance();
  },"Paystack payment request created for the exact instalment amount.");
 }

 async function initiatePayout(payable:Payable){
  if(fundingSource==="client_settled_funds"&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(settlementId.trim())){
   setError("Enter the ID of a verified, settled NGN Paystack settlement. Bank reconciliation is tracked separately.");return;
  }
  if(fundingSource==="working_capital"&&workingCapitalReason.trim().length<5){
   setError("Record the working-capital approval reason (at least five characters).");return;
  }
  const fundingLabel=fundingSource==="working_capital"?"approved company working capital":"the selected settled customer funds";
  if(!window.confirm("Initiate a manual bank-transfer payout of "+money(payable.amount,payable.currency)+" from "+fundingLabel+"? This records an initiated transfer; it does not confirm that money has left the bank."))return;
  await run(async()=>{
   const key=crypto.randomUUID();
   await api("/professional-payables/"+payable.id+"/payouts",{method:"POST",headers:{"idempotency-key":key},body:JSON.stringify({funding_source:fundingSource,settlement_id:fundingSource==="client_settled_funds"?settlementId:null,working_capital_reason:fundingSource==="working_capital"?workingCapitalReason:null})});
   await refreshProjectAndQueue();
  },"Payout initiated. Complete the bank transfer separately, then record its reference after verifying the debit.");
 }

 async function confirmPayout(payout:Payout){
  const bankReference=bankReferences[payout.id]?.trim();
  if(!bankReference||bankReference.length<3){setError("Enter a valid bank transfer reference before confirming this payout.");return;}
  if(!window.confirm("Have you independently verified that the bank transfer was completed and the funds left the correct account? Only then confirm this payout."))return;
  await run(async()=>{
   await api("/professional-payouts/"+payout.id+"/confirm",{method:"POST",body:JSON.stringify({bank_reference:bankReference,evidence_note:"Bank transfer manually verified by administrator."})});
   await refreshProjectAndQueue();
  },"Payout confirmation recorded and professional payable settled.");
 }

 async function reconcilePayout(payout:Payout){
  const lineId=statementLines[payout.id]?.trim();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(lineId??"")){
   setError("Enter the UUID of the imported bank statement line.");return;
  }
  await run(async()=>{
   await api("/professional-payouts/"+payout.id+"/statement-match",{method:"POST",body:JSON.stringify({statement_line_id:lineId,note:"Matched to imported bank statement."})});
   await refreshProjectAndQueue();
  },"Professional payout matched to the bank statement.");
 }

 const metrics=useMemo(()=>{
  const payables=projectFinance?.payables??[];
  const instalments=projectFinance?.instalments??[];
  return {
   assignments:projectFinance?.assignments.length??0,
   due:payables.filter(x=>x.status==="due").reduce((sum,x)=>sum+Number(x.amount),0),
   pendingInstalments:instalments.filter(x=>x.status==="pending").length,
   initiated:payoutQueue.filter(x=>x.status==="initiated").length,
  };
 },[projectFinance,payoutQueue]);

 return <main className={styles.dashboard}>
  <aside className={styles.sidebar}>
   <a className={styles.brand} href="/admin"><img src="/brand/reevizit-wordmark.svg" alt="Reevizit"/><span>ADMIN</span></a>
   <p className={styles.sideLabel}>WORKSPACE</p>
   <div className={styles.sideLinks}>
    <a href="/admin">Inquiries</a><a href="/admin/catalogue">Catalogue</a><a href="/admin/operations">Quotes / Projects / Invoices</a>
    <a href="/admin/finance">Finance</a><a href="/admin/finance/professionals" aria-current="page">Professional finance</a><a href="/admin/tasks">Operations tasks</a><a href="/admin/activity">Activity</a>
   </div>
   <a className={styles.sideBack} href="/">← Public site</a>
  </aside>
  <section className={styles.main}>
   <header className={styles.topbar}><a className={styles.adminWordmark} href="/admin"><img src="/brand/reevizit-wordmark-dark.svg" alt="Reevizit"/><span>ADMIN</span></a><span>ADMINISTRATION / PROFESSIONAL FINANCE</span></header>
   <div className={styles.pageIntro}><div><p className={styles.eyebrow}>REEVIZIT FINANCE / PART 2</p><h1>Professional <em>finance.</em></h1><p>Assignments, client instalments, professional obligations and bank-confirmed payouts.</p></div></div>
   {paymentEnvironment&&<p role="status" className={styles.environmentNotice}>{paymentEnvironment==="test"?"SANDBOX ENVIRONMENT — test records only; do not treat these as live payouts or collections.":"LIVE ENVIRONMENT — changes here affect production financial records. Verify every action before proceeding."}</p>}
   {error&&<p className={styles.errorNotice} role="alert">{error}</p>}
   {notice&&<p className={styles.successNotice} role="status">{notice}</p>}
   {checkoutUrl&&<p className={styles.financeCheckout} role="status">Payment request created. <a href={checkoutUrl} target="_blank" rel="noreferrer">Open Paystack checkout ↗</a></p>}
   <div className={styles.professionalFinanceMetrics}>
    <article><span>PROFESSIONALS</span><strong>{professionals.length}</strong><small>Registered profiles</small></article>
    <article><span>PROJECT ASSIGNMENTS</span><strong>{metrics.assignments}</strong><small>In selected project</small></article>
    <article><span>DUE PAYABLES</span><strong>{money(metrics.due)}</strong><small>Selected project · NGN</small></article>
    <article><span>TRANSFERS TO CONFIRM</span><strong>{metrics.initiated}</strong><small>Across current environment</small></article>
   </div>
   {loading?<p className={styles.emptyState}>Loading professional-finance workspace…</p>:<>
   <section className={styles.financeCard}>
    <div className={styles.professionalFinanceSectionHeading}><div><p className={styles.eyebrow}>NETWORK</p><h2>Professional directory</h2><p>Register approved independent professionals. Profiles are separate from client payment records.</p></div><span>{professionals.length} profiles</span></div>
    <form onSubmit={createProfessional} className={styles.professionalFinanceForm}>
     <label>Full name<input required minLength={2} maxLength={160} value={name} onChange={e=>setName(e.target.value)} placeholder="Professional's legal or business name"/></label>
     <label>Email<input required type="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"/></label>
     <label>Phone<input maxLength={40} value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+234…"/></label>
     <label>Service categories<input value={categories} onChange={e=>setCategories(e.target.value)} placeholder="Brand design, Web development"/></label>
     <button type="submit" disabled={busy}>Add professional <span>＋</span></button>
    </form>
    {professionals.length>0?<div className={styles.financeTableWrap}><table className={styles.financeTable}><thead><tr><th>Reference</th><th>Professional</th><th>Service categories</th><th>Status</th></tr></thead><tbody>{professionals.map(p=><tr key={p.id}><td>{p.professional_reference}</td><td><strong>{p.full_name}</strong><small>{p.email}</small></td><td>{p.service_categories?.join(", ")||"—"}</td><td><span className={styles.financeStatus} data-status={p.status}>{statusLabel(p.status)}</span></td></tr>)}</tbody></table></div>:<p className={styles.emptyState}>No professional profiles have been registered yet.</p>}
   </section>

   <section className={styles.financeCard}>
    <div className={styles.professionalFinanceSectionHeading}><div><p className={styles.eyebrow}>PROJECT WORKFLOW</p><h2>Project assignments and obligations</h2><p>Select a project from the existing register. The canonical project ID is used behind the scenes.</p></div><span>{projects.length} recent projects</span></div>
    <form onSubmit={loadProject} className={styles.professionalFinanceProjectPicker}>
     <label>Project<select required value={projectId} onChange={e=>{setProjectId(e.target.value);setProjectFinance(null);}}><option value="">Choose a project…</option>{projects.map(p=><option key={p.id} value={p.id}>{p.project_number} · {p.title} · {statusLabel(p.status)}</option>)}</select></label>
     <button type="submit" disabled={busy||!projectId}>Load project finance</button>
    </form>
    {projects.length===0&&<p className={styles.emptyState}>No projects are available in this environment yet. Create a project from an accepted quote first.</p>}
    {projectFinance&&<>
     <div className={styles.professionalFinanceProjectSummary}>
      <div><span>SELECTED PROJECT</span><strong>{projects.find(p=>p.id===projectId)?.project_number??"Project"}</strong><small>{projects.find(p=>p.id===projectId)?.title??projectId}</small></div>
      <div><span>CLIENT INSTALMENTS</span><strong>{metrics.pendingInstalments} pending</strong><small>Approved 10% / 40% / 50% schedule</small></div>
      <div><span>PROFESSIONAL OBLIGATIONS</span><strong>{projectFinance.payables.length}</strong><small>Separate payable records</small></div>
     </div>
     <div className={styles.professionalFinanceSubsection}>
      <h3>Offer a professional assignment</h3>
      <p>Confirm the agreed fee and scope snapshot before sending the offer. The professional must explicitly accept the agreed scope and fee and confirm availability before commencement.</p>
      <form onSubmit={assignProfessional} className={styles.professionalFinanceForm}>
       <label>Professional<select required value={professionalId} onChange={e=>setProfessionalId(e.target.value)}><option value="">Choose professional</option>{professionals.filter(p=>p.status==="active").map(p=><option key={p.id} value={p.id}>{p.professional_reference} — {p.full_name}</option>)}</select></label>
       <label>Agreed professional fee (NGN)<input required inputMode="decimal" value={fee} onChange={e=>setFee(e.target.value)} placeholder="e.g. 350000"/></label>
       <label className={styles.professionalFinanceWide}>Scope snapshot (JSON)<textarea rows={3} value={scope} onChange={e=>setScope(e.target.value)} placeholder='{"deliverables":["Brand identity","Source files"]}'/></label>
       <button type="submit" disabled={busy||!professionalId}>Offer assignment <span>→</span></button>
      </form>
     </div>
     <div className={styles.professionalFinanceSubsection}>
      <h3>Customer payment instalments</h3>
      <p>Each request uses the fixed instalment amount. The existing Paystack verification and settlement pipeline remains authoritative.</p>
      {projectFinance.instalments?.length?<div className={styles.financeTableWrap}><table className={styles.financeTable}><thead><tr><th>Instalment</th><th>Amount</th><th>Status</th><th>Paid</th><th>Action</th></tr></thead><tbody>{projectFinance.instalments.map(i=><tr key={i.id}><td>{statusLabel(i.instalment_type)}</td><td>{money(i.amount,i.currency)}</td><td><span className={styles.financeStatus} data-status={i.status}>{statusLabel(i.status)}</span></td><td>{dateLabel(i.paid_at)}</td><td>{i.status==="pending"?<button type="button" className={styles.financeActionButton} disabled={busy} onClick={()=>void createInstalmentPaymentRequest(i)}>Create exact request</button>:"—"}</td></tr>)}</tbody></table></div>:<p className={styles.emptyState}>Instalments are generated from the approved customer payment schedule; they do not depend on professional assignment.</p>}
     </div>
     <div className={styles.professionalFinanceSubsection}>
      <h3>Professional assignments</h3>
      {projectFinance.assignments.length===0?<p className={styles.emptyState}>No professional has been offered this project yet.</p>:<div className={styles.financeTableWrap}><table className={styles.financeTable}><thead><tr><th>Professional</th><th>Agreed fee</th><th>Status</th><th>Availability</th><th>Action</th></tr></thead><tbody>{projectFinance.assignments.map(a=><tr key={a.id}><td><strong>{a.professional?.full_name??a.professional_id}</strong><small>{a.professional?.professional_reference??""}</small></td><td>{money(a.agreed_fee,a.currency)}</td><td><span className={styles.financeStatus} data-status={a.status}>{statusLabel(a.status)}</span></td><td>{dateLabel(a.availability_confirmed_at)}</td><td>{a.status==="offered"?<button type="button" className={styles.financeActionButton} disabled={busy} onClick={()=>void acceptAssignment(a.id)}>Record acceptance</button>:a.status==="accepted"?<button type="button" className={styles.financeActionButton} disabled={busy} onClick={()=>void completeAssignment(a.id)}>Record work completion</button>:a.status==="completed"?"Completion recorded":"—"}</td></tr>)}</tbody></table></div>}
     </div>
     <div className={styles.professionalFinanceSubsection}>
      <h3>Professional payables</h3>
      <p>Recognition follows the professional's agreed milestone and approved funding rules; client acceptance is not a substitute for professional work completion.</p>
      {projectFinance.payables.length===0?<p className={styles.emptyState}>Payables are created when a professional accepts the assignment. The commencement and completion obligations are tracked separately.</p>:<div className={styles.financeTableWrap}><table className={styles.financeTable}><thead><tr><th>Milestone</th><th>Amount</th><th>Status</th><th>Ledger</th><th>Action</th></tr></thead><tbody>{projectFinance.payables.map(p=><tr key={p.id}><td>{statusLabel(p.milestone)}</td><td>{money(p.amount,p.currency)}</td><td><span className={styles.financeStatus} data-status={p.status}>{statusLabel(p.status)}</span></td><td>{p.journal_entry_id?"Recognized":"Not yet recognized"}</td><td>{p.status==="pending"?<button type="button" className={styles.financeActionButton} disabled={busy} onClick={()=>void markDue(p)}>Recognize payable</button>:p.status==="due"?<button type="button" className={styles.financeActionButton} disabled={busy} onClick={()=>void initiatePayout(p)}>Initiate payout</button>:"—"}</td></tr>)}</tbody></table></div>}
     </div>
     <div className={styles.professionalFinanceSubsection}>
      <h3>Payout funding controls</h3>
      <p>Client-funded payouts require verified settled customer funds (bank reconciliation is separate). Working-capital payouts require an explicit approval reason.</p>
      <div className={styles.professionalFinanceForm}>
       <label>Funding source<select value={fundingSource} onChange={e=>setFundingSource(e.target.value)}><option value="client_settled_funds">Settled customer funds</option><option value="working_capital">Approved working capital</option></select></label>
       {fundingSource==="client_settled_funds"?<label>Paystack settlement ID<input value={settlementId} onChange={e=>setSettlementId(e.target.value)} placeholder="Settlement UUID"/></label>:<label>Working-capital approval reason<input value={workingCapitalReason} onChange={e=>setWorkingCapitalReason(e.target.value)} placeholder="Approval reference / reason"/></label>}
      </div>
     </div>
     <div className={styles.professionalFinanceSubsection}>
      <h3>Project payout history</h3>
      {projectFinance.payouts.length===0?<p className={styles.emptyState}>No payouts initiated for this project.</p>:<div className={styles.financeTableWrap}><table className={styles.financeTable}><thead><tr><th>Reference</th><th>Amount</th><th>Funding</th><th>Status</th><th>Transfer / reconciliation</th></tr></thead><tbody>{projectFinance.payouts.map(p=><tr key={p.id}><td><strong>{p.payout_reference}</strong><small>{dateLabel(p.initiated_at)}</small></td><td>{money(p.amount,p.currency)}</td><td>{statusLabel(p.funding_source)}</td><td><span className={styles.financeStatus} data-status={p.status}>{statusLabel(p.status)}</span></td><td>{p.status==="initiated"?<div className={styles.professionalFinanceInlineAction}><input aria-label="Bank transfer reference" value={bankReferences[p.id]??""} onChange={e=>setBankReferences(v=>({...v,[p.id]:e.target.value}))} placeholder="Bank transfer reference"/><button type="button" className={styles.financeActionButton} disabled={busy} onClick={()=>void confirmPayout(p)}>Confirm verified transfer</button></div>:p.status==="confirmed"?<div className={styles.professionalFinanceInlineAction}><span>{p.bank_reference??"Confirmed"}</span><input aria-label="Bank statement line ID" value={statementLines[p.id]??""} onChange={e=>setStatementLines(v=>({...v,[p.id]:e.target.value}))} placeholder="Statement line UUID"/><button type="button" className={styles.financeActionButton} disabled={busy} onClick={()=>void reconcilePayout(p)}>Match statement</button></div>:p.bank_reference??"—"}</td></tr>)}</tbody></table></div>}
     </div>
    </>}
   </section>

   <section className={styles.financeCard}>
    <div className={styles.professionalFinanceSectionHeading}><div><p className={styles.eyebrow}>TRANSFER CONTROL</p><h2>Recent professional payouts</h2><p>Environment-wide queue for transfers that still need confirmation or statement matching.</p></div><span>{payoutQueue.length} recent records</span></div>
    {payoutQueue.length===0?<p className={styles.emptyState}>No professional payouts have been initiated in this environment.</p>:<div className={styles.financeTableWrap}><table className={styles.financeTable}><thead><tr><th>Reference</th><th>Amount</th><th>Funding source</th><th>Status</th><th>Bank reference</th><th>Initiated</th></tr></thead><tbody>{payoutQueue.slice(0,30).map(p=><tr key={p.id}><td>{p.payout_reference}</td><td>{money(p.amount,p.currency)}</td><td>{statusLabel(p.funding_source)}</td><td><span className={styles.financeStatus} data-status={p.status}>{statusLabel(p.status)}</span></td><td>{p.bank_reference??"Awaiting confirmation"}</td><td>{dateLabel(p.initiated_at)}</td></tr>)}</tbody></table></div>}
   </section>
   </>}
  </section>
 </main>;
}
