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
let baseUrl;
const origin = "http://localhost:3000";
let child;
let cookie;

async function waitForServer() {
  let lastError;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child?.exitCode !== null && child?.exitCode !== undefined) {
      throw new Error(`Mock API server exited before becoming ready (code ${child.exitCode}).`);
    }
    try {
      // Readiness is about the TCP listener, not whether this path returns 2xx.
      // Middleware may legitimately return 404/503 while still proving the server is up.
      await fetch(baseUrl + "/api/v1/health");
      return;
    } catch (error) {
      lastError = error;
    }
    await delay(100);
  }
  throw new Error(`Mock API server did not become ready: ${lastError?.message ?? "connection timed out"}`);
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
  child.once("exit", (code) => {
    if (code !== 0) process.stderr.write(stderr + stdout);
  });
  await waitForServer();

  const login = await post("/api/v1/admin/session", {
    email: "admin@reevizit.test",
    password: "mock-password",
  }, { auth: false });
  const loginBody = await login.text();
  assert.equal(login.status, 200, `Admin mock login failed: HTTP ${login.status}; body=${loginBody}; server stderr=${stderr}; server stdout=${stdout}`);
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


test("milestone updates are bound to the URL project and current payment environment", async () => {
  const response = await fetch(baseUrl + "/api/v1/admin/projects/11111111-1111-4111-8111-111111111111/milestones", {
    method: "PATCH",
    headers: {
      origin,
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify({
      milestone_id: "33333333-3333-4333-8333-333333333333",
      status: "in_progress",
      target_date: "2026-12-31",
    }),
  });
  assert.equal(response.status, 200);
  const rpc = globalThis.__reevizitMockCalls.find((call) =>
    call.url.endsWith("/rpc/reevizit_admin_update_milestone_audited"));
  assert.ok(rpc, "scoped milestone RPC should be called");
  assert.equal(rpc.body.p_project_id, "11111111-1111-4111-8111-111111111111");
  assert.equal(rpc.body.p_milestone_id, "33333333-3333-4333-8333-333333333333");
  assert.equal(rpc.body.p_environment, "test");
});
