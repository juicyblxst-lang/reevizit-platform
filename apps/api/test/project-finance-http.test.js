import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "..");
const port = 43127;
const origin = "http://localhost:3000";
const baseUrl = `http://127.0.0.1:${port}`;
let child;
let cookie;

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(baseUrl + "/api/v1/health");
      if (response.ok) return;
    } catch {}
    await delay(100);
  }
  throw new Error("Mock API server did not become ready.");
}

async function post(pathname, body, { auth = true, idempotencyKey } = {}) {
  return fetch(baseUrl + pathname, {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
      ...(auth && cookie ? { cookie } : {}),
      ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
    },
    body: JSON.stringify(body ?? {}),
  });
}

before(async () => {
  child = spawn(process.execPath, [
    "--import", path.join(here, "support", "mock-fetch.js"),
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
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.once("exit", (code) => {
    if (code !== 0) process.stderr.write(stderr);
  });
  await waitForServer();

  const login = await post("/api/v1/admin/session", {
    email: "admin@reevizit.test",
    password: "mock-password",
  }, { auth: false });
  assert.equal(login.status, 200);
  const setCookies = login.headers.getSetCookie();
  cookie = setCookies.map((value) => value.split(";")[0]).join("; ");
  assert.match(cookie, /reevizit_admin_access=mock-admin-access/);
});

after(async () => {
  if (child && child.exitCode === null) {
    child.kill("SIGTERM");
    await once(child, "exit");
  }
});

test("requires an authenticated administrator before project finance actions", async () => {
  const response = await post(
    "/api/v1/admin/project-instalments/11111111-1111-4111-8111-111111111111/payment-attempts",
    {},
    { auth: false },
  );
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error.code, "ADMIN_SESSION_REQUIRED");
});

test("rejects malformed instalment identifiers before calling the database", async () => {
  const response = await post(
    "/api/v1/admin/project-instalments/00000000-0000-0000-0000-000000000000/payment-attempts",
    {},
    { idempotencyKey: "http-test-bad-id-00000005" },
  );
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error.code, "INSTALMENT_NOT_FOUND");
});

test("rejects malformed idempotency keys before creating a payment attempt", async () => {
  const response = await post(
    "/api/v1/admin/project-instalments/11111111-1111-4111-8111-111111111111/payment-attempts",
    {},
    { idempotencyKey: "bad" },
  );
  assert.equal(response.status, 422);
  assert.equal((await response.json()).error.code, "INVALID_INSTALMENT_ATTEMPT");
});

test("creates an exact NGN instalment checkout through existing Paystack attempt RPCs", async () => {
  const response = await post(
    "/api/v1/admin/project-instalments/11111111-1111-4111-8111-111111111111/payment-attempts",
    {},
    { idempotencyKey: "http-test-create-00000001" },
  );
  assert.equal(response.status, 201);
  const payload = await response.json();
  assert.equal(payload.checkout_url, "https://checkout.paystack.test/mock-reference");
  assert.equal(payload.reused, false);
  assert.equal(payload.attempt.status, "pending");
});

test("reuses only an unexpired pending checkout without initializing Paystack again", async () => {
  const response = await post(
    "/api/v1/admin/project-instalments/22222222-2222-4222-8222-222222222222/payment-attempts",
    {},
    { idempotencyKey: "http-test-pending-00000002" },
  );
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.reused, true);
  assert.equal(payload.checkout_url, "https://checkout.paystack.test/existing");
});

test("marks a fixed instalment attempt failed when Paystack initialization fails", async () => {
  const response = await post(
    "/api/v1/admin/project-instalments/55555555-5555-4555-8555-555555555555/payment-attempts",
    {},
    { idempotencyKey: "http-test-provider-fail-0006" },
  );
  assert.equal(response.status, 502);
  assert.equal((await response.json()).error.code, "PAYSTACK_INSTALMENT_INITIALIZATION_FAILED");
});

test("rejects expired reused instalment attempts", async () => {
  const response = await post(
    "/api/v1/admin/project-instalments/33333333-3333-4333-8333-333333333333/payment-attempts",
    {},
    { idempotencyKey: "http-test-expired-00000003" },
  );
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error.code, "INSTALMENT_ATTEMPT_NOT_REUSABLE");
});

