"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import styles from "../admin.module.css";

type CurrencySummary = {currency:string;received:number;refunded:number;expenses:number;net_recorded_cash:number;outstanding:number};
type Expense = {id:string;expense_reference:string;description:string;category:string;currency:string;amount:number;incurred_at:string;payment_status?:string;payment_method?:string|null};
type Exception = {id:string;exception_type:string;status:string;currency:string|null;amount_difference:number|null;note:string|null;created_at:string;invoice_id:string|null;payment_id:string|null;consultation_id?:string|null;commitment_allocated_amount?:number;held_amount?:number|null};
type Payment = {id:string;provider:string;provider_reference:string;invoice_id:string|null;consultation_id:string|null;currency:string;amount_received:number;amount_applied:number;status:string;received_at:string};
type PaystackVerification = {id:string;provider_event_id:string;event_type:string;provider_reference:string;provider_transaction_id:string|null;amount:number;currency:string;received_at:string;created_at:string};
type Receipt = {id:string;receipt_number:string;payment_id:string;invoice_id:string|null;consultation_id:string|null;currency:string;amount:number;issued_at:string};
type Consultation = {id:string;reference:string;client_email:string;payment_status:string;credit_status:string;commitment_fee_usd:number;commitment_fee_ngn:number;starting_value_usd:number};
type Refund = {id:string;payment_id:string;provider:string;provider_refund_reference?:string|null;payment_method?:string|null;external_reference?:string|null;currency:string;amount:number;status:string;reason:string;created_at:string;resolved_at?:string|null};
type FxRate = {id:string;rate:number;source:string;observed_at:string;recorded_at:string;is_admin_override:boolean};
type Reconciliation = {status:string;generated_at:string;summary:Record<string,number>;discrepancies:Array<{type:string;reference:string;currency:string;recorded_amount:number;expected_amount:number;detail:string}>};
type Accounting = {integrity?:{status:string;generated_at:string;ledger_enabled_at:string;checks:Record<string,number>;currency_balances:Array<{currency:string;debits:number;credits:number;difference:number;balanced:boolean}>};trial_balance:Array<{account_code:string;account_name:string;account_type:string;currency:string;debit_total:number;credit_total:number;normal_balance_amount:number}>;profit_and_loss:Array<{currency:string;revenue:number;expenses:number;net_income:number}>;journals:Array<{id:string;entry_number:string;source_type:string;source_event:string;description:string;currency:string;status:string;effective_at:string}>};
type BankReconciliation = {imports:any[];lines:any[];settlements:any[];settlement_ingestions:any[]};
type CashFlowReport = {from:string;to:string;opening_balance_note:string;currencies:Array<{currency:string;opening_ledger_balance:number;cash_inflows:number;cash_outflows:number;net_cash_movement:number;closing_ledger_balance:number}>;categories:Array<{currency:string;category:string;inflows:number;outflows:number;net_movement:number}>;monthly:Array<{currency:string;month:string;category:string;inflows:number;outflows:number;net_movement:number}>};
type ReconciliationRun = {id:string;reconciliation_day:string;run_at:string;status:string;report:Record<string,any>};
type FinanceExportJob = {id:string;export_reference:string;status:string;attempts:number;file_name?:string|null;file_size_bytes?:number|null;expires_at?:string|null;error_code?:string|null;created_at:string;completed_at?:string|null};

async function api(path:string,init:RequestInit={}) {
 const response=await fetch("/api/v1/admin"+path,{...init,credentials:"include",cache:"no-store",headers:{"content-type":"application/json",...init.headers}});
 const body=await response.json().catch(()=>({}));
 if(!response.ok) throw new Error(body?.error?.message??"The request could not be completed.");
 return body;
}
const money=(amount:number,currency:string)=>currency==="USDT"?"USDT "+(Number(amount)||0).toLocaleString("en-NG",{minimumFractionDigits:2,maximumFractionDigits:2}):new Intl.NumberFormat("en-NG",{style:"currency",currency,maximumFractionDigits:2}).format(Number(amount)||0);

function parseStatementCsv(input:string){
 const rows:string[][]=[];let row:string[]=[];let field="";let quoted=false;
 for(let i=0;i<input.length;i++){
  const ch=input[i];
  if(quoted){
   if(ch==='"'&&input[i+1]==='"'){field+='"';i++;}
   else if(ch==='"')quoted=false;
   else field+=ch;
  }else if(ch==='"')quoted=true;
  else if(ch===","){row.push(field);field="";}
  else if(ch==="\\n"||ch==="\\r"){
   if(ch==="\\r"&&input[i+1]==="\\n")i++;
   row.push(field);field="";if(row.some(x=>x.trim()))rows.push(row);row=[];
  }else field+=ch;
 }
 if(quoted)throw new Error("The CSV contains an unclosed quoted field.");
 row.push(field);if(row.some(x=>x.trim()))rows.push(row);
 if(rows.length<2)throw new Error("Add a CSV header and at least one statement row.");
 const headers=rows[0].map(x=>x.trim().toLowerCase());
 const dateIndex=headers.indexOf("transaction_date"),directionIndex=headers.indexOf("direction"),amountIndex=headers.indexOf("amount");
 if(dateIndex<0||directionIndex<0||amountIndex<0)throw new Error("CSV needs transaction_date, direction and amount columns.");
 const index=(name:string)=>headers.indexOf(name);
 return rows.slice(1).map((values,i)=>{
  const get=(key:string)=>{const at=index(key);return at<0?"":(values[at]??"").trim();};
  const transactionDate=values[dateIndex]?.trim()??"";
  const direction=values[directionIndex]?.trim().toLowerCase()??"";
  const amount=Number(values[amountIndex]);
  if(!Number.isFinite(Date.parse(transactionDate))||!["credit","debit"].includes(direction)||!Number.isFinite(amount)||amount<=0)
   throw new Error("Invalid transaction date, direction or amount on CSV row "+(i+2)+".");
  return {transaction_date:new Date(transactionDate).toISOString(),direction,amount,
   reference:get("reference")||null,description:get("description")||null,
   external_transaction_id:get("external_transaction_id")||null};
 });
}

