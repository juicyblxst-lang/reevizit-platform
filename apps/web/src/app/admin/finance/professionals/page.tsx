"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import styles from "../../admin.module.css";

type Professional={id:string;professional_reference:string;full_name:string;email:string;phone:string|null;service_categories:string[];status:string};
type Assignment={id:string;project_id:string;professional_id:string;agreed_fee:number;currency:string;status:string;availability_confirmed_at:string|null;accepted_at:string|null;professional?:Professional|null};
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

export default function ProfessionalFinancePage(){
 const [professionals,setProfessionals]=useState<Professional[]>([]);
 const [projectId,setProjectId]=useState("");
 const [projectFinance,setProjectFinance]=useState<ProjectFinance|null>(null);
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

 useEffect(()=>{
  let active=true;
  void api("/professionals").then(result=>{if(active){setProfessionals(result.professionals??[]);if(result.professionals?.length)setProfessionalId(result.professionals[0].id);}})
   .catch(cause=>{if(active)setError(cause instanceof Error?cause.message:"Unable to load professionals.");})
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
  await run(async()=>{await api("/professional-assignments/"+id+"/accept",{method:"POST",body:JSON.stringify({availability_confirmed_at:new Date().toISOString()})});await loadProjectFinance();},"Professional acceptance and availability recorded; payable instalments created.");
 }

 async function markDue(id:string){
  await run(async()=>{await api("/professional-payables/"+id+"/mark-due",{method:"POST",body:JSON.stringify({})});await loadProjectFinance();},"Professional payable recognized in the ledger.");
 }

 async function createInstalmentPaymentRequest(instalment:Instalment){
  await run(async()=>{
   const result=await api("/project-instalments/"+instalment.id+"/payment-attempts",{
    method:"POST",headers:{"idempotency-key":crypto.randomUUID()},body:JSON.stringify({}),
   });
   setCheckoutUrl(result.checkout_url??"");
  },"Paystack payment request created for the exact instalment amount.");
 }

 async function initiatePayout(payable:Payable){
  await run(async()=>{
   const key=crypto.randomUUID();
   await api("/professional-payables/"+payable.id+"/payouts",{method:"POST",headers:{"idempotency-key":key},body:JSON.stringify({funding_source:fundingSource,settlement_id:fundingSource==="client_settled_funds"?settlementId:null,working_capital_reason:fundingSource==="working_capital"?workingCapitalReason:null})});
   await loadProjectFinance();
  },"Professional payout initiated. Confirm it only after the bank transfer is verified.");
 }

 async function confirmPayout(payout:Payout){
  await run(async()=>{
   const bankReference=bankReferences[payout.id]?.trim();
   if(!bankReference)throw new Error("Enter the bank transfer reference before confirming this payout.");
   await api("/professional-payouts/"+payout.id+"/confirm",{method:"POST",body:JSON.stringify({bank_reference:bankReference,evidence_note:"Bank transfer manually verified by administrator."})});
   await loadProjectFinance();
  },"Payout confirmation recorded and professional payable settled.");
 }

 async function reconcilePayout(payout:Payout){
  await run(async()=>{
   const lineId=statementLines[payout.id]?.trim();
   if(!lineId)throw new Error("Enter the bank statement line ID before reconciling.");
   await api("/professional-payouts/"+payout.id+"/statement-match",{method:"POST",body:JSON.stringify({statement_line_id:lineId,note:"Matched to imported bank statement."})});
   await loadProjectFinance();
  },"Professional payout matched to the bank statement.");
 }

 return <main className={styles.dashboard}>
  <aside className={styles.sidebar}>
   <a className={styles.brand} href="/admin"><img src="/brand/reevizit-wordmark.svg" alt="Reevizit"/><span>ADMIN</span></a>
   <p className={styles.sideLabel}>WORKSPACE</p>
   <div className={styles.sideLinks}>
    <a href="/admin">Inquiries</a><a href="/admin/catalogue">Catalogue</a><a href="/admin/operations">Quotes / Projects / Invoices</a>
    <a href="/admin/finance">Finance</a><a href="/admin/finance/professionals">Professional finance</a><a href="/admin/tasks">Operations tasks</a><a href="/admin/activity">Activity</a>
   </div>
   <a className={styles.sideBack} href="/">← Public site</a>
  </aside>
  <section className={styles.main}>
   <header className={styles.topbar}><a className={styles.adminWordmark} href="/admin"><img src="/brand/reevizit-wordmark-dark.svg" alt="Reevizit"/><span>ADMIN</span></a><span>ADMINISTRATION / PROFESSIONAL FINANCE</span></header>
   <div className={styles.pageIntro}><div><p className={styles.eyebrow}>REEVIZIT FINANCE / PART 2</p><h1>Professional <em>finance.</em></h1><p>Manage professional assignments, payable obligations, transfers and bank reconciliation.</p></div></div>
   {error&&<p className={styles.errorNotice} role="alert">{error}</p>}{notice&&<p className={styles.successNotice} role="status">{notice}</p>}{checkoutUrl&&<p role="status"><a href={checkoutUrl} target="_blank" rel="noreferrer">Open Paystack checkout for this instalment</a></p>}
   <section className={styles.financeCard}>
    <h2>Professional directory</h2>
    <p>Register approved independent professionals. This directory is separate from client collection records.</p>
    {loading?<p>Loading professionals…</p>:<p>{professionals.length} professional profiles</p>}
    <form onSubmit={createProfessional} className={styles.financeActions}>
     <label>Full name<input required maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label>
     <label>Email<input required type="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>
     <label>Phone<input maxLength={40} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
     <label>Service categories<input placeholder="Brand design, Web development" value={categories} onChange={e=>setCategories(e.target.value)}/></label>
     <button type="submit" disabled={busy}>Add professional</button>
    </form>
    {professionals.length>0&&<table className={styles.financeTable}><thead><tr><th>Reference</th><th>Professional</th><th>Service categories</th><th>Status</th></tr></thead><tbody>{professionals.map(p=><tr key={p.id}><td>{p.professional_reference}</td><td>{p.full_name}<small>{p.email}</small></td><td>{p.service_categories?.join(", ")||"—"}</td><td>{statusLabel(p.status)}</td></tr>)}</tbody></table>}
   </section>
   <section className={styles.financeCard}>
    <h2>Project assignment and payables</h2>
    <p>Enter the canonical project ID to load its professional-finance records. Assignment and payout records remain linked to this project ID.</p>
    <form onSubmit={loadProject} className={styles.financeActions}>
     <label>Project ID<input required value={projectId} onChange={e=>setProjectId(e.target.value)} placeholder="Project UUID"/></label>
     <button type="submit" disabled={busy||!projectId.trim()}>Load project</button>
    </form>
    {projectFinance&&<>
     <h3>Offer an assignment</h3>
     <form onSubmit={assignProfessional} className={styles.financeActions}>
      <label>Professional<select required value={professionalId} onChange={e=>setProfessionalId(e.target.value)}>{professionals.map(p=><option key={p.id} value={p.id}>{p.professional_reference} — {p.full_name}</option>)}</select></label>
      <label>Agreed professional fee (NGN)<input required inputMode="decimal" value={fee} onChange={e=>setFee(e.target.value)} placeholder="e.g. 350000"/></label>
      <label>Scope snapshot (JSON)<textarea rows={2} value={scope} onChange={e=>setScope(e.target.value)} placeholder='{"deliverables":["..."]}'/></label>
      <button type="submit" disabled={busy||!professionalId}>Offer assignment</button>
     </form>
     <h3>Client payment instalments</h3>
     {projectFinance.instalments?.length?<table className={styles.financeTable}><thead><tr><th>Instalment</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>{projectFinance.instalments.map(i=><tr key={i.id}><td>{statusLabel(i.instalment_type)}</td><td>{money(i.amount,i.currency)}</td><td>{statusLabel(i.status)}</td><td>{i.status==="pending"?<button type="button" disabled={busy} onClick={()=>void createInstalmentPaymentRequest(i)}>Create exact payment request</button>:"—"}</td></tr>)}</tbody></table>:<p>Client instalments appear after an invoice is issued and a professional has accepted the assignment.</p>}
     <h3>Assignments</h3>
     {projectFinance.assignments.length===0?<p>No professional assignments yet.</p>:<table className={styles.financeTable}><thead><tr><th>Professional</th><th>Agreed fee</th><th>Status</th><th>Action</th></tr></thead><tbody>{projectFinance.assignments.map(a=><tr key={a.id}><td>{a.professional?.full_name??a.professional_id}</td><td>{money(a.agreed_fee,a.currency)}</td><td>{statusLabel(a.status)}</td><td>{a.status==="offered"?<button type="button" disabled={busy} onClick={()=>void acceptAssignment(a.id)}>Confirm acceptance</button>:"—"}</td></tr>)}</tbody></table>}
     <h3>Professional payables</h3>
     {projectFinance.payables.length===0?<p>Payables are created when the professional accepts the assignment.</p>:<table className={styles.financeTable}><thead><tr><th>Milestone</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>{projectFinance.payables.map(p=><tr key={p.id}><td>{statusLabel(p.milestone)}</td><td>{money(p.amount,p.currency)}</td><td>{statusLabel(p.status)}</td><td>{p.status==="pending"?<button type="button" disabled={busy} onClick={()=>void markDue(p.id)}>Recognize when eligible</button>:p.status==="due"?<button type="button" disabled={busy} onClick={()=>void initiatePayout(p)}>Initiate payout</button>:"—"}</td></tr>)}</tbody></table>}
     <h3>Payout funding source</h3>
     <div className={styles.financeActions}>
      <label>Funding source<select value={fundingSource} onChange={e=>setFundingSource(e.target.value)}><option value="client_settled_funds">Reconciled client settlement</option><option value="working_capital">Approved working capital</option></select></label>
      {fundingSource==="client_settled_funds"?<label>Paystack settlement ID<input value={settlementId} onChange={e=>setSettlementId(e.target.value)} placeholder="Settlement UUID"/></label>:<label>Working-capital approval reason<input value={workingCapitalReason} onChange={e=>setWorkingCapitalReason(e.target.value)} placeholder="Reason for early payout"/></label>}
     </div>
     <h3>Payout history</h3>
     {projectFinance.payouts.length===0?<p>No payouts initiated for this project.</p>:<table className={styles.financeTable}><thead><tr><th>Reference</th><th>Amount</th><th>Funding</th><th>Status / confirmation</th><th>Bank statement match</th></tr></thead><tbody>{projectFinance.payouts.map(p=><tr key={p.id}><td>{p.payout_reference}</td><td>{money(p.amount,p.currency)}</td><td>{statusLabel(p.funding_source)}</td><td>{statusLabel(p.status)}{p.status==="initiated"&&<div><input aria-label="Bank transfer reference" value={bankReferences[p.id]??""} onChange={e=>setBankReferences(v=>({...v,[p.id]:e.target.value}))} placeholder="Bank transfer reference"/><button type="button" disabled={busy} onClick={()=>void confirmPayout(p)}>Confirm transfer</button></div>}{p.bank_reference&&<small>{p.bank_reference}</small>}</td><td>{p.status==="confirmed"?<div><input aria-label="Bank statement line ID" value={statementLines[p.id]??""} onChange={e=>setStatementLines(v=>({...v,[p.id]:e.target.value}))} placeholder="Statement line UUID"/><button type="button" disabled={busy} onClick={()=>void reconcilePayout(p)}>Match statement line</button></div>:"Awaiting confirmed transfer"}</td></tr>)}</tbody></table>}
    </>}
   </section>
  </section>
 </main>;
}
