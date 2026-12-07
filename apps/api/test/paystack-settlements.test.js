import test from "node:test";
import assert from "node:assert/strict";
import { reconcilePaystackSettlement } from "../src/paystack-settlements.js";

const settlement={id:123,status:"success",currency:"NGN",total_processed:150000,total_fees:3000,effective_amount:147000};
const txs=[
 {id:9001,reference:"REF-A",amount:100000,fees:2000,currency:"NGN",status:"success",paid_at:"2026-12-01T10:00:00Z"},
 {id:9002,reference:"REF-B",amount:50000,fees:1000,currency:"NGN",status:"success",paid_at:"2026-12-01T11:00:00Z"},
];
const payments=[
 {id:"payment-a",provider_reference:"REF-A",amount_received:1000},
 {id:"payment-b",provider_reference:"REF-B",amount_received:500},
];

test("matches every provider transaction and exact gross amounts",()=>{
 const result=reconcilePaystackSettlement({providerSettlement:settlement,transactions:txs,payments});
 assert.equal(result.reviewReason,null);
 assert.deepEqual(result.allocations,[{payment_id:"payment-a",allocated_gross:1000},{payment_id:"payment-b",allocated_gross:500}]);
 assert.equal(result.gross_amount,1500);
 assert.equal(result.fees_amount,30);
 assert.equal(result.net_amount,1470);
});

test("holds a settlement with an unmatched provider transaction",()=>{
 const result=reconcilePaystackSettlement({providerSettlement:settlement,transactions:txs,payments:payments.slice(0,1)});
 assert.match(result.reviewReason,/could not be matched/);
 assert.equal(result.allocations.length,1);
 assert.equal(result.unmatched[0].reference,"REF-B");
});

test("holds duplicate references and already allocated payments",()=>{
 const duplicate=[...txs,{...txs[0],id:9003}];
 const duplicateSettlement={...settlement,total_processed:250000,total_fees:5000,effective_amount:245000};
 const duplicateResult=reconcilePaystackSettlement({providerSettlement:duplicateSettlement,transactions:duplicate,payments});
 assert.match(duplicateResult.reviewReason,/could not be matched/);
 assert.equal(duplicateResult.unmatched[0].reason,"Duplicate provider reference within settlement");
 const allocatedResult=reconcilePaystackSettlement({providerSettlement:settlement,transactions:txs,payments,allocatedPaymentIds:new Set(["payment-a"])});
 assert.match(allocatedResult.reviewReason,/could not be matched/);
 assert.equal(allocatedResult.unmatched[0].reason,"Payment has already been allocated to a settlement");
});

test("holds provider gross, fee or net inconsistencies",()=>{
 const gross=reconcilePaystackSettlement({providerSettlement:{...settlement,total_processed:149999},transactions:txs,payments});
 assert.match(gross.reviewReason,/gross total/);
 const fees=reconcilePaystackSettlement({providerSettlement:{...settlement,total_fees:2999},transactions:txs,payments});
 assert.match(fees.reviewReason,/gross, fees and net/);
});

test("does not import unsuccessful or non-NGN settlements",()=>{
 const failed=reconcilePaystackSettlement({providerSettlement:{...settlement,status:"pending"},transactions:txs,payments});
 assert.match(failed.reviewReason,/Only successful/);
 const usd=reconcilePaystackSettlement({providerSettlement:{...settlement,currency:"USD"},transactions:txs,payments});
 assert.match(usd.reviewReason,/supports Paystack settlements in NGN/);
});
