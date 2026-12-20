import test from "node:test";
import assert from "node:assert/strict";
import {
  clearCheckoutIdempotencyForReference,
  getOrCreateCheckoutIdempotencyKey,
  rememberCheckoutIdempotencyReference,
} from "../../web/src/lib/checkout-idempotency.js";

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

function withSessionStorage(run) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const storage = new MemoryStorage();
  globalThis.window = { sessionStorage: storage };
  return Promise.resolve(run(storage)).finally(() => {
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else delete globalThis.window;
  });
}

const checkoutIdentity = {
  name: "Ada Customer",
  email: "ada@example.com",
  phone: "+2348012345678",
  brief: "We need a customer platform with a clear service and payment journey.",
  serviceIds: ["11111111-1111-4111-8111-111111111111"],
  packageIds: [],
  expectedPricingSnapshot: {
    currency: "NGN", starting_value_ngn: 5000, commitment_rate: 0.1,
    commitment_fee_ngn: 500, services: [], packages: [],
  },
  commitmentTermsAccepted: true,
  commitmentTermsVersion: "consultation-commitment-v1",
};

test("checkout idempotency survives a component remount for the same complete checkout identity", async () => {
  await withSessionStorage(async () => {
    const firstMount = await getOrCreateCheckoutIdempotencyKey(checkoutIdentity);
    const secondMount = await getOrCreateCheckoutIdempotencyKey(checkoutIdentity);
    assert.equal(secondMount.key, firstMount.key);
    assert.equal(secondMount.storageKey, firstMount.storageKey);
    assert.equal(secondMount.persisted, true);
  });
});

test("changed customer details or pricing produce a separate checkout identity", async () => {
  await withSessionStorage(async () => {
    const first = await getOrCreateCheckoutIdempotencyKey(checkoutIdentity);
    const changedBrief = await getOrCreateCheckoutIdempotencyKey({
      ...checkoutIdentity,
      brief: "A materially different project brief with a different commercial scope.",
    });
    const changedPrice = await getOrCreateCheckoutIdempotencyKey({
      ...checkoutIdentity,
      expectedPricingSnapshot: { ...checkoutIdentity.expectedPricingSnapshot, commitment_fee_ngn: 750 },
    });
    assert.notEqual(changedBrief.key, first.key);
    assert.notEqual(changedPrice.key, first.key);
  });
});

test("an explicit failed-payment retry gets a new stable key distinct from the original attempt", async () => {
  await withSessionStorage(async () => {
    const firstAttempt = await getOrCreateCheckoutIdempotencyKey(checkoutIdentity);
    const retryMount = await getOrCreateCheckoutIdempotencyKey(checkoutIdentity, "RV-CONSULT-FAILED-0001");
    const retryRefresh = await getOrCreateCheckoutIdempotencyKey(checkoutIdentity, "RV-CONSULT-FAILED-0001");
    assert.notEqual(retryMount.key, firstAttempt.key);
    assert.equal(retryRefresh.key, retryMount.key);
  });
});

test("confirmed payment clears only the idempotency identity associated with its reference", async () => {
  await withSessionStorage(async (storage) => {
    const first = await getOrCreateCheckoutIdempotencyKey(checkoutIdentity);
    const second = await getOrCreateCheckoutIdempotencyKey({ ...checkoutIdentity, email: "other@example.com" });
    rememberCheckoutIdempotencyReference("RV-REF-0001", first.storageKey);
    rememberCheckoutIdempotencyReference("RV-REF-0002", second.storageKey);
    clearCheckoutIdempotencyForReference("RV-REF-0001");
    assert.equal(storage.getItem(first.storageKey), null);
    assert.notEqual(storage.getItem(second.storageKey), null);
  });
});
