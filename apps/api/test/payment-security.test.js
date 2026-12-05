import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { parsePaystackChargeEvent, verifyPaystackSignature } from "../src/payment-security.js";

const raw = Buffer.from('{"event":"charge.success","data":{"id":123,"reference":"RVZPAY-test-123","amount":500000,"currency":"NGN","status":"success"}}');
const secret = "sk_test_signing_secret";

test("verifies the documented x-paystack-signature HMAC SHA-512", () => {
  const digest = createHmac("sha512", secret).update(raw).digest("hex");
  assert.equal(verifyPaystackSignature(raw, { "x-paystack-signature": digest }, { secretKey: secret }), true);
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

