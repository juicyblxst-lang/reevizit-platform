import { createServer } from "node:http";
import { createCataloguePublicRoutes } from "./modules/catalogue/routes.js";
import { createCatalogueAdminRoutes } from "./modules/catalogue/admin-routes.js";
import { createProfessionalManagementRoutes } from "./modules/professional-management/routes.js";
import { createProjectFinanceRoutes } from "./modules/project-finance/routes.js";
import { createFinancialOperationsRoutes } from "./modules/financial-operations/routes.js";
import { createHash, createHmac } from "node:crypto";
import { validateInquirySubmission, hasAcceptedConsultationCommitmentTerms } from "./modules/catalogue/index.js";
import { readConfig, isSupabaseConfigured, createAdminSession, endAdminSession, requireAdmin } from "./infrastructure/index.js";
import {
  verifyPaystackSignature, parsePaystackChargeEvent, classifyPaystackTransactionStatus,
  createFinanceExportJob, getFinanceExportJob, startFinanceExportWorker,
  buildSettlementIndexes, reconcilePaystackSettlement,
} from "./modules/financial-operations/index.js";
import { parseCbnUsdNgnCentralRate } from "./cbn-rates.js";
import { parseNgnKobo } from "./modules/project-finance/index.js";

const config = readConfig();
const handleCataloguePublicRequest = createCataloguePublicRoutes({ databaseGet, getCurrentPublicFxRate, sendJson });
const MAX_BODY_BYTES = 32 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const INQUIRY_RATE_MAX = 5;
let cbnFxRefreshPromise = null;
let cbnFxRefreshLastAttemptAt = 0;
const CBN_FX_REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000;
const CBN_FX_MAX_AGE_MS = 36 * 60 * 60 * 1000;


