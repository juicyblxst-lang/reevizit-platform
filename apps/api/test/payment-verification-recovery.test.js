import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createFinancialOperationsPublicRoutes } from "../src/modules/financial-operations/public-routes.js";
import { classifyPaystackTransactionStatus } from "../src/payment-security.js";

function createHarness(processingStatus) {
  const originalFetch = globalThis.fetch;
  const reference = "RVZPAY-test-987654321";
  globalThis.fetch = async (input) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (url.hostname === "api.paystack.co" && url.pathname === "/transaction/verify/" + reference) {
      return new Response(JSON.stringify({ status: true, data: {
        id: 987654321, amount: 50000, currency: "NGN", domain: "test",
        reference, status: "success", paid_at: "2026-12-20T10:00:00.000Z",
      } }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.pathname === "/rest/v1/rpc/reevizit_process_paystack_event_guarded") {
      return new Response(JSON.stringify({ status: processingStatus }), {
        status: 200, headers: { "content-type": "application/json" },
      });
    }
    throw new Error("Unexpected outbound request: " + url.toString());
  };
  let result;
  const route = createFinancialOperationsPublicRoutes({
    config: {
      paystackSecretKey: "sk_test_mock",
      paystackMode: "test",
      supabaseUrl: "https://mock.supabase.test",
      allowedOrigins: [],
      paystackCallbackUrl: "",
    },
    databaseGet: async () => ({ data: [] }),
    sendJson: (_response, status, body) => { result = { status, body }; },
    sendPdf: () => {},
    readJson: async () => ({}),
    UUID_PATTERN: /^[0-9a-f-]{36}$/i,
    supabaseHeaders: () => ({ "content-type": "application/json" }),
    createHash,
    classifyPaystackTransactionStatus,
    hasAcceptedConsultationCommitmentTerms: () => true,
  });
  return {
    reference,
    restore: () => { globalThis.fetch = originalFetch; },
    run: async () => {
      const handled = await route(
        { method: "GET", headers: {} },
        {},
        new URL("https://reevizit.test/api/v1/payments/verify?reference=" + encodeURIComponent(reference)),
      );
      assert.equal(handled, true);
      return result;
    },
  };
}

for (const processingStatus of ["duplicate_transaction_id_held", "event_id_collision_held", "exception_review", "review_required"]) {
  test(`payment verification exposes ${processingStatus} as review-required and suppresses retry checkout`, async () => {
    const h = createHarness(processingStatus);
    try {
      const result = await h.run();
      assert.equal(result.status, 200);
      assert.equal(result.body.status, "review_required");
      assert.equal(result.body.retryCheckoutUrl, null);
      assert.equal(result.body.reference, h.reference);
    } finally {
      h.restore();
    }
  });
}
