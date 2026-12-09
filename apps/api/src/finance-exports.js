import { randomUUID } from "node:crypto";
import { deflateRawSync } from "node:zlib";

const BUCKET = "reevizit-finance-exports";
const TYPES = {
  payments:{table:"reevizit_payments",date:"received_at",columns:["environment","provider_reference","provider","currency","amount_received","amount_applied","status","received_at"],headers:["Environment","Reference","Provider","Currency","Received","Applied","Status","Received at"]},
  expenses:{table:"reevizit_expenses",date:"incurred_at",columns:["expense_reference","description","category","currency","amount","incurred_at"],headers:["Expense reference","Description","Category","Currency","Amount","Incurred at"]},
  invoices:{table:"reevizit_invoices",date:"issued_at",columns:["environment","invoice_number","project_id","currency","subtotal","discount","total","amount_paid","status","issued_at","due_date"],headers:["Environment","Invoice number","Project ID","Currency","Subtotal","Discount","Total","Amount paid","Status","Issued at","Due date"]},
  receipts:{table:"reevizit_receipts",date:"issued_at",columns:["environment","receipt_number","payment_id","invoice_id","consultation_id","currency","amount","issued_at"],headers:["Environment","Receipt number","Payment ID","Invoice ID","Consultation ID","Currency","Amount","Issued at"]},
};
const headers = key => ({apikey:key,authorization:"Bearer "+key,"content-type":"application/json"});
async function rest(config,path,options={}) {
  const response=await fetch(config.supabaseUrl+"/rest/v1/"+path,{...options,headers:{...headers(config.supabaseServiceRoleKey),...(options.headers??{})},cache:"no-store"});
  const payload=await response.json().catch(()=>[]);
  if(!response.ok)throw new Error("FINANCE_EXPORT_DATABASE_ERROR");
  return payload;
}
async function rpc(config,name,body) {
  const response=await fetch(config.supabaseUrl+"/rest/v1/rpc/"+name,{method:"POST",headers:headers(config.supabaseServiceRoleKey),body:JSON.stringify(body),cache:"no-store"});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error("FINANCE_EXPORT_"+name.toUpperCase()+"_FAILED");
  return payload;
}
const csvCell=value=>{let s=value==null?"":String(value);if(/^[=+\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
function pdfEscape(v){return String(v??"").normalize("NFKD").replace(/[^\x20-\x7E]/g,"?").replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)");}
function simplePdf(lines){
 const wrapped=[];for(const line of lines){const s=String(line??"");if(!s){wrapped.push("");continue;}for(let i=0;i<s.length;i+=92)wrapped.push(s.slice(i,i+92));}
 const pages=[];for(let i=0;i<wrapped.length;i+=48)pages.push(wrapped.slice(i,i+48));if(!pages.length)pages.push([""]);
 const objects=["<< /Type /Catalog /Pages 2 0 R >>",""],refs=[];
 for(const page of pages){const p=objects.length+1,c=p+1;refs.push(p+" 0 R");const cmds=["BT","/F1 10 Tf","48 790 Td","14 TL"];for(const line of page)cmds.push("("+pdfEscape(line)+") Tj","T*");cmds.push("ET");const stream=cmds.join("\n");objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> /Contents "+c+" 0 R >>");objects.push("<< /Length "+Buffer.byteLength(stream,"ascii")+" >>\nstream\n"+stream+"\nendstream");}
 objects[1]="<< /Type /Pages /Kids ["+refs.join(" ")+"] /Count "+pages.length+" >>";let pdf="%PDF-1.4\n";const offsets=[0];objects.forEach((o,i)=>{offsets.push(Buffer.byteLength(pdf,"ascii"));pdf+=(i+1)+" 0 obj\n"+o+"\nendobj\n";});const x=Buffer.byteLength(pdf,"ascii");pdf+="xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n";for(const n of offsets.slice(1))pdf+=String(n).padStart(10,"0")+" 00000 n \n";pdf+="trailer\n<< /Size "+(objects.length+1)+" /Root 1 0 R >>\nstartxref\n"+x+"\n%%EOF";return Buffer.from(pdf,"ascii");
}
function crc32(b){let c=0xffffffff;for(const x of b){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^(0xedb88320&-(c&1));}return(c^0xffffffff)>>>0;}
export function createFinanceZipArchive(files){
 const local=[],central=[];let offset=0;
 for(const f of files){const name=Buffer.from(f.name);const raw=Buffer.isBuffer(f.content)?f.content:Buffer.from(f.content);const data=deflateRawSync(raw);const crc=crc32(raw);
  const h=Buffer.alloc(30);h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(20,4);h.writeUInt16LE(0x0800,6);h.writeUInt16LE(8,8);h.writeUInt32LE(crc,14);h.writeUInt32LE(data.length,18);h.writeUInt32LE(raw.length,22);h.writeUInt16LE(name.length,26);local.push(h,name,data);
  const d=Buffer.alloc(46);d.writeUInt32LE(0x02014b50,0);d.writeUInt16LE(20,4);d.writeUInt16LE(20,6);d.writeUInt16LE(0x0800,8);d.writeUInt16LE(8,10);d.writeUInt32LE(crc,16);d.writeUInt32LE(data.length,20);d.writeUInt32LE(raw.length,24);d.writeUInt16LE(name.length,28);d.writeUInt32LE(offset,42);central.push(d,name);offset+=h.length+name.length+data.length;
 }
 const cd=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...local,cd,end]);
}
async function rowsFor(config,type,from,to,environment){
 const cfg=TYPES[type],rows=[];
 if(type==="expenses"&&environment!=="live")return{cfg,rows:[]};
 for(let offset=0;offset<10000;offset+=1000){
  const start=type==="expenses"?from.toISOString().slice(0,10):from.toISOString(),end=type==="expenses"?to.toISOString().slice(0,10):to.toISOString();
  const params={select:cfg.columns.join(","),and:"("+cfg.date+".gte."+start+","+cfg.date+".lt."+end+")",order:cfg.date+".asc",limit:"1000",offset:String(offset)};
  if(type!=="expenses")params.environment="eq."+environment;
  const q=new URLSearchParams(params);
  const batch=await rest(config,cfg.table+"?"+q);
  rows.push(...batch.map(r=>cfg.columns.map(k=>r[k]??"")));
  if(batch.length<1000)return{cfg,rows};
 }
 throw new Error("EXPORT_ROW_LIMIT_EXCEEDED");
}
async function processJob(config,job){
 const from=new Date(job.date_from),to=new Date(job.date_to),files=[],summary=["REEVIZIT FINANCE EXPORT","","Reference: "+job.export_reference,"Environment: "+job.environment,"Period: "+from.toISOString()+" through "+to.toISOString(),"Generated: "+new Date().toISOString(),"All currencies are reported separately; no FX conversion is performed.",""];
 for(const type of job.export_types){const {cfg,rows}=await rowsFor(config,type,from,to,job.environment);files.push({name:type+".csv",content:"\uFEFF"+[cfg.headers,...rows].map(r=>r.map(csvCell).join(",")).join("\r\n")+"\r\n"});summary.push(type+": "+rows.length+" rows");}
 files.push({name:"README.txt",content:summary.join("\n")},{name:"summary.pdf",content:simplePdf(summary)});
 const archive=createFinanceZipArchive(files);if(archive.length>50*1024*1024)throw new Error("EXPORT_FILE_TOO_LARGE");
 const filename="reevizit-finance-"+job.export_reference+".zip",path=job.id+"/"+filename;
 const uploaded=await fetch(config.supabaseUrl+"/storage/v1/object/"+BUCKET+"/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{...headers(config.supabaseServiceRoleKey),"content-type":"application/zip","x-upsert":"true"},body:archive,cache:"no-store"});
 if(!uploaded.ok)throw new Error("EXPORT_STORAGE_UPLOAD_FAILED");
 await rpc(config,"reevizit_complete_finance_export_job",{p_job_id:job.id,p_storage_path:path,p_file_name:filename,p_file_size_bytes:archive.length,p_content_type:"application/zip"});
}
async function cleanExpired(config){
 const q=new URLSearchParams({select:"id,storage_path",status:"eq.completed",expires_at:"lte."+new Date().toISOString(),limit:"50"});
 const jobs=await rest(config,"reevizit_finance_export_jobs?"+q);
 for(const job of jobs){if(job.storage_path){const del=await fetch(config.supabaseUrl+"/storage/v1/object/"+BUCKET+"/"+job.storage_path.split("/").map(encodeURIComponent).join("/"),{method:"DELETE",headers:headers(config.supabaseServiceRoleKey),cache:"no-store"});if(!del.ok&&del.status!==404)continue;}
  await rest(config,"reevizit_finance_export_jobs?id=eq."+job.id,{method:"PATCH",headers:{prefer:"return=minimal"},body:JSON.stringify({status:"expired",storage_path:null,updated_at:new Date().toISOString()})});
 }
}
export async function createFinanceExportJob(config,actor,types,from,to){
 const ref="RVZEXP-"+randomUUID().replace(/-/g,"").slice(0,20).toUpperCase();
 const jobs=await rest(config,"reevizit_finance_export_jobs",{method:"POST",headers:{prefer:"return=representation"},body:JSON.stringify({export_reference:ref,requested_by:actor,export_types:types,date_from:from.toISOString(),date_to:to.toISOString(),environment:config.paystackMode})});
 return jobs[0];
}
export async function getFinanceExportJob(config,id,actor){
 const q=new URLSearchParams({select:"*",id:"eq."+id,limit:"1"}),jobs=await rest(config,"reevizit_finance_export_jobs?"+q);
 const job=jobs[0];if(!job||job.requested_by!==actor)return null;
 let downloadUrl=null;
 if(job.status==="completed"&&job.expires_at&&new Date(job.expires_at)>new Date()&&job.storage_path){
  const signed=await fetch(config.supabaseUrl+"/storage/v1/object/sign/"+BUCKET+"/"+job.storage_path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:headers(config.supabaseServiceRoleKey),body:JSON.stringify({expiresIn:300}),cache:"no-store"});
  const payload=await signed.json().catch(()=>({}));if(signed.ok&&payload.signedURL)downloadUrl=payload.signedURL.startsWith("http")?payload.signedURL:config.supabaseUrl+"/storage/v1"+payload.signedURL;
 }
 return {job,download_url:downloadUrl};
}
let busy=false;
export function startFinanceExportWorker(config){
 if(!config.supabaseUrl||!config.supabaseServiceRoleKey)return()=>{};
 const run=async()=>{if(busy)return;busy=true;try{
  const claimed=await rpc(config,"reevizit_claim_finance_export_job",{});const job=Array.isArray(claimed)?claimed[0]:claimed;
  if(job?.id){try{await processJob(config,job);}catch(error){const code=String(error?.message??"EXPORT_PROCESSING_FAILED").replace(/[^A-Z0-9_]/gi,"_").slice(0,80);await rpc(config,"reevizit_fail_finance_export_job",{p_job_id:job.id,p_error_code:code}).catch(()=>{});console.error("Finance export job failed.",job.id,code);}}
  await cleanExpired(config).catch(error=>console.error("Finance export expiry cleanup failed.",error?.message));
 }catch(error){if(!String(error?.message).toLowerCase().includes("reevizit_claim_finance_export_job"))console.error("Finance export worker unavailable.",error?.message);}finally{busy=false;}};
 const timer=setInterval(()=>void run(),15000);timer.unref();void run();return()=>clearInterval(timer);
}