async function allowInquirySubmission(email) {
  // Store only a keyed digest, never the customer's email, in the shared database limiter.
  const emailHash = createHmac("sha256", config.supabaseServiceRoleKey).update(email).digest("hex");
  const result = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_consume_inquiry_rate_limit`, {
    method: "POST",
    headers: supabaseHeaders(),
    body: JSON.stringify({ p_email_hash: emailHash }),
    cache: "no-store",
  });
  if (!result.ok) throw new Error("Inquiry rate-limit check failed.");
  const allowed = await result.json();
  if (typeof allowed !== "boolean") throw new Error("Inquiry rate-limit response was invalid.");
  return allowed;
}




function pdfEscape(value) {
  return String(value ?? "").normalize("NFKD").replace(/[^\x20-\x7E]/g, "?").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function createSimplePdf(lines) {
  const wrapped = [];
  for (const line of lines) {
    const value = String(line ?? "");
    if (!value) { wrapped.push(""); continue; }
    for (let i = 0; i < value.length; i += 82) wrapped.push(value.slice(i, i + 82));
  }
  const pageSize = 43;
  const pages = [];
  for (let i = 0; i < wrapped.length; i += pageSize) pages.push(wrapped.slice(i, i + pageSize));
  if (!pages.length) pages.push([""]);
  const objects = [];
  const pageRefs = [];
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push("");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  pages.forEach((page, pageIndex) => {
    const pageNumber = objects.length + 1;
    const contentNumber = pageNumber + 1;
    pageRefs.push(pageNumber + " 0 R");
    const commands = [
      "q", "1 1 1 rg", "0 0 595 842 re f", "Q",
      "q", "0.10 0.08 0.09 rg", "0 710 595 132 re f", "Q",
      "q", "1 0.57 0.16 rg", "0 704 595 6 re f", "Q",
      "BT", "/F2 23 Tf", "1 1 1 rg", "48 786 Td", "(reevizit) Tj", "ET",
      "q", "1 0.57 0.16 rg", "145 790 9 9 re f", "Q",
      "BT", "/F1 8 Tf", "0.82 0.78 0.77 rg", "48 765 Td", "(CREATIVE  /  TECHNOLOGY  /  STUDIO) Tj", "ET",
      "BT", "/F2 14 Tf", "1 0.57 0.16 rg", "48 735 Td", "(OFFICIAL PAYMENT RECEIPT) Tj", "ET",
      "q", "0.91 0.89 0.88 RG", "48 690 499 0 m", "547 690 l", "S", "Q",
      "BT", "/F1 8 Tf", "0.40 0.37 0.38 rg", "48 38 Td", "(REEVIZIT  |  Thank you for choosing us.) Tj", "ET",
      "BT", "/F1 8 Tf", "0.40 0.37 0.38 rg", "500 38 Td", "(" + (pageIndex + 1) + " / " + pages.length + ") Tj", "ET",
    ];
    let y = 666;
    for (const line of page) {
      if (!line) { y -= 8; continue; }
      const isHeading = /^[A-Z][A-Z ()&/-]{3,}$/.test(line);
      commands.push("BT", isHeading ? "/F2 9 Tf" : "/F1 9 Tf",
        isHeading ? "0.10 0.08 0.09 rg" : "0.22 0.20 0.21 rg",
        "48 " + y + " Td", "(" + pdfEscape(line) + ") Tj", "ET");
      y -= isHeading ? 19 : 15;
    }
    const stream = commands.join("\n");
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + contentNumber + " 0 R >>");
    objects.push("<< /Length " + Buffer.byteLength(stream, "ascii") + " >>\nstream\n" + stream + "\nendstream");
  });
  objects[1] = "<< /Type /Pages /Kids [" + pageRefs.join(" ") + "] /Count " + pages.length + " >>";
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
  });
  const xref = Buffer.byteLength(pdf, "ascii");
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (const offset of offsets.slice(1)) pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
  return Buffer.from(pdf, "ascii");
}

function sendPdf(response, filename, lines) {
  const pdf = createSimplePdf(lines);
  response.writeHead(200, {
    "content-type": "application/pdf",
    "content-length": String(pdf.length),
    "content-disposition": 'attachment; filename="' + filename + '"',
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(pdf);
}

function csvCell(value) {
  let text = value == null ? "" : String(value);
  if (/^[=+\-	\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function sendCsv(response, filename, headers, rows) {
  const body = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
  response.writeHead(200, {
    "content-type": "text/csv; charset=utf-8",
    "content-disposition": 'attachment; filename="' + filename + '"',
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end("\uFEFF" + body);
}

function sendJson(response, statusCode, body, headers = {}) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...headers,
  });
  response.end(JSON.stringify(body));
}

async function readRawBody(request) {
  const chunks = []; let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) { const error = new Error("Request body is too large."); error.statusCode = 413; throw error; }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}


async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("Request body is too large.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected an object.");
    return value;
  } catch {
    const error = new Error("Request body must be valid JSON.");
    error.statusCode = 400;
    throw error;
  }
}

function supabaseHeaders() {
  return {
    apikey: config.supabaseServiceRoleKey,
    authorization: `Bearer ${config.supabaseServiceRoleKey}`,
    "content-type": "application/json",
  };
}

async function databaseGet(path, extraHeaders = {}) {
  const result = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
    headers: { ...supabaseHeaders(), ...extraHeaders },
    cache: "no-store",
  });
  if (!result.ok) throw new Error("Database request failed.");
  return { data: await result.json(), contentRange: result.headers.get("content-range") };
}

function parseCount(contentRange) {
  if (!contentRange) return null;
  const total = contentRange.split("/").at(-1);
  return total && total !== "*" ? Number(total) : null;
}

async function databaseWrite(path, method, body) {
  const result = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
    method,
    headers: { ...supabaseHeaders(), prefer: "return=representation" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const payload = await result.json().catch(() => []);
  if (!result.ok) throw new Error("Database write failed.");
  return payload;
}

async function getCurrentPublicFxRate() {
  const result = await databaseGet("reevizit_exchange_rates?select=base_currency,quote_currency,rate,source,observed_at,is_admin_override&base_currency=eq.USD&quote_currency=eq.NGN&order=observed_at.desc,recorded_at.desc&limit=1");
  const current = result.data[0] ?? null;
  const now = Date.now();
  const currentObservedAt = current?.observed_at ? Date.parse(current.observed_at) : NaN;
  const currentFresh = Number.isFinite(currentObservedAt) &&
    now - currentObservedAt >= 0 && now - currentObservedAt <= CBN_FX_MAX_AGE_MS &&
    Number(current.rate) > 0;
  const toPublicRate = (row) => row ? ({
    baseCurrency: row.base_currency, quoteCurrency: row.quote_currency,
    rate: Number(row.rate), source: row.source, observedAt: row.observed_at,
  }) : null;

  if (current?.is_admin_override) return currentFresh ? toPublicRate(current) : null;
  if (currentFresh && now - cbnFxRefreshLastAttemptAt < CBN_FX_REFRESH_INTERVAL_MS) return toPublicRate(current);
  if (cbnFxRefreshPromise) return cbnFxRefreshPromise;
  if (now - cbnFxRefreshLastAttemptAt < CBN_FX_REFRESH_INTERVAL_MS) return currentFresh ? toPublicRate(current) : null;

  cbnFxRefreshLastAttemptAt = now;
  cbnFxRefreshPromise = (async () => {
    try {
      const response = await fetch("https://www.cbn.gov.ng/api/GetAllExchangeRates?format=json", {
        headers: { accept: "application/json", "user-agent": "Reevizit/1.0" },
        cache: "no-store", signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error("CBN exchange-rate feed is unavailable.");
      const published = parseCbnUsdNgnCentralRate(await response.json());
      if (!published) throw new Error("CBN exchange-rate feed did not contain a valid USD central rate.");
      const existingDate = String(current?.source ?? "").match(/published (\d{4}-\d{2}-\d{2})/i)?.[1] ?? null;
      if (existingDate && published.rateDate < existingDate) return currentFresh ? toPublicRate(current) : null;

      const observedAt = new Date().toISOString();
      const source = "Central Bank of Nigeria official USD/NGN central reference rate (published " + published.rateDate + ")";
      await databaseWrite("reevizit_exchange_rates", "POST", {
        base_currency: "USD", quote_currency: "NGN", rate: published.rate,
        source, observed_at: observedAt, is_admin_override: false,
      });
      return { baseCurrency: "USD", quoteCurrency: "NGN", rate: published.rate, source, observedAt };
    } catch {
      return currentFresh ? toPublicRate(current) : null;
    } finally {
      cbnFxRefreshPromise = null;
    }
  })();
  return cbnFxRefreshPromise;
}

async function databaseUpsert(path, conflictColumn, body) {
  const result = await fetch(`${config.supabaseUrl}/rest/v1/${path}?on_conflict=${encodeURIComponent(conflictColumn)}`, {
    method: "POST",
    headers: { ...supabaseHeaders(), prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const payload = await result.json().catch(() => []);
  if (!result.ok) throw new Error("Database upsert failed.");
  return payload;
}

async function writeAudit(actorUserId, action, entityType, entityId, metadata = {}) {
  await databaseWrite("reevizit_audit_log", "POST", {
    actor_user_id: actorUserId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    metadata,
  });
}



async function handlePublicRequest(request, response, url) {
  if (!isSupabaseConfigured(config)) {
    sendJson(response, 503, { error: { code: "API_NOT_CONFIGURED", message: "The Reevizit data service is not configured yet." } });
    return true;
  }
  if (await handleCataloguePublicRequest(request, response, url)) return true;

  if (request.method === "POST" && url.pathname === "/api/v1/consultations/checkout") {
    if (!config.paystackSecretKey) {
      sendJson(response, 503, { error: { code: "PAYSTACK_NOT_CONFIGURED", message: "Secure payment is not available yet. Please contact Reevizit." } });
      return true;
    }
    const input = await readJson(request);
    if (!hasAcceptedConsultationCommitmentTerms(input)) {
      sendJson(response, 422, { error: { code: "CONSULTATION_TERMS_REQUIRED", message: "Please review and accept the consultation commitment terms before continuing." } });
      return true;
    }
    const serviceIds = input.serviceIds;
    const packageIds = input.packageIds;
    const idempotencyKey = request.headers["idempotency-key"] ?? input.idempotencyKey;
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const phone = typeof input.phone === "string" ? input.phone.trim() : "";
    if (name.length < 2 || name.length > 120 || phone.length < 7 || phone.length > 32) {
      sendJson(response, 422, { error: { code: "INVALID_CHECKOUT_CONTACT", message: "Enter your full name and a valid phone number." } });
      return true;
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      sendJson(response, 422, { error: { code: "INVALID_CHECKOUT_EMAIL", message: "Enter a valid email address for your payment receipt." } });
      return true;
    }
    if (!Array.isArray(serviceIds) || serviceIds.length > 20 || !serviceIds.every((id) => typeof id === "string" && UUID_PATTERN.test(id)) ||
      !Array.isArray(packageIds) || packageIds.length > 10 || !packageIds.every((id) => typeof id === "string" && UUID_PATTERN.test(id)) ||
      serviceIds.length + packageIds.length === 0 ||
      typeof idempotencyKey !== "string" || !/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)) {
      sendJson(response, 422, { error: { code: "INVALID_CONSULTATION_CHECKOUT", message: "Your selected services could not be validated. Return to the catalogue, refresh your selection, and try again." } });
      return true;
    }
    const scopedIdempotencyKey=createHash("sha256").update(config.paystackMode+":"+idempotencyKey).digest("hex");
    const checkout = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_public_create_consultation_checkout`, {
      method: "POST", headers: supabaseHeaders(),
      body: JSON.stringify({
        p_name: name, p_email: email, p_phone: phone || null,
        p_service_ids: serviceIds, p_package_ids: packageIds,
        p_idempotency_key: scopedIdempotencyKey,
        p_commitment_terms_accepted: input.commitmentTermsAccepted,
        p_commitment_terms_version: input.commitmentTermsVersion,
        p_environment: config.paystackMode,
      }), cache: "no-store",
    });
    const checkoutData = await checkout.json().catch(() => ({}));
    if (!checkout.ok) {
      const schemaOutdated = checkoutData.code === "PGRST202" || /could not find the function .*schema cache/i.test(String(checkoutData.message ?? ""));
      const validation = !schemaOutdated && (checkout.status === 400 || checkout.status === 404);
      sendJson(response, schemaOutdated ? 503 : validation ? 422 : 503, {
        error: {
          code: schemaOutdated ? "CONSULTATION_CHECKOUT_SCHEMA_OUTDATED" : validation ? "CONSULTATION_CHECKOUT_INVALID" : "CONSULTATION_CHECKOUT_UNAVAILABLE",
          message: schemaOutdated
            ? "Secure checkout is temporarily unavailable while the payment setup is updated. Please try again shortly or contact us."
            : validation ? (checkoutData.message ?? "Your selection is no longer available. Refresh the catalogue.") : "We could not prepare your checkout. Please try again.",
        },
      });
      return true;
    }
    const attempt = checkoutData.attempt;
    if (!attempt?.id || !attempt.provider_reference || !Number.isFinite(Number(attempt.amount))) {
      sendJson(response, 503, { error: { code: "CONSULTATION_CHECKOUT_INVALID", message: "We could not prepare your payment. Please try again." } });
      return true;
    }
    if (attempt.checkout_url && checkoutData.reused) {
      sendJson(response, 200, { checkoutUrl: attempt.checkout_url, reference: attempt.provider_reference, reused: true });
      return true;
    }
    if (attempt.status !== "created") {
      sendJson(response, 409, { error: { code: "PAYMENT_ATTEMPT_NOT_REUSABLE", message: "This payment attempt has already been processed. Refresh checkout to start again." } });
      return true;
    }
    try {
      const origin = request.headers.origin;
      const callbackUrl = config.paystackCallbackUrl || (origin && config.allowedOrigins.includes(origin) ? origin + "/checkout/confirmation" : "");
      if (!callbackUrl) {
        sendJson(response, 503, { error: { code: "PAYSTACK_CALLBACK_NOT_CONFIGURED", message: "Checkout callback URL is not configured for this preview." } });
        return true;
      }
      const initialized = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: { authorization: "Bearer " + config.paystackSecretKey, "content-type": "application/json" },
        body: JSON.stringify({
          email: checkoutData.email,
          amount: String(Math.round(Number(attempt.amount) * 100)),
          currency: "NGN",
          reference: attempt.provider_reference,
          callback_url: callbackUrl,
          channels: ["card", "bank", "bank_transfer", "ussd"],
          metadata: {
            consultation_id: checkoutData.consultation_id,
            consultation_reference: checkoutData.consultation_reference,
            attempt_id: attempt.id,
            environment: config.paystackMode,
            custom_fields: [
              { display_name: "Reevizit consultation", variable_name: "consultation_reference", value: checkoutData.consultation_reference },
              { display_name: "Commitment payment", variable_name: "commitment_fee", value: String(Number(attempt.amount)) + " NGN" },
            ],
          },
        }), cache: "no-store",
      });
      const providerPayload = await initialized.json().catch(() => ({}));
      if (!initialized.ok || providerPayload.status !== true || typeof providerPayload.data?.authorization_url !== "string") {
        await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_admin_fail_paystack_attempt`, {
          method: "POST", headers: supabaseHeaders(),
          body: JSON.stringify({ p_attempt_id: attempt.id, p_reason: "Provider initialization failed" }), cache: "no-store",
        }).catch(() => {});
        sendJson(response, 502, { error: { code: "PAYSTACK_INITIALIZATION_FAILED", message: providerPayload.message ?? "Paystack could not initialize this payment. Please try again." } });
        return true;
      }
      const finalized = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_admin_finalize_paystack_attempt`, {
        method: "POST", headers: supabaseHeaders(),
        body: JSON.stringify({ p_attempt_id: attempt.id, p_checkout_url: providerPayload.data.authorization_url }), cache: "no-store",
      });
      if (!finalized.ok) throw new Error("Payment attempt could not be finalized.");
      await finalized.json().catch(() => ({}));
      sendJson(response, 201, { checkoutUrl: providerPayload.data.authorization_url, reference: attempt.provider_reference, reused: false });
    } catch (error) {
      console.error("Consultation payment initialization failed.", error);
      sendJson(response, 502, { error: { code: "PAYSTACK_INITIALIZATION_FAILED", message: "We could not start your payment. Please try again." } });
    }
    return true;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/payments/verify") {
    const reference = url.searchParams.get("reference") ?? "";
    if (!config.paystackSecretKey || !/^[A-Za-z0-9._=-]{1,200}$/.test(reference)) {
      sendJson(response, 422, { error: { code: "INVALID_PAYMENT_REFERENCE", message: "A valid payment reference is required." } });
      return true;
    }
    const verified = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
      headers: { authorization: "Bearer " + config.paystackSecretKey }, cache: "no-store",
    });
    const payload = await verified.json().catch(() => ({}));
    if (!verified.ok || payload.status !== true || !payload.data) {
      sendJson(response, 502, { error: { code: "PAYMENT_VERIFICATION_UNAVAILABLE", message: "We could not verify this payment yet. Please refresh in a moment." } });
      return true;
    }
    const data = payload.data;
    const transactionId = String(data.id ?? "");
    const amountKobo = Number(data.amount);
    if (!transactionId || !Number.isSafeInteger(amountKobo) || amountKobo <= 0 || data.currency !== "NGN" || data.domain !== config.paystackMode || data.reference !== reference) {
      sendJson(response, 422, { error: { code: "PAYMENT_VERIFICATION_INVALID", message: "The payment details did not match this checkout." } });
      return true;
    }
    const transactionStatus = classifyPaystackTransactionStatus(data.status);
    if (transactionStatus === "pending") {
      sendJson(response, 202, { status: "processing", message: "Paystack has not returned a final payment status yet. Please refresh shortly." });
      return true;
    }
    if (transactionStatus === "reversed") {
      sendJson(response, 200, { status: "review_required", message: "Paystack reports this transaction as reversed. Reevizit must review it before changing the payment record." });
      return true;
    }
    if (transactionStatus === "unknown") {
      sendJson(response, 422, { error: { code: "PAYMENT_STATUS_UNSUPPORTED", message: "Paystack returned an unsupported transaction status. No payment record was changed." } });
      return true;
    }
    const success = transactionStatus === "success";
    const processed = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_process_paystack_event`, {
      method: "POST", headers: supabaseHeaders(),
      body: JSON.stringify({
        p_event_id: (success ? "charge.success:" : "charge.failed:") + transactionId,
        p_event_type: success ? "charge.success" : "charge.failed",
        p_payload_hash: createHash("sha256").update(JSON.stringify(payload)).digest("hex"),
        p_reference: reference, p_transaction_id: transactionId,
        p_amount: amountKobo / 100, p_currency: data.currency,
        p_received_at: data.paid_at ?? data.transaction_date ?? new Date().toISOString(),
        p_success: success, p_environment: config.paystackMode,
      }), cache: "no-store",
    });
    const processedPayload = await processed.json().catch(() => ({}));
    if (!processed.ok) {
      sendJson(response, 503, { error: { code: "PAYMENT_CONFIRMATION_PENDING", message: "Payment was checked, but confirmation is still processing. Please refresh shortly." } });
      return true;
    }
    const recorded = await databaseGet("reevizit_payments?provider=eq.paystack&provider_reference=eq." + encodeURIComponent(reference) + "&environment=eq."+config.paystackMode+"&select=id,status,amount_received,amount_applied,currency,confirmed_at,invoice_id,consultation_id&limit=1");
    const payment = recorded.data[0];
    const paymentStatus = payment?.status;
    let receipt = null;
    if (paymentStatus === "confirmed" && payment.consultation_id) {
      try {
        const [consultationResult, receiptResult] = await Promise.all([
          databaseGet("reevizit_consultations?id=eq." + encodeURIComponent(payment.consultation_id) + "&environment=eq."+config.paystackMode+"&select=reference,selected_services,selected_packages,commitment_fee_usd,starting_value_usd,credit_status&limit=1"),
          databaseGet("reevizit_receipts?payment_id=eq." + encodeURIComponent(payment.id) + "&environment=eq."+config.paystackMode+"&select=id,receipt_number,currency,amount,issued_at&limit=1"),
        ]);
        const consultation = consultationResult.data[0];
        const officialReceipt = receiptResult.data[0];
        if (consultation && officialReceipt) {
          receipt = {
            receiptId: officialReceipt.id, receiptNumber: officialReceipt.receipt_number,
            invoiceNumber: null, projectNumber: null, consultationReference: consultation.reference,
            amount: Number(payment.amount_applied), currency: officialReceipt.currency,
            isConsultationPayment: true,
            startingValueAmount: Number(consultation.commitment_fee_usd) > 0
              ? Number(payment.amount_applied) * Number(consultation.starting_value_usd) / Number(consultation.commitment_fee_usd)
              : null,
            paidAt: officialReceipt.issued_at ?? payment.confirmed_at ?? data.paid_at ?? data.transaction_date ?? null,
            services: (consultation.selected_services ?? []).map((item) => item.name).filter(Boolean),
            packages: (consultation.selected_packages ?? []).map((item) => item.name).filter(Boolean),
            commitmentFeeUsd: Number(consultation.commitment_fee_usd),
            startingValueUsd: Number(consultation.starting_value_usd),
            creditStatus: consultation.credit_status,
          };
        }
      } catch (error) {
        console.error("Verified consultation receipt lookup failed.", error);
      }
    } else if (paymentStatus === "confirmed" && payment.invoice_id) {
      try {
        const [invoiceResult, receiptResult] = await Promise.all([
          databaseGet("reevizit_invoices?id=eq." + encodeURIComponent(payment.invoice_id) + "&environment=eq."+config.paystackMode+"&select=id,invoice_number,project_id&limit=1"),
          databaseGet("reevizit_receipts?payment_id=eq." + encodeURIComponent(payment.id) + "&environment=eq."+config.paystackMode+"&select=id,receipt_number,currency,amount,issued_at&limit=1"),
        ]);
        const invoice = invoiceResult.data[0];
        const officialReceipt = receiptResult.data[0];
        if (invoice && officialReceipt) {
          const projectResult = await databaseGet("reevizit_projects?id=eq." + encodeURIComponent(invoice.project_id) + "&environment=eq."+config.paystackMode+"&select=project_number,inquiry_id,title&limit=1");
          const project = projectResult.data[0];
          const inquiryId = project?.inquiry_id;
          let services = [];
          let packages = [];
          if (inquiryId) {
            const [serviceResult, packageResult] = await Promise.all([
              databaseGet("reevizit_inquiry_services?inquiry_id=eq." + encodeURIComponent(inquiryId) + "&select=service_name_snapshot"),
              databaseGet("reevizit_inquiry_packages?inquiry_id=eq." + encodeURIComponent(inquiryId) + "&select=package_name_snapshot"),
            ]);
            services = serviceResult.data.map((item) => item.service_name_snapshot).filter(Boolean);
            packages = packageResult.data.map((item) => item.package_name_snapshot).filter(Boolean);
          }
          const inquiryResult = inquiryId ? await databaseGet("reevizit_inquiries?id=eq." + encodeURIComponent(inquiryId) + "&select=reference&limit=1") : { data: [] };
          receipt = {
            receiptId: officialReceipt.id, receiptNumber: officialReceipt.receipt_number,
            invoiceNumber: invoice.invoice_number, projectNumber: project?.project_number ?? null,
            consultationReference: inquiryResult.data[0]?.reference ?? null,
            amount: Number(project?.title?.startsWith("Consultation -") ? payment.amount_applied : officialReceipt.amount),
            currency: officialReceipt.currency,
            isConsultationPayment: Boolean(project?.title?.startsWith("Consultation -")),
            startingValueAmount: project?.title?.startsWith("Consultation -") ? Number(payment.amount_applied) * 10 : null,
            paidAt: officialReceipt.issued_at ?? payment.confirmed_at ?? null, services, packages,
          };
        }
      } catch (error) {
        console.error("Historical payment receipt lookup failed.", error);
      }
    }
    sendJson(response, 200, {
      status: paymentStatus === "confirmed" ? "confirmed" : paymentStatus === "exception_review" ? "review_required" : success ? "processing" : "failed",
      reference,
      receipt,
    });
    return true;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/payments/receipt") {
    const reference = url.searchParams.get("reference") ?? "";
    if (!/^[A-Za-z0-9._=-]{1,200}$/.test(reference)) {
      sendJson(response, 422, { error: { code: "INVALID_PAYMENT_REFERENCE", message: "A valid payment reference is required." } });
      return true;
    }
    const paymentResult = await databaseGet("reevizit_payments?provider=eq.paystack&provider_reference=eq." + encodeURIComponent(reference) + "&environment=eq."+config.paystackMode+"&status=eq.confirmed&select=id,invoice_id,consultation_id,provider,provider_reference,amount_applied,currency,confirmed_at&limit=1");
    const payment = paymentResult.data[0];
    if (!payment) {
      sendJson(response, 404, { error: { code: "PAYMENT_RECEIPT_NOT_FOUND", message: "A confirmed receipt could not be found for this payment." } });
      return true;
    }
    const receiptResult = await databaseGet("reevizit_receipts?payment_id=eq." + encodeURIComponent(payment.id) + "&environment=eq."+config.paystackMode+"&select=receipt_number,currency,amount,issued_at&limit=1");
    const receipt = receiptResult.data[0];
    if (!receipt) {
      sendJson(response, 404, { error: { code: "PAYMENT_RECEIPT_NOT_FOUND", message: "The official receipt is not available yet." } });
      return true;
    }
    let lines;
    if (payment.consultation_id) {
      const consultationResult = await databaseGet("reevizit_consultations?id=eq." + encodeURIComponent(payment.consultation_id) + "&environment=eq."+config.paystackMode+"&select=reference,selected_services,selected_packages,commitment_fee_usd,starting_value_usd,credit_status&limit=1");
      const consultation = consultationResult.data[0];
      if (!consultation) {
        sendJson(response, 404, { error: { code: "PAYMENT_RECEIPT_NOT_FOUND", message: "The consultation receipt details are not available." } });
        return true;
      }
      const services = (consultation.selected_services ?? []).map((item) => item.name).filter(Boolean);
      const packages = (consultation.selected_packages ?? []).map((item) => item.name).filter(Boolean);
      lines = [
        "REEVIZIT", "OFFICIAL PAYMENT RECEIPT", "",
        "Receipt number: " + receipt.receipt_number,
        "Consultation reference: " + consultation.reference,
        "Description: Consultation commitment payment",
        "", "PAYMENT DETAILS", "Payment status: PAID",
        "Payment method: " + String(payment.provider ?? "paystack").toUpperCase(),
        "Payment reference: " + payment.provider_reference,
        "Date paid: " + (receipt.issued_at ?? payment.confirmed_at ?? "—"),
        "Amount received: " + Number(payment.amount_applied).toFixed(2) + " " + receipt.currency,
        "Commitment amount: USD " + Number(consultation.commitment_fee_usd).toFixed(2),
        "Indicative selection starting value: USD " + Number(consultation.starting_value_usd).toFixed(2),
        "Project credit status: " + consultation.credit_status,
        "", "SELECTED SERVICES AND PACKAGES",
        ...(packages.length ? packages.map((name) => "Package: " + name) : []),
        ...(services.length ? services.map((name) => "Service: " + name) : []),
        "", "If Reevizit and the client agree to proceed with a project, its USD commitment value is credited toward the agreed project budget.",
        "Thank you for choosing Reevizit.",
      ];
    } else if (payment.invoice_id) {
      const invoiceResult = await databaseGet("reevizit_invoices?id=eq." + encodeURIComponent(payment.invoice_id) + "&environment=eq."+config.paystackMode+"&select=invoice_number,project_id&limit=1");
      const invoice = invoiceResult.data[0];
      if (!invoice) {
        sendJson(response, 404, { error: { code: "PAYMENT_RECEIPT_NOT_FOUND", message: "The invoice receipt details are not available." } });
        return true;
      }
      const projectResult = await databaseGet("reevizit_projects?id=eq." + encodeURIComponent(invoice.project_id) + "&environment=eq."+config.paystackMode+"&select=project_number,title&limit=1");
      const project = projectResult.data[0] ?? {};
      lines = [
        "REEVIZIT", "OFFICIAL PAYMENT RECEIPT", "",
        "Receipt number: " + receipt.receipt_number,
        "Invoice number: " + invoice.invoice_number,
        "Project reference: " + (project.project_number ?? "—"),
        "Description: " + (project.title ?? "Project payment"), "",
        "PAYMENT DETAILS", "Payment status: PAID",
        "Payment method: " + String(payment.provider ?? "paystack").toUpperCase(),
        "Payment reference: " + payment.provider_reference,
        "Date paid: " + (receipt.issued_at ?? payment.confirmed_at ?? "—"),
        "Amount received: " + Number(project.title?.startsWith("Consultation -") ? payment.amount_applied : receipt.amount).toFixed(2) + " " + receipt.currency,
        "", "This receipt confirms payment received by Reevizit.", "Thank you for choosing Reevizit.",
      ];
    } else {
      sendJson(response, 404, { error: { code: "PAYMENT_RECEIPT_NOT_FOUND", message: "The official receipt is not available." } });
      return true;
    }
    sendPdf(response, receipt.receipt_number + ".pdf", lines);
    return true;
  }

  if (request.method === "POST" && url.pathname === "/api/v1/inquiries") {
    const input = await readJson(request);
    const validation = validateInquirySubmission(input);
    if (!validation.valid) {
      sendJson(response, 422, { errors: validation.errors });
      return true;
    }
    if (!validation.value.serviceIds.every((id) => UUID_PATTERN.test(id))) {
      sendJson(response, 422, { errors: { serviceIds: "Choose services from the published catalogue." } });
      return true;
    }
    if (!validation.value.packageIds.every((id) => UUID_PATTERN.test(id))) {
      sendJson(response, 422, { errors: { packageIds: "Choose packages from the published catalogue." } });
      return true;
    }
    let inquiryAllowed;
    try {
      inquiryAllowed = await allowInquirySubmission(validation.value.email);
    } catch {
      // Fail closed: do not accept a lead when the abuse-control store is unavailable.
      sendJson(response, 503, { error: { code: "INQUIRY_RATE_LIMIT_UNAVAILABLE", message: "Inquiry submission is temporarily unavailable. Please try again shortly." } });
      return true;
    }
    if (!inquiryAllowed) {
      sendJson(response, 429, { error: { code: "INQUIRY_RATE_LIMITED", message: "Too many inquiries were submitted for this email. Please try again later." } }, { "retry-after": "900" });
      return true;
    }
    const result = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_submit_inquiry`, {
      method: "POST",
      headers: supabaseHeaders(),
      body: JSON.stringify({
        p_name: validation.value.name,
        p_email: validation.value.email,
        p_phone: validation.value.phone,
        p_brief: validation.value.brief,
        p_service_ids: validation.value.serviceIds,
        p_package_ids: validation.value.packageIds,
      }),
      cache: "no-store",
    });
    const payload = await result.json().catch(() => ({}));
    if (!result.ok) {
      const isValidation = result.status === 400 || result.status === 404;
      sendJson(response, isValidation ? 422 : 503, isValidation
        ? { errors: { serviceIds: "One or more selected services are no longer available. Refresh the catalogue and try again." } }
        : { error: { code: "INQUIRY_PERSISTENCE_FAILED", message: "We could not save your inquiry. Please try again later." } });
      return true;
    }
    sendJson(response, 201, { inquiry: { reference: payload.reference, status: payload.status } });
    return true;
  }
  return false;
}

