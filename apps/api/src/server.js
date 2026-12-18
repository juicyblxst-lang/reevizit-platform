import { createServer } from "node:http";
import { createCataloguePublicRoutes } from "./modules/catalogue/routes.js";
import { createCatalogueAdminRoutes } from "./modules/catalogue/admin-routes.js";
import { createProfessionalManagementRoutes } from "./modules/professional-management/routes.js";
import { createProjectFinanceRoutes } from "./modules/project-finance/routes.js";
import { createFinancialOperationsRoutes } from "./modules/financial-operations/routes.js";
import { createFinancialOperationsPublicRoutes } from "./modules/financial-operations/public-routes.js";
import { createPublicInquiryRoute, createAdminInquiryRoutes } from "./modules/catalogue/inquiry-routes.js";
import { createPaystackWebhookRoute } from "./modules/financial-operations/webhook-routes.js";
import { createHash, createHmac } from "node:crypto";
import { validateInquirySubmission, hasAcceptedConsultationCommitmentTerms } from "./modules/catalogue/index.js";
import { readConfig, isSupabaseConfigured, createAdminSession, endAdminSession, requireAdmin } from "./infrastructure/index.js";
import {
  classifyPaystackTransactionStatus,
  createFinanceExportJob, getFinanceExportJob, startFinanceExportWorker,
  buildSettlementIndexes, reconcilePaystackSettlement,
} from "./modules/financial-operations/index.js";
import { parseCbnUsdNgnCentralRate } from "./cbn-rates.js";
import { parseNgnKobo } from "./modules/project-finance/index.js";

const config = readConfig();
const MAX_BODY_BYTES = 32 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const handleCataloguePublicRequest = createCataloguePublicRoutes({ databaseGet, getCurrentPublicFxRate, sendJson });
const handleFinancialOperationsPublicRequest = createFinancialOperationsPublicRoutes({ config, databaseGet, sendJson, sendPdf, readJson, UUID_PATTERN, supabaseHeaders, createHash, classifyPaystackTransactionStatus, hasAcceptedConsultationCommitmentTerms });
const handlePublicInquiry = createPublicInquiryRoute({ config, readJson, sendJson, UUID_PATTERN, supabaseHeaders, allowInquirySubmission });
const handleAdminInquiryRoutes = createAdminInquiryRoutes({ config, databaseGet, sendJson, readJson, supabaseHeaders, UUID_PATTERN, parseCount });
const handlePaystackWebhook = createPaystackWebhookRoute({ config, readRawBody, sendJson, isSupabaseConfigured, supabaseHeaders, createHash });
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

  if (await handlePublicInquiry(request, response, url)) return true;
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


  const professionalRoutes = createProfessionalManagementRoutes({ config, databaseGet, sendJson, readJson, callAdminRpc, UUID_PATTERN, parseNgnKobo, createHash });
  await professionalRoutes(request, response, url, user);
  if (response.headersSent) return;

  const projectFinanceRoutes = createProjectFinanceRoutes({ config, databaseGet, sendJson, sendPdf, readJson, callAdminRpc, UUID_PATTERN, parseCount });
  await projectFinanceRoutes(request, response, url, user);
  if (response.headersSent) return;

  const financialOperationsRoutes = createFinancialOperationsRoutes({ config, databaseGet, sendJson, readJson, callAdminRpc, UUID_PATTERN, createHash, parseCount, sendCsv, auditDocument, writeAudit, supabaseHeaders, sendPdf, createFinanceExportJob, getFinanceExportJob, buildSettlementIndexes, reconcilePaystackSettlement });
  await financialOperationsRoutes(request, response, url, user);
  if (response.headersSent) return;

  if (await handleAdminInquiryRoutes(request, response, url, user)) return;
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
    if (await handlePaystackWebhook(request, response, url)) return;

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
