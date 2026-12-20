import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, createHash } from "node:crypto";
import { createPaystackWebhookRoute } from "../src/modules/financial-operations/webhook-routes.js";

const secret = "sk_test_webhook_route_secret";
const reference = "RVZPAY-test-webhook-route-0001";
const rawBody = Buffer.from(JSON.stringify({
  event: "charge.success",
  data: {
    id: 123456789,
    domain: "test",
    reference,
    amount: 50000,
    currency: "NGN",
    status: "success",
    paid_at: "2026-12-20T10:00:00.000Z",
  },
}));

function createHarness({ signature, rpcResult = { status: "confirmed" } }) {
  const originalFetch = globalThis.fetch;
  let outbound = 0;
  let result;
  let rpcBody;
  globalThis.fetch = async (input, init = {}) => {
    outbound += 1;
    const url = new URL(typeof input === "string" ? input : input.url);
    assert.equal(url.pathname, "/rest/v1/rpc/reevizit_process_paystack_event_guarded");
    rpcBody = JSON.parse(init.body);
    return new Response(JSON.stringify(rpcResult), {
      status: 200, headers: { "content-type": "application/json" },
    });
  };
  const route = createPaystackWebhookRoute({
    config: {
      paystackWebhookSecret: null,
      paystackSecretKey: secret,
      paystackMode: "test",
      supabaseUrl: "https://mock.supabase.test",
    },
    readRawBody: async () => rawBody,
    sendJson: (_response, status, body) => { result = { status, body }; },
    isSupabaseConfigured: () => true,
    supabaseHeaders: () => ({ "content-type": "application/json" }),
    createHash,
  });
  return {
    get outbound() { return outbound; },
    get rpcBody() { return rpcBody; },
    restore: () => { globalThis.fetch = originalFetch; },
    run: async () => route(
      { method: "POST", headers: { "x-paystack-signature": signature } },
      {},
      new URL("https://reevizit.test/api/v1/webhooks/paystack"),
    ).then(() => result),
  };
}

test("Paystack webhook verifies the raw signature and sends the trusted event to the guarded processor", async () => {
  const signature = createHmac("sha512", secret).update(rawBody).digest("hex");
  const h = createHarness({ signature });
  try {
    const result = await h.run();
    assert.equal(result.status, 200);
    assert.equal(result.body.received, true);
    assert.equal(result.body.result.status, "confirmed");
    assert.equal(h.outbound, 1);
    assert.equal(h.rpcBody.p_event_id, "charge.success:123456789");
    assert.equal(h.rpcBody.p_reference, reference);
    assert.equal(h.rpcBody.p_amount, 500);
    assert.equal(h.rpcBody.p_environment, "test");
  } finally {
    h.restore();
  }
});

test("Paystack webhook rejects invalid signatures without calling the payment processor", async () => {
  const h = createHarness({ signature: "0".repeat(128) });
  try {
    const result = await h.run();
    assert.equal(result.status, 401);
    assert.equal(result.body.error.code, "INVALID_WEBHOOK_SIGNATURE");
    assert.equal(h.outbound, 0);
  } finally {
    h.restore();
  }
});

test("Paystack webhook acknowledges an event-ID collision only after the guarded processor records the hold", async () => {
  const signature = createHmac("sha512", secret).update(rawBody).digest("hex");
  const h = createHarness({ signature, rpcResult: { status: "event_id_collision_held", payment_created: false } });
  try {
    const result = await h.run();
    assert.equal(result.status, 200);
    assert.equal(result.body.received, true);
    assert.equal(result.body.result.status, "event_id_collision_held");
    assert.equal(result.body.result.payment_created, false);
  } finally {
    h.restore();
  }
});
