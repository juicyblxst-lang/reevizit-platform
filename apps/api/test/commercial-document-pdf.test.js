import test from "node:test";
import assert from "node:assert/strict";
import { createInvoicePdf, createQuotationPdf } from "../src/commercial-document-pdf.js";

const quote={quote_number:"RVQ-2026-0001",client_name:"Ada Client",client_email:"ada@example.test",created_at:"2026-12-21T10:00:00Z",currency:"NGN",status:"issued",valid_until:"2026-12-31"};
const version={version_number:2,title:"Customer Portal",scope:"A secure customer portal for account access and service management.",assumptions:"Client supplies approved content.",exclusions:"Third-party fees excluded.",estimated_duration:"8–10 weeks",terms:"10% commitment credit; 40% commencement and 50% completion.",subtotal:5000000,discount:0,total:5000000,currency:"NGN"};
const quoteItems=[{description:"Customer portal UX and development",quantity:1,unit_price:5000000,line_total:5000000}];

test("quotation PDF has three A4 pages and includes current quote content",()=>{
 const pdf=createQuotationPdf({quote,version,items:quoteItems});
 const source=pdf.toString("ascii");
 assert.ok(source.startsWith("%PDF-1.4"));
 assert.match(source,/\/Count 3/);
 assert.match(source,/QUOTATION/);
 assert.match(source,/Customer portal UX/);
 assert.match(source,/ASSUMPTIONS/);
 assert.match(source,/EXCLUSIONS/);
 assert.match(source,/REEVIZIT.CO/);
 assert.match(source,/Ada Client/);
 assert.doesNotMatch(source,/[?]/);
});

test("invoice PDF includes the authoritative instalment schedule without deriving a balance",()=>{
 const invoice={invoice_number:"RVI-2026-0001",currency:"NGN",status:"issued",issued_at:"2026-12-21T10:00:00Z",due_date:"2026-12-28",subtotal:5000000,discount:0,consultation_credit_applied:500000,total:4500000};
 const project={client_name:"Ada Client",client_email:"ada@example.test",project_number:"PRJ-1",title:"Customer Portal"};
 const items=[{description:"Customer portal development",quantity:1,unit_price:5000000,line_total:5000000}];
 const instalments=[{instalment_type:"commencement",amount:2000000,currency:"NGN",status:"pending"},{instalment_type:"completion",amount:2500000,currency:"NGN",status:"pending"}];
 const pdf=createInvoicePdf({invoice,items,project,instalments});
 const source=pdf.toString("ascii");
 assert.ok(source.startsWith("%PDF-1.4"));
 assert.match(source,/\/Count 1/);
 assert.match(source,/REMAINING PROJECT FEES/);
 assert.match(source,/AMOUNT DUE NOW/);
 assert.match(source,/NGN 2,000,000.00/);
 assert.match(source,/NGN 4,500,000\.00/);
 assert.match(source,/AMOUNT DUE NOW — commencement/);
 assert.match(source,/Completion instalment — due at project completion/);
 assert.match(source,/not proof of payment/i);
 assert.match(source,/Ada Client/);
 assert.match(source,/ada@example.test/);
 assert.doesNotMatch(source,/[?]/);
 assert.doesNotMatch(source,/Outstanding balance/);
});
