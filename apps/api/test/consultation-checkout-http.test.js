import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "..");
let port;
const origin = "http://localhost:3000";
let baseUrl;
let child;

async function waitForServer() {
  let lastError;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child?.exitCode !== null && child?.exitCode !== undefined) {
      throw new Error(`Public API test server exited before becoming ready (code ${child.exitCode}).`);
    }
    try {
      await fetch(baseUrl + "/api/v1/health");
      return;
    } catch (error) {
      lastError = error;
    }
    await delay(100);
  }
  throw new Error(`Public API test server did not become ready: ${lastError?.message ?? "connection timed out"}`);
}

async function postPricing(body) {
  return fetch(baseUrl + "/api/v1/consultations/pricing", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function postCheckout(body, idempotencyKey = "public-checkout-test-0001", requestOrigin = origin) {
  return fetch(baseUrl + "/api/v1/consultations/checkout", {
    method: "POST",
    headers: {
      ...(requestOrigin ? { origin: requestOrigin } : {}),
      "content-type": "application/json",
      "idempotency-key": idempotencyKey,
    },
    body: JSON.stringify(body),
  });
}

before(async () => {
  const reservation = createServer();
  await new Promise((resolve, reject) => {
    reservation.once("error", reject);
    reservation.listen(0, "127.0.0.1", resolve);
  });
  port = reservation.address().port;
  await new Promise((resolve, reject) => reservation.close((error) => error ? reject(error) : resolve()));
  baseUrl = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [
    "--import", path.join(here, "support", "project-finance-mock-fetch.js"),
    "src/server.js",
  ], {
    cwd: apiRoot,
    env: {
      ...process.env,
      NODE_ENV: "test",
      PORT: String(port),
      SUPABASE_URL: "https://mock.supabase.test",
      SUPABASE_ANON_KEY: "mock-anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key",
      PAYSTACK_MODE: "test",
      PAYSTACK_SECRET_KEY: "sk_test_mock-secret",
      CORS_ALLOWED_ORIGINS: origin,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  let stdout = "";
  child.stderr.setEncoding("utf8");
  child.stdout.setEncoding("utf8");
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.stdout.on("data", (chunk) => { stdout += chunk; });
  await waitForServer().catch((error) => {
    throw new Error(`${error.message}; server stderr=${stderr}; server stdout=${stdout}`);
  });
});

after(async () => {
  if (child && child.exitCode === null) {
    child.kill("SIGTERM");
    await once(child, "exit");
  }
});

test("consultation pricing preview returns the backend NGN amount and commitment fee", async () => {
  const response = await postPricing({
    serviceIds: ["11111111-1111-4111-8111-111111111111"],
    packageIds: [],
  });

  assert.equal(response.status, 200, await response.clone().text());
  const payload = await response.json();
  assert.equal(payload.pricing.currency, "NGN");
  assert.equal(payload.pricing.starting_value_ngn, 5000);
  assert.equal(payload.pricing.commitment_fee_ngn, 500);
});

test("consultation pricing preview rejects an empty selection before calling the database", async () => {
  const response = await postPricing({ serviceIds: [], packageIds: [] });
  assert.equal(response.status, 422);
  assert.equal((await response.json()).error.code, "INVALID_CONSULTATION_SELECTION");
});

test("public customer checkout initializes Paystack once and reuses the same pending checkout on retry", async () => {
  const body = {
    name: "Ada Customer",
    email: "ada@example.com",
    phone: "+2348012345678",
    brief: "We need a customer-facing platform that explains our services and supports a clear project journey.",
    serviceIds: ["11111111-1111-4111-8111-111111111111"],
    packageIds: [],
    expectedPricingSnapshot: {
      currency: "NGN",
      starting_value_ngn: 5000,
      commitment_rate: 0.1,
      commitment_fee_ngn: 500,
      services: [{ id: "11111111-1111-4111-8111-111111111111", name: "Mock Service", currency: "NGN", amount_ngn: 5000 }],
      packages: [],
    },
    commitmentTermsAccepted: true,
    commitmentTermsVersion: "consultation-commitment-v1",
  };
  const response = await postCheckout(body);
  assert.equal(response.status, 201, await response.clone().text());
  const payload = await response.json();
  assert.equal(payload.checkoutUrl, "https://checkout.paystack.test/mock-reference");
  assert.equal(payload.reference, "RV-CHECKOUT-MOCK-0001");
  assert.equal(payload.reused, false);
  assert.equal(payload.amount, 500);
  assert.equal(payload.currency, "NGN");
  assert.equal(payload.pricing.startingValueNgn, 5000);
  assert.equal(payload.pricing.commitmentFeeNgn, 500);

  const retry = await postCheckout(body);
  assert.equal(retry.status, 200, await retry.clone().text());
  const retryPayload = await retry.json();
  assert.equal(retryPayload.checkoutUrl, payload.checkoutUrl);
  assert.equal(retryPayload.reference, payload.reference);
  assert.equal(retryPayload.reused, true);
});

test("checkout without a valid callback destination does not claim provider initialization", async () => {
  const response = await postCheckout({
    name: "No Callback Client",
    email: "no-callback@example.com",
    phone: "+2348012345678",
    brief: "We need a customer-facing platform with a reliable payment and consultation journey.",
    serviceIds: ["11111111-1111-4111-8111-111111111111"],
    packageIds: [],
    expectedPricingSnapshot: {
      currency: "NGN", starting_value_ngn: 5000, commitment_rate: 0.1, commitment_fee_ngn: 500,
      services: [{ id: "11111111-1111-4111-8111-111111111111", name: "Mock Service", currency: "NGN", amount_ngn: 5000 }],
      packages: [],
    },
    commitmentTermsAccepted: true,
    commitmentTermsVersion: "consultation-commitment-v1",
  }, "public-checkout-no-callback-0001", null);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, "PAYSTACK_CALLBACK_NOT_CONFIGURED");
});

test("ambiguous Paystack initialization returns a reference for verification instead of inviting a second charge", async () => {
  const response = await postCheckout({
    name: "Unknown Outcome Client",
    email: "unknown-outcome@example.com",
    phone: "+2348012345678",
    brief: "We need a customer-facing platform with a reliable payment and consultation journey.",
    serviceIds: ["11111111-1111-4111-8111-111111111111"],
    packageIds: [],
    expectedPricingSnapshot: {
      currency: "NGN", starting_value_ngn: 5000, commitment_rate: 0.1, commitment_fee_ngn: 500,
      services: [{ id: "11111111-1111-4111-8111-111111111111", name: "Mock Service", currency: "NGN", amount_ngn: 5000 }],
      packages: [],
    },
    commitmentTermsAccepted: true,
    commitmentTermsVersion: "consultation-commitment-v1",
  }, "public-checkout-unknown-outcome-0001");
  assert.equal(response.status, 503);
  const payload = await response.json();
  assert.equal(payload.error.code, "PAYMENT_INITIALIZATION_OUTCOME_UNKNOWN");
  assert.equal(payload.error.retryable, false);
  assert.equal(payload.reference, "RV-CHECKOUT-MOCK-6666");
});

test("public customer checkout keeps idempotency identity stable and rejects changed customer details or brief", async () => {
  const changedBrief = await postCheckout({
    name: "Ada Customer",
    email: "ada@example.com",
    phone: "+2348012345678",
    brief: "A materially different project brief must not reuse the first checkout identity.",
    serviceIds: ["11111111-1111-4111-8111-111111111111"],
    packageIds: [],
    expectedPricingSnapshot: {
      currency: "NGN",
      starting_value_ngn: 5000,
      commitment_rate: 0.1,
      commitment_fee_ngn: 500,
      services: [{ id: "11111111-1111-4111-8111-111111111111", name: "Mock Service", currency: "NGN", amount_ngn: 5000 }],
      packages: [],
    },
    commitmentTermsAccepted: true,
    commitmentTermsVersion: "consultation-commitment-v1",
  });
  assert.equal(changedBrief.status, 422);
  assert.match((await changedBrief.json()).error.message, /different customer details or selections/i);

  const changedCustomer = await postCheckout({
    name: "Different Customer",
    email: "different@example.com",
    phone: "+2348012345678",
    brief: "We need a customer-facing platform that explains our services and supports a clear project journey.",
    serviceIds: ["11111111-1111-4111-8111-111111111111"],
    packageIds: [],
    expectedPricingSnapshot: {
      currency: "NGN",
      starting_value_ngn: 5000,
      commitment_rate: 0.1,
      commitment_fee_ngn: 500,
      services: [{ id: "11111111-1111-4111-8111-111111111111", name: "Mock Service", currency: "NGN", amount_ngn: 5000 }],
      packages: [],
    },
    commitmentTermsAccepted: true,
    commitmentTermsVersion: "consultation-commitment-v1",
  });
  assert.equal(changedCustomer.status, 422);
  assert.match((await changedCustomer.json()).error.message, /different customer details or selections/i);
});

test("definitive Paystack initialization rejection is marked retryable", async () => {
  const response = await postCheckout({
    name: "Definitive Failure Client",
    email: "definitive@example.com",
    phone: "+2348012345678",
    brief: "We need a customer platform and want to arrange a consultation about the scope.",
    serviceIds: ["11111111-1111-4111-8111-111111111111"],
    packageIds: [],
    expectedPricingSnapshot: {
      currency: "NGN", starting_value_ngn: 5000, commitment_rate: 0.1, commitment_fee_ngn: 500,
      services: [{ id: "11111111-1111-4111-8111-111111111111", name: "Mock Service", currency: "NGN", amount_ngn: 5000 }],
      packages: [],
    },
    commitmentTermsAccepted: true,
    commitmentTermsVersion: "consultation-commitment-v1",
  }, "public-checkout-definitive-0001");
  assert.equal(response.status, 502);
  const payload = await response.json();
  assert.equal(payload.error.code, "PAYSTACK_INITIALIZATION_FAILED");
  assert.equal(payload.error.retryable, true);
  assert.equal(payload.reference, "RV-CHECKOUT-MOCK-4444");
});

test("ambiguous Paystack server failure is held instead of being marked failed or restarted", async () => {
  const body = {
    name: "Ambiguous Failure Client",
    email: "ambiguous@example.com",
    phone: "+2348012345678",
    brief: "We need a customer platform and want to arrange a consultation about the scope.",
    serviceIds: ["11111111-1111-4111-8111-111111111111"],
    packageIds: [],
    expectedPricingSnapshot: {
      currency: "NGN", starting_value_ngn: 5000, commitment_rate: 0.1, commitment_fee_ngn: 500,
      services: [{ id: "11111111-1111-4111-8111-111111111111", name: "Mock Service", currency: "NGN", amount_ngn: 5000 }],
      packages: [],
    },
    commitmentTermsAccepted: true,
    commitmentTermsVersion: "consultation-commitment-v1",
  };
  const key = "public-checkout-ambiguous-0001";
  const response = await postCheckout(body, key);
  assert.equal(response.status, 503);
  const payload = await response.json();
  assert.equal(payload.error.code, "PAYMENT_INITIALIZATION_OUTCOME_UNKNOWN");
  assert.equal(payload.error.retryable, false);
  assert.equal(payload.reference, "RV-CHECKOUT-MOCK-5555");

  const retry = await postCheckout(body, key);
  assert.equal(retry.status, 409);
  assert.equal((await retry.json()).error.code, "PAYMENT_INITIALIZATION_IN_PROGRESS");
});

test("payment verification surfaces an attempt held for manual review", async () => {
  const response = await fetch(baseUrl + "/api/v1/payments/verify?reference=RV-CHECKOUT-MOCK-5555", {
    headers: { origin }, cache: "no-store",
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.status, "review_required");
  assert.equal(payload.retryCheckoutUrl, null);
});

test("public customer checkout rejects a missing project brief", async () => {
  const response = await postCheckout({
    name: "Ada Customer",
    email: "ada@example.com",
    phone: "+2348012345678",
    serviceIds: ["11111111-1111-4111-8111-111111111111"],
    packageIds: [],
    commitmentTermsAccepted: true,
    commitmentTermsVersion: "consultation-commitment-v1",
  });

  assert.equal(response.status, 422);
  assert.equal((await response.json()).error.code, "INVALID_CONSULTATION_BRIEF");
});

test("public customer checkout rejects missing phone details without requiring admin login", async () => {
  const response = await postCheckout({
    name: "Ada Customer",
    email: "ada@example.com",
    phone: "",
    brief: "We need a customer-facing platform that explains our services and supports a clear project journey.",
    expectedPricingSnapshot: {
      currency: "NGN", starting_value_ngn: 5000, commitment_rate: 0.1, commitment_fee_ngn: 500,
      services: [{ id: "11111111-1111-4111-8111-111111111111", name: "Mock Service", currency: "NGN", amount_ngn: 5000 }], packages: [],
    },
    serviceIds: ["11111111-1111-4111-8111-111111111111"],
    packageIds: [],
    commitmentTermsAccepted: true,
    commitmentTermsVersion: "consultation-commitment-v1",
  });

  assert.equal(response.status, 422);
  assert.equal((await response.json()).error.code, "INVALID_CHECKOUT_CONTACT");
});


test("standalone public inquiry endpoint is no longer exposed", async () => {
  const response = await fetch(baseUrl + "/api/v1/inquiries", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ name: "Test Client", email: "test@example.com", brief: "This endpoint must no longer accept standalone inquiries." }),
  });
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error.code, "ROUTE_NOT_FOUND");
});