test("blocks generic invoice payment attempts when a fixed instalment schedule exists", async () => {
  const response = await post(
    "/api/v1/admin/invoices/44444444-4444-4444-8444-444444444444/payment-attempts",
    { amount: 500 },
    { idempotencyKey: "http-test-generic-00000004" },
  );
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error.code, "FIXED_INSTALMENT_REQUEST_REQUIRED");
});


test("rejects professional assignments with fees that cannot be represented to two decimals", async () => {
  const response = await post(
    "/api/v1/admin/projects/11111111-1111-4111-8111-111111111111/professional-assignments",
    { professional_id: "22222222-2222-4222-8222-222222222222", agreed_fee: "125.001" },
  );
  assert.equal(response.status, 422);
  assert.equal((await response.json()).error.code, "INVALID_PROFESSIONAL_FEE");
});

test("creates a professional assignment through the admin RPC", async () => {
  const response = await post(
    "/api/v1/admin/projects/11111111-1111-4111-8111-111111111111/professional-assignments",
    {
      professional_id: "22222222-2222-4222-8222-222222222222",
      agreed_fee: "500.00",
      scope_snapshot: { deliverables: ["Brand identity"] },
    },
  );
  assert.equal(response.status, 201);
  const payload = await response.json();
  assert.equal(payload.assignment.status, "offered");
  assert.equal(payload.assignment.agreed_fee, 500);
});

test("rejects invalid professional availability confirmation dates", async () => {
  const response = await post(
    "/api/v1/admin/professional-assignments/33333333-3333-4333-8333-333333333333/accept",
    { availability_confirmed_at: "not-a-date" },
  );
  assert.equal(response.status, 422);
  assert.equal((await response.json()).error.code, "INVALID_AVAILABILITY_CONFIRMATION");
});

test("accepts a professional assignment only with a valid availability confirmation", async () => {
  const response = await post(
    "/api/v1/admin/professional-assignments/33333333-3333-4333-8333-333333333333/accept",
    { availability_confirmed_at: "2026-12-16T12:00:00.000Z" },
  );
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.assignment.status, "accepted");
  assert.equal(payload.payables.length, 2);
});

test("rejects professional payout requests without an idempotency key", async () => {
  const response = await post(
    "/api/v1/admin/professional-payables/44444444-4444-4444-8444-444444444444/payouts",
    { funding_source: "working_capital", working_capital_reason: "Approved bridge funding" },
  );
  assert.equal(response.status, 422);
  assert.equal((await response.json()).error.code, "INVALID_PROFESSIONAL_PAYOUT");
});

test("initiates a working-capital payout through the controlled payout RPC", async () => {
  const response = await post(
    "/api/v1/admin/professional-payables/44444444-4444-4444-8444-444444444444/payouts",
    { funding_source: "working_capital", working_capital_reason: "Approved bridge funding" },
    { idempotencyKey: "http-payout-working-capital-01" },
  );
  assert.equal(response.status, 201);
  const payload = await response.json();
  assert.equal(payload.payout.status, "initiated");
  assert.equal(payload.payout.funding_source, "working_capital");
  assert.equal(payload.reused, false);
});

test("requires a bank transfer reference before confirming a professional payout", async () => {
  const response = await post(
    "/api/v1/admin/professional-payouts/55555555-5555-4555-8555-555555555555/confirm",
    {},
  );
  assert.equal(response.status, 422);
  assert.equal((await response.json()).error.code, "INVALID_PAYOUT_CONFIRMATION");
});

test("confirms a professional payout with a bank transfer reference", async () => {
  const response = await post(
    "/api/v1/admin/professional-payouts/55555555-5555-4555-8555-555555555555/confirm",
    { bank_reference: "BANK-TRANSFER-REF-001", evidence_note: "Transfer receipt reviewed" },
  );
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.payout.status, "confirmed");
  assert.equal(payload.payout.bank_reference, "BANK-TRANSFER-REF-001");
});
