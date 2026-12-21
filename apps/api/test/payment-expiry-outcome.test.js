import test from "node:test";
import assert from "node:assert/strict";
import { classifyPaystackExpiryOutcome } from "../src/modules/financial-operations/payment-expiry.js";

test("verified Paystack abandoned transactions are definitive and eligible for a fresh consultation retry", () => {
  assert.equal(classifyPaystackExpiryOutcome("abandoned"), "expired");
  assert.equal(classifyPaystackExpiryOutcome("ABANDONED"), "expired");
});

test("verified Paystack failed transactions remain definitive failures", () => {
  assert.equal(classifyPaystackExpiryOutcome("failed"), "expired");
});

test("pending, ongoing, unknown and missing provider outcomes require manual reconciliation", () => {
  for (const status of ["pending", "ongoing", "processing", "reversed", "unknown", null, undefined]) {
    assert.equal(classifyPaystackExpiryOutcome(status), "review_required", String(status));
  }
});
