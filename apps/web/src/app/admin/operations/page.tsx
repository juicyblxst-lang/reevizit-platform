"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../admin.module.css";

type Quote = { id:string; quote_number:string; inquiry_id:string|null; client_name:string; client_email:string; currency:"NGN"|"USD"; current_version:number; status:string; valid_until:string|null };
type Project = { id:string; project_number:string; title:string; client_name:string; client_email:string; status:string; quote_id:string; client_accepted_at:string|null; revision_rounds:number };
type Invoice = { id:string; invoice_number:string; project_id:string; currency:string; total:number; status:string; due_date:string|null };
type Inquiry = { id:string; reference:string; name:string; email:string; status:string };
type Consultation = {id:string;reference:string;client_email:string;selected_services:Array<{name:string}>;selected_packages:Array<{name:string}>;starting_value_usd:number;commitment_fee_usd:number;commitment_fee_ngn:number;payment_status:string;credit_status:string;fx_rate_value:number;fx_rate_source:string;amount_credited_project_currency:number;agreed_project_id:string|null};
type Line = { description:string; quantity:number; unit_price:number };

const api = async (path:string, init:RequestInit={}) => {
 const response=await fetch(`/api/v1/admin${path}`,{...init,credentials:"include",cache:"no-store",headers:{"content-type":"application/json",...init.headers}});
 const body=await response.json().catch(()=>({}));
 if(!response.ok) throw new Error(body?.error?.message??body?.message??"The request could not be completed.");
 return body;
};
const lineTotal=(items:Line[])=>items.reduce((sum,item)=>sum+item.quantity*item.unit_price,0);
const money=(value:number,currency:string)=>new Intl.NumberFormat("en-NG",{style:"currency",currency,maximumFractionDigits:2}).format(value);