export default function AdminFinancePage(){
 const [summary,setSummary]=useState<CurrencySummary[]>([]);
 const [expenses,setExpenses]=useState<Expense[]>([]);
 const [exceptions,setExceptions]=useState<Exception[]>([]);
 const [invoices,setInvoices]=useState<any[]>([]);
 const [payments,setPayments]=useState<Payment[]>([]);
 const [paystackVerifications,setPaystackVerifications]=useState<PaystackVerification[]>([]);
 const [receipts,setReceipts]=useState<Receipt[]>([]);
 const [consultations,setConsultations]=useState<Consultation[]>([]);
 const [refunds,setRefunds]=useState<Refund[]>([]);
 const [fxRates,setFxRates]=useState<FxRate[]>([]);
 const [reconciliation,setReconciliation]=useState<Reconciliation|null>(null);
 const [accounting,setAccounting]=useState<Accounting|null>(null);
 const [accountingReports,setAccountingReports]=useState<any|null>(null);
 const [bankReconciliation,setBankReconciliation]=useState<BankReconciliation|null>(null);
 const [reconciliationRuns,setReconciliationRuns]=useState<ReconciliationRun[]>([]);
 const [cashFlow,setCashFlow]=useState<CashFlowReport|null>(null);
 const [settlementSync,setSettlementSync]=useState<{settlements_found:number;results:Array<{provider_settlement_id:string;settlement_reference:string;status:string;transaction_count?:number;matched_count?:number;unmatched_count?:number;review_reason?:string}>}|null>(null);
 const [settlementReviewReasons,setSettlementReviewReasons]=useState<Record<string,string>>({});
 const [fxRate,setFxRate]=useState("");
 const [fxSource,setFxSource]=useState("");
 const [fxObserved,setFxObserved]=useState(new Date().toISOString().slice(0,16));
 const [fxOverride,setFxOverride]=useState(false);
 const [refundAmounts,setRefundAmounts]=useState<Record<string,string>>({});
 const [refundReasons,setRefundReasons]=useState<Record<string,string>>({});
 const [refundKeys,setRefundKeys]=useState<Record<string,string>>({});
 const [manualRefundAmounts,setManualRefundAmounts]=useState<Record<string,string>>({});
 const [manualRefundMethods,setManualRefundMethods]=useState<Record<string,string>>({});
 const [manualRefundReferences,setManualRefundReferences]=useState<Record<string,string>>({});
 const [manualRefundReasons,setManualRefundReasons]=useState<Record<string,string>>({});
 const [manualRefundDates,setManualRefundDates]=useState<Record<string,string>>({});
 const [manualRefundKeys,setManualRefundKeys]=useState<Record<string,string>>({});
 const [from,setFrom]=useState(new Date(new Date().getFullYear(),0,1).toISOString().slice(0,10));
 const [to,setTo]=useState(new Date().toISOString().slice(0,10));
 const [description,setDescription]=useState("");
 const [category,setCategory]=useState("");
 const [currency,setCurrency]=useState("NGN");
 const [amount,setAmount]=useState("");
 const [incurredAt,setIncurredAt]=useState(new Date().toISOString().slice(0,10));
 const [notes,setNotes]=useState("");
 const [selectedInvoice,setSelectedInvoice]=useState("");
 const [paymentAmount,setPaymentAmount]=useState("");
 const [paymentAttemptKey,setPaymentAttemptKey]=useState<string|null>(null);
 const [manualInvoice,setManualInvoice]=useState("");
 const [manualAmount,setManualAmount]=useState("");
 const [manualCurrency,setManualCurrency]=useState("NGN");
 const [manualMethod,setManualMethod]=useState("bank_transfer");
 const [manualReference,setManualReference]=useState("");
 const [manualReceivedAt,setManualReceivedAt]=useState(new Date().toISOString().slice(0,16));
 const [manualNotes,setManualNotes]=useState("");
 const [manualPaymentKey,setManualPaymentKey]=useState<string|null>(null);
 const [statementAccount,setStatementAccount]=useState("1010");
 const [statementCurrency,setStatementCurrency]=useState("NGN");
 const [statementFrom,setStatementFrom]=useState(new Date().toISOString().slice(0,10));
 const [statementTo,setStatementTo]=useState(new Date().toISOString().slice(0,10));
 const [statementFilename,setStatementFilename]=useState("");
 const [statementOpeningBalance,setStatementOpeningBalance]=useState("");
 const [statementClosingBalance,setStatementClosingBalance]=useState("");
 const [statementCsv,setStatementCsv]=useState("");
 const [statementIgnoreNotes,setStatementIgnoreNotes]=useState<Record<string,string>>({});
 const [statementMatchTargets,setStatementMatchTargets]=useState<Record<string,string>>({});
 const [settlementReference,setSettlementReference]=useState("");
 const [settlementGross,setSettlementGross]=useState("");
 const [settlementFees,setSettlementFees]=useState("");
 const [settlementDate,setSettlementDate]=useState(new Date().toISOString().slice(0,16));
 const [settlementBankReference,setSettlementBankReference]=useState("");
 const [settlementAllocations,setSettlementAllocations]=useState("");
 const [expenseMethods,setExpenseMethods]=useState<Record<string,string>>({});
 const [expenseReferences,setExpenseReferences]=useState<Record<string,string>>({});
 const [checkoutUrl,setCheckoutUrl]=useState("");
 const [exceptionNotes,setExceptionNotes]=useState<Record<string,string>>({});
 const [exceptionAllocationAmounts,setExceptionAllocationAmounts]=useState<Record<string,string>>({});
 const [exceptionAllocationTargets,setExceptionAllocationTargets]=useState<Record<string,string>>({});
 const [exceptionAllocationKeys,setExceptionAllocationKeys]=useState<Record<string,string>>({});
 const [commitmentAllocationKeys,setCommitmentAllocationKeys]=useState<Record<string,string>>({});
 const [consultationTopupKeys,setConsultationTopupKeys]=useState<Record<string,string>>({});
 const [forfeitNotes,setForfeitNotes]=useState<Record<string,string>>({});
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [exportJob,setExportJob]=useState<{job:FinanceExportJob;download_url:string|null}|null>(null);
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);

 const load=useCallback(async()=>{
  const [finance,expenseData,exceptionData,invoiceData,paymentData,receiptData,refundData,fxData,reconciliationData,consultationData,accountingData,bankData,reconciliationRunData,reportData,cashFlowData,verificationData]=await Promise.all([
   api("/finance/summary?from="+encodeURIComponent(new Date(from+"T00:00:00.000Z").toISOString())+"&to="+encodeURIComponent(new Date(new Date(to+"T00:00:00.000Z").getTime()+86400000).toISOString())),
   api("/finance/expenses?limit=50"),api("/finance/exceptions"),api("/invoices?limit=50"),api("/finance/payments"),api("/finance/receipts"),api("/finance/refunds"),api("/finance/fx-rates"),api("/finance/reconciliation"),api("/consultations?limit=100"),api("/finance/accounting"),api("/finance/bank-statements"),api("/finance/accounting/reconciliation-runs"),api("/finance/accounting/reports?as_of="+encodeURIComponent(to)),api("/finance/cash-flow?from="+encodeURIComponent(from)+"&to="+encodeURIComponent(to)),api("/finance/paystack-verifications")
  ]);
  setSummary(finance.summary?.currencies??[]);setExpenses(expenseData.expenses??[]);setExceptions(exceptionData.exceptions??[]);setInvoices(invoiceData.invoices??[]);setPayments(paymentData.payments??[]);setPaystackVerifications(verificationData.verifications??[]);setReceipts(receiptData.receipts??[]);setConsultations(consultationData.consultations??[]);setRefunds(refundData.refunds??[]);setFxRates(fxData.rates??[]);setReconciliation(reconciliationData.reconciliation??null);setAccounting(accountingData);setBankReconciliation(bankData);setReconciliationRuns(reconciliationRunData.runs??[]);setAccountingReports(reportData);setCashFlow(cashFlowData.report??null);
 },[from,to]);
 useEffect(()=>{setLoading(true);load().catch(e=>setError(e.message)).finally(()=>setLoading(false));},[load]);
 useEffect(()=>{
  if(!exportJob||!["queued","running"].includes(exportJob.job.status))return;
  const timer=setInterval(()=>{api("/finance/export-jobs/"+exportJob.job.id).then(result=>setExportJob(result)).catch(e=>setError(e.message));},4000);
  return()=>clearInterval(timer);
 },[exportJob?.job.id,exportJob?.job.status]);

 async function run(action:()=>Promise<void>){
  setBusy(true);setError("");setNotice("");
  try{await action();await load();}
  catch(e){setError(e instanceof Error?e.message:"The operation failed.");}
  finally{setBusy(false);}
 }

 async function createFinanceExportBundle(){
  await run(async()=>{
   const result=await api("/finance/export-jobs",{method:"POST",body:JSON.stringify({
    types:["payments","refunds","expenses","invoices","receipts"],
    from:new Date(from+"T00:00:00.000Z").toISOString(),
    to:new Date(new Date(to+"T00:00:00.000Z").getTime()+86400000).toISOString()
   })});
   setExportJob({job:result.job,download_url:null});
   setNotice("Finance export queued. You can leave this page while the ZIP is generated.");
  });
 }
 async function addExpense(e:FormEvent){
  e.preventDefault();
  await run(async()=>{await api("/finance/expenses",{method:"POST",body:JSON.stringify({description,category,currency,amount:Number(amount),incurred_at:incurredAt,notes:notes||null})});setDescription("");setCategory("");setAmount("");setNotes("");setNotice("Expense recorded.");});
 }
 async function createPaymentAttempt(e:FormEvent){
  e.preventDefault();
  const key=paymentAttemptKey??crypto.randomUUID();
  setPaymentAttemptKey(key);
  await run(async()=>{
   const result=await api("/invoices/"+selectedInvoice+"/payment-attempts",{method:"POST",headers:{"idempotency-key":key},body:JSON.stringify({amount:Number(paymentAmount)})});
   setCheckoutUrl(result.checkout_url);setPaymentAttemptKey(null);setNotice("Paystack checkout initialized. The invoice will update only after a verified webhook.");
  });
 }
 async function syncPaystackSettlements(){
  await run(async()=>{
   const result=await api("/finance/paystack-settlements/sync",{method:"POST",body:JSON.stringify({from,to})});
   setSettlementSync(result);
   const recorded=result.results?.filter((item:any)=>item.status==="recorded").length??0;
   const review=result.results?.filter((item:any)=>item.status==="needs_review").length??0;
   setNotice("Paystack sync complete: "+recorded+" settlement(s) recorded; "+review+" require review.");
  });
 }
 async function skipSettlementIngestion(id:string){
  const reason=(settlementReviewReasons[id]??"").trim();
  if(reason.length<5)return;
  await run(async()=>{
   await api("/finance/paystack-settlement-ingestions/"+id+"/skip",{method:"POST",body:JSON.stringify({reason})});
   setSettlementReviewReasons(current=>{const next={...current};delete next[id];return next;});
   setNotice("Settlement exception closed as skipped. No accounting entry was created.");
  });
 }
 async function recordSettlement(e:FormEvent){
  e.preventDefault();
  await run(async()=>{
   let allocations:any[];
   try{allocations=JSON.parse(settlementAllocations);}catch{throw new Error("Payment allocations must be valid JSON.");}
   if(!Array.isArray(allocations)||!allocations.length)throw new Error("Add at least one payment allocation.");
   await api("/finance/paystack-settlements",{method:"POST",body:JSON.stringify({
    settlement_reference:settlementReference,gross_amount:Number(settlementGross),fees_amount:Number(settlementFees),
    settled_at:new Date(settlementDate).toISOString(),bank_reference:settlementBankReference||null,
    payment_allocations:allocations
   })});
   setSettlementReference("");setSettlementGross("");setSettlementFees("");setSettlementBankReference("");setSettlementAllocations("");
   setNotice("Paystack settlement recorded and posted to the accounting ledger.");
  });
 }
 async function importStatement(e:FormEvent){
  e.preventDefault();
  await run(async()=>{
   const lines=parseStatementCsv(statementCsv);
   const imported=await api("/finance/bank-statements",{method:"POST",body:JSON.stringify({
    account_code:statementAccount,currency:statementCurrency,statement_from:statementFrom,
    statement_to:statementTo,source_filename:statementFilename||null,
    opening_balance:statementOpeningBalance===""?null:Number(statementOpeningBalance),
    closing_balance:statementClosingBalance===""?null:Number(statementClosingBalance),lines
   })});
   const result=imported.result??{};
   setStatementCsv("");setStatementFilename("");setStatementOpeningBalance("");setStatementClosingBalance("");
   setNotice("Statement imported: "+Number(result.inserted_lines??0)+" new rows; "+Number(result.skipped_duplicates??0)+" duplicate rows skipped.");
  });
 }
 async function autoMatchStatementLine(id:string){
  await run(async()=>{
   await api("/finance/statement-lines/"+id+"/auto-match",{method:"POST",body:"{}"});
   setNotice("Statement line matched to its exact financial reference.");
  });
 }
 async function ignoreStatementLine(id:string){
  const reason=(statementIgnoreNotes[id]??"").trim();
  if(reason.length<5)return;
  await run(async()=>{
   await api("/finance/statement-lines/"+id+"/ignore",{method:"POST",body:JSON.stringify({reason})});
   setStatementIgnoreNotes(current=>{const next={...current};delete next[id];return next;});
   setNotice("Unrelated statement line ignored with an audit reason.");
  });
 }
 async function manuallyMatchStatementLine(id:string){
  const target=statementMatchTargets[id]??"";
  const [kind,targetId]=target.split(":");
  if(!targetId)return;
  const payload=kind==="payment"?{payment_id:targetId}:kind==="refund"?{refund_id:targetId}:kind==="settlement"?{settlement_id:targetId}:null;
  if(!payload)return;
  await run(async()=>{
   await api("/finance/statement-lines/"+id+"/match",{method:"POST",body:JSON.stringify(payload)});
   setStatementMatchTargets(current=>{const next={...current};delete next[id];return next;});
   setNotice("Statement line manually matched to the selected verified record.");
  });
 }
 async function confirmPaystackVerification(item:PaystackVerification){
  const approved=window.confirm("Confirm receipt of "+money(Number(item.amount),item.currency)+" for reference "+item.provider_reference+"? This will post the payment to the invoice and accounting ledger.");
  if(!approved)return;
  await run(async()=>{
   await api("/finance/paystack-verifications/"+item.id+"/confirm",{method:"POST",body:"{}"});
   setPaystackVerifications(current=>current.filter(row=>row.id!==item.id));
   await load();
   setNotice("Paystack receipt confirmed by owner and posted to the invoice ledger.");
  });
 }
 async function recordManualPayment(e:FormEvent){
  e.preventDefault();
  const idempotencyKey=manualPaymentKey??crypto.randomUUID();
  setManualPaymentKey(idempotencyKey);
  await run(async()=>{
   await api("/finance/manual-payments",{method:"POST",headers:{"idempotency-key":idempotencyKey},body:JSON.stringify({
    invoice_id:manualInvoice,amount:Number(manualAmount),currency:manualCurrency,method:manualMethod,
    reference:manualReference||null,received_at:new Date(manualReceivedAt).toISOString(),notes:manualNotes||null
   })});
   setManualPaymentKey(null);
   setManualAmount("");setManualReference("");setManualNotes("");
   setNotice("Manual payment recorded and official receipt issued.");
  });
 }
 async function updateExpenseStatus(id:string,status:"unpaid"|"paid"){
  await run(async()=>{
   await api("/finance/expenses/"+id+"/payment-status",{method:"POST",body:JSON.stringify({
    payment_status:status,payment_method:status==="paid"?(expenseMethods[id]??"bank_transfer"):null,
    payment_reference:status==="paid"?(expenseReferences[id]??null):null,
    paid_at:status==="paid"?new Date().toISOString():null
   })});
   setNotice("Expense accounting status updated.");
  });
 }
 async function recordFx(e:FormEvent){
  e.preventDefault();
  await run(async()=>{await api("/finance/fx-rates",{method:"POST",body:JSON.stringify({rate:Number(fxRate),source:fxSource,observed_at:new Date(fxObserved).toISOString(),is_override:fxOverride})});setFxRate("");setFxSource("");setFxOverride(false);setNotice("FX rate recorded. New USD quote/invoice issues will snapshot the latest recorded rate.");});
 }
 async function requestRefund(payment:Payment){
  const amount=Number(refundAmounts[payment.id]);
  const reason=refundReasons[payment.id]??"";
  if(!Number.isFinite(amount)||amount<=0||!reason.trim()) throw new Error("Enter a valid refund amount and reason.");
  const idempotencyKey=refundKeys[payment.id]??crypto.randomUUID();setRefundKeys(current=>({...current,[payment.id]:idempotencyKey}));
  await run(async()=>{await api("/payments/"+payment.id+"/refunds",{method:"POST",headers:{"idempotency-key":idempotencyKey},body:JSON.stringify({amount,reason})});setRefundKeys(current=>{const next={...current};delete next[payment.id];return next;});setNotice("Refund request submitted to Paystack.");});
 }
 async function recordManualRefund(payment:Payment){
  const amount=Number(manualRefundAmounts[payment.id]);
  const reason=(manualRefundReasons[payment.id]??"").trim();
  const method=manualRefundMethods[payment.id]??(payment.currency==="USDT"?"crypto":"bank_transfer");
  const refundedAt=manualRefundDates[payment.id]??new Date().toISOString().slice(0,16);
  if(!Number.isFinite(amount)||amount<=0||reason.length<3)throw new Error("Enter a valid offline refund amount and reason.");
  const idempotencyKey=manualRefundKeys[payment.id]??crypto.randomUUID();
  setManualRefundKeys(current=>({...current,[payment.id]:idempotencyKey}));
  await run(async()=>{
   await api("/finance/manual-refunds",{method:"POST",headers:{"idempotency-key":idempotencyKey},body:JSON.stringify({
    payment_id:payment.id,amount,method,external_reference:manualRefundReferences[payment.id]||null,
    reason,refunded_at:new Date(refundedAt).toISOString()
   })});
   for(const setter of [setManualRefundAmounts,setManualRefundReferences,setManualRefundReasons,setManualRefundDates,setManualRefundKeys]){
    setter(current=>{const next={...current};delete next[payment.id];return next;});
   }
   setManualRefundMethods(current=>{const next={...current};delete next[payment.id];return next;});
   setNotice("Offline refund recorded, invoice balance updated and accounting entry posted.");
  });
 }
 async function resolveException(id:string,status:"resolved"|"dismissed"){
  await run(async()=>{await api("/finance/exceptions/"+id,{method:"POST",body:JSON.stringify({status,note:exceptionNotes[id]??""})});setNotice("Exception updated.");});
 }
 async function createConsultationTopup(item:Exception){
  const idempotencyKey=consultationTopupKeys[item.id]??crypto.randomUUID();
  setConsultationTopupKeys(current=>({...current,[item.id]:idempotencyKey}));
  await run(async()=>{
   const result=await api("/consultations/"+item.consultation_id+"/payment-topup-attempts",{method:"POST",headers:{"idempotency-key":idempotencyKey},body:"{}"});
   setCheckoutUrl(result.checkout_url);
   setConsultationTopupKeys(current=>{const next={...current};delete next[item.id];return next;});
   setNotice("Paystack top-up initialized for the outstanding commitment balance. Share the checkout link with the client.");
  });
 }
 async function allocateConsultationCommitment(item:Exception){
  const note=(exceptionNotes[item.id]??"").trim();
  if(note.length<5)return;
  const idempotencyKey=commitmentAllocationKeys[item.id]??crypto.randomUUID();
  setCommitmentAllocationKeys(current=>({...current,[item.id]:idempotencyKey}));
  await run(async()=>{
   const result=await api("/finance/exceptions/"+item.id+"/allocate-commitment",{method:"POST",headers:{"idempotency-key":idempotencyKey},body:JSON.stringify({note})});
   setCommitmentAllocationKeys(current=>{const next={...current};delete next[item.id];return next;});
   setNotice(Number(result.remaining_held??0)>0.01?"Commitment allocated and receipt issued. The excess remains held as unapplied client funds.":"Commitment allocated and the exception resolved.");
  });
 }
 async function allocateExceptionFunds(item:Exception){
  const targetInvoiceId=exceptionAllocationTargets[item.id]??item.invoice_id??"";
  const amount=Number(exceptionAllocationAmounts[item.id]);
  const note=(exceptionNotes[item.id]??"").trim();
  if(!targetInvoiceId||!Number.isFinite(amount)||amount<=0||note.length<5)return;
  const idempotencyKey=exceptionAllocationKeys[item.id]??crypto.randomUUID();
  setExceptionAllocationKeys(current=>({...current,[item.id]:idempotencyKey}));
  await run(async()=>{
   const result=await api("/finance/exceptions/"+item.id+"/allocate",{method:"POST",headers:{"idempotency-key":idempotencyKey},body:JSON.stringify({target_invoice_id:targetInvoiceId,amount,note})});
   setExceptionAllocationKeys(current=>{const next={...current};delete next[item.id];return next;});
   setExceptionAllocationAmounts(current=>{const next={...current};delete next[item.id];return next;});
   setNotice(Number(result.remaining_held??0)>0.01?"Funds partially allocated; the remaining amount stays held for review.":"Held funds fully allocated and the exception resolved.");
  });
 }
 async function forfeitCommitment(item:Consultation){
  const note=(forfeitNotes[item.id]??"").trim();
  if(note.length<5)return;
  if(!window.confirm("Forfeit this non-refundable commitment and recognize it as income? This action is permanent."))return;
  await run(async()=>{
   await api("/consultations/"+item.id+"/forfeit-commitment",{method:"POST",body:JSON.stringify({note})});
   setForfeitNotes(current=>{const next={...current};delete next[item.id];return next;});
   setNotice("Commitment forfeiture recorded in the accounting ledger.");
  });
 }

 return <main className={styles.dashboard}><section className={styles.main}>
  <header className={styles.topbar}><a href="/admin">← Inquiries</a><span>ADMINISTRATION / FINANCE</span></header>
  <div className={styles.pageIntro}><div><p className={styles.eyebrow}>REEVIZIT FINANCE</p><h1>Financial <em>control.</em></h1><p>Recorded receipts, refunds, expenses, outstanding invoices and payment exceptions. NGN, USD and USDT remain separate.</p></div></div>
  {error&&<p className={styles.errorNotice} role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}{checkoutUrl&&<p><a href={checkoutUrl} target="_blank" rel="noreferrer">Open Paystack checkout</a></p>}
  <section className={styles.financeCard}>
   <h2>Paystack receipts awaiting owner confirmation</h2>
   <p>A successful provider webhook is recorded as evidence only. It does not settle an invoice or issue a receipt until you verify and confirm it here.</p>
   {paystackVerifications.length===0?<p>No invoice payments are awaiting confirmation.</p>:<table className={styles.financeTable}><thead><tr><th>Received</th><th>Reference</th><th>Provider transaction</th><th>Amount</th><th>Action</th></tr></thead><tbody>
    {paystackVerifications.map(item=><tr key={item.id}><td>{new Date(item.received_at).toLocaleString()}</td><td>{item.provider_reference}</td><td>{item.provider_transaction_id??"—"}</td><td>{money(Number(item.amount),item.currency)}</td><td><button type="button" disabled={busy} onClick={()=>void confirmPaystackVerification(item)}>Verify and confirm</button></td></tr>)}
   </tbody></table>}
  </section>
  <section className={styles.financeCard}>
   <h2>Reporting period</h2><div className={styles.financeActions}><label>From <input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To <input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><button type="button" disabled={busy} onClick={()=>void run(async()=>{await load();setNotice("Finance summary refreshed.");})}>Refresh</button></div>
   <div className={styles.financeActions}><a href={"/api/v1/admin/finance/export?type=payments&from="+encodeURIComponent(new Date(from+"T00:00:00.000Z").toISOString())+"&to="+encodeURIComponent(new Date(new Date(to+"T00:00:00.000Z").getTime()+86400000).toISOString())}>Export payments CSV</a><a href={"/api/v1/admin/finance/export?type=refunds&from="+encodeURIComponent(new Date(from+"T00:00:00.000Z").toISOString())+"&to="+encodeURIComponent(new Date(new Date(to+"T00:00:00.000Z").getTime()+86400000).toISOString())}>Export refunds CSV</a><a href={"/api/v1/admin/finance/export?type=expenses&from="+encodeURIComponent(from)+"&to="+encodeURIComponent(new Date(new Date(to+"T00:00:00.000Z").getTime()+86400000).toISOString().slice(0,10))}>Export expenses CSV</a><a href={"/api/v1/admin/finance/export?type=invoices&from="+encodeURIComponent(new Date(from+"T00:00:00.000Z").toISOString())+"&to="+encodeURIComponent(new Date(new Date(to+"T00:00:00.000Z").getTime()+86400000).toISOString())}>Export invoices CSV</a><a href={"/api/v1/admin/finance/export?type=receipts&from="+encodeURIComponent(new Date(from+"T00:00:00.000Z").toISOString())+"&to="+encodeURIComponent(new Date(new Date(to+"T00:00:00.000Z").getTime()+86400000).toISOString())}>Export receipts CSV</a><button type="button" disabled={busy} onClick={()=>void createFinanceExportBundle()}>Generate full ZIP export</button></div>{exportJob&&<p role="status">Export {exportJob.job.export_reference}: {exportJob.job.status.replaceAll("_"," ")} · Attempt {exportJob.job.attempts}/3 {exportJob.download_url&&exportJob.job.status==="completed"?<>· <a href={exportJob.download_url}>Download ZIP</a></>:null}{exportJob.job.status==="failed"?" · Processing failed after three attempts. Create a new export to retry.":null}{exportJob.job.status==="completed"&&exportJob.job.expires_at?" · Expires "+new Date(exportJob.job.expires_at).toLocaleString():null}</p>}
  </section>
  {loading?<p className={styles.emptyState}>Loading financial records…</p>:<>
   {reconciliation&&<section className={styles.financeCard} aria-live="polite">
   <h2>Financial reconciliation</h2>
   <p><strong>{reconciliation.status==="reconciled"?"Ledger checks passed":reconciliation.status==="no_activity"?"No financial activity yet":"Review required"}</strong> · Generated {new Date(reconciliation.generated_at).toLocaleString()}</p>
   <div className={styles.financeGrid}>
    {Object.entries(reconciliation.summary).map(([key,value])=><div className={styles.financeMetric} key={key}><span>{key.replaceAll("_"," ")}</span><strong>{value}</strong></div>)}
   </div>
   {reconciliation.discrepancies.length>0&&<table className={styles.financeTable}><thead><tr><th>Check</th><th>Reference</th><th>Recorded</th><th>Expected</th><th>Details</th></tr></thead><tbody>{reconciliation.discrepancies.map((item,index)=><tr key={item.type+item.reference+index}><td>{item.type.replaceAll("_"," ")}</td><td>{item.reference}</td><td>{money(Number(item.recorded_amount),item.currency)}</td><td>{money(Number(item.expected_amount),item.currency)}</td><td>{item.detail}</td></tr>)}</tbody></table>}
   </section>}
  <div className={styles.financeGrid}>{summary.map(item=><section className={styles.financeCard} key={item.currency}>
    <h2>{item.currency} position</h2>
    <div className={styles.financeMetric}><span>Received</span><strong>{money(item.received,item.currency)}</strong></div>
    <div className={styles.financeMetric}><span>Refunds</span><strong>{money(item.refunded,item.currency)}</strong></div>
    <div className={styles.financeMetric}><span>Expenses</span><strong>{money(item.expenses,item.currency)}</strong></div>
    <div className={styles.financeMetric}><span>Net recorded cash</span><strong>{money(item.net_recorded_cash,item.currency)}</strong></div>
    <div className={styles.financeMetric}><span>Outstanding invoices</span><strong>{money(item.outstanding,item.currency)}</strong></div>
   </section>)}</div>

   <section className={styles.financeCard}>
    <h2>Bank statement reconciliation</h2>
    <p>Import a CSV statement, then match exact amount, currency and reference against receipts, refunds or Paystack settlement deposits. Re-imported rows with a bank-supplied external transaction ID are deduplicated per account; rows without one remain available for manual review.</p>
    <form className={styles.financeForm} onSubmit={importStatement}>
     <label>Bank account<select value={statementAccount} onChange={e=>{setStatementAccount(e.target.value);setStatementCurrency(e.target.value==="6010"||e.target.value==="6000"?"USD":e.target.value==="10010"||e.target.value==="10000"?"USDT":"NGN");}}>
      <option value="1010">Bank · NGN</option><option value="1000">Cash · NGN</option><option value="6010">Bank · USD</option><option value="6000">Cash · USD</option><option value="10010">Bank · USDT</option><option value="10000">Cash · USDT</option>
     </select></label>
     <label>Currency<select value={statementCurrency} onChange={e=>setStatementCurrency(e.target.value)}><option>NGN</option><option>USD</option><option>USDT</option></select></label>
     <label>Statement start<input type="date" value={statementFrom} onChange={e=>setStatementFrom(e.target.value)}/></label>
     <label>Statement end<input type="date" value={statementTo} onChange={e=>setStatementTo(e.target.value)}/></label>
     <label>Source filename<input maxLength={255} value={statementFilename} onChange={e=>setStatementFilename(e.target.value)} placeholder="e.g. December statement.csv"/></label>
     <label>Opening balance (optional)<input type="number" step="0.01" value={statementOpeningBalance} onChange={e=>setStatementOpeningBalance(e.target.value)} placeholder="Balance at statement start"/></label>
     <label>Closing balance (optional)<input type="number" step="0.01" value={statementClosingBalance} onChange={e=>setStatementClosingBalance(e.target.value)} placeholder="Balance at statement end"/></label>
     <label>Statement CSV<textarea required rows={7} value={statementCsv} onChange={e=>setStatementCsv(e.target.value)} placeholder={"transaction_date,direction,amount,reference,description,external_transaction_id\\n2026-12-01T10:00:00Z,credit,25000,REF123,Client transfer,TX123"}/></label>
     <p className={styles.authFoot}>Required columns: transaction_date, direction (credit/debit), amount. Optional: reference, description, external_transaction_id. Enter both opening and closing balances to compare the statement closing balance against the ledger.</p>
     <button className={styles.primaryButton} disabled={busy||!statementCsv.trim()}>Import statement CSV</button>
    </form>
    {bankReconciliation&&<>
     <h3>Import settlements from Paystack</h3>
     <p>Fetches successful NGN settlements and their transaction lists directly from Paystack. A settlement is posted only when every provider transaction maps to one unique Reevizit payment for the exact gross amount. Anything else is retained in the review register.</p>
     <button type="button" className={styles.primaryButton} disabled={busy} onClick={()=>void syncPaystackSettlements()}>Sync Paystack settlements for selected date range</button>
     {settlementSync&&<div className={styles.detailSection}><p>Provider settlements found: {settlementSync.settlements_found}</p>{settlementSync.results.length>0&&<table className={styles.financeTable}><thead><tr><th>Provider settlement</th><th>Status</th><th>Transactions</th><th>Matched</th><th>Review reason</th></tr></thead><tbody>{settlementSync.results.map((item:any)=><tr key={item.provider_settlement_id}><td>{item.settlement_reference}</td><td>{item.status.replaceAll("_"," ")}</td><td>{item.transaction_count??"—"}</td><td>{item.matched_count??"—"}</td><td>{item.review_reason??"—"}</td></tr>)}</tbody></table>}</div>}
     <h3>Settlement ingestion history</h3>
     {bankReconciliation.settlement_ingestions.length===0?<p>No Paystack settlement imports have been run yet.</p>:<table className={styles.financeTable}><thead><tr><th>Settlement</th><th>Provider status</th><th>Gross</th><th>Fees</th><th>Net</th><th>Matched / total</th><th>Import status</th><th>Review / action</th></tr></thead><tbody>{bankReconciliation.settlement_ingestions.map((item:any)=><tr key={item.id}><td>{item.settlement_reference}<br/>{item.settled_at?new Date(item.settled_at).toLocaleDateString():"—"}</td><td>{item.provider_status}</td><td>{item.gross_amount==null?"—":money(Number(item.gross_amount),item.currency)}</td><td>{item.fees_amount==null?"—":money(Number(item.fees_amount),item.currency)}</td><td>{item.net_amount==null?"—":money(Number(item.net_amount),item.currency)}</td><td>{item.matched_count} / {item.transaction_count}</td><td>{item.status.replaceAll("_"," ")}</td><td>{item.review_reason??"—"}{item.status==="needs_review"&&<div className={styles.financeForm}><input aria-label={"Reason to skip "+item.settlement_reference} maxLength={1000} placeholder="Reason for closing this exception" value={settlementReviewReasons[item.id]??""} onChange={e=>setSettlementReviewReasons(current=>({...current,[item.id]:e.target.value}))}/><button type="button" disabled={busy||(settlementReviewReasons[item.id]??"").trim().length<5} onClick={()=>void skipSettlementIngestion(item.id)}>Close as skipped</button></div>}</td></tr>)}</tbody></table>}
     <h3>Manual settlement entry (fallback)</h3>
     <form className={styles.financeForm} onSubmit={recordSettlement}>
      <label>Settlement reference<input required maxLength={160} value={settlementReference} onChange={e=>setSettlementReference(e.target.value)}/></label>
      <label>Gross amount (NGN)<input required type="number" min="0.01" step="0.01" value={settlementGross} onChange={e=>setSettlementGross(e.target.value)}/></label>
      <label>Processing fees (NGN)<input required type="number" min="0" step="0.01" value={settlementFees} onChange={e=>setSettlementFees(e.target.value)}/></label>
      <label>Settlement date<input required type="datetime-local" value={settlementDate} onChange={e=>setSettlementDate(e.target.value)}/></label>
      <label>Bank statement reference<input maxLength={160} value={settlementBankReference} onChange={e=>setSettlementBankReference(e.target.value)}/></label>
      <label>Gross payment allocations (JSON)<textarea required rows={4} value={settlementAllocations} onChange={e=>setSettlementAllocations(e.target.value)} placeholder={'[{"payment_id":"PAYMENT-UUID","allocated_gross":25000}]'}/></label>
      <p className={styles.authFoot}>Each payment ID must refer to a verified Paystack payment and must be allocated for its full gross amount exactly once. All allocations must add up to the gross settlement amount.</p>
      <button className={styles.primaryButton} disabled={busy||!settlementAllocations.trim()}>Record settlement</button>
     </form>
     <h3>Recent statement imports</h3>
     {bankReconciliation.imports.length===0?<p>No statements imported yet.</p>:<table className={styles.financeTable}><thead><tr><th>Import</th><th>Account</th><th>Period</th><th>Opening</th><th>Closing</th><th>Rows</th><th>Imported</th></tr></thead><tbody>{bankReconciliation.imports.map((item:any)=><tr key={item.id}><td>{item.import_reference}</td><td>{item.account_code} · {item.currency}</td><td>{item.statement_from??"—"} to {item.statement_to??"—"}</td><td>{item.opening_balance==null?"—":money(Number(item.opening_balance),item.currency)}</td><td>{item.closing_balance==null?"—":money(Number(item.closing_balance),item.currency)}</td><td>{item.row_count}</td><td>{new Date(item.imported_at).toLocaleString()}</td></tr>)}</tbody></table>}
     <h3>Statement lines</h3>
     {bankReconciliation.lines.length===0?<p>No statement lines yet.</p>:<table className={styles.financeTable}><thead><tr><th>Date</th><th>Direction</th><th>Amount</th><th>Reference</th><th>Match</th></tr></thead><tbody>{bankReconciliation.lines.map((item:any)=><tr key={item.id}><td>{new Date(item.transaction_date).toLocaleDateString()}</td><td>{item.direction}</td><td>{money(Number(item.amount),item.currency)}</td><td>{item.reference??"—"}</td><td>{item.match_status==="unmatched"?<div className={styles.financeForm}>{item.reference&&<button type="button" disabled={busy} onClick={()=>void autoMatchStatementLine(item.id)}>Auto-match</button>}<select aria-label="Manual match target" value={statementMatchTargets[item.id]??""} onChange={e=>setStatementMatchTargets({...statementMatchTargets,[item.id]:e.target.value})}><option value="">Choose matching record</option>{item.direction==="credit"?<>{payments.filter(p=>p.currency===item.currency&&["confirmed","exception_review"].includes(p.status)).map(p=><option key={"payment:"+p.id} value={"payment:"+p.id}>Payment · {p.provider_reference} · {money(Number(p.amount_received),p.currency)}</option>)}{bankReconciliation.settlements.filter((s:any)=>s.currency===item.currency&&["recorded","review_required"].includes(s.status)&&!s.bank_statement_line_id).map((s:any)=><option key={"settlement:"+s.id} value={"settlement:"+s.id}>Settlement · {s.settlement_reference} · {money(Number(s.net_amount),s.currency)}</option>)}</>:refunds.filter(r=>r.currency===item.currency&&r.status==="succeeded").map(r=><option key={"refund:"+r.id} value={"refund:"+r.id}>Refund · {r.provider_refund_reference??r.id} · {money(Number(r.amount),r.currency)}</option>)}</select><button type="button" disabled={busy||!(statementMatchTargets[item.id]??"")} onClick={()=>void manuallyMatchStatementLine(item.id)}>Match selected</button><input aria-label="Reason for ignoring statement line" placeholder="Reason if unrelated" value={statementIgnoreNotes[item.id]??""} onChange={e=>setStatementIgnoreNotes({...statementIgnoreNotes,[item.id]:e.target.value})}/><button type="button" disabled={busy||(statementIgnoreNotes[item.id]??"").trim().length<5} onClick={()=>void ignoreStatementLine(item.id)}>Ignore</button></div>:item.match_status==="ignored"?"Ignored: "+(item.resolution_note??"No reason recorded"):item.match_status}</td></tr>)}</tbody></table>}
     <h3>Paystack settlements</h3>
     {bankReconciliation.settlements.length===0?<p>No settlements recorded.</p>:<table className={styles.financeTable}><thead><tr><th>Settlement</th><th>Gross</th><th>Fees</th><th>Net</th><th>Status</th></tr></thead><tbody>{bankReconciliation.settlements.map((item:any)=><tr key={item.id}><td>{item.settlement_reference}</td><td>{money(Number(item.gross_amount),item.currency)}</td><td>{money(Number(item.fees_amount),item.currency)}</td><td>{money(Number(item.net_amount),item.currency)}</td><td>{item.status}</td></tr>)}</tbody></table>}
    </>}
   </section>
   {accounting&&<section className={styles.financeCard}>
    <h2>Double-entry accounting</h2>
    <p>Posted journals only. NGN, USD and USDT are reported separately; no automatic currency netting.</p>
    {accounting.integrity&&<div className={styles.detailSection}>
     <h3>Accounting integrity · {accounting.integrity.status.replaceAll("_"," ")}</h3>
     <p>Ledger active since {new Date(accounting.integrity.ledger_enabled_at).toLocaleString()} · Checked {new Date(accounting.integrity.generated_at).toLocaleString()}</p>
     <div className={styles.financeGrid}>{Object.entries(accounting.integrity.checks).filter(([,value])=>value===null||typeof value!=="object").map(([key,value])=><div className={styles.financeMetric} key={key}><span>{key.replaceAll("_"," ")}</span><strong>{String(value)}</strong></div>)}</div>
     {Array.isArray(accounting.integrity.checks.paystack_clearing_balances)&&accounting.integrity.checks.paystack_clearing_balances.length>0&&<><h4>Paystack clearing balances</h4><table className={styles.financeTable}><thead><tr><th>Currency</th><th>Unsettled balance</th></tr></thead><tbody>{accounting.integrity.checks.paystack_clearing_balances.map((item:any)=><tr key={item.currency}><td>{item.currency}</td><td>{money(Number(item.balance),item.currency)}</td></tr>)}</tbody></table></>}
     {Array.isArray(accounting.integrity.checks.bank_statement_balance_details)&&accounting.integrity.checks.bank_statement_balance_details.length>0&&<><h4>Bank statement balance checks</h4><table className={styles.financeTable}><thead><tr><th>Account</th><th>Currency</th><th>Statement close</th><th>Ledger close</th><th>Difference</th></tr></thead><tbody>{accounting.integrity.checks.bank_statement_balance_details.map((item:any)=><tr key={item.account_code+item.currency}><td>{item.account_code}</td><td>{item.currency}</td><td>{money(Number(item.closing_balance),item.currency)}</td><td>{money(Number(item.ledger_closing),item.currency)}</td><td>{money(Number(item.closing_difference),item.currency)}</td></tr>)}</tbody></table></>}

     <table className={styles.financeTable}><thead><tr><th>Currency</th><th>Debits</th><th>Credits</th><th>Difference</th><th>Status</th></tr></thead><tbody>{accounting.integrity.currency_balances.map(item=><tr key={item.currency}><td>{item.currency}</td><td>{money(Number(item.debits),item.currency)}</td><td>{money(Number(item.credits),item.currency)}</td><td>{money(Number(item.difference),item.currency)}</td><td>{item.balanced?"Balanced":"Review"}</td></tr>)}</tbody></table>
    </div>}
    <div className={styles.financeGrid}>{accounting.profit_and_loss.map(item=><div className={styles.financeMetric} key={item.currency}>
     <span>{item.currency} · Revenue / expenses / net income</span>
     <strong>{money(item.revenue,item.currency)} / {money(item.expenses,item.currency)} / {money(item.net_income,item.currency)}</strong>
    </div>)}</div>
    <h3>Trial balance</h3>
    <table className={styles.financeTable}><thead><tr><th>Account</th><th>Type</th><th>Currency</th><th>Debits</th><th>Credits</th><th>Balance</th></tr></thead><tbody>
     {accounting.trial_balance.map(item=><tr key={item.account_code}><td>{item.account_code} · {item.account_name}</td><td>{item.account_type}</td><td>{item.currency}</td><td>{money(Number(item.debit_total),item.currency)}</td><td>{money(Number(item.credit_total),item.currency)}</td><td>{money(Number(item.normal_balance_amount),item.currency)}</td></tr>)}
    </tbody></table>
    {accountingReports&&<>
      <h3>Balance sheet · as of {accountingReports.balance_sheet.as_of}</h3>
      <table className={styles.financeTable}><thead><tr><th>Currency</th><th>Assets</th><th>Liabilities</th><th>Equity + current earnings</th><th>Difference</th><th>Status</th></tr></thead><tbody>{accountingReports.balance_sheet.currencies.map((item:any)=><tr key={item.currency}><td>{item.currency}</td><td>{money(Number(item.assets),item.currency)}</td><td>{money(Number(item.liabilities),item.currency)}</td><td>{money(Number(item.total_equity),item.currency)}</td><td>{money(Number(item.difference),item.currency)}</td><td>{item.balanced?"Balanced":"Review"}</td></tr>)}</tbody></table>
      <h3>Accounts receivable aging · as of {accountingReports.receivables_aging.as_of}</h3>
      <table className={styles.financeTable}><thead><tr><th>Currency</th><th>Current</th><th>1–30 days</th><th>31–60 days</th><th>61–90 days</th><th>90+ days</th><th>Total outstanding</th></tr></thead><tbody>{accountingReports.receivables_aging.currencies.map((item:any)=><tr key={item.currency}><td>{item.currency}</td><td>{money(Number(item.current),item.currency)}</td><td>{money(Number(item.days_1_30),item.currency)}</td><td>{money(Number(item.days_31_60),item.currency)}</td><td>{money(Number(item.days_61_90),item.currency)}</td><td>{money(Number(item.days_90_plus),item.currency)}</td><td>{money(Number(item.total),item.currency)}</td></tr>)}</tbody></table>
      {accountingReports.receivables_aging.invoices.length>0&&<table className={styles.financeTable}><thead><tr><th>Invoice</th><th>Client</th><th>Due</th><th>Bucket</th><th>Outstanding</th></tr></thead><tbody>{accountingReports.receivables_aging.invoices.map((item:any)=><tr key={item.invoice_id}><td>{item.invoice_number}</td><td>{item.client_name}<br/>{item.client_email}</td><td>{item.due_date??"—"}</td><td>{item.aging_bucket}</td><td>{money(Number(item.outstanding),item.currency)}</td></tr>)}</tbody></table>}
     </>}
    <h3>Recent journal entries</h3>
    {accounting.journals.length===0?<p>No journals posted yet.</p>:<table className={styles.financeTable}><thead><tr><th>Entry</th><th>Source</th><th>Description</th><th>Currency</th><th>Status</th><th>Date</th></tr></thead><tbody>
     {accounting.journals.map(item=><tr key={item.id}><td>{item.entry_number}</td><td>{item.source_type} · {item.source_event}</td><td>{item.description}</td><td>{item.currency}</td><td>{item.status}</td><td>{new Date(item.effective_at).toLocaleString()}</td></tr>)}
    </tbody></table>}
   </section>}
   {cashFlow&&<section className={styles.financeCard}>
    <h2>Cash-flow statement</h2>
    <p>Period: {cashFlow.from} to {cashFlow.to}. Based on posted journal movements across cash, bank and Paystack clearing accounts. Each currency is kept separate.</p>
    <p className={styles.authFoot}>{cashFlow.opening_balance_note}</p>
    {cashFlow.currencies.length===0?<p>No posted cash movements exist for this period.</p>:<table className={styles.financeTable}><thead><tr><th>Currency</th><th>Opening ledger balance</th><th>Cash inflows</th><th>Cash outflows</th><th>Net movement</th><th>Closing ledger balance</th></tr></thead><tbody>{cashFlow.currencies.map(item=><tr key={item.currency}><td>{item.currency}</td><td>{money(Number(item.opening_ledger_balance),item.currency)}</td><td>{money(Number(item.cash_inflows),item.currency)}</td><td>{money(Number(item.cash_outflows),item.currency)}</td><td>{money(Number(item.net_cash_movement),item.currency)}</td><td>{money(Number(item.closing_ledger_balance),item.currency)}</td></tr>)}</tbody></table>}
    <h3>Cash-flow categories</h3>
    {cashFlow.categories.length===0?<p>No categorized cash movements.</p>:<table className={styles.financeTable}><thead><tr><th>Currency</th><th>Category</th><th>Inflows</th><th>Outflows</th><th>Net</th></tr></thead><tbody>{cashFlow.categories.map((item,index)=><tr key={item.currency+item.category+index}><td>{item.currency}</td><td>{item.category.replaceAll("_"," ")}</td><td>{money(Number(item.inflows),item.currency)}</td><td>{money(Number(item.outflows),item.currency)}</td><td>{money(Number(item.net_movement),item.currency)}</td></tr>)}</tbody></table>}
    <h3>Monthly cash-flow detail</h3>
    {cashFlow.monthly.length===0?<p>No monthly cash movements.</p>:<table className={styles.financeTable}><thead><tr><th>Month</th><th>Currency</th><th>Category</th><th>Inflows</th><th>Outflows</th><th>Net</th></tr></thead><tbody>{cashFlow.monthly.map((item,index)=><tr key={item.month+item.currency+item.category+index}><td>{item.month}</td><td>{item.currency}</td><td>{item.category.replaceAll("_"," ")}</td><td>{money(Number(item.inflows),item.currency)}</td><td>{money(Number(item.outflows),item.currency)}</td><td>{money(Number(item.net_movement),item.currency)}</td></tr>)}</tbody></table>}
   </section>}
   <section className={styles.financeCard}><h2>Daily reconciliation history</h2><p>Scheduled daily at 02:00 Nigeria time. Each run records the accounting integrity result and its supporting checks.</p>{reconciliationRuns.length===0?<p>No scheduled reconciliation runs have been recorded yet.</p>:<table className={styles.financeTable}><thead><tr><th>Nigeria date</th><th>Run time</th><th>Status</th><th>Report</th></tr></thead><tbody>{reconciliationRuns.map(item=><tr key={item.id}><td>{item.reconciliation_day}</td><td>{new Date(item.run_at).toLocaleString()}</td><td>{item.status.replaceAll("_"," ")}</td><td><details><summary>View checks</summary><pre>{JSON.stringify(item.report.checks??{},null,2)}</pre></details></td></tr>)}</tbody></table>}</section>
   <div className={styles.financeGrid}>
    <section className={styles.financeCard}><h2>Record expense</h2><form className={styles.financeForm} onSubmit={addExpense}>
     <label>Description<input required minLength={2} maxLength={500} value={description} onChange={e=>setDescription(e.target.value)}/></label>
     <label>Category<input required minLength={2} maxLength={100} value={category} onChange={e=>setCategory(e.target.value)}/></label>
     <label>Currency<select value={currency} onChange={e=>setCurrency(e.target.value)}><option>NGN</option><option>USD</option><option>USDT</option></select></label>
     <label>Amount<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
     <label>Date incurred<input required type="date" value={incurredAt} onChange={e=>setIncurredAt(e.target.value)}/></label>
     <label>Notes<textarea maxLength={3000} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
     <button className={styles.primaryButton} disabled={busy}>Record expense</button>
    </form></section>
    <section className={styles.financeCard}><h2>Record offline payment</h2>
     <p>Use this for a bank transfer, cash or POS payment already received. It creates a payment record and official receipt, and updates the invoice balance.</p>
     <form className={styles.financeForm} onSubmit={recordManualPayment}>
      <label>Open invoice<select required value={manualInvoice} onChange={e=>{setManualInvoice(e.target.value);setManualPaymentKey(null);const selected=invoices.find(i=>i.id===e.target.value);if(selected)setManualCurrency(selected.currency);}}><option value="">Choose invoice</option>{invoices.filter(i=>["issued","partially_paid","overdue"].includes(i.status)).map(i=><option key={i.id} value={i.id}>{i.invoice_number} · {i.status} · {money(Number(i.total)-Number(i.amount_paid),i.currency)}</option>)}</select></label>
      <label>Amount<input required type="number" min="0.01" step="0.01" value={manualAmount} onChange={e=>{setManualAmount(e.target.value);setManualPaymentKey(null);}}/></label>
      <label>Currency<select value={manualCurrency} onChange={e=>{setManualCurrency(e.target.value);setManualPaymentKey(null);}}><option>NGN</option><option>USD</option><option>USDT</option></select></label>
      <label>Method<select value={manualMethod} onChange={e=>{setManualMethod(e.target.value);setManualPaymentKey(null);}}><option value="bank_transfer">Bank transfer</option><option value="cash">Cash</option><option value="pos">POS</option><option value="other">Other</option></select></label>
      <label>Bank / transaction reference<input maxLength={160} value={manualReference} onChange={e=>{setManualReference(e.target.value);setManualPaymentKey(null);}} placeholder="Optional reference"/></label>
      <label>Date received<input required type="datetime-local" value={manualReceivedAt} onChange={e=>{setManualReceivedAt(e.target.value);setManualPaymentKey(null);}}/></label>
      <label>Internal note<textarea maxLength={2000} value={manualNotes} onChange={e=>{setManualNotes(e.target.value);setManualPaymentKey(null);}}/></label>
      <button className={styles.primaryButton} disabled={busy||!manualInvoice}>Record payment and issue receipt</button>
     </form>
    </section>
    <section className={styles.financeCard}><h2>Create NGN Paystack checkout</h2><form className={styles.financeForm} onSubmit={createPaymentAttempt}>
     <label>Issued invoice<select required value={selectedInvoice} onChange={e=>setSelectedInvoice(e.target.value)}><option value="">Choose invoice</option>{invoices.filter(i=>["issued","partially_paid","overdue"].includes(i.status)&&i.currency==="NGN").map(i=><option key={i.id} value={i.id}>{i.invoice_number} · {i.status} · {money(Number(i.total)-Number(i.amount_paid),i.currency)}</option>)}</select></label>
     <label>Amount in NGN<input required type="number" min="50" step="0.01" value={paymentAmount} onChange={e=>setPaymentAmount(e.target.value)}/></label>
     <button className={styles.primaryButton} disabled={busy||!selectedInvoice}>Initialize checkout</button>
    </form>
    {checkoutUrl&&<p className={styles.financeCheckout}><a href={checkoutUrl} target="_blank" rel="noreferrer">Open Paystack checkout ↗</a></p>}
    <p className={styles.authFoot}>Payment attempts require server-side Paystack credentials. Checkout redirects do not confirm payment; verified webhook processing updates the ledger.</p>
    </section>
   </div>

   <section className={styles.financeCard}><h2>USD / NGN rate history</h2><form className={styles.financeForm} onSubmit={recordFx}>
    <label>Rate (NGN per USD)<input required type="number" min="0.00000001" step="0.00000001" value={fxRate} onChange={e=>setFxRate(e.target.value)}/></label>
    <label>Source / reference<input required minLength={2} maxLength={120} value={fxSource} onChange={e=>setFxSource(e.target.value)} placeholder="e.g. NFEM observation / manual source"/></label>
    <label>Observed at<input required type="datetime-local" value={fxObserved} onChange={e=>setFxObserved(e.target.value)}/></label>
    <label><input type="checkbox" checked={fxOverride} onChange={e=>setFxOverride(e.target.checked)}/> Administrator override</label>
    <button className={styles.primaryButton} disabled={busy}>Record FX rate</button>
   </form>
   {fxRates.length===0?<p>No FX rates recorded. USD quote/invoice issue is blocked until a rate is recorded.</p>:<table className={styles.financeTable}><thead><tr><th>Rate</th><th>Source</th><th>Observed</th><th>Recorded</th><th>Override</th></tr></thead><tbody>{fxRates.map(rate=><tr key={rate.id}><td>{Number(rate.rate).toFixed(8)}</td><td>{rate.source}</td><td>{new Date(rate.observed_at).toLocaleString()}</td><td>{new Date(rate.recorded_at).toLocaleString()}</td><td>{rate.is_admin_override?"Yes":"No"}</td></tr>)}</tbody></table>}</section>
   <section className={styles.financeCard}><h2>Payment ledger</h2>{payments.length===0?<p>No verified payments recorded.</p>:<table className={styles.financeTable}><thead><tr><th>Reference</th><th>Invoice / Consultation</th><th>Received</th><th>Applied</th><th>Status</th><th>Refund</th></tr></thead><tbody>{payments.map(payment=><tr key={payment.id}><td>{payment.provider_reference}</td><td>{payment.invoice_id??(consultations.find(item=>item.id===payment.consultation_id)?.reference??'Consultation')}</td><td>{money(Number(payment.amount_received),payment.currency)}</td><td>{money(Number(payment.amount_applied),payment.currency)}</td><td>{payment.status}</td><td>{payment.invoice_id&&payment.consultation_id==null&&["confirmed","refunded_partially"].includes(payment.status)?<div className={styles.financeForm}>
 {payment.provider==="paystack"&&<><strong>Paystack refund</strong><input aria-label="Paystack refund amount" type="number" min="0.01" step="0.01" value={refundAmounts[payment.id]??""} onChange={e=>setRefundAmounts({...refundAmounts,[payment.id]:e.target.value})}/><input aria-label="Paystack refund reason" placeholder="Reason" value={refundReasons[payment.id]??""} onChange={e=>setRefundReasons({...refundReasons,[payment.id]:e.target.value})}/><button type="button" disabled={busy} onClick={()=>void requestRefund(payment)}>Request Paystack refund</button></>}
 <strong>Record offline refund</strong>
 <label>Amount<input aria-label="Offline refund amount" type="number" min="0.01" step="0.01" value={manualRefundAmounts[payment.id]??""} onChange={e=>{setManualRefundAmounts({...manualRefundAmounts,[payment.id]:e.target.value});setManualRefundKeys(current=>{const next={...current};delete next[payment.id];return next;});}}/></label>
 <label>Method<select value={manualRefundMethods[payment.id]??(payment.currency==="USDT"?"crypto":"bank_transfer")} onChange={e=>{setManualRefundMethods({...manualRefundMethods,[payment.id]:e.target.value});setManualRefundKeys(current=>{const next={...current};delete next[payment.id];return next;});}}><option value="bank_transfer">Bank transfer</option><option value="cash">Cash</option><option value="pos">POS</option><option value="other">Other</option>{payment.currency==="USDT"&&<option value="crypto">Crypto transfer</option>}</select></label>
 <label>External reference<input maxLength={200} value={manualRefundReferences[payment.id]??""} onChange={e=>setManualRefundReferences({...manualRefundReferences,[payment.id]:e.target.value})} placeholder="Bank / transfer reference"/></label>
 <label>Refund date<input type="datetime-local" value={manualRefundDates[payment.id]??new Date().toISOString().slice(0,16)} onChange={e=>setManualRefundDates({...manualRefundDates,[payment.id]:e.target.value})}/></label>
 <label>Reason<input maxLength={1000} value={manualRefundReasons[payment.id]??""} onChange={e=>{setManualRefundReasons({...manualRefundReasons,[payment.id]:e.target.value});setManualRefundKeys(current=>{const next={...current};delete next[payment.id];return next;});}} placeholder="Reason for offline refund"/></label>
 <button type="button" disabled={busy||Number(manualRefundAmounts[payment.id])<=0||(manualRefundReasons[payment.id]??"").trim().length<3} onClick={()=>void recordManualRefund(payment)}>Record offline refund</button>
 </div>:"—"}</td></tr>)}</tbody></table>}</section>
   <section className={styles.financeCard}><h2>Refund register</h2>{refunds.length===0?<p>No refunds recorded.</p>:<table className={styles.financeTable}><thead><tr><th>Payment</th><th>Method / reference</th><th>Amount</th><th>Status</th><th>Processed</th><th>Reason</th></tr></thead><tbody>{refunds.map(refund=><tr key={refund.id}><td>{refund.payment_id}</td><td>{refund.payment_method??refund.provider}{refund.external_reference?" · "+refund.external_reference:refund.provider_refund_reference?" · "+refund.provider_refund_reference:""}</td><td>{money(Number(refund.amount),refund.currency)}</td><td>{refund.status}</td><td>{refund.resolved_at?new Date(refund.resolved_at).toLocaleString():"—"}</td><td>{refund.reason}</td></tr>)}</tbody></table>}</section>
   <section className={styles.financeCard}><h2>Receipts</h2>{receipts.length===0?<p>No receipts issued.</p>:<table className={styles.financeTable}><thead><tr><th>Receipt</th><th>Invoice / Consultation</th><th>Amount</th><th>Date</th><th>File</th></tr></thead><tbody>{receipts.map(receipt=><tr key={receipt.id}><td>{receipt.receipt_number}</td><td>{receipt.invoice_id??(consultations.find(item=>item.id===receipt.consultation_id)?.reference??'Consultation')}</td><td>{money(Number(receipt.amount),receipt.currency)}</td><td>{new Date(receipt.issued_at).toLocaleDateString()}</td><td><a href={"/api/v1/admin/receipts/"+receipt.id+"/pdf"} target="_blank" rel="noreferrer">PDF ↗</a></td></tr>)}</tbody></table>}</section>
   <section className={styles.financeCard}><h2>Payment exceptions</h2>{exceptions.length===0?<p>No payment exceptions recorded.</p>:<table className={styles.financeTable}><thead><tr><th>Type</th><th>Difference</th><th>Status</th><th>Created</th><th>Review / allocation</th></tr></thead><tbody>{exceptions.map(item=><tr key={item.id}><td>{item.exception_type.replaceAll("_"," ")}</td><td>{item.amount_difference==null?"—":money(Number(item.amount_difference),item.currency??"NGN")}</td><td>{item.status}</td><td>{new Date(item.created_at).toLocaleString()}</td><td>{item.status==="open"||item.status==="reviewing"?<div className={styles.financeForm}>{item.payment_id&&item.invoice_id&&<><label>Allocate held funds to an invoice<select value={exceptionAllocationTargets[item.id]??item.invoice_id} onChange={e=>{setExceptionAllocationTargets({...exceptionAllocationTargets,[item.id]:e.target.value});setExceptionAllocationKeys(current=>{const next={...current};delete next[item.id];return next;});}}>{invoices.filter((invoice:any)=>invoice.currency===item.currency&&["issued","partially_paid","overdue"].includes(invoice.status)).map((invoice:any)=><option key={invoice.id} value={invoice.id}>{invoice.invoice_number} · {money(Number(invoice.total)-Number(invoice.amount_paid),invoice.currency)} due</option>)}</select></label><label>Allocation amount<input type="number" min="0.01" step="0.01" value={exceptionAllocationAmounts[item.id]??""} onChange={e=>{setExceptionAllocationAmounts({...exceptionAllocationAmounts,[item.id]:e.target.value});setExceptionAllocationKeys(current=>{const next={...current};delete next[item.id];return next;});}}/></label></>}{item.payment_id&&!item.invoice_id&&<><p>Commitment-related funds remain held. They cannot be dismissed or refunded under the non-refundable commitment policy.</p>{item.exception_type==="underpayment"&&item.consultation_id?<button type="button" disabled={busy} onClick={()=>void createConsultationTopup(item)}>Create Paystack top-up checkout</button>:null}{item.exception_type==="overpayment"&&payments.some(payment=>payment.id===item.payment_id&&payment.consultation_id)&&Number(item.commitment_allocated_amount??0)<=0?<button type="button" disabled={busy||(exceptionNotes[item.id]??"").trim().length<5} onClick={()=>void allocateConsultationCommitment(item)}>Allocate agreed commitment and issue receipt</button>:null}{item.consultation_id&&Number(item.commitment_allocated_amount??0)>0&&Number(item.held_amount??0)>0.01&&<><label>Allocate excess to the linked project invoice<select value={exceptionAllocationTargets[item.id]??""} onChange={e=>{setExceptionAllocationTargets({...exceptionAllocationTargets,[item.id]:e.target.value});setExceptionAllocationKeys(current=>{const next={...current};delete next[item.id];return next;});}}><option value="">Choose linked invoice</option>{invoices.filter((invoice:any)=>invoice.project?.consultation_id===item.consultation_id&&invoice.currency===item.currency&&["issued","partially_paid","overdue"].includes(invoice.status)).map((invoice:any)=><option key={invoice.id} value={invoice.id}>{invoice.invoice_number} · {money(Number(invoice.total)-Number(invoice.amount_paid),invoice.currency)} due</option>)}</select></label><label>Excess allocation amount<input type="number" min="0.01" step="0.01" value={exceptionAllocationAmounts[item.id]??""} onChange={e=>{setExceptionAllocationAmounts({...exceptionAllocationAmounts,[item.id]:e.target.value});setExceptionAllocationKeys(current=>{const next={...current};delete next[item.id];return next;});}}/></label><button type="button" disabled={busy||!(exceptionAllocationTargets[item.id]??"")||Number(exceptionAllocationAmounts[item.id])<=0||(exceptionNotes[item.id]??"").trim().length<5} onClick={()=>void allocateExceptionFunds(item)}>Allocate excess and issue receipt</button></>}</>}<input aria-label="Resolution note" placeholder="Required resolution note" value={exceptionNotes[item.id]??""} onChange={e=>{setExceptionNotes({...exceptionNotes,[item.id]:e.target.value});setExceptionAllocationKeys(current=>{const next={...current};delete next[item.id];return next;});setCommitmentAllocationKeys(current=>{const next={...current};delete next[item.id];return next;});}}/>{item.payment_id&&item.invoice_id&&<button type="button" disabled={busy||!invoices.some((invoice:any)=>invoice.currency===item.currency&&["issued","partially_paid","overdue"].includes(invoice.status))||!(exceptionAllocationTargets[item.id]??item.invoice_id)||!Number(exceptionAllocationAmounts[item.id])||Number(exceptionAllocationAmounts[item.id])<=0||(exceptionNotes[item.id]??"").trim().length<5} onClick={()=>void allocateExceptionFunds(item)}>Allocate held funds</button>}<div className={styles.financeActions}><button type="button" disabled={busy||!(exceptionNotes[item.id]??"").trim()||(!!item.payment_id&&!item.invoice_id)} onClick={()=>void resolveException(item.id,"resolved")}>Resolve</button><button type="button" disabled={busy||!(exceptionNotes[item.id]??"").trim()||!!item.payment_id} onClick={()=>void resolveException(item.id,"dismissed")}>Dismiss</button></div></div>:"—"}</td></tr>)}</tbody></table>}</section>
   <section className={styles.financeCard}><h2>Consultation commitments</h2><p>Commitments are non-refundable. If a project proceeds, the commitment is credited against its agreed price. Forfeiture is an explicit accounting action, not an automatic expiry.</p>{consultations.length===0?<p>No consultation commitments recorded.</p>:<table className={styles.financeTable}><thead><tr><th>Reference / Client</th><th>Payment</th><th>Commitment</th><th>Credit status</th><th>Forfeiture</th></tr></thead><tbody>{consultations.map(item=><tr key={item.id}><td>{item.reference}<br/>{item.client_email}</td><td>{item.payment_status}</td><td>{money(Number(item.commitment_fee_ngn),"NGN")}<br/>USD {Number(item.commitment_fee_usd).toFixed(2)} credit value</td><td>{item.credit_status}</td><td>{item.payment_status==="paid"&&item.credit_status==="available"?<div className={styles.financeForm}><input aria-label={"Forfeiture reason "+item.reference} placeholder="Reason for forfeiture" value={forfeitNotes[item.id]??""} onChange={e=>setForfeitNotes({...forfeitNotes,[item.id]:e.target.value})}/><button type="button" disabled={busy||(forfeitNotes[item.id]??"").trim().length<5} onClick={()=>void forfeitCommitment(item)}>Forfeit commitment</button></div>:item.credit_status==="applied"?"Credited to project":item.credit_status==="forfeited"?"Forfeited":"Not eligible"}</td></tr>)}</tbody></table>}</section>

   <section className={styles.financeCard}><h2>Expense register</h2>{expenses.length===0?<p>No expenses recorded.</p>:<table className={styles.financeTable}><thead><tr><th>Reference</th><th>Description</th><th>Category</th><th>Date</th><th>Amount</th><th>Accounting status</th><th>Action</th></tr></thead><tbody>{expenses.map(item=><tr key={item.id}><td>{item.expense_reference}</td><td>{item.description}</td><td>{item.category}</td><td>{item.incurred_at}</td><td>{money(Number(item.amount),item.currency)}</td><td>{item.payment_status??"unrecorded"}</td><td>{item.payment_status==="unrecorded"||item.payment_status==="unpaid"?<div className={styles.financeForm}>{item.payment_status==="unrecorded"&&<button type="button" disabled={busy} onClick={()=>void updateExpenseStatus(item.id,"unpaid")}>Record as unpaid</button>}<select aria-label="Expense payment method" value={expenseMethods[item.id]??"bank_transfer"} onChange={e=>setExpenseMethods({...expenseMethods,[item.id]:e.target.value})}><option value="bank_transfer">Bank transfer</option><option value="cash">Cash</option><option value="pos">POS</option><option value="other">Other</option></select><input aria-label="Expense payment reference" placeholder="Payment reference" value={expenseReferences[item.id]??""} onChange={e=>setExpenseReferences({...expenseReferences,[item.id]:e.target.value})}/><button type="button" disabled={busy} onClick={()=>void updateExpenseStatus(item.id,"paid")}>Record as paid</button></div>:"—"}</td></tr>)}</tbody></table>}</section>
  </>}
 </section></main>;
}
