import { verifyPaystackSignature, parsePaystackChargeEvent } from "./index.js";

export function createPaystackWebhookRoute({ config, readRawBody, sendJson, isSupabaseConfigured, supabaseHeaders, createHash }) {
  return async function handlePaystackWebhook(request, response, url) {
    if (request.method === "POST" && url.pathname === "/api/v1/webhooks/paystack") {
      if (!config.paystackWebhookSecret && !config.paystackSecretKey) {
        sendJson(response, 503, { error: { code: "PAYSTACK_WEBHOOK_NOT_CONFIGURED", message: "Payment webhook verification is not configured." } }); return;
      }
      const rawBody = await readRawBody(request);
      if (!verifyPaystackSignature(rawBody, request.headers, {
        webhookSecret: config.paystackWebhookSecret,
        secretKey: config.paystackSecretKey,
        requireModern: config.paystackMode === "live",
      })) {
        sendJson(response, 401, { error: { code: "INVALID_WEBHOOK_SIGNATURE", message: "Webhook signature verification failed." } }); return;
      }
      let event;
      try { event = JSON.parse(rawBody.toString("utf8")); } catch {
        sendJson(response, 400, { error: { code: "INVALID_WEBHOOK_BODY", message: "Webhook body must be valid JSON." } }); return;
      }
      if (!isSupabaseConfigured(config)) {
        sendJson(response, 503, { error: { code: "PAYMENT_DATABASE_NOT_CONFIGURED", message: "Payment processing is temporarily unavailable." } }); return;
      }
      const parsedEvent = parsePaystackChargeEvent(event);
      if (!parsedEvent) {
        if (event && typeof event.event === "string" && !["charge.success", "charge.failed"].includes(event.event)) {
          sendJson(response, 200, { received: true, ignored: true }); return;
        }
        sendJson(response, 400, { error: { code: "INVALID_PAYMENT_EVENT", message: "Payment event is malformed or uses an unsupported currency." } }); return;
      }
      if (parsedEvent.domain !== config.paystackMode) {
        sendJson(response, 400, { error: { code: "PAYMENT_ENVIRONMENT_MISMATCH", message: "The payment event belongs to a different Paystack environment." } }); return;
      }
      const reference = parsedEvent.reference;
      const transactionId = parsedEvent.transactionId;
      const eventId = parsedEvent.eventId;
      const result = await fetch(config.supabaseUrl + "/rest/v1/rpc/reevizit_process_paystack_event_guarded", {
        method: "POST", headers: supabaseHeaders(),
        body: JSON.stringify({
          p_event_id: eventId, p_event_type: parsedEvent.eventType,
          p_payload_hash: createHash("sha256").update(rawBody).digest("hex"),
          p_reference: reference, p_transaction_id: transactionId,
          p_amount: parsedEvent.amount, p_currency: parsedEvent.currency,
          p_received_at: parsedEvent.receivedAt ?? new Date().toISOString(),
          p_success: parsedEvent.success, p_environment: config.paystackMode,
        }), cache: "no-store",
      });
      if (!result.ok) {
        console.error("Paystack webhook processing failed.", result.status);
        sendJson(response, 503, { error: { code: "PAYMENT_PROCESSING_FAILED", message: "The payment event could not be processed yet." } }); return;
      }
      sendJson(response, 200, { received: true, result: await result.json() }); return;
    }
    return false;
  };
}