export default function AdminOperationsPage(){
 const router = useRouter();
 const [tab,setTab]=useState<"quotes"|"projects"|"invoices">("quotes");
 const [quotes,setQuotes]=useState<Quote[]>([]);
 const [projects,setProjects]=useState<Project[]>([]);
 const [invoices,setInvoices]=useState<Invoice[]>([]);
 const [invoiceItemsDraft,setInvoiceItemsDraft]=useState<Line[]>([]);
 const [invoiceDiscountDraft,setInvoiceDiscountDraft]=useState("0");
 const [invoiceDiscountDraftReason,setInvoiceDiscountDraftReason]=useState("");
 const [invoiceNotesDraft,setInvoiceNotesDraft]=useState("");
 const [commencementAmount,setCommencementAmount]=useState("");
 const [completionAmount,setCompletionAmount]=useState("");
 const [milestoneStatus,setMilestoneStatus]=useState<Record<string,string>>({});
 const [milestoneDates,setMilestoneDates]=useState<Record<string,string>>({});
 const [inquiries,setInquiries]=useState<Inquiry[]>([]);
 const [consultations,setConsultations]=useState<Consultation[]>([]);
 const [invoiceConsultation,setInvoiceConsultation]=useState("");
 const [quoteConsultation,setQuoteConsultation]=useState("");
 const [quoteClientName,setQuoteClientName]=useState("");
 const [selectedQuote,setSelectedQuote]=useState<any>(null);
 const [selectedProject,setSelectedProject]=useState<any>(null);
 const [selectedInvoice,setSelectedInvoice]=useState<any>(null);
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [inquiryId,setInquiryId]=useState("");
 const [quoteTitle,setQuoteTitle]=useState("");
 const [quoteScope,setQuoteScope]=useState("");
 const [quoteAssumptions,setQuoteAssumptions]=useState("");
 const [quoteExclusions,setQuoteExclusions]=useState("");
 const [quoteDuration,setQuoteDuration]=useState("");
 const [quoteTerms,setQuoteTerms]=useState("");
 const [quoteCurrency,setQuoteCurrency]=useState<"NGN"|"USD">("NGN");
 const [quoteExpiry,setQuoteExpiry]=useState("");
 const [newQuoteDiscount,setNewQuoteDiscount]=useState("0");
 const [newQuoteDiscountReason,setNewQuoteDiscountReason]=useState("");
 const [quoteDiscount,setQuoteDiscount]=useState("0");
 const [quoteDiscountReason,setQuoteDiscountReason]=useState("");
 const [quoteLines,setQuoteLines]=useState<Line[]>([{description:"",quantity:1,unit_price:0}]);
 const [decisionNote,setDecisionNote]=useState("");
 const [versionTitle,setVersionTitle]=useState("");
 const [versionScope,setVersionScope]=useState("");
 const [projectTitle,setProjectTitle]=useState("");
 const [projectDate,setProjectDate]=useState("");
 const [milestoneTitle,setMilestoneTitle]=useState("");
 const [milestoneDate,setMilestoneDate]=useState("");
 const [revisionNote,setRevisionNote]=useState("");
 const [acceptanceNote,setAcceptanceNote]=useState("");
 const [linksText,setLinksText]=useState("");
 const [invoiceProject,setInvoiceProject]=useState("");
 const [invoiceDue,setInvoiceDue]=useState("");
 const [invoiceCurrency,setInvoiceCurrency]=useState<"NGN"|"USD">("NGN");
 const [invoiceDiscount,setInvoiceDiscount]=useState("0");
 const [invoiceDiscountReason,setInvoiceDiscountReason]=useState("");
 const [invoiceLines,setInvoiceLines]=useState<Line[]>([{description:"",quantity:1,unit_price:0}]);

 const load=useCallback(async()=>{
  const [q,p,i,n,consultationData]=await Promise.all([
   api("/quotes?limit=50"),api("/projects?limit=50"),api("/invoices?limit=50"),api("/inquiries?status=approved&limit=50"),api("/consultations?credit_status=available&limit=50")
  ]);
  setQuotes(q.quotes??[]);setProjects(p.projects??[]);setInvoices(i.invoices??[]);setInquiries(n.inquiries??[]);setConsultations(consultationData.consultations??[]);
 },[]);
 useEffect(()=>{setLoading(true);load().catch(e=>setError(e.message)).finally(()=>setLoading(false));},[load]);
 async function run(action:()=>Promise<void>){
  setBusy(true);setError("");setNotice("");
  try{await action();await load();}
  catch(e){setError(e instanceof Error?e.message:"The operation failed.");}
  finally{setBusy(false);}
 }
 async function openQuote(id:string){await run(async()=>{const data=await api(`/quotes/${id}`);setSelectedQuote(data);const current=data.versions?.[0];setQuoteDiscount(String(current?.discount??0));setQuoteDiscountReason(current?.discount_reason??"");});}
 async function openProject(id:string){await run(async()=>setSelectedProject(await api(`/projects/${id}`)));}
 async function openInvoice(id:string){await run(async()=>{const data=await api(`/invoices/${id}`);setSelectedInvoice(data);setInvoiceItemsDraft(data.items.map((item:any)=>({description:item.description,quantity:Number(item.quantity),unit_price:Number(item.unit_price)})));setInvoiceDiscountDraft(String(data.invoice.discount??0));setInvoiceDiscountDraftReason(data.invoice.discount_reason??"");setInvoiceNotesDraft(data.invoice.notes??"");});}
 async function createQuote(e:FormEvent){
  e.preventDefault();
  await run(async()=>{
   const consultation=consultations.find(x=>x.id===quoteConsultation);
   const inquiry=inquiries.find(x=>x.id===inquiryId);
   if(consultation){
    if(!quoteClientName.trim()) throw new Error("Enter the client name agreed during the consultation.");
   } else if(!inquiry) throw new Error("Select an approved inquiry or a paid consultation.");
   const result=await api("/quotes",{method:"POST",body:JSON.stringify({inquiry_id:consultation?null:inquiry!.id,client_name:consultation?quoteClientName.trim():inquiry!.name,client_email:consultation?consultation.client_email:inquiry!.email,currency:quoteCurrency,title:quoteTitle,scope:quoteScope,assumptions:quoteAssumptions||null,exclusions:quoteExclusions||null,estimated_duration:quoteDuration||null,terms:quoteTerms||null,valid_until:quoteExpiry||null,discount:Number(newQuoteDiscount),discount_reason:newQuoteDiscountReason,items:quoteLines})});
   setQuoteConsultation("");setQuoteClientName("");setNewQuoteDiscount("0");setNewQuoteDiscountReason("");
   setSelectedQuote(await api(`/quotes/${result.quote.id}`));setNotice("Draft quote created.");
  });
 }
 async function quoteAction(path:string,body:unknown={}){if(!selectedQuote?.quote?.id)return;await run(async()=>{await api(`/quotes/${selectedQuote.quote.id}/${path}`,{method:"POST",body:JSON.stringify(body)});setSelectedQuote(await api(`/quotes/${selectedQuote.quote.id}`));setNotice("Quote updated.");});}
 async function createProject(e:FormEvent){
  e.preventDefault();if(!selectedQuote?.quote?.id)return;
  await run(async()=>{const r=await api("/projects",{method:"POST",body:JSON.stringify({quote_id:selectedQuote.quote.id,title:projectTitle,target_date:projectDate||null})});setSelectedProject(await api(`/projects/${r.project.id}`));setTab("projects");setNotice("Project created from accepted quote.");});
 }
 async function projectAction(path:string,body:unknown={}){if(!selectedProject?.project?.id)return;await run(async()=>{await api(`/projects/${selectedProject.project.id}/${path}`,{method:path==="deliverables"?"PUT":"POST",body:JSON.stringify(body)});setSelectedProject(await api(`/projects/${selectedProject.project.id}`));setNotice("Project updated.");});}
 async function createInvoice(e:FormEvent){
  e.preventDefault();await run(async()=>{const r=await api("/invoices",{method:"POST",body:JSON.stringify({project_id:invoiceProject,quote_id:projects.find(p=>p.id===invoiceProject)?.quote_id??null,currency:invoiceCurrency,due_date:invoiceDue||null,discount:Number(invoiceDiscount),discount_reason:invoiceDiscountReason,items:invoiceLines,consultation_id:invoiceConsultation||null})});setSelectedInvoice(await api(`/invoices/${r.invoice.id}`));setInvoiceConsultation("");setInvoiceDiscount("0");setInvoiceDiscountReason("");setTab("invoices");setNotice(r.invoice.consultation_credit_applied>0?"Draft invoice created with consultation credit applied.":"Draft invoice created.");});
 }
 async function savePaymentSchedule(){
  if(!selectedInvoice?.invoice?.id)return;
  await run(async()=>{
   await api(`/invoices/${selectedInvoice.invoice.id}/payment-schedule`,{method:"POST",body:JSON.stringify({commencement_amount:Number(commencementAmount),completion_amount:Number(completionAmount)})});
   const data=await api(`/invoices/${selectedInvoice.invoice.id}`);
   setSelectedInvoice(data);
   setNotice("Negotiated payment schedule recorded and locked.");
  });
 }
 async function saveInvoice(){if(!selectedInvoice?.invoice?.id)return;await run(async()=>{await api(`/invoices/${selectedInvoice.invoice.id}`,{method:"PATCH",body:JSON.stringify({due_date:selectedInvoice.invoice.due_date,notes:invoiceNotesDraft,discount:Number(invoiceDiscountDraft),discount_reason:invoiceDiscountDraftReason,items:invoiceItemsDraft})});const data=await api(`/invoices/${selectedInvoice.invoice.id}`);setSelectedInvoice(data);setInvoiceItemsDraft(data.items.map((item:any)=>({description:item.description,quantity:Number(item.quantity),unit_price:Number(item.unit_price)})));setNotice("Invoice draft saved.");});}

 const linesEditor=(items:Line[],setItems:(items:Line[])=>void,disabled=false)=> <div>
  {items.map((line,index)=><div className={styles.packageRow} key={index}>
   <input disabled={disabled} aria-label={`Line ${index+1} description`} placeholder="Description" value={line.description} onChange={e=>setItems(items.map((x,i)=>i===index?{...x,description:e.target.value}:x))}/>
   <input disabled={disabled} aria-label="Quantity" type="number" min="0.01" step="0.01" value={line.quantity} onChange={e=>setItems(items.map((x,i)=>i===index?{...x,quantity:Number(e.target.value)}:x))}/>
   <input disabled={disabled} aria-label="Unit price" type="number" min="0" step="0.01" value={line.unit_price} onChange={e=>setItems(items.map((x,i)=>i===index?{...x,unit_price:Number(e.target.value)}:x))}/>
   <button type="button" disabled={disabled||items.length===1} onClick={()=>setItems(items.filter((_,i)=>i!==index))}>Remove</button>
  </div>)}
  <button type="button" disabled={disabled} onClick={()=>setItems([...items,{description:"",quantity:1,unit_price:0}])}>Add line</button>
 </div>;

 return <main className={styles.dashboard}>
 <aside className={styles.sidebar}>
  <a className={styles.brand} href="/admin" aria-label="Reevizit admin"><img src="/brand/reevizit-wordmark.svg" alt="Reevizit" /><span>ADMIN</span></a>
  <p className={styles.sideLabel}>WORKSPACE</p>
  <div className={styles.sideLinks}>
   <a href="/admin">Inquiries</a><a href="/admin/catalogue">Catalogue</a>
   <a href="/admin/operations">Quotes / Projects / Invoices</a>
   <a href="/admin/finance">Finance</a><a href="/admin/tasks">Operations tasks</a>
   <a href="/admin/activity">Activity</a>
  </div>
  <a className={styles.sideBack} href="/">← Public site</a>
 </aside>
 <section className={styles.main}>
  <header className={styles.topbar}><a className={styles.adminWordmark} href="/admin"><img src="/brand/reevizit-wordmark-dark.svg" alt="Reevizit" /><span>ADMIN</span></a><span>ADMINISTRATION / OPERATIONS</span></header>
  <div className={styles.pageIntro}><div><p className={styles.eyebrow}>REEVIZIT OPERATIONS</p><h1>Commercial <em>workspace.</em></h1><p>Quotes, projects and invoices. All changes require an authorized administrator.</p></div></div>
  {error&&<p className={styles.errorNotice} role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  <nav className={styles.toolbar} aria-label="Operations sections">
   {(["quotes","projects","invoices"] as const).map(value=><button key={value} type="button" aria-pressed={tab===value} onClick={()=>setTab(value)}>{value[0].toUpperCase()+value.slice(1)} ({value==="quotes"?quotes.length:value==="projects"?projects.length:invoices.length})</button>)}
  </nav>
  {loading?<p className={styles.emptyState}>Loading records…</p>:<>
  {tab==="quotes"&&<div className={styles.catalogueAdminGrid}>
   <section className={styles.catalogueFormCard}><p className={styles.eyebrow}>NEW DOCUMENT</p><h2>Create quote</h2>
    <form onSubmit={createQuote}>
     <label className={styles.authField}>Paid consultation (new flow)<select value={quoteConsultation} onChange={e=>{setQuoteConsultation(e.target.value);if(e.target.value)setInquiryId("");}}><option value="">Not using a consultation</option>{consultations.map(x=><option key={x.id} value={x.id}>{x.reference} · {x.client_email} · {money(Number(x.commitment_fee_usd),"USD")} credit</option>)}</select></label>
     {quoteConsultation?<><a href={`/api/v1/admin/consultations/${quoteConsultation}/invoice/pdf`} target="_blank" rel="noreferrer">Download consultation commitment invoice</a><label className={styles.authField}>Client name<input required minLength={2} maxLength={160} value={quoteClientName} onChange={e=>setQuoteClientName(e.target.value)} placeholder="Name confirmed on WhatsApp"/></label><p>Client email: {consultations.find(x=>x.id===quoteConsultation)?.client_email}</p></>:<label className={styles.authField}>Approved inquiry<select required value={inquiryId} onChange={e=>setInquiryId(e.target.value)}><option value="">Choose inquiry</option>{inquiries.map(x=><option key={x.id} value={x.id}>{x.reference} · {x.name}</option>)}</select></label>}
     <label className={styles.authField}>Quote title<input required minLength={2} maxLength={200} value={quoteTitle} onChange={e=>setQuoteTitle(e.target.value)}/></label>
     <label className={styles.authField}>Scope<textarea required maxLength={10000} value={quoteScope} onChange={e=>setQuoteScope(e.target.value)}/></label>
     <label className={styles.authField}>Assumptions<textarea maxLength={5000} value={quoteAssumptions} onChange={e=>setQuoteAssumptions(e.target.value)}/></label>
     <label className={styles.authField}>Exclusions<textarea maxLength={5000} value={quoteExclusions} onChange={e=>setQuoteExclusions(e.target.value)}/></label>
     <label className={styles.authField}>Estimated duration<input maxLength={300} value={quoteDuration} onChange={e=>setQuoteDuration(e.target.value)}/></label>
     <label className={styles.authField}>Terms<textarea maxLength={5000} value={quoteTerms} onChange={e=>setQuoteTerms(e.target.value)}/></label>
     <label className={styles.authField}>Currency<select value={quoteCurrency} onChange={e=>setQuoteCurrency(e.target.value as "NGN"|"USD")}><option>NGN</option><option>USD</option></select></label>
     <label className={styles.authField}>Valid until<input type="date" value={quoteExpiry} onChange={e=>setQuoteExpiry(e.target.value)}/></label>
     <label className={styles.authField}>Discount amount<input type="number" min="0" step="0.01" value={newQuoteDiscount} onChange={e=>{setNewQuoteDiscount(e.target.value);setNewQuoteDiscountReason("");}}/></label>
     {Number(newQuoteDiscount)>0&&<label className={styles.authField}>Reason for discount<textarea required minLength={10} maxLength={500} value={newQuoteDiscountReason} onChange={e=>setNewQuoteDiscountReason(e.target.value)} placeholder="Record the commercial reason and authorization for this discount."/></label>}
     <h3>Line items</h3>{linesEditor(quoteLines,setQuoteLines)}
     <p>Total after discount: {money(lineTotal(quoteLines)-Number(newQuoteDiscount),quoteCurrency)}</p>
     <button className={styles.primaryButton} disabled={busy}>Save draft quote</button>
    </form>
   </section>
   <section className={styles.catalogueListCard}><p className={styles.eyebrow}>QUOTE REGISTER</p>
    {quotes.map(q=><button className={styles.packageRow} key={q.id} type="button" onClick={()=>void openQuote(q.id)}>{q.quote_number} · {q.client_name} · {q.status} · v{q.current_version}</button>)}
    {selectedQuote&&<div className={styles.detailSection}><h2>{selectedQuote.quote.quote_number}</h2><p>{selectedQuote.quote.client_name} · {selectedQuote.quote.currency} · {selectedQuote.quote.status}</p>
     {selectedQuote.versions.map((v:any)=><article key={v.id}><h3>Version {v.version_number} · {v.title}</h3><p>{v.scope}</p>{v.discount>0&&<p>Discount: {money(Number(v.discount),v.currency)} · {v.discount_reason??"Legacy discount reason not recorded"}</p>}{v.items.map((it:any)=><p key={it.id}>{it.description} · {it.quantity} × {money(Number(it.unit_price),v.currency)}</p>)}</article>)}
     {selectedQuote.quote.status==="draft"&&<button disabled={busy} onClick={()=>void quoteAction("issue")}>Issue quote</button>}<p><a href={"/api/v1/admin/quotes/"+selectedQuote.quote.id+"/pdf"} target="_blank" rel="noreferrer">Download current quote PDF ↗</a></p>
     {selectedQuote.quote.status==="issued"&&<><label className={styles.authField}>Decision note<input value={decisionNote} onChange={e=>setDecisionNote(e.target.value)}/></label><button disabled={busy} onClick={()=>void quoteAction("decision",{decision:"accepted",channel:"whatsapp",note:decisionNote})}>Record WhatsApp acceptance</button><button disabled={busy} onClick={()=>void quoteAction("decision",{decision:"declined",channel:"whatsapp",note:decisionNote})}>Record decline</button></>}
     {["draft","issued"].includes(selectedQuote.quote.status)&&<form onSubmit={e=>{e.preventDefault();void quoteAction("versions",{title:versionTitle,scope:versionScope,assumptions:quoteAssumptions||null,exclusions:quoteExclusions||null,estimated_duration:quoteDuration||null,terms:quoteTerms||null,items:quoteLines,discount:Number(quoteDiscount),discount_reason:quoteDiscountReason});}}><h3>Create new version</h3><label className={styles.authField}>Version title<input required value={versionTitle} onChange={e=>setVersionTitle(e.target.value)}/></label><label className={styles.authField}>Scope<textarea required value={versionScope} onChange={e=>setVersionScope(e.target.value)}/></label><label className={styles.authField}>Discount amount<input type="number" min="0" step="0.01" value={quoteDiscount} onChange={e=>{setQuoteDiscount(e.target.value);if(Number(e.target.value)!==Number(selectedQuote.versions?.[0]?.discount??0))setQuoteDiscountReason("");}}/></label>{(Number(quoteDiscount)>0||Number(selectedQuote.versions?.[0]?.discount??0)!==Number(quoteDiscount))&&<label className={styles.authField}>Reason for discount change<textarea required minLength={10} maxLength={500} value={quoteDiscountReason} onChange={e=>setQuoteDiscountReason(e.target.value)} placeholder="Record the commercial reason and authorization for this change."/></label>}{linesEditor(quoteLines,setQuoteLines)}<button disabled={busy}>Save new version</button></form>}
     {selectedQuote.quote.status==="accepted"&&<form onSubmit={createProject}><h3>Start project</h3><label className={styles.authField}>Project title<input required value={projectTitle} onChange={e=>setProjectTitle(e.target.value)}/></label><label className={styles.authField}>Target date<input type="date" value={projectDate} onChange={e=>setProjectDate(e.target.value)}/></label><button disabled={busy}>Create project</button></form>}
    </div>}
   </section>
  </div>}
  {tab==="projects"&&<div className={styles.catalogueAdminGrid}>
   <section className={styles.catalogueListCard}><p className={styles.eyebrow}>PROJECT REGISTER</p>{projects.map(p=><button className={styles.packageRow} type="button" key={p.id} onClick={()=>void openProject(p.id)}>{p.project_number} · {p.title} · {p.status}</button>)}
   {selectedProject&&<div className={styles.detailSection}><h2>{selectedProject.project.title}</h2><p>{selectedProject.project.project_number} · {selectedProject.project.status}</p>
    <label className={styles.authField}>Move to status<select id="project-status" key={selectedProject.project.id} defaultValue={selectedProject.project.status}><option value="">Choose status</option>{["awaiting_payment","in_progress","awaiting_client_review","final_payment","deliverables_released","completed","cancelled_pending_review"].map(x=><option key={x}>{x}</option>)}</select></label><button disabled={busy} onClick={()=>{const el=document.getElementById("project-status") as HTMLSelectElement;void projectAction("status",{status:el.value,note:"Admin status update"});}}>Save status</button>
    <p>Client accepted: {selectedProject.project.client_accepted_at??"Not recorded"} · Revisions: {selectedProject.project.revision_rounds}</p>
    <label className={styles.authField}>Acceptance note<input value={acceptanceNote} onChange={e=>setAcceptanceNote(e.target.value)}/></label><button disabled={busy||!!selectedProject.project.client_accepted_at} onClick={()=>void projectAction("acceptance",{note:acceptanceNote})}>Record client acceptance</button>
    <label className={styles.authField}>Revision note<input value={revisionNote} onChange={e=>setRevisionNote(e.target.value)}/></label><button disabled={busy} onClick={()=>void projectAction("revisions",{note:revisionNote})}>Record revision round</button>
    <h3>Milestones</h3>{selectedProject.milestones.map((m:any)=><div className={styles.packageRow} key={m.id}><span>{m.title}</span><select aria-label={"Status for "+m.title} value={milestoneStatus[m.id]??m.status} onChange={e=>setMilestoneStatus({...milestoneStatus,[m.id]:e.target.value})}>{["pending","in_progress","awaiting_review","approved","blocked","cancelled"].map(x=><option key={x} value={x}>{x.replaceAll("_"," ")}</option>)}</select><input aria-label={"Target date for "+m.title} type="date" value={milestoneDates[m.id]??m.target_date??""} onChange={e=>setMilestoneDates({...milestoneDates,[m.id]:e.target.value})}/><button type="button" disabled={busy} onClick={()=>void run(async()=>{await api("/projects/"+selectedProject.project.id+"/milestones",{method:"PATCH",body:JSON.stringify({milestone_id:m.id,status:milestoneStatus[m.id]??m.status,target_date:milestoneDates[m.id]??m.target_date})});setSelectedProject(await api("/projects/"+selectedProject.project.id));setNotice("Milestone updated.");})}>Save</button></div>)}
    <form onSubmit={e=>{e.preventDefault();void projectAction("milestones",{title:milestoneTitle,target_date:milestoneDate||null,display_order:selectedProject.milestones.length});}}><label className={styles.authField}>New milestone<input required value={milestoneTitle} onChange={e=>setMilestoneTitle(e.target.value)}/></label><label className={styles.authField}>Target date<input type="date" value={milestoneDate} onChange={e=>setMilestoneDate(e.target.value)}/></label><button disabled={busy}>Add milestone</button></form>
    <label className={styles.authField}>Deliverable links · one label|https:// URL per line<textarea rows={3} value={linksText} onChange={e=>setLinksText(e.target.value)}/></label><button disabled={busy} onClick={()=>void projectAction("deliverables",{links:linksText.split("\n").filter(Boolean).map(line=>{const [label,url]=line.split("|");return {label:label?.trim(),url:url?.trim()};})})}>Save deliverable links</button>
    <h3>Activity</h3>{selectedProject.activity.map((a:any)=><p key={a.id}>{a.event_type} · {a.note??""}</p>)}
   </div>}</section>
  </div>}
  {tab==="invoices"&&<div className={styles.catalogueAdminGrid}>
   <section className={styles.catalogueFormCard}><p className={styles.eyebrow}>NEW DOCUMENT</p><h2>Create invoice</h2><form onSubmit={createInvoice}>
    <label className={styles.authField}>Project<select required value={invoiceProject} onChange={e=>{setInvoiceProject(e.target.value);const project=projects.find(p=>p.id===e.target.value);const quote=quotes.find(q=>q.id===project?.quote_id);if(quote)setInvoiceCurrency(quote.currency);}}><option value="">Choose project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.project_number} · {p.title}</option>)}</select></label>
    <label className={styles.authField}>Currency<select value={invoiceCurrency} onChange={e=>setInvoiceCurrency(e.target.value as "NGN"|"USD")}><option>NGN</option><option>USD</option></select></label>
    <label className={styles.authField}>Paid consultation commitment (optional)
     <select value={invoiceConsultation} onChange={e=>setInvoiceConsultation(e.target.value)}>
      <option value="">No consultation credit</option>
      {consultations.filter(c=>projects.find(p=>p.id===invoiceProject)?.client_email && c.client_email.toLowerCase()===projects.find(p=>p.id===invoiceProject)!.client_email.toLowerCase()).map(c=><option key={c.id} value={c.id}>{c.reference} · {money(Number(c.commitment_fee_usd),"USD")} credit</option>)}
     </select>
    </label>
    <p>Only paid, unapplied commitments can be credited. The system validates that the consultation email matches the project and converts the USD credit using the agreed quote’s saved FX rate.</p>
    <label className={styles.authField}>Due date<input type="date" value={invoiceDue} onChange={e=>setInvoiceDue(e.target.value)}/></label>
    <label className={styles.authField}>Discount amount<input type="number" min="0" step="0.01" value={invoiceDiscount} onChange={e=>{setInvoiceDiscount(e.target.value);setInvoiceDiscountReason("");}}/></label>
     {Number(invoiceDiscount)>0&&<label className={styles.authField}>Reason for discount<textarea required minLength={10} maxLength={500} value={invoiceDiscountReason} onChange={e=>setInvoiceDiscountReason(e.target.value)} placeholder="Record the commercial reason and authorization for this discount."/></label>}
    <h3>Line items</h3>{linesEditor(invoiceLines,setInvoiceLines)}<p>Total after discount: {money(lineTotal(invoiceLines)-Number(invoiceDiscount),invoiceCurrency)}</p><button className={styles.primaryButton} disabled={busy}>Save draft invoice</button>
   </form></section>
   <section className={styles.catalogueListCard}><p className={styles.eyebrow}>INVOICE REGISTER</p>{invoices.map(i=><button className={styles.packageRow} type="button" key={i.id} onClick={()=>void openInvoice(i.id)}>{i.invoice_number} · {i.status} · {money(Number(i.total),i.currency)}</button>)}
   {selectedInvoice&&<div className={styles.detailSection}><h2>{selectedInvoice.invoice.invoice_number}</h2><p>{selectedInvoice.invoice.status} · {money(Number(selectedInvoice.invoice.total),selectedInvoice.invoice.currency)}</p>{Number(selectedInvoice.invoice.discount)>0&&<p>Discount reason: {selectedInvoice.invoice.discount_reason??"Legacy discount reason not recorded"}</p>}{Number(selectedInvoice.invoice.consultation_credit_applied)>0&&<p>Consultation commitment credit applied: {money(Number(selectedInvoice.invoice.consultation_credit_applied),selectedInvoice.invoice.currency)}</p>}{selectedInvoice.invoice.status==="draft"?<>{linesEditor(invoiceItemsDraft,setInvoiceItemsDraft)}<label className={styles.authField}>Discount amount<input type="number" min="0" step="0.01" value={invoiceDiscountDraft} onChange={e=>{setInvoiceDiscountDraft(e.target.value);if(Number(e.target.value)!==Number(selectedInvoice.invoice.discount??0))setInvoiceDiscountDraftReason("");}}/></label>{(Number(invoiceDiscountDraft)>0||Number(selectedInvoice.invoice.discount??0)!==Number(invoiceDiscountDraft))&&<label className={styles.authField}>Reason for discount change<textarea required minLength={10} maxLength={500} value={invoiceDiscountDraftReason} onChange={e=>setInvoiceDiscountDraftReason(e.target.value)} placeholder="Record the commercial reason and authorization for this change."/></label>}<label className={styles.authField}>Notes<textarea maxLength={3000} value={invoiceNotesDraft} onChange={e=>setInvoiceNotesDraft(e.target.value)}/></label></>:selectedInvoice.items.map((it:any)=><p key={it.id}>{it.description} · {it.quantity} × {money(Number(it.unit_price),selectedInvoice.invoice.currency)}</p>)}
    <p><a href={"/api/v1/admin/invoices/"+selectedInvoice.invoice.id+"/pdf"} target="_blank" rel="noreferrer">Download invoice PDF ↗</a></p>
    {selectedInvoice.invoice.status==="issued"&&(!selectedInvoice.instalments||selectedInvoice.instalments.length===0)&&<section className={styles.detailSection}>
     <h3>Negotiated payment schedule</h3>
     <p>Enter the amounts agreed with the client. The two amounts must equal the invoice amount payable. No percentage split is assumed.</p>
     <label className={styles.authField}>Commencement amount (NGN)<input required type="number" min="0.01" step="0.01" value={commencementAmount} onChange={e=>setCommencementAmount(e.target.value)}/></label>
     <label className={styles.authField}>Completion amount (NGN)<input required type="number" min="0.01" step="0.01" value={completionAmount} onChange={e=>setCompletionAmount(e.target.value)}/></label>
     <p>Invoice amount payable: {money(Number(selectedInvoice.invoice.total),selectedInvoice.invoice.currency)}</p>
     <button type="button" disabled={busy||!commencementAmount||!completionAmount||Number(commencementAmount)<=0||Number(completionAmount)<=0||Math.round((Number(commencementAmount)+Number(completionAmount))*100)!==Math.round(Number(selectedInvoice.invoice.total)*100)} onClick={()=>void savePaymentSchedule()}>Save negotiated schedule</button>
    </section>}
    {selectedInvoice.instalments?.length>0&&<section className={styles.detailSection}>
     <h3>Recorded payment schedule</h3>
     {selectedInvoice.instalments.map((item:any)=><p key={item.id}>{item.instalment_type==="commencement"?"Commencement — due now":"Completion — due at project completion"} · {money(Number(item.amount),item.currency)} · {item.status}</p>)}
    </section>}{selectedInvoice.invoice.status==="draft"&&<><label className={styles.authField}>Due date<input type="date" value={selectedInvoice.invoice.due_date??""} onChange={e=>setSelectedInvoice({...selectedInvoice,invoice:{...selectedInvoice.invoice,due_date:e.target.value}})}/></label><button type="button" disabled={busy} onClick={()=>void saveInvoice()}>Save draft changes</button><button type="button" disabled={busy} onClick={()=>void run(async()=>{await api(`/invoices/${selectedInvoice.invoice.id}/issue`,{method:"POST"});setSelectedInvoice(await api(`/invoices/${selectedInvoice.invoice.id}`));setNotice("Invoice issued.");})}>Issue invoice</button></>}
   </div>}</section>
  </div>}
  </>}
 </section></main>;
}

