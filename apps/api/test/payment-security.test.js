import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { parsePaystackChargeEvent, verifyPaystackSignature } from "../src/payment-security.js";

const raw = Buffer.from('{"event":"charge.success","data":{"id":123,"reference":"RVZPAY-test-123","amount":500000,"currency":"NGN","status":"success"}}');
const secret = "whsec_test_signing_secret";
const now = 1765000000000;

test("verifies current timestamped Paystack signing secret signature", () => {
  const timestamp = Math.floor(now / 1000);
  const digest = createHmac("sha512", secret).update(String(timestamp)).update(".").update(raw).digest("hex");
  const headers = { "paystack-signature": `t=${timestamp},v1=whk_test:${digest}` };
  assert.equal(verifyPaystackSignature(raw, headers, { webhookSecret: secret, now }), true);
});

test("rejects stale timestamped signatures", () => {
  const timestamp = Math.floor(now / 1000) - 301;
  const digest = createHmac("sha512", secret).update(String(timestamp)).update(".").update(raw).digest("hex");
  assert.equal(verifyPaystackSignature(raw, { "paystack-signature": `t=${timestamp},v1=whk_test:${digest}` }, { webhookSecret: secret, now }), false);
});

test("rejects tampered raw webhook payloads", () => {
  const timestamp = Math.floor(now / 1000);
  const digest = createHmac("sha512", secret).update(String(timestamp)).update(".").update(raw).digest("hex");
  assert.equal(verifyPaystackSignature(Buffer.from(raw.toString() + " "), { "paystack-signature": `t=${timestamp},v1=whk_test:${digest}` }, { webhookSecret: secret, now }), false);
});

test("supports legacy x-paystack-signature while secret key remains configured", () => {
  const key = "sk_test_legacy_key";
  const digest = createHmac("sha512", key).update(raw).digest("hex");
  assert.equal(verifyPaystackSignature(raw, { "x-paystack-signature": digest }, { secretKey: key, now }), true);
});

test("rejects malformed and non-NGN payment events", () => {
  assert.equal(parsePaystackChargeEvent({ event: "charge.success", data: { id: 1, reference: "abc", amount: 5000, currency: "USD", status: "success" } }), null);
  assert.equal(parsePaystackChargeEvent({ event: "charge.success", data: { id: 1, reference: "abc", amount: 5000.5, currency: "NGN", status: "success" } }), null);
  assert.equal(parsePaystackChargeEvent({ event: "transfer.success", data: {} }), null);
});

test("normalizes a valid Paystack charge into trusted internal values", () => {
  const parsed = parsePaystackChargeEvent(JSON.parse(raw.toString()));
  assert.equal(parsed.amount, 5000);
  assert.equal(parsed.currency, "NGN");
  assert.equal(parsed.success, true);
  assert.equal(parsed.eventId, "charge.success:123");
});
