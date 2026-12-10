"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import styles from "../admin.module.css";

type Task = {
 id:string;task_reference:string;title:string;description:string|null;task_type:string;
 status:string;priority:string;due_at:string|null;assigned_to:string|null;
 linked_entity_type:string|null;linked_entity_id:string|null;created_at:string;
};
async function api(path:string,init:RequestInit={}) {
 const response=await fetch("/api/v1/admin"+path,{...init,credentials:"include",cache:"no-store",headers:{"content-type":"application/json",...init.headers}});
 const body=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(body?.error?.message??"The request could not be completed.");
 return body;
}
export default function AdminTasksPage(){
 const [tasks,setTasks]=useState<Task[]>([]);
 const [title,setTitle]=useState("");
 const [description,setDescription]=useState("");
 const [taskType,setTaskType]=useState("consultation_followup");
 const [priority,setPriority]=useState("normal");
 const [dueAt,setDueAt]=useState("");
 const [filter,setFilter]=useState("open");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  const query=filter==="all"?"":("?status="+encodeURIComponent(filter));
  const result=await api("/operations/tasks"+query);
  setTasks(result.tasks??[]);
 },[filter]);
 useEffect(()=>{void load().catch(e=>setError(e.message));},[load]);
 async function run(action:()=>Promise<void>){
  setBusy(true);setError("");setNotice("");
  try{await action();await load();}
  catch(e){setError(e instanceof Error?e.message:"The operation failed.");}
  finally{setBusy(false);}
 }
 async function createTask(e:FormEvent){
  e.preventDefault();
  await run(async()=>{
   await api("/operations/tasks",{method:"POST",body:JSON.stringify({
    title,description:description||null,task_type:taskType,priority,
    due_at:dueAt?new Date(dueAt).toISOString():null
   })});
   setTitle("");setDescription("");setDueAt("");setNotice("Task added to the operations queue.");
  });
 }
 async function updateTask(task:Task,status:string){
  await run(async()=>{
   await api("/operations/tasks/"+task.id,{method:"POST",body:JSON.stringify({status,note:"Updated from operations task queue"})});
   setNotice(task.task_reference+" updated.");
  });
 }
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
   <header className={styles.topbar}><a href="/admin">← Inquiries</a><span>ADMINISTRATION / OPERATIONS</span></header>
   <div className={styles.pageIntro}><div><p className={styles.eyebrow}>INTERNAL WORK QUEUE</p><h1>Keep things <em>moving.</em></h1><p>Consultation follow-ups, payment checks and internal admin actions.</p></div></div>
   {error&&<p className={styles.errorNotice} role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
   <div className={styles.catalogueAdminGrid}>
    <section className={styles.catalogueFormCard}>
     <p className={styles.eyebrow}>NEW TASK</p><h2>Create task</h2>
     <form onSubmit={createTask}>
      <label className={styles.authField}>Task title<input required minLength={3} maxLength={180} value={title} onChange={e=>setTitle(e.target.value)}/></label>
      <label className={styles.authField}>Description<textarea maxLength={4000} rows={4} value={description} onChange={e=>setDescription(e.target.value)}/></label>
      <label className={styles.authField}>Task type<select value={taskType} onChange={e=>setTaskType(e.target.value)}>
       <option value="consultation_followup">Consultation follow-up</option><option value="payment_followup">Payment follow-up</option>
       <option value="reconciliation">Reconciliation</option>
       <option value="expense_review">Expense review</option><option value="admin">Admin</option><option value="other">Other</option>
      </select></label>
      <label className={styles.authField}>Priority<select value={priority} onChange={e=>setPriority(e.target.value)}>
       <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
      </select></label>
      <label className={styles.authField}>Due date<input type="datetime-local" value={dueAt} onChange={e=>setDueAt(e.target.value)}/></label>
      <button className={styles.primaryButton} disabled={busy}>Add task</button>
     </form>
    </section>
    <section className={styles.catalogueListCard}>
     <div className={styles.catalogueListHeading}><p className={styles.eyebrow}>TASK REGISTER</p><h2>Operations queue</h2></div>
     <div className={styles.financeActions}><label>Show<select value={filter} onChange={e=>setFilter(e.target.value)}>
      <option value="open">Open</option><option value="in_progress">In progress</option><option value="waiting">Waiting</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option><option value="all">All tasks</option>
     </select></label><button type="button" disabled={busy} onClick={()=>void run(async()=>{})}>Refresh</button></div>
     {tasks.length===0?<p className={styles.emptyState}>No tasks in this view.</p>:<div>{tasks.map(task=><article key={task.id} className={styles.detailSection}>
      <div className={styles.detailTitle}><h3>{task.title}</h3><span>{task.priority} priority</span></div>
      <p>{task.task_reference} · {task.task_type.replaceAll("_"," ")} · {task.status.replaceAll("_"," ")}</p>
      {task.description&&<p>{task.description}</p>}
      {task.due_at&&<p>Due: {new Date(task.due_at).toLocaleString()}</p>}
      {task.linked_entity_type&&<p>Linked record: {task.linked_entity_type} · {task.linked_entity_id}</p>}
      {task.status!=="completed"&&task.status!=="cancelled"&&<div className={styles.financeActions}>
       <button type="button" disabled={busy} onClick={()=>void updateTask(task,"in_progress")}>Start</button>
       <button type="button" disabled={busy} onClick={()=>void updateTask(task,"waiting")}>Waiting</button>
       <button type="button" disabled={busy} onClick={()=>void updateTask(task,"completed")}>Complete</button>
      </div>}
     </article>)}</div>}
    </section>
   </div>
  </section>
 </main>;
}