async function handleAdminRequest(request, response, url) {
  if (!isSupabaseConfigured(config)) {
    sendJson(response, 503, { error: { code: "ADMIN_NOT_CONFIGURED", message: "Admin access is not configured on the API server." } });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/v1/admin/session") {
    const result = await createAdminSession(request, response, config, readJson);
    sendJson(response, result.status, result.body);
    return;
  }

  if (request.method === "DELETE" && url.pathname === "/api/v1/admin/session") {
    const result = await endAdminSession(request, response, config);
    sendJson(response, result.status, result.body);
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/admin/session") {
    const user = await requireAdmin(request, response, config);
    if (!user) {
      sendJson(response, 401, { error: { code: "ADMIN_SESSION_REQUIRED", message: "Sign in with an authorized admin account." } });
      return;
    }
    sendJson(response, 200, { user });
    return;
  }

  const user = await requireAdmin(request, response, config);
  if (!user) {
    sendJson(response, 401, { error: { code: "ADMIN_SESSION_REQUIRED", message: "Sign in with an authorized admin account." } });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/reconciliation") {
    const result = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_admin_financial_reconciliation`, {
      method: "POST", headers: supabaseHeaders(), body: JSON.stringify({p_environment:config.paystackMode}), cache: "no-store",
    });
    const payload = await result.json().catch(() => ({}));
    if (!result.ok) {
      sendJson(response, 503, { error: { code: "RECONCILIATION_UNAVAILABLE", message: "The financial reconciliation report is temporarily unavailable." } });
      return;
    }
    await writeAudit(user.id, "finance.reconciliation_viewed", "finance_reconciliation", null, {
      status: payload.status, discrepancy_count: payload.summary?.discrepancies ?? 0,
    });
    sendJson(response, 200, { reconciliation: payload });
    return;
  }

  async function callAdminRpc(name, body) {
    const result = await fetch(`${config.supabaseUrl}/rest/v1/rpc/${name}`, {
      method: "POST", headers: supabaseHeaders(), body: JSON.stringify(body), cache: "no-store",
    });
    const payload = await result.json().catch(() => ({}));
    if (!result.ok) {
      const code = result.status === 404 ? 404 : result.status === 400 ? 422 : 409;
      const error = new Error(payload.message ?? "The requested operation could not be completed.");
      error.statusCode = code;
      throw error;
    }
    return payload;
  }

  async function auditDocument(action, type, id, metadata = {}) {
    await writeAudit(user.id, action, type, id, metadata);
  }

  const catalogueAdminRoutes = createCatalogueAdminRoutes({ databaseGet, sendJson, readJson, callAdminRpc, UUID_PATTERN });
  await catalogueAdminRoutes(request, response, url, user);
  if (response.headersSent) return;

  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/paystack-verifications") {
    const result = await databaseGet(
      "reevizit_paystack_invoice_verifications?status=eq.pending&environment=eq."+config.paystackMode+"&select=id,provider_event_id,event_type,provider_reference,provider_transaction_id,amount,currency,received_at,created_at&order=created_at.asc&limit=100"
    );
    sendJson(response, 200, { verifications: result.data });
    return;
  }

  const paystackVerificationMatch = url.pathname.match(/^\/api\/v1\/admin\/finance\/paystack-verifications\/([0-9a-f-]{36})\/confirm$/i);
  if (request.method === "POST" && paystackVerificationMatch) {
    if (!UUID_PATTERN.test(paystackVerificationMatch[1])) {
      sendJson(response, 404, { error: { code: "PAYMENT_VERIFICATION_NOT_FOUND", message: "Payment verification record not found." } });
      return;
    }
    const result = await callAdminRpc("reevizit_admin_confirm_paystack_invoice_payment", {
      p_verification_id: paystackVerificationMatch[1],
      p_actor_user_id: user.id,p_environment:config.paystackMode,
    });
    sendJson(response, 200, { confirmation: result, environment:config.paystackMode });
    return;
  }

  const quotePdfMatch = url.pathname.match(/^\/api\/v1\/admin\/quotes\/([^/]+)\/pdf$/);
  if (request.method === "GET" && quotePdfMatch) {
    if (!UUID_PATTERN.test(quotePdfMatch[1])) { sendJson(response,404,{error:{code:"QUOTE_NOT_FOUND",message:"Quote not found."}});return; }
    const [quotes,versions] = await Promise.all([
      databaseGet("reevizit_quotes?id=eq."+quotePdfMatch[1]+"&select=*&limit=1"),
      databaseGet("reevizit_quote_versions?quote_id=eq."+quotePdfMatch[1]+"&select=*&order=version_number.desc"),
    ]);
    if (!quotes.data.length || !versions.data.length) { sendJson(response,404,{error:{code:"QUOTE_NOT_FOUND",message:"Quote not found."}});return; }
    const quote=quotes.data[0],version=versions.data.find(v=>v.version_number===quote.current_version)??versions.data[0];
    const items=await databaseGet("reevizit_quote_version_items?quote_version_id=eq."+version.id+"&select=*&order=display_order.asc");
    const lines=["REEVIZIT","QUOTATION","",quote.quote_number+" · Version "+version.version_number,
      "Client: "+quote.client_name,"Email: "+quote.client_email,"Currency: "+quote.currency,
      "Status: "+quote.status,"Valid until: "+(quote.valid_until??"Not specified"),"",
      "Title: "+version.title,"Scope:",version.scope,"","Assumptions:",version.assumptions??"None specified",
      "Exclusions:",version.exclusions??"None specified","Estimated duration:",version.estimated_duration??"Not specified",
      "Terms:",version.terms??"Not specified","","LINE ITEMS"];
    for(const item of items.data) lines.push(item.description+" | "+item.quantity+" x "+item.unit_price+" "+version.currency+" = "+(Number(item.quantity)*Number(item.unit_price)).toFixed(2));
    lines.push("","Subtotal: "+version.subtotal+" "+version.currency,"Discount: "+version.discount+" "+version.currency,"Total: "+version.total+" "+version.currency,"",
      "This document reflects the current stored quote version. Acceptance is recorded separately by Reevizit administration.");
    sendPdf(response,quote.quote_number+".pdf",lines);return;
  }

  const invoicePdfMatch = url.pathname.match(/^\/api\/v1\/admin\/invoices\/([^/]+)\/pdf$/);
  if (request.method === "GET" && invoicePdfMatch) {
    if (!UUID_PATTERN.test(invoicePdfMatch[1])) { sendJson(response,404,{error:{code:"INVOICE_NOT_FOUND",message:"Invoice not found."}});return; }
    const [invoices,items] = await Promise.all([
      databaseGet("reevizit_invoices?id=eq."+invoicePdfMatch[1]+"&environment=eq."+config.paystackMode+"&select=*&limit=1"),
      databaseGet("reevizit_invoice_items?invoice_id=eq."+invoicePdfMatch[1]+"&select=*&order=display_order.asc"),
    ]);
    if (!invoices.data.length) { sendJson(response,404,{error:{code:"INVOICE_NOT_FOUND",message:"Invoice not found."}});return; }
    const invoice=invoices.data[0];
    const projects=await databaseGet("reevizit_projects?id=eq."+invoice.project_id+"&environment=eq."+config.paystackMode+"&select=client_name,client_email,title,project_number&limit=1");
    const project=projects.data[0]??{};
    const lines=["REEVIZIT","INVOICE","",invoice.invoice_number,"Client: "+project.client_name,"Email: "+project.client_email,
      "Project: "+project.project_number+" · "+project.title,"Currency: "+invoice.currency,"Status: "+invoice.status,
      "Issued: "+(invoice.issued_at??"Draft — not issued"),"Due date: "+(invoice.due_date??"Not specified"),"",
      "LINE ITEMS"];
    for(const item of items.data) lines.push(item.description+" | "+item.quantity+" x "+item.unit_price+" "+invoice.currency+" = "+(Number(item.quantity)*Number(item.unit_price)).toFixed(2));
    lines.push("","Subtotal: "+invoice.subtotal+" "+invoice.currency,"Discount: "+invoice.discount+" "+invoice.currency,
      "Total: "+invoice.total+" "+invoice.currency,"Amount recorded paid: "+invoice.amount_paid+" "+invoice.currency,
      "Balance: "+(Number(invoice.total)-Number(invoice.amount_paid)).toFixed(2)+" "+invoice.currency,"",
      "Payment is confirmed only after provider verification and ledger reconciliation.");
    sendPdf(response,invoice.invoice_number+".pdf",lines);return;
  }

  const receiptPdfMatch = url.pathname.match(/^\/api\/v1\/admin\/receipts\/([^/]+)\/pdf$/);
  if (request.method === "GET" && receiptPdfMatch) {
    if (!UUID_PATTERN.test(receiptPdfMatch[1])) { sendJson(response,404,{error:{code:"RECEIPT_NOT_FOUND",message:"Receipt not found."}});return; }
    const receipts=await databaseGet("reevizit_receipts?id=eq."+receiptPdfMatch[1]+"&environment=eq."+config.paystackMode+"&select=*&limit=1");
    if (!receipts.data.length) { sendJson(response,404,{error:{code:"RECEIPT_NOT_FOUND",message:"Receipt not found."}});return; }
    const receipt=receipts.data[0];
    const payments=await databaseGet("reevizit_payments?id=eq."+receipt.payment_id+"&environment=eq."+config.paystackMode+"&select=*&limit=1");
    const payment=payments.data[0]??{};
    if (receipt.consultation_id) {
      const consultations=await databaseGet("reevizit_consultations?id=eq."+receipt.consultation_id+"&environment=eq."+config.paystackMode+"&select=reference,client_email,selected_services,selected_packages,commitment_fee_usd,starting_value_usd,credit_status&limit=1");
      const consultation=consultations.data[0];
      if (!consultation) { sendJson(response,404,{error:{code:"RECEIPT_NOT_FOUND",message:"Consultation receipt details not found."}});return; }
      const packages=(consultation.selected_packages??[]).map((item)=>item.name).filter(Boolean);
      const services=(consultation.selected_services??[]).map((item)=>item.name).filter(Boolean);
      sendPdf(response,receipt.receipt_number+".pdf",[
        "REEVIZIT","OFFICIAL PAYMENT RECEIPT","",receipt.receipt_number,
        "Consultation: "+consultation.reference,
        "Client email: "+consultation.client_email,
        "Description: Consultation commitment payment",
        "Provider: "+payment.provider,
        "Provider reference: "+payment.provider_reference,
        "Date received: "+(receipt.issued_at??payment.received_at??""),
        "Currency: "+receipt.currency,
        "Amount received: "+receipt.amount+" "+receipt.currency,
        "Commitment credit if project proceeds: USD "+Number(consultation.commitment_fee_usd).toFixed(2),
        "Selected work starting value: USD "+Number(consultation.starting_value_usd).toFixed(2),
        "Credit status: "+consultation.credit_status,
        "","SELECTED PACKAGES AND SERVICES",
        ...packages.map((name)=>"Package: "+name),
        ...services.map((name)=>"Service: "+name),
        "","This receipt confirms payment of the consultation commitment. The USD commitment value is credited toward the agreed project budget if both parties proceed.",
      ]);
      return;
    }
    const invoices=receipt.invoice_id
      ? await databaseGet("reevizit_invoices?id=eq."+receipt.invoice_id+"&environment=eq."+config.paystackMode+"&select=invoice_number,project_id&limit=1")
      : {data:[]};
    const project=invoices.data[0]?await databaseGet("reevizit_projects?id=eq."+invoices.data[0].project_id+"&environment=eq."+config.paystackMode+"&select=client_name,client_email&limit=1"):{data:[]};
    sendPdf(response,receipt.receipt_number+".pdf",["REEVIZIT","PAYMENT RECEIPT","",receipt.receipt_number,
      "Invoice: "+(invoices.data[0]?.invoice_number??""),"Client: "+(project.data[0]?.client_name??""),
      "Email: "+(project.data[0]?.client_email??""),"Provider: "+payment.provider,
      "Provider reference: "+payment.provider_reference,"Date received: "+(receipt.issued_at??payment.received_at??""),
      "Currency: "+receipt.currency,"Amount applied: "+receipt.amount+" "+receipt.currency,
      "","This receipt records a verified payment received by Reevizit."]);
    return;
  }

  const quoteMatch = url.pathname.match(/^\/api\/v1\/admin\/quotes(?:\/([^/]+)(?:\/(versions|issue|decision))?)?$/);
  if (quoteMatch) {
    const id = quoteMatch[1];
    const action = quoteMatch[2];
    if (request.method === "GET" && !id) {
      const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
      const limit = Math.max(1, Math.min(50, Number(url.searchParams.get("limit") ?? "20") || 20));
      const query = new URLSearchParams({ select: "*", order: "created_at.desc", limit: String(limit), offset: String((page-1)*limit) });
      const result = await databaseGet(`reevizit_quotes?${query}`, { prefer: "count=exact" });
      sendJson(response, 200, { quotes: result.data, pagination: { page, limit, total: parseCount(result.contentRange) } }); return;
    }
    if (request.method === "POST" && !id) {
      const input = await readJson(request);
      const items = input.items;
      const payload = await callAdminRpc("reevizit_admin_create_quote_full_audited", {
        p_inquiry_id: input.inquiry_id ?? null, p_client_name: input.client_name,
        p_client_email: input.client_email, p_currency: input.currency, p_title: input.title,
        p_scope: input.scope, p_assumptions: input.assumptions ?? null, p_exclusions: input.exclusions ?? null,
        p_estimated_duration: input.estimated_duration ?? null, p_terms: input.terms ?? null,
        p_items: items, p_actor_user_id: user.id,
        p_valid_until: input.valid_until ?? null, p_discount: input.discount ?? 0,
      });
      sendJson(response, 201, payload); return;
    }
    if (id && !UUID_PATTERN.test(id)) { sendJson(response,404,{error:{code:"QUOTE_NOT_FOUND",message:"Quote not found."}}); return; }
    if (request.method === "GET" && id && !action) {
      const [quotes, versions] = await Promise.all([
        databaseGet(`reevizit_quotes?id=eq.${id}&select=*&limit=1`),
        databaseGet(`reevizit_quote_versions?quote_id=eq.${id}&select=*&order=version_number.desc`),
      ]);
      if (!quotes.data.length) { sendJson(response,404,{error:{code:"QUOTE_NOT_FOUND",message:"Quote not found."}}); return; }
      const items = versions.data.length ? await databaseGet(`reevizit_quote_version_items?quote_version_id=in.(${versions.data.map(v=>v.id).join(",")})&select=*&order=display_order.asc`) : {data:[]};
      sendJson(response,200,{quote:quotes.data[0],versions:versions.data.map(v=>({...v,items:items.data.filter(i=>i.quote_version_id===v.id)}))}); return;
    }
    if (request.method === "POST" && id && action === "versions") {
      const input=await readJson(request);
      const result=await callAdminRpc("reevizit_admin_create_quote_version_full_audited",{p_quote_id:id,p_title:input.title,p_scope:input.scope,p_assumptions:input.assumptions??null,p_exclusions:input.exclusions??null,p_estimated_duration:input.estimated_duration??null,p_terms:input.terms??null,p_items:input.items,p_actor_user_id:user.id,p_discount:input.discount??0});
      sendJson(response,201,result);return;
    }
    if (request.method === "POST" && id && action === "issue") {
      const result=await callAdminRpc("reevizit_admin_issue_quote_audited",{p_quote_id:id,p_actor_user_id:user.id});
      sendJson(response,200,{quote:result});return;
    }
    if (request.method === "POST" && id && action === "decision") {
      const input=await readJson(request);
      const result=await callAdminRpc("reevizit_admin_record_quote_decision_audited",{p_quote_id:id,p_decision:input.decision,p_channel:input.channel,p_note:input.note??null,p_actor_user_id:user.id});
      sendJson(response,200,{quote:result});return;
    }
  }

  if(request.method==="GET"&&url.pathname==="/api/v1/admin/consultations"){
    const page=Math.max(1,Number(url.searchParams.get("page")??"1")||1);
    const limit=Math.max(1,Math.min(50,Number(url.searchParams.get("limit")??"20")||20));
    const creditStatus=url.searchParams.get("credit_status");
    const query=new URLSearchParams({select:"id,reference,client_email,selected_services,selected_packages,starting_value_usd,commitment_fee_usd,commitment_fee_ngn,fx_rate_value,fx_rate_source,fx_rate_observed_at,payment_status,credit_status,paid_at,created_at,amount_credited_usd,amount_credited_project_currency,agreed_project_id",environment:"eq."+config.paystackMode,order:"created_at.desc",limit:String(limit),offset:String((page-1)*limit)});
    if(creditStatus&&["pending","available","applied","forfeited"].includes(creditStatus))query.set("credit_status","eq."+creditStatus);
    const result=await databaseGet("reevizit_consultations?"+query.toString(),{prefer:"count=exact"});
    sendJson(response,200,{consultations:result.data,pagination:{page,limit,total:parseCount(result.contentRange)}});
    return;
  }

  const commitmentForfeitMatch=url.pathname.match(/^\/api\/v1\/admin\/consultations\/([^/]+)\/forfeit-commitment$/);
  if(request.method==="POST"&&commitmentForfeitMatch){
    if(!UUID_PATTERN.test(commitmentForfeitMatch[1])){
      sendJson(response,404,{error:{code:"CONSULTATION_NOT_FOUND",message:"Consultation not found."}});return;
    }
    const input=await readJson(request);
    if(typeof input.note!=="string"||input.note.trim().length<5||input.note.length>1000){
      sendJson(response,422,{error:{code:"INVALID_FORFEITURE_REASON",message:"Provide a reason of at least five characters."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_forfeit_consultation_commitment",{
      p_consultation_id:commitmentForfeitMatch[1],p_note:input.note.trim(),p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,result);return;
  }

  const professionalRoutes = createProfessionalManagementRoutes({ config, databaseGet, sendJson, readJson, callAdminRpc, UUID_PATTERN, parseNgnKobo, createHash });
  await professionalRoutes(request, response, url, user);
  if (response.headersSent) return;

  const projectFinanceRoutes = createProjectFinanceRoutes({ config, databaseGet, sendJson, readJson, callAdminRpc, UUID_PATTERN, parseCount });
  await projectFinanceRoutes(request, response, url, user);
  if (response.headersSent) return;

  const financialOperationsRoutes = createFinancialOperationsRoutes({ config, databaseGet, sendJson, readJson, callAdminRpc, UUID_PATTERN, createHash, parseCount, sendCsv, auditDocument, writeAudit, createFinanceExportJob, getFinanceExportJob, buildSettlementIndexes, reconcilePaystackSettlement });
  await financialOperationsRoutes(request, response, url, user);
  if (response.headersSent) return;

  const invoiceMatch=url.pathname.match(/^\/api\/v1\/admin\/invoices(?:\/([^/]+)(?:\/(issue))?)?$/);
  if(invoiceMatch){
    const id=invoiceMatch[1],action=invoiceMatch[2];
    if(request.method==="GET"&&!id){
      const page=Math.max(1,Number(url.searchParams.get("page")??"1")||1),limit=Math.max(1,Math.min(50,Number(url.searchParams.get("limit")??"20")||20));
      const query=new URLSearchParams({select:"*,project:reevizit_projects(client_email,consultation_id)",environment:"eq."+config.paystackMode,order:"created_at.desc",limit:String(limit),offset:String((page-1)*limit)});
      const result=await databaseGet(`reevizit_invoices?${query}`,{prefer:"count=exact"});
      sendJson(response,200,{invoices:result.data,pagination:{page,limit,total:parseCount(result.contentRange)}});return;
    }
    if(id&&!UUID_PATTERN.test(id)){sendJson(response,404,{error:{code:"INVOICE_NOT_FOUND",message:"Invoice not found."}});return;}
    if(id){
      const scopedInvoice=await databaseGet(`reevizit_invoices?id=eq.${id}&environment=eq.${config.paystackMode}&select=id&limit=1`);
      if(!scopedInvoice.data.length){sendJson(response,404,{error:{code:"INVOICE_NOT_FOUND",message:"Invoice not found in this payment environment."}});return;}
    }
    if(request.method==="POST"&&!id){
      const input=await readJson(request);
      const projectScope=await databaseGet("reevizit_projects?id=eq."+encodeURIComponent(input.project_id??"")+"&environment=eq."+config.paystackMode+"&select=id&limit=1");
      if(!projectScope.data.length){sendJson(response,409,{error:{code:"PAYMENT_ENVIRONMENT_MISMATCH",message:"Create the invoice from a project in the current payment environment."}});return;}
      if(input.consultation_id){
        const consultationScope=await databaseGet("reevizit_consultations?id=eq."+encodeURIComponent(input.consultation_id)+"&environment=eq."+config.paystackMode+"&select=id&limit=1");
        if(!consultationScope.data.length){sendJson(response,409,{error:{code:"PAYMENT_ENVIRONMENT_MISMATCH",message:"The consultation belongs to a different payment environment."}});return;}
      }
      const rpcArgs={p_project_id:input.project_id,p_quote_id:input.quote_id??null,p_currency:input.currency,p_items:input.items,p_actor_user_id:user.id,p_due_date:input.due_date??null,p_discount:input.discount??0};
      const result=input.consultation_id
        ? await callAdminRpc("reevizit_admin_create_invoice_with_consultation_audited",{...rpcArgs,p_consultation_id:input.consultation_id,p_environment:config.paystackMode})
        : await callAdminRpc("reevizit_admin_create_invoice_audited",rpcArgs);
      sendJson(response,201,result);return;
    }
    if(request.method==="GET"&&id&&!action){
      const [invoices,items]=await Promise.all([
        databaseGet(`reevizit_invoices?id=eq.${id}&environment=eq.${config.paystackMode}&select=*&limit=1`),
        databaseGet(`reevizit_invoice_items?invoice_id=eq.${id}&select=*&order=display_order.asc`),
      ]);
      if(!invoices.data.length){sendJson(response,404,{error:{code:"INVOICE_NOT_FOUND",message:"Invoice not found."}});return;}
      sendJson(response,200,{invoice:invoices.data[0],items:items.data});return;
    }
    if(request.method==="PATCH"&&id&&!action){
      const input=await readJson(request);
      const result=await callAdminRpc("reevizit_admin_update_draft_invoice",{p_invoice_id:id,p_due_date:input.due_date??null,p_notes:input.notes??null,p_items:input.items,p_discount:input.discount??0,p_actor_user_id:user.id});
      sendJson(response,200,result);return;
    }
    if(request.method==="POST"&&id&&action==="issue"){
      const invoice=await callAdminRpc("reevizit_admin_issue_invoice_audited",{p_invoice_id:id,p_actor_user_id:user.id});
      sendJson(response,200,{invoice});return;
    }
  }

  if (request.method === "GET" && url.pathname === "/api/v1/admin/inquiries") {
    const page = Math.max(1, Math.min(10000, Number(url.searchParams.get("page") ?? "1") || 1));
    const pageSize = Math.max(1, Math.min(50, Number(url.searchParams.get("limit") ?? "20") || 20));
    const status = url.searchParams.get("status");
    const allowedStatuses = new Set(["pending_review", "approved", "declined", "converted", "closed"]);
    if (status && !allowedStatuses.has(status)) {
      sendJson(response, 422, { error: { code: "INVALID_STATUS_FILTER", message: "Choose a valid inquiry status." } });
      return;
    }
    const query = new URLSearchParams({
      select: "id,reference,name,email,phone,status,submitted_at",
      order: "submitted_at.desc",
      limit: String(pageSize),
      offset: String((page - 1) * pageSize),
    });
    if (status) query.set("status", `eq.${status}`);
    const result = await databaseGet(`reevizit_inquiries?${query.toString()}`, { prefer: "count=exact" });
    sendJson(response, 200, {
      inquiries: result.data,
      pagination: { page, limit: pageSize, total: parseCount(result.contentRange) },
    });
    return;
  }

  const detailMatch = url.pathname.match(/^\/api\/v1\/admin\/inquiries\/([^/]+)$/);
  if (request.method === "GET" && url.pathname === "/api/v1/admin/activity") {
    const page = Math.max(1, Math.min(10000, Number(url.searchParams.get("page") ?? "1") || 1));
    const pageSize = Math.max(1, Math.min(100, Number(url.searchParams.get("limit") ?? "50") || 50));
    const query = new URLSearchParams({
      select: "id,actor_user_id,action,entity_type,entity_id,metadata,created_at",
      order: "created_at.desc",
      limit: String(pageSize),
      offset: String((page - 1) * pageSize),
    });
    const result = await databaseGet(`reevizit_audit_log?${query.toString()}`, { prefer: "count=exact" });
    sendJson(response, 200, {
      events: result.data,
      pagination: { page, limit: pageSize, total: parseCount(result.contentRange) },
    });
    return;
  }

  const actionMatch = url.pathname.match(/^\/api\/v1\/admin\/inquiries\/([^/]+)\/(status|notes)$/);
  if (request.method === "POST" && actionMatch) {
    const id = actionMatch[1];
    const action = actionMatch[2];
    if (!UUID_PATTERN.test(id)) {
      sendJson(response, 404, { error: { code: "INQUIRY_NOT_FOUND", message: "Inquiry not found." } });
      return;
    }
    const input = await readJson(request);
    const functionName = action === "status" ? "reevizit_admin_update_inquiry_status" : "reevizit_admin_add_inquiry_note";
    const rpcBody = action === "status"
      ? { p_inquiry_id: id, p_status: input.status, p_actor_user_id: user.id }
      : { p_inquiry_id: id, p_note: input.note, p_actor_user_id: user.id };
    const result = await fetch(`${config.supabaseUrl}/rest/v1/rpc/${functionName}`, {
      method: "POST",
      headers: supabaseHeaders(),
      body: JSON.stringify(rpcBody),
      cache: "no-store",
    });
    const payload = await result.json().catch(() => ({}));
    if (!result.ok) {
      const statusCode = result.status === 404 ? 404 : result.status === 400 ? 422 : 500;
      sendJson(response, statusCode, {
        error: {
          code: statusCode === 404 ? "INQUIRY_NOT_FOUND" : statusCode === 422 ? "INVALID_ACTION" : "ADMIN_ACTION_FAILED",
          message: statusCode === 500 ? "The admin action could not be completed." : payload.message ?? "The requested change is not valid.",
        },
      });
      return;
    }
    sendJson(response, 200, { result: payload });
    return;
  }

  if (request.method === "GET" && detailMatch) {
    const id = detailMatch[1];
    if (!UUID_PATTERN.test(id)) {
      sendJson(response, 404, { error: { code: "INQUIRY_NOT_FOUND", message: "Inquiry not found." } });
      return;
    }
    const [inquiry, services, packages, activity] = await Promise.all([
      databaseGet(`reevizit_inquiries?id=eq.${id}&select=id,reference,name,email,phone,brief,status,submitted_at,created_at,updated_at`),
      databaseGet(`reevizit_inquiry_services?inquiry_id=eq.${id}&select=service_id,service_name_snapshot,service_slug_snapshot`),
      databaseGet(`reevizit_inquiry_packages?inquiry_id=eq.${id}&select=package_id,package_name_snapshot,package_summary_snapshot,package_price_snapshot,package_currency_snapshot`),
      databaseGet(`reevizit_inquiry_activity?inquiry_id=eq.${id}&select=id,event_type,from_status,to_status,note,actor_user_id,created_at&order=created_at.desc`),
    ]);
    if (!inquiry.data.length) {
      sendJson(response, 404, { error: { code: "INQUIRY_NOT_FOUND", message: "Inquiry not found." } });
      return;
    }
    sendJson(response, 200, { inquiry: inquiry.data[0], services: services.data, packages: packages.data, activity: activity.data });
    return;
  }

  sendJson(response, 404, { error: { code: "ROUTE_NOT_FOUND", message: "The requested API route does not exist." } });
}

const server = createServer(async (request, response) => {
  const origin = request.headers.origin;
  if (origin && config.allowedOrigins.includes(origin)) {
    response.setHeader("access-control-allow-origin", origin);
    response.setHeader("vary", "Origin");
    response.setHeader("access-control-allow-credentials", "true");
    response.setHeader("access-control-allow-methods", "GET, POST, PATCH, DELETE, OPTIONS");
    response.setHeader("access-control-allow-headers", "content-type, idempotency-key");
  }

  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
  try {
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
      const result = await fetch(config.supabaseUrl + "/rest/v1/rpc/reevizit_process_paystack_event", {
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

    if (await handlePublicRequest(request, response, url)) return;

    if (url.pathname.startsWith("/api/v1/admin/")) {
      if (["POST", "PATCH", "DELETE"].includes(request.method) && (!origin || !config.allowedOrigins.includes(origin))) {
        sendJson(response, 403, { error: { code: "ORIGIN_NOT_ALLOWED", message: "A trusted request origin is required." } });
        return;
      }
      await handleAdminRequest(request, response, url);
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/v1/health") {
      sendJson(response, 200, {
        status: "ok",
        service: "reevizit-api",
        environment: config.environment,
        payment_environment: config.paystackMode,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    sendJson(response, 404, { error: { code: "ROUTE_NOT_FOUND", message: "The requested API route does not exist." } });
  } catch (error) {
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 500;
    if (status >= 500) console.error("API request failed.", error);
    sendJson(response, status, {
      error: {
        code: status === 413 ? "BODY_TOO_LARGE" : status === 400 ? "INVALID_REQUEST" : "INTERNAL_ERROR",
        message: status >= 500 ? "The request could not be completed." : error.message,
      },
    });
  }
});

const stopFinanceExportWorker=startFinanceExportWorker(config);

server.listen(config.port, "0.0.0.0", () => {
  console.log(`${config.appName} listening on port ${config.port}`);
});

function shutdown(signal) {
  stopFinanceExportWorker();
  console.log(`${signal} received; closing API server.`);
  server.close((error) => {
    if (error) {
      console.error("API server shutdown failed.", error);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