test("an expired Paystack URL is replaced with a fresh attempt for the same consultation", async () => {
  const response = await postCheckout({
    name: "Retry Customer",
    email: "retry@example.com",
    phone: "+2348012345678",
    brief: "We need a customer-facing platform and want to arrange a consultation about the scope.",
    serviceIds: ["11111111-1111-4111-8111-111111111111"],
    packageIds: [],
    expectedPricingSnapshot: {
      currency: "NGN", starting_value_ngn: 5000, commitment_rate: 0.1, commitment_fee_ngn: 500,
      services: [{ id: "11111111-1111-4111-8111-111111111111", name: "Mock Service", currency: "NGN", amount_ngn: 5000 }],
      packages: [],
    },
    commitmentTermsAccepted: true,
    commitmentTermsVersion: "consultation-commitment-v1",
  }, "public-checkout-retry-expired-0001");
  assert.equal(response.status, 201, await response.clone().text());
  const payload = await response.json();
  assert.equal(payload.reference, "RV-CHECKOUT-MOCK-RETRY-0001");
  assert.equal(payload.checkoutUrl, "https://checkout.paystack.test/mock-reference");
  assert.equal(payload.reused, false);
  assert.equal(payload.amount, 500);
  assert.equal(payload.currency, "NGN");
  const retryCall = globalThis.__reevizitMockCalls.find((call) =>
    call.url.endsWith("/rpc/reevizit_admin_create_consultation_retry_attempt"));
  assert.ok(retryCall, "fresh retry attempt must be created by the database RPC");
  assert.equal(retryCall.body.p_previous_attempt_id, "88888888-8888-4888-8888-999999999999");
  assert.equal(retryCall.body.p_environment, "test");
});
