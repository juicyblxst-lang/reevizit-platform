import { createHash } from "node:crypto";

function headers(key){return{apikey:key,authorization:"Bearer "+key,"content-type":"application/json"};}
async function rpc(config,name,body){
 const response=await fetch(config.supabaseUrl+"/rest/v1/rpc/"+name,{method:"POST",headers:headers(config.supabaseServiceRoleKey),body:JSON.stringify(body),cache:"no-store"});
 const payload=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error("PAYMENT_EXPIRY_RPC_FAILED:"+name);
 return payload;
}
async function rest(config,path){
 const response=await fetch(config.supabaseUrl+"/rest/v1/"+path,{headers:headers(config.supabaseServiceRoleKey),cache:"no-store"});
 const payload=await response.json().catch(()=>[]);
 if(!response.ok)throw new Error("PAYMENT_EXPIRY_QUERY_FAILED");
 return payload;
}
async function resolve(config,attempt,resolution,reason){
 return rpc(config,"reevizit_admin_resolve_expired_paystack_attempt",{
  p_attempt_id:attempt.id,p_environment:config.paystackMode,p_resolution:resolution,p_reason:reason,
 });
}
export function classifyPaystackExpiryOutcome(status){
 const normalized=String(status??"").toLowerCase();
 if(normalized==="abandoned"||normalized==="failed")return "expired";
 return "review_required";
}
async function reconcile(config,attempt){
 const url="https://api.paystack.co/transaction/verify/"+encodeURIComponent(attempt.provider_reference);
 const response=await fetch(url,{headers:{authorization:"Bearer "+config.paystackSecretKey},cache:"no-store"});
 const payload=await response.json().catch(()=>({}));
 if(response.status===404){
  await resolve(config,attempt,"expired","Paystack verification returned not found after the attempt expiry.");
  return;
 }
 if(!response.ok||payload.status!==true||!payload.data){
  if(response.status>=500||response.status===429)return;
  await resolve(config,attempt,"review_required","Paystack verification did not produce a definitive outcome.");
  return;
 }
 const data=payload.data;
 if(data.reference!==attempt.provider_reference||data.domain!==config.paystackMode||
    data.currency!=="NGN"||!/^[0-9]+$/.test(String(data.id??""))||
    !Number.isSafeInteger(Number(data.amount))||Number(data.amount)<=0){
  await resolve(config,attempt,"review_required","Paystack verification identity, environment, currency or amount was inconsistent.");
  return;
 }
 if(data.status==="success"){
  const transactionId=String(data.id);
  const eventPayload={
   p_event_id:"expiry-reconcile:charge.success:"+transactionId,
   p_event_type:"charge.success",
   p_payload_hash:createHash("sha256").update(JSON.stringify(payload)).digest("hex"),
   p_reference:attempt.provider_reference,p_transaction_id:transactionId,
   p_amount:Number(data.amount)/100,p_currency:data.currency,
   p_received_at:data.paid_at??data.transaction_date??new Date().toISOString(),
   p_success:true,p_environment:config.paystackMode,
  };
  const processed=await rpc(config,"reevizit_process_paystack_event_guarded",eventPayload);
  if(["paid","confirmed","processed","exception_review","review_required","duplicate_transaction_id_held","event_id_collision_held"].includes(processed?.status))return;
  await resolve(config,attempt,"review_required","A successful provider payment could not be conclusively reconciled into the ledger.");
  return;
 }
 const outcome=classifyPaystackExpiryOutcome(data.status);
 if(outcome==="expired"){
  await resolve(config,attempt,"expired","Paystack verification confirmed the transaction status was "+String(data.status).toLowerCase()+"; no successful payment was found.");
  return;
 }
 await resolve(config,attempt,"review_required","Paystack returned a non-final transaction status: "+String(data.status).slice(0,80));
}
let busy=false;
export function startPaystackExpiryWorker(config){
 if(!config.supabaseUrl||!config.supabaseServiceRoleKey||!config.paystackSecretKey)return()=>{};
 const run=async()=>{
  if(busy)return;busy=true;
  try{
   const params=new URLSearchParams({
    select:"id,provider_reference,amount,currency,status,expires_at,environment,provider_initialization_state,provider_initialization_lease_until",
    provider:"eq.paystack",environment:"eq."+config.paystackMode,
    status:"in.(created,pending,failed)",expires_at:"lte."+new Date().toISOString(),
    order:"expires_at.asc",limit:"25",
   });
   const attempts=await rest(config,"reevizit_payment_attempts?"+params);
   for(const attempt of attempts){
    if(attempt.provider_initialization_state==="in_progress"&&attempt.provider_initialization_lease_until&&
       new Date(attempt.provider_initialization_lease_until)>new Date())continue;
    try{await reconcile(config,attempt);}
    catch(error){console.error("Paystack expiry reconciliation deferred.",attempt.id,error?.message);}
   }
  }catch(error){console.error("Paystack expiry worker unavailable.",error?.message);}
  finally{busy=false;}
 };
 const timer=setInterval(()=>void run(),60000);timer.unref();void run();return()=>clearInterval(timer);
}
