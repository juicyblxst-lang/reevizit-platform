import test from "node:test";
import assert from "node:assert/strict";
import { buildReceiptLines } from "../src/receipt-document.js";
import { createReceiptPdf } from "../src/receipt-pdf.js";

const base = {
  receipt: { receipt_number: "RCT-2026-000001", currency: "NGN", amount: 500, issued_at: "2026-12-21T10:00:00Z" },
  payment: { status: "confirmed", provider: "paystack", provider_reference: "ref_123", amount_applied: 500, currency: "NGN", confirmed_at: "2026-12-21T09:59:00Z" },
};

test("builds a branded consultation receipt with the approved fee description", () => {
  const lines = buildReceiptLines({ ...base, customer: { name: "Ada", email: "ada@example.test" }, consultation: { reference: "CONS-1", credit_status: "pending" } });
  assert.ok(lines.includes("Description: 10% Non-Refundable Consultation Commitment Fee"));
  assert.ok(lines.includes("NGN 500.00"));
  assert.ok(lines.includes("RCT-2026-000001"));
  assert.ok(lines.includes("REEVIZIT.CO"));
  assert.ok(!lines.some((line) => line.includes("USD")));
});

test("includes an agreed invoice total but does not infer outstanding balance from invoice snapshot", () => {
  const lines = buildReceiptLines({ ...base, project: { number: "PRJ-1", title: "Portal" }, invoice: { number: "INV-1", currency: "NGN", total: 5000, amount_paid: 500 } });
  assert.ok(lines.some((line) => line.includes("Agreed project total: NGN 5,000.00")));
  assert.ok(!lines.some((line) => line.includes("Outstanding balance")));
});

test("omits project financial summary when no agreed project price exists", () => {
  const lines = buildReceiptLines({ ...base, project: { title: "Portal" } });
  assert.ok(!lines.includes("PROJECT FINANCIAL SUMMARY"));
  assert.ok(!lines.some((line) => line.includes("Outstanding balance")));
});

test("blocks receipt generation for unconfirmed or inconsistent payment records", () => {
  assert.throws(() => buildReceiptLines({ ...base, payment: { ...base.payment, status: "pending" } }), /confirmed payment/);
  assert.throws(() => buildReceiptLines({ ...base, receipt: { ...base.receipt, amount: 400 } }), /do not agree/);
});

test("renders the receipt with the official Reevizit SVG wordmark and branded PDF layout", () => {
  const lines = buildReceiptLines({ ...base, receipt: { ...base.receipt, issued_at: "2026-12-21T10:00:00.000Z" }, customer: { name: "Ada Client", email: "ada@example.test" }, consultation: { reference: "CONS-1", credit_status: "available" } });
  const pdf = createReceiptPdf(lines);
  const source = pdf.toString("ascii");
  assert.ok(source.startsWith("%PDF-1.4"));
  assert.ok(source.includes("PAYMENT CONFIRMATION"));
  assert.ok(source.includes("DATE ISSUED"));
  assert.ok(source.includes("REEVIZIT.CO"));
  assert.ok(source.includes("PAYMENT DETAILS"));
  assert.ok(source.includes("10% Non-Refundable Consultation Commitment Fee"));
});
