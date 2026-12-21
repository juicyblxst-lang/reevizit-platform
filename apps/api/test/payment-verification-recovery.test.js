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
    writeAudit: async () => {},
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


test("downloadable consultation receipt includes authoritative NGN commitment and starting value", async () => {
  const reference = "RVZPAY-test-receipt-0001";
  let pdf;
  const auditEvents = [];
  const route = createFinancialOperationsPublicRoutes({
    config: { paystackMode: "test", supabaseUrl: "https://mock.supabase.test" },
    databaseGet: async (query) => {
      if (query.includes("reevizit_payments?")) return { data: [{
        id: "payment-1", invoice_id: null, consultation_id: "consultation-1",
        provider: "paystack", provider_reference: reference, amount_applied: "500",
        currency: "NGN", confirmed_at: "2026-12-20T10:00:00.000Z",
      }] };
      if (query.includes("reevizit_receipts?")) return { data: [{
        receipt_number: "RCT-2026-000001", currency: "NGN", amount: "500",
        issued_at: "2026-12-20T10:00:00.000Z",
      }] };
      if (query.includes("reevizit_consultations?")) {
        assert.match(query, /commitment_fee_ngn/);
        assert.match(query, /starting_value_ngn/);
        return { data: [{
          reference: "RV-CONSULT-0001",
          selected_services: [{ name: "Brand Identity" }],
          selected_packages: [{ name: "Foundation" }],
          commitment_fee_ngn: "500",
          starting_value_ngn: "5000",
          credit_status: "available",
        }] };
      }
      throw new Error("Unexpected receipt lookup: " + query);
    },
    sendJson: (_response, status, body) => { throw new Error("Unexpected JSON response " + status + ": " + JSON.stringify(body)); },
    sendPdf: (_response, filename, lines) => { pdf = { filename, lines }; },
    writeAudit: async (...args) => { auditEvents.push(args); },
    readJson: async () => ({}),
    UUID_PATTERN: /^[0-9a-f-]{36}$/i,
    supabaseHeaders: () => ({}),
    createHash,
    classifyPaystackTransactionStatus,
    hasAcceptedConsultationCommitmentTerms: () => true,
  });
  const handled = await route(
    { method: "GET", headers: {} },
    {},
    new URL("https://reevizit.test/api/v1/payments/receipt?reference=" + encodeURIComponent(reference)),
  );
  assert.equal(handled, true);
  assert.equal(pdf.filename, "RCT-2026-000001.pdf");
  assert.ok(pdf.lines.includes("Consultation commitment amount: NGN 500.00"));
  assert.ok(pdf.lines.includes("Selected work starting value: NGN 5000.00"));
  assert.ok(pdf.lines.includes("Package: Foundation"));
  assert.ok(pdf.lines.includes("Service: Brand Identity"));
  assert.equal(auditEvents.length, 1);
  assert.deepEqual(auditEvents[0].slice(1, 4), ["receipt_download_requested", "payment_handoff", "payment-1"]);
});


