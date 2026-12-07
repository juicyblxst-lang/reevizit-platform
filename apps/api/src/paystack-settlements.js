export function reconcilePaystackSettlement({providerSettlement,transactions,payments,allocatedPaymentIds=new Set()}){
 const summaries=(Array.isArray(transactions)?transactions:[]).map(tx=>({
  transaction_id:String(tx.id??""),reference:String(tx.reference??""),
  amount_minor:Number(tx.amount),fees_minor:tx.fees==null?null:Number(tx.fees),
  currency:String(tx.currency??""),status:String(tx.status??""),
  paid_at:tx.paid_at??tx.paidAt??null,
 }));
 const result={
  transactionSummaries:summaries,allocations:[],unmatched:[],
  gross_amount:null,fees_amount:null,net_amount:null,reviewReason:null,
 };
 if(providerSettlement?.status!=="success")result.reviewReason="Only successful provider settlements can be imported.";
 else if(providerSettlement?.currency!=="NGN")result.reviewReason="This accounting integration currently supports Paystack settlements in NGN only.";
 else if(!summaries.length)result.reviewReason="Paystack returned no transactions for this settlement.";
 const invalid=summaries.find(tx=>tx.status!=="success"||tx.currency!=="NGN"||
  !/^\d+$/.test(tx.transaction_id)||!tx.reference||!Number.isSafeInteger(tx.amount_minor)||tx.amount_minor<=0);
 if(!result.reviewReason&&invalid)result.reviewReason="One or more provider settlement transactions are incomplete, unsuccessful or not NGN.";
 const grossMinor=summaries.reduce((sum,tx)=>sum+(Number.isSafeInteger(tx.amount_minor)?tx.amount_minor:0),0);
 const providerGrossMinor=Number(providerSettlement?.total_processed);
 const providerFeesMinor=Number(providerSettlement?.total_fees??0);
 const providerNetMinor=Number(providerSettlement?.effective_amount);
 if(!result.reviewReason&&(!Number.isSafeInteger(providerGrossMinor)||providerGrossMinor<=0||grossMinor!==providerGrossMinor))
  result.reviewReason="The transaction gross total does not equal Paystack's settlement gross total.";
 if(!result.reviewReason&&(!Number.isSafeInteger(providerFeesMinor)||providerFeesMinor<0||
  !Number.isSafeInteger(providerNetMinor)||providerGrossMinor-providerFeesMinor!==providerNetMinor))
  result.reviewReason="Paystack's settlement gross, fees and net amounts do not reconcile.";
 result.gross_amount=Number.isSafeInteger(providerGrossMinor)?providerGrossMinor/100:grossMinor/100;
 result.fees_amount=Number.isSafeInteger(providerFeesMinor)?providerFeesMinor/100:null;
 result.net_amount=Number.isSafeInteger(providerNetMinor)?providerNetMinor/100:null;
 if(!result.reviewReason){
  const byReference=new Map();
  for(const payment of payments??[]){
   if(!payment.provider_reference)continue;
   const matches=byReference.get(payment.provider_reference)??[];
   matches.push(payment);byReference.set(payment.provider_reference,matches);
  }
  const seen=new Set();
  for(const tx of summaries){
   if(seen.has(tx.reference)){result.unmatched.push({reference:tx.reference,reason:"Duplicate provider reference within settlement"});continue;}
   seen.add(tx.reference);
   const matches=byReference.get(tx.reference)??[];
   if(matches.length!==1){result.unmatched.push({reference:tx.reference,reason:matches.length?"Multiple local payments share this reference":"No matching Reevizit payment"});continue;}
   const payment=matches[0];
   if(Math.round(Number(payment.amount_received)*100)!==tx.amount_minor){result.unmatched.push({reference:tx.reference,reason:"Provider amount does not match recorded payment"});continue;}
   if(allocatedPaymentIds.has(payment.id)){result.unmatched.push({reference:tx.reference,reason:"Payment has already been allocated to a settlement"});continue;}
   result.allocations.push({payment_id:payment.id,allocated_gross:Number(payment.amount_received)});
  }
  if(result.unmatched.length)result.reviewReason="Some settlement transactions could not be matched safely to unique, unsettled Reevizit payments.";
  if(!result.reviewReason&&Math.round(result.allocations.reduce((sum,item)=>sum+item.allocated_gross,0)*100)!==providerGrossMinor)
   result.reviewReason="Matched local payments do not add up to the provider gross amount.";
 }
 return result;
}
