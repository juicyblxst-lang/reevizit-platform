import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { classifyPaystackTransactionStatus, parsePaystackChargeEvent, verifyPaystackSignature } from "../src/payment-security.js";

const raw = Buffer.from('{"event":"charge.success","data":{"id":123,"domain":"test","reference":"RVZPAY-test-123","amount":500000,"currency":"NGN","status":"success"}}');
const secret = "sk_test_signing_secret";

test("verifies the documented x-paystack-signature HMAC SHA-512", () => {
  const digest = createHmac("sha512", secret).update(raw).digest("hex");
  assert.equal(verifyPaystackSignature(raw, { "x-paystack-signature": digest }, { secretKey: secret }), true);
});

test("rejects the deprecated signature header when modern signatures are required", () => {
  const digest = createHmac("sha512", secret).update(raw).digest("hex");
  assert.equal(
    verifyPaystackSignature(raw, { "x-paystack-signature": digest }, { secretKey: secret, requireModern: true }),
    false
  );
});

test("rejects a signature for a different payload", () => {
  const digest = createHmac("sha512", secret).update(raw).digest("hex");
  assert.equal(verifyPaystackSignature(Buffer.from(raw.toString()+" "), { "x-paystack-signature": digest }, { secretKey: secret }), false);
});

test("rejects missing, malformed, and non-buffer webhook signatures", () => {
  assert.equal(verifyPaystackSignature(raw, {}, { secretKey: secret }), false);
  assert.equal(verifyPaystackSignature(raw, { "x-paystack-signature": "abc" }, { secretKey: secret }), false);
  assert.equal(verifyPaystackSignature(raw.toString(), { "x-paystack-signature": "a".repeat(128) }, { secretKey: secret }), false);
});

test("rejects malformed and non-NGN payment events", () => {
  assert.equal(parsePaystackChargeEvent({ event: "charge.success", data: { id: 1, reference: "abc", amount: 5000, currency: "USD", status: "success" } }), null);
  assert.equal(parsePaystackChargeEvent({ event: "charge.success", data: { id: 1, domain: "test", reference: "abc", amount: 5000.5, currency: "NGN", status: "success" } }), null);
  assert.equal(parsePaystackChargeEvent({ event: "charge.success", data: { id: 1, reference: "abc", amount: 5000, currency: "NGN", status: "success" } }), null);
  assert.equal(parsePaystackChargeEvent({ event: "charge.success", data: { id: 1, domain: "staging", reference: "abc", amount: 5000, currency: "NGN", status: "success" } }), null);
  assert.equal(parsePaystackChargeEvent({ event: "transfer.success", data: {} }), null);
});

test("normalizes a valid Paystack charge into trusted internal values", () => {
  const parsed = parsePaystackChargeEvent(JSON.parse(raw.toString()));
  assert.equal(parsed.amount, 5000);
  assert.equal(parsed.currency, "NGN");
  assert.equal(parsed.domain, "test");
  assert.equal(parsed.success, true);
  assert.equal(parsed.eventId, "charge.success:123");
});


test("verifies current timestamped Paystack signing secret and rotation signatures", () => {
  const now = 1765000000000;
  const timestamp = Math.floor(now / 1000);
  const digest = createHmac("sha512", "whsec_test_secret").update(String(timestamp)+".").update(raw).digest("hex");
  const header = `t=${timestamp},v1=whk_old:invalid,v1=whk_new:${digest}`;
  assert.equal(verifyPaystackSignature(raw, { "paystack-signature": header }, { webhookSecret: "whsec_test_secret", now }), true);
});
test("rejects stale and duplicate timestamped Paystack signatures", () => {
  const now = 1765000000000;
  const timestamp = Math.floor(now / 1000)-301;
  const digest = createHmac("sha512", "whsec_test_secret").update(String(timestamp)+".").update(raw).digest("hex");
  assert.equal(verifyPaystackSignature(raw, { "paystack-signature": `t=${timestamp},v1=whk_test:${digest}` }, { webhookSecret: "whsec_test_secret", now }), false);
  const current = Math.floor(now / 1000);
  const currentDigest = createHmac("sha512", "whsec_test_secret").update(String(current)+".").update(raw).digest("hex");
  assert.equal(verifyPaystackSignature(raw, { "paystack-signature": `t=${current},t=${current},v1=whk_test:${currentDigest}` }, { webhookSecret: "whsec_test_secret", now }), false);
});


test("classifies Paystack verification statuses without treating pending as failure", () => {
  for (const status of ["ongoing", "pending", "processing", "queued"]) {
    assert.equal(classifyPaystackTransactionStatus(status), "pending");
  }
  assert.equal(classifyPaystackTransactionStatus("success"), "success");
  assert.equal(classifyPaystackTransactionStatus("failed"), "failed");
  assert.equal(classifyPaystackTransactionStatus("abandoned"), "failed");
  assert.equal(classifyPaystackTransactionStatus("reversed"), "reversed");
  assert.equal(classifyPaystackTransactionStatus("unknown-provider-state"), "unknown");
});

test("refund events are not valid charge events", () => {
  assert.equal(parsePaystackChargeEvent({
    event: "refund.processed",
    data: { id: 123, transaction_reference: "RVZPAY-test-123", amount: 500000, currency: "NGN", status: "processed" },
  }), null);
});