test("verification recovers a webhook-confirmed consultation and returns its official receipt", async () => {
  const originalFetch = globalThis.fetch;
  const reference = "RVZPAY-test-confirmed-0001";
  globalThis.fetch = async (input) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (url.hostname === "api.paystack.co" && url.pathname === "/transaction/verify/" + reference) {
      return new Response(JSON.stringify({ status: true, data: {
        id: 123456789, amount: 50000, currency: "NGN", domain: "test",
        reference, status: "success", paid_at: "2026-12-20T10:00:00.000Z",
      } }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.pathname === "/rest/v1/rpc/reevizit_process_paystack_event_guarded") {
      return new Response(JSON.stringify({ status: "duplicate_event" }), {
        status: 200, headers: { "content-type": "application/json" },
      });
    }
    throw new Error("Unexpected verification request: " + url.toString());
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
    databaseGet: async (query) => {
      if (query.includes("reevizit_payments?")) return { data: [{
        id: "payment-confirmed-1", status: "confirmed", amount_received: "500",
        amount_applied: "500", currency: "NGN", confirmed_at: "2026-12-20T10:00:00.000Z",
        invoice_id: null, consultation_id: "consultation-confirmed-1",
      }] };
      if (query.includes("reevizit_consultations?")) return { data: [{
        reference: "RV-CONSULT-0001",
        selected_services: [{ name: "Brand Identity" }],
        selected_packages: [{ name: "Foundation" }],
        commitment_fee_ngn: "500", starting_value_ngn: "5000",
        commitment_fee_usd: null, starting_value_usd: null, credit_status: "available",
      }] };
      if (query.includes("reevizit_receipts?")) return { data: [{
        id: "receipt-1", receipt_number: "RCT-2026-000001",
        currency: "NGN", amount: "500", issued_at: "2026-12-20T10:00:00.000Z",
      }] };
      throw new Error("Unexpected confirmed payment lookup: " + query);
    },
    sendJson: (_response, status, body) => { result = { status, body }; },
    sendPdf: () => {},
    readJson: async () => ({}),
    UUID_PATTERN: /^[0-9a-f-]{36}$/i,
    supabaseHeaders: () => ({ "content-type": "application/json" }),
    createHash,
    classifyPaystackTransactionStatus,
    hasAcceptedConsultationCommitmentTerms: () => true,
  });
  try {
    const handled = await route(
      { method: "GET", headers: {} },
      {},
      new URL("https://reevizit.test/api/v1/payments/verify?reference=" + encodeURIComponent(reference)),
    );
    assert.equal(handled, true);
    assert.equal(result.status, 200);
    assert.equal(result.body.status, "confirmed");
    assert.equal(result.body.receipt.receiptNumber, "RCT-2026-000001");
    assert.equal(result.body.receipt.amount, 500);
    assert.equal(result.body.receipt.startingValueAmount, 5000);
    assert.deepEqual(result.body.receipt.services, ["Brand Identity"]);
    assert.deepEqual(result.body.receipt.packages, ["Foundation"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("payment handoff status and WhatsApp redirect require a confirmed payment and record the handoff", async () => {
  const reference = "RVZPAY-test-handoff-0001";
  const auditEvents = [];
  let statusBody;
  let redirect;
  const route = createFinancialOperationsPublicRoutes({
    config: { paystackMode: "test", supabaseUrl: "https://mock.supabase.test" },
    databaseGet: async (query) => {
      if (query.includes("reevizit_payments?")) return { data: [{ id: "payment-handoff-1" }] };
      if (query.includes("reevizit_audit_log?")) return { data: [{ action: "receipt_download_requested" }] };
      throw new Error("Unexpected handoff lookup: " + query);
    },
    sendJson: (_response, status, body) => { statusBody = { status, body }; },
    sendPdf: () => {},
    readJson: async () => ({}),
    UUID_PATTERN: /^[0-9a-f-]{36}$/i,
    supabaseHeaders: () => ({}),
    createHash,
    classifyPaystackTransactionStatus,
    hasAcceptedConsultationCommitmentTerms: () => true,
    writeAudit: async (...args) => { auditEvents.push(args); },
  });

  await route(
    { method: "GET", headers: {} },
    {},
    new URL("https://reevizit.test/api/v1/payments/handoff-status?reference=" + encodeURIComponent(reference)),
  );
  assert.equal(statusBody.status, 200);
  assert.equal(statusBody.body.receiptDownloadRequested, true);
  assert.equal(statusBody.body.whatsappHandoffStarted, false);

  const response = {
    writeHead: (status, headers) => { redirect = { status, headers }; },
    end: () => {},
  };
  await route(
    { method: "GET", headers: {} },
    response,
    new URL("https://reevizit.test/api/v1/payments/whatsapp-handoff?reference=" + encodeURIComponent(reference) + "&message=" + encodeURIComponent("Hello Reevizit")),
  );
  assert.equal(redirect.status, 302);
  assert.match(redirect.headers.location, /^https:\/\/wa\.me\/2349133072627\?/);
  assert.equal(new URL(redirect.headers.location).searchParams.get("text"), "Hello Reevizit");
  assert.deepEqual(auditEvents[0].slice(1, 4), ["whatsapp_handoff_started", "payment_handoff", "payment-handoff-1"]);
});
