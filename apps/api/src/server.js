import { createServer } from "node:http";
import { createHash, createHmac } from "node:crypto";
import { validateInquirySubmission, listPublicServices, findPublicServiceBySlug, hasAcceptedConsultationCommitmentTerms } from "@reevizit/shared";
import { readConfig, isSupabaseConfigured } from "./config.js";
import { createAdminSession, endAdminSession, requireAdmin } from "./admin-auth.js";
import { verifyPaystackSignature, parsePaystackChargeEvent, classifyPaystackTransactionStatus } from "./payment-security.js";
import { createFinanceExportJob, getFinanceExportJob, startFinanceExportWorker } from "./finance-exports.js";
import { buildSettlementIndexes, reconcilePaystackSettlement } from "./paystack-settlements.js";
import { parseCbnUsdNgnCentralRate } from "./cbn-rates.js";
import { parseNgnKobo } from "./project-finance-policy.js";

const config = readConfig();
const MAX_BODY_BYTES = 32 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const INQUIRY_RATE_MAX = 5;
let cbnFxRefreshPromise = null;
let cbnFxRefreshLastAttemptAt = 0;
const CBN_FX_REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000;
const CBN_FX_MAX_AGE_MS = 36 * 60 * 60 * 1000;

function mapCatalogueService(row, packages = []) {
  return {
    id: row.id,
    division: row.division,
    category: row.service_category ?? "Other",
    displayOrder: Number(row.display_order ?? 100),
    exclusions: Array.isArray(row.exclusions) ? row.exclusions : [],
    name: row.name,
    slug: row.slug,
    summary: row.summary,
    description: row.description,
    deliverables: row.deliverables,
    process: row.process,
    status: row.status,
    publishedAt: row.published_at,
    indicativePrice: row.indicative_price_min == null || row.indicative_price_max == null ? undefined : {
      min: Number(row.indicative_price_min),
      max: Number(row.indicative_price_max),
      currency: row.indicative_price_currency,
      note: row.indicative_price_note ?? undefined,
    },
    packages: packages.filter((item) => item.service_id === row.id && item.division == null).map((item) => ({
      id: item.id,
      name: item.name,
      summary: item.summary,
      scope: item.scope,
      deliverables: item.deliverables,
      status: item.status,
      publishedAt: item.published_at,
      displayOrder: item.display_order,
      indicativePrice: item.indicative_price_min == null || item.indicative_price_max == null ? undefined : {
        min: Number(item.indicative_price_min),
        max: Number(item.indicative_price_max),
        currency: item.indicative_price_currency,
      },
    })),
  };
}

function mapDivisionPackage(row, packageServices, services) {
  const includedRows = packageServices
    .filter((item) => item.package_id === row.id)
    .map((item) => {
      const service = services.find((candidate) => candidate.id === item.service_id);
      return service ? { id: service.id, name: service.name, slug: service.slug, service, indicativePrice: service.indicative_price_min == null || service.indicative_price_max == null ? undefined : { min: Number(service.indicative_price_min), max: Number(service.indicative_price_max), currency: service.indicative_price_currency } } : null;
    })
    .filter(Boolean);
  const includedServices = includedRows.map(({ id, name, slug, indicativePrice }) => ({ id, name, slug, indicativePrice }));
  const discountPercent = Number(row.discount_percent ?? 0);
  const oneCurrency = new Set(includedRows.map((item) => item.service.indicative_price_currency)).size === 1;
  const canCalculate = includedRows.length > 0 && oneCurrency && includedRows.every((item) =>
    item.service.indicative_price_min != null && item.service.indicative_price_max != null
  );
  const multiplier = 1 - discountPercent / 100;
  const calculatedPrice = discountPercent > 0 && canCalculate ? {
    min: Math.round(includedRows.reduce((sum, item) => sum + Number(item.service.indicative_price_min), 0) * multiplier * 100) / 100,
    max: Math.round(includedRows.reduce((sum, item) => sum + Number(item.service.indicative_price_max), 0) * multiplier * 100) / 100,
    currency: includedRows[0].service.indicative_price_currency,
  } : null;
  const storedPrice = row.indicative_price_min == null || row.indicative_price_max == null ? undefined : {
    min: Number(row.indicative_price_min),
    max: Number(row.indicative_price_max),
    currency: row.indicative_price_currency,
  };
  return {
    id: row.id,
    division: row.division,
    name: row.name,
    summary: row.summary,
    scope: Array.isArray(row.scope) ? row.scope : [],
    deliverables: Array.isArray(row.deliverables) ? row.deliverables : [],
    includedServices,
    discountPercent,
    publishedAt: row.published_at,
    displayOrder: row.display_order,
    indicativePrice: calculatedPrice ?? storedPrice,
  };
}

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

function validText(value, min, max) {
  return typeof value === "string" && value.trim().length >= min && value.trim().length <= max;
}

function validStringArray(value, maxItems = 30) {
  return Array.isArray(value) && value.length <= maxItems && value.every((item) => validText(item, 1, 300));
}

function validPrice(input) {
  const min = input.indicative_price_min;
  const max = input.indicative_price_max;
  const currency = input.indicative_price_currency;
  if (min == null && max == null && currency == null) return true;
  if (min == null || max == null || !["NGN", "USD", "USDT"].includes(currency)) return false;
  return Number.isFinite(Number(min)) && Number(min) >= 0 &&
    Number.isFinite(Number(max)) && Number(max) >= Number(min);
}

function packagePayload(input, creating = false) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const allowedStatuses = ["draft", "published", "archived", "disabled"];
  if (creating && (!validText(input.name, 1, 160) || !validText(input.summary, 1, 500))) return null;
  if (input.name !== undefined && !validText(input.name, 1, 160)) return null;
  if (input.summary !== undefined && !validText(input.summary, 1, 500)) return null;
  if (input.scope !== undefined && !validStringArray(input.scope)) return null;
  if (input.deliverables !== undefined && !validStringArray(input.deliverables)) return null;
  if (input.status !== undefined && !allowedStatuses.includes(input.status)) return null;
  if (input.display_order !== undefined && (!Number.isInteger(input.display_order) || input.display_order < 0 || input.display_order > 10000)) return null;
  if (!validPrice(input)) return null;
  const fields = ["name", "summary", "scope", "deliverables", "status", "indicative_price_min", "indicative_price_max", "indicative_price_currency", "display_order"];
  const result = Object.fromEntries(fields.filter((key) => Object.hasOwn(input, key)).map((key) => [key, input[key]]));
  if (result.status === "published") result.published_at = new Date().toISOString();
  return result;
}

function servicePayload(input, creating = false) {
  const allowedDivisions = ["design", "technology"];
  const allowedStatuses = ["draft", "published", "archived", "disabled"];
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const fields = ["division", "service_category", "display_order", "exclusions", "name", "slug", "summary", "description", "deliverables", "process", "status", "indicative_price_min", "indicative_price_max", "indicative_price_currency", "indicative_price_note"];
  if (creating && (!allowedDivisions.includes(input.division) || !validText(input.name, 1, 160) ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug ?? "") || !validText(input.summary, 1, 500))) return null;
  if (input.division !== undefined && !allowedDivisions.includes(input.division)) return null;
  if (input.service_category !== undefined && !validText(input.service_category, 1, 80)) return null;
  if (input.display_order !== undefined && (!Number.isInteger(input.display_order) || input.display_order < 0 || input.display_order > 10000)) return null;
  if (input.exclusions !== undefined && !validStringArray(input.exclusions)) return null;
  if (input.name !== undefined && !validText(input.name, 1, 160)) return null;
  if (input.slug !== undefined && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug)) return null;
  if (input.summary !== undefined && !validText(input.summary, 1, 500)) return null;
  if (input.description !== undefined && input.description !== null && (typeof input.description !== "string" || input.description.length > 10000)) return null;
  if (input.deliverables !== undefined && !validStringArray(input.deliverables)) return null;
  if (input.process !== undefined && !validStringArray(input.process)) return null;
  if (input.status !== undefined && !allowedStatuses.includes(input.status)) return null;
  if (!validPrice(input)) return null;
  const result = Object.fromEntries(fields.filter((key) => Object.hasOwn(input, key)).map((key) => [key, input[key]]));
  if (result.status === "published") result.published_at = new Date().toISOString();
  return result;
}


async function handlePublicRequest(request, response, url) {
  if (!isSupabaseConfigured(config)) {
    sendJson(response, 503, { error: { code: "API_NOT_CONFIGURED", message: "The Reevizit data service is not configured yet." } });
    return true;
  }
  if (request.method === "GET" && url.pathname === "/api/v1/catalogue") {
    const [services, packages, packageServices, latestRate] = await Promise.all([
      databaseGet("reevizit_catalogue_services?select=id,division,service_category,display_order,exclusions,name,slug,summary,description,deliverables,process,status,published_at,indicative_price_min,indicative_price_max,indicative_price_currency,indicative_price_note&status=eq.published&order=division.asc,display_order.asc,name.asc"),
      databaseGet("reevizit_catalogue_packages?select=id,service_id,division,name,summary,scope,deliverables,status,published_at,display_order,discount_percent,indicative_price_min,indicative_price_max,indicative_price_currency&status=eq.published&order=display_order.asc"),
      databaseGet("reevizit_catalogue_package_services?select=package_id,service_id"),
      getCurrentPublicFxRate(),
    ]);
    const mapped = services.data.map((item) => mapCatalogueService(item, packages.data));
    const divisionPackages = packages.data
      .filter((item) => item.division === "design" || item.division === "technology")
      .map((item) => mapDivisionPackage(item, packageServices.data, services.data));
    sendJson(response, 200, {
      services: listPublicServices(mapped),
      packages: divisionPackages,
      exchangeRate: latestRate,
    });
    return true;
  }

  const serviceMatch = url.pathname.match(/^\/api\/v1\/catalogue\/([^/]+)$/);
  if (request.method === "GET" && serviceMatch) {
    const slug = decodeURIComponent(serviceMatch[1]);
    const [services, packages, latestRate] = await Promise.all([
      databaseGet("reevizit_catalogue_services?select=id,division,service_category,display_order,exclusions,name,slug,summary,description,deliverables,process,status,published_at,indicative_price_min,indicative_price_max,indicative_price_currency,indicative_price_note&slug=eq." + encodeURIComponent(slug) + "&limit=1"),
      databaseGet("reevizit_catalogue_packages?select=id,service_id,division,name,summary,scope,deliverables,status,published_at,display_order,indicative_price_min,indicative_price_max,indicative_price_currency&status=eq.published&order=display_order.asc"),
      getCurrentPublicFxRate(),
    ]);
    const service = services.data[0] ? findPublicServiceBySlug([mapCatalogueService(services.data[0], packages.data)], slug) : null;
    if (!service) {
      sendJson(response, 404, { error: { code: "SERVICE_NOT_FOUND", message: "Service not found." } });
      return true;
    }
    sendJson(response, 200, { service, exchangeRate: latestRate });
    return true;
  }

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
    // Collect only the email needed by Paystack; project discovery happens during consultation.
    const name = "Checkout Customer";
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const phone = "";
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

  if (request.method === "POST" && url.pathname === "/api/v1/admin/password-recovery") {
    const input = await readJson(request);
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    if (!email || email.length > 254 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
      sendJson(response, 422, { error: { code: "INVALID_EMAIL", message: "Enter a valid administrator email address." } });
      return;
    }
    const redirectTo = new URL("/admin/access/recovery", config.allowedOrigins[0]).toString();
    const recovery = await fetch(`${config.supabaseUrl}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: "POST",
      headers: { apikey: config.supabaseAnonKey, "content-type": "application/json" },
      body: JSON.stringify({ email }),
      cache: "no-store",
    });
    if (!recovery.ok) {
      const detail = await recovery.json().catch(() => ({}));
      console.error("Admin password recovery request failed.", recovery.status, detail.code ?? detail.error_code ?? "");
      sendJson(response, 503, { error: { code: "PASSWORD_RECOVERY_UNAVAILABLE", message: "We couldn't send the recovery email. Check the authentication email settings and try again." } });
      return;
    }
    sendJson(response, 200, { sent: true, message: "If this address belongs to an administrator, a recovery email has been sent." });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/v1/admin/password-recovery/complete") {
    const input = await readJson(request);
    const accessToken = typeof input.access_token === "string" ? input.access_token : "";
    const password = typeof input.password === "string" ? input.password : "";
    if (!accessToken || accessToken.length > 8192 || password.length < 10 || password.length > 256) {
      sendJson(response, 422, { error: { code: "INVALID_RECOVERY_INPUT", message: "Use a valid recovery link and a password of at least 10 characters." } });
      return;
    }
    const verified = await fetch(`${config.supabaseUrl}/auth/v1/user`, {
      headers: { apikey: config.supabaseAnonKey, authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    const account = await verified.json().catch(() => ({}));
    if (!verified.ok || !(account.app_metadata?.role === "admin" || (Array.isArray(account.app_metadata?.roles) && account.app_metadata.roles.includes("admin")))) {
      sendJson(response, 403, { error: { code: "ADMIN_RECOVERY_REQUIRED", message: "This recovery link is invalid, expired, or does not belong to an administrator." } });
      return;
    }
    const changed = await fetch(`${config.supabaseUrl}/auth/v1/user`, {
      method: "PUT",
      headers: { apikey: config.supabaseAnonKey, authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({ password }),
      cache: "no-store",
    });
    if (!changed.ok) {
      sendJson(response, 422, { error: { code: "PASSWORD_UPDATE_FAILED", message: "Supabase could not update this password. Request a fresh recovery email and try again." } });
      return;
    }
    sendJson(response, 200, { updated: true });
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


  // Part 2 — professional finance. Additive admin APIs; the consultation checkout is untouched.
  if (request.method === "GET" && url.pathname === "/api/v1/admin/professionals") {
    const status=url.searchParams.get("status");
    if(status&&!["active","suspended","archived"].includes(status)){sendJson(response,422,{error:{code:"INVALID_PROFESSIONAL_STATUS",message:"Choose a valid status."}});return;}
    const query=new URLSearchParams({select:"id,professional_reference,full_name,email,phone,service_categories,status,created_at,updated_at",order:"created_at.desc",limit:"200"});
    if(status)query.set("status","eq."+status);
    const result=await databaseGet("reevizit_professionals?"+query.toString());
    sendJson(response,200,{professionals:result.data});return;
  }
  if(request.method==="POST"&&url.pathname==="/api/v1/admin/professionals"){
    const input=await readJson(request);
    if(typeof input.full_name!=="string"||typeof input.email!=="string"||
      (input.phone!=null&&typeof input.phone!=="string")||
      (input.service_categories!=null&&(!Array.isArray(input.service_categories)||!input.service_categories.every(x=>typeof x==="string")))){
      sendJson(response,422,{error:{code:"INVALID_PROFESSIONAL",message:"Provide a name, email, optional phone and service categories."}});return;
    }
    const professional=await callAdminRpc("reevizit_admin_create_professional",{
      p_full_name:input.full_name,p_email:input.email,p_phone:input.phone??null,
      p_service_categories:input.service_categories??[],p_actor_user_id:user.id,
    });
    sendJson(response,201,{professional});return;
  }
  const projectProfessionalFinanceMatch=url.pathname.match(new RegExp("^/api/v1/admin/projects/([0-9a-f-]{36})/professional-finance$","i"));
  if(request.method==="GET"&&projectProfessionalFinanceMatch){
    const projectId=projectProfessionalFinanceMatch[1];
    const scope=await databaseGet("reevizit_projects?id=eq."+projectId+"&environment=eq."+config.paystackMode+"&select=id&limit=1");
    if(!scope.data.length){sendJson(response,404,{error:{code:"PROJECT_NOT_FOUND",message:"Project not found in this payment environment."}});return;}
    const [assignments,payables,instalments]=await Promise.all([
      databaseGet("reevizit_project_professional_assignments?project_id=eq."+projectId+"&environment=eq."+config.paystackMode+"&select=*&order=created_at.desc"),
      databaseGet("reevizit_professional_payables?project_id=eq."+projectId+"&select=*&order=created_at.asc"),
      databaseGet("reevizit_project_payment_instalments?project_id=eq."+projectId+"&select=*&order=created_at.asc"),
    ]);
    const payableIds=payables.data.map(x=>x.id);
    const payouts=payableIds.length?await databaseGet("reevizit_professional_payouts?payable_id=in.("+payableIds.join(",")+")&environment=eq."+config.paystackMode+"&select=*&order=initiated_at.desc"):{data:[]};
    const professionalIds=[...new Set(assignments.data.map(x=>x.professional_id))];
    const professionals=professionalIds.length?await databaseGet("reevizit_professionals?id=in.("+professionalIds.join(",")+")&select=id,professional_reference,full_name,email,phone,status"):{data:[]};
    sendJson(response,200,{assignments:assignments.data.map(x=>({...x,professional:professionals.data.find(p=>p.id===x.professional_id)??null})),payables:payables.data,payouts:payouts.data,instalments:instalments.data});return;
  }
  const projectAssignmentMatch=url.pathname.match(new RegExp("^/api/v1/admin/projects/([0-9a-f-]{36})/professional-assignments$","i"));
  if(request.method==="POST"&&projectAssignmentMatch){
    const input=await readJson(request),fee=Number(input.agreed_fee);
    if(!UUID_PATTERN.test(input.professional_id??"")||!Number.isFinite(fee)||fee<=0||
      (input.scope_snapshot!=null&&(typeof input.scope_snapshot!=="object"||Array.isArray(input.scope_snapshot)))){
      sendJson(response,422,{error:{code:"INVALID_PROFESSIONAL_ASSIGNMENT",message:"Provide a valid professional, NGN fee and optional scope snapshot."}});return;
    }
    try{parseNgnKobo(input.agreed_fee);}catch{sendJson(response,422,{error:{code:"INVALID_PROFESSIONAL_FEE",message:"Fee must be a positive NGN amount with at most two decimal places."}});return;}
    const assignment=await callAdminRpc("reevizit_admin_assign_professional_to_project",{
      p_project_id:projectAssignmentMatch[1],p_professional_id:input.professional_id,p_agreed_fee:fee,
      p_scope_snapshot:input.scope_snapshot??{},p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,201,{assignment});return;
  }
  const acceptAssignmentMatch=url.pathname.match(new RegExp("^/api/v1/admin/professional-assignments/([0-9a-f-]{36})/accept$","i"));
  if(request.method==="POST"&&acceptAssignmentMatch){
    const input=await readJson(request),confirmedAt=input.availability_confirmed_at?new Date(input.availability_confirmed_at):new Date();
    if(!Number.isFinite(confirmedAt.getTime())){sendJson(response,422,{error:{code:"INVALID_AVAILABILITY_CONFIRMATION",message:"Provide a valid availability confirmation date."}});return;}
    const result=await callAdminRpc("reevizit_admin_accept_professional_assignment",{
      p_assignment_id:acceptAssignmentMatch[1],p_availability_confirmed_at:confirmedAt.toISOString(),
      p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,result);return;
  }
  const payableDueMatch=url.pathname.match(new RegExp("^/api/v1/admin/professional-payables/([0-9a-f-]{36})/mark-due$","i"));
  if(request.method==="POST"&&payableDueMatch){
    const result=await callAdminRpc("reevizit_admin_mark_professional_payable_due",{
      p_payable_id:payableDueMatch[1],p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,result);return;
  }
  const payoutInitiateMatch=url.pathname.match(new RegExp("^/api/v1/admin/professional-payables/([0-9a-f-]{36})/payouts$","i"));
  if(request.method==="POST"&&payoutInitiateMatch){
    const input=await readJson(request),key=request.headers["idempotency-key"]??input.idempotency_key;
    if(typeof key!=="string"||!/^[A-Za-z0-9._:-]{16,128}$/.test(key)||
      !["client_settled_funds","working_capital"].includes(input.funding_source)||
      (input.settlement_id!=null&&!UUID_PATTERN.test(input.settlement_id))||
      (input.working_capital_reason!=null&&typeof input.working_capital_reason!=="string")){
      sendJson(response,422,{error:{code:"INVALID_PROFESSIONAL_PAYOUT",message:"Provide funding source, idempotency key and settlement or working-capital reason."}});return;
    }
    const scoped=createHash("sha256").update(config.paystackMode+":"+key).digest("hex");
    const result=await callAdminRpc("reevizit_admin_initiate_professional_payout",{
      p_payable_id:payoutInitiateMatch[1],p_funding_source:input.funding_source,p_settlement_id:input.settlement_id??null,
      p_working_capital_reason:input.working_capital_reason??null,p_idempotency_key:scoped,
      p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,result.reused?200:201,result);return;
  }
  const payoutConfirmMatch=url.pathname.match(new RegExp("^/api/v1/admin/professional-payouts/([0-9a-f-]{36})/confirm$","i"));
  if(request.method==="POST"&&payoutConfirmMatch){
    const input=await readJson(request);
    if(typeof input.bank_reference!=="string"||input.bank_reference.trim().length<3||
      (input.evidence_note!=null&&typeof input.evidence_note!=="string")){
      sendJson(response,422,{error:{code:"INVALID_PAYOUT_CONFIRMATION",message:"Provide the bank transfer reference and optional evidence note."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_confirm_professional_payout",{
      p_payout_id:payoutConfirmMatch[1],p_bank_reference:input.bank_reference,p_evidence_note:input.evidence_note??null,
      p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,result);return;
  }
  const payoutFailMatch=url.pathname.match(new RegExp("^/api/v1/admin/professional-payouts/([0-9a-f-]{36})/fail$","i"));
  if(request.method==="POST"&&payoutFailMatch){
    const input=await readJson(request);
    if(typeof input.reason!=="string"||input.reason.trim().length<5||input.reason.length>1000){
      sendJson(response,422,{error:{code:"INVALID_PAYOUT_FAILURE",message:"Provide a failure reason of at least five characters."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_fail_professional_payout",{
      p_payout_id:payoutFailMatch[1],p_reason:input.reason,p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,{payout:result});return;
  }
  const payoutStatementMatch=url.pathname.match(new RegExp("^/api/v1/admin/professional-payouts/([0-9a-f-]{36})/statement-match$","i"));
  if(request.method==="POST"&&payoutStatementMatch){
    const input=await readJson(request);
    if(!UUID_PATTERN.test(input.statement_line_id??"")){sendJson(response,422,{error:{code:"INVALID_PAYOUT_STATEMENT_MATCH",message:"Choose a valid bank statement line."}});return;}
    const result=await callAdminRpc("reevizit_admin_match_professional_payout_statement_line",{
      p_payout_id:payoutStatementMatch[1],p_statement_line_id:input.statement_line_id,p_note:input.note??null,
      p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,{match:result});return;
  }
  if(request.method==="GET"&&url.pathname==="/api/v1/admin/finance/professional-payouts"){
    const result=await databaseGet("reevizit_professional_payouts?environment=eq."+config.paystackMode+"&select=*&order=initiated_at.desc&limit=200");
    sendJson(response,200,{payouts:result.data});return;
  }

  const projectMatch=url.pathname.match(/^\/api\/v1\/admin\/projects(?:\/([^/]+)(?:\/(status|milestones|acceptance|revisions|deliverables))?)?$/);
  if(projectMatch){
    const id=projectMatch[1],action=projectMatch[2];
    if(request.method==="GET"&&!id){
      const page=Math.max(1,Number(url.searchParams.get("page")??"1")||1),limit=Math.max(1,Math.min(50,Number(url.searchParams.get("limit")??"20")||20));
      const query=new URLSearchParams({select:"*",environment:"eq."+config.paystackMode,order:"updated_at.desc",limit:String(limit),offset:String((page-1)*limit)});
      const result=await databaseGet(`reevizit_projects?${query}`,{prefer:"count=exact"});
      sendJson(response,200,{projects:result.data,pagination:{page,limit,total:parseCount(result.contentRange)}});return;
    }
    if(id&&!UUID_PATTERN.test(id)){sendJson(response,404,{error:{code:"PROJECT_NOT_FOUND",message:"Project not found."}});return;}
    if(id){
      const scopedProject=await databaseGet(`reevizit_projects?id=eq.${id}&environment=eq.${config.paystackMode}&select=id&limit=1`);
      if(!scopedProject.data.length){sendJson(response,404,{error:{code:"PROJECT_NOT_FOUND",message:"Project not found in this payment environment."}});return;}
    }
    if(request.method==="POST"&&!id){
      const input=await readJson(request);
      const project=await callAdminRpc("reevizit_admin_create_project_from_quote_audited",{p_quote_id:input.quote_id,p_title:input.title,p_target_date:input.target_date??null,p_actor_user_id:user.id,p_environment:config.paystackMode});
      sendJson(response,201,{project});return;
    }
    if(request.method==="GET"&&id&&!action){
      const [projects,milestones,activity]=await Promise.all([
        databaseGet(`reevizit_projects?id=eq.${id}&environment=eq.${config.paystackMode}&select=*&limit=1`),
        databaseGet(`reevizit_project_milestones?project_id=eq.${id}&select=*&order=display_order.asc`),
        databaseGet(`reevizit_project_activity?project_id=eq.${id}&select=*&order=created_at.desc`),
      ]);
      if(!projects.data.length){sendJson(response,404,{error:{code:"PROJECT_NOT_FOUND",message:"Project not found."}});return;}
      sendJson(response,200,{project:projects.data[0],milestones:milestones.data,activity:activity.data});return;
    }
    if(request.method==="POST"&&id&&action==="status"){
      const input=await readJson(request);
      const project=await callAdminRpc("reevizit_admin_update_project_status",{p_project_id:id,p_status:input.status,p_note:input.note??null,p_actor_user_id:user.id});
      // The database RPC writes project.status_changed in the same transaction as the status mutation.
      sendJson(response,200,{project});return;
    }
    if(request.method==="POST"&&id&&action==="milestones"){
      const input=await readJson(request);
      const milestone=await callAdminRpc("reevizit_admin_create_milestone_audited",{p_project_id:id,p_title:input.title,p_description:input.description??null,p_target_date:input.target_date??null,p_display_order:input.display_order??0,p_actor_user_id:user.id});
      sendJson(response,201,{milestone});return;
    }
    if(request.method==="PATCH"&&id&&action==="milestones"){
      const input=await readJson(request);
      const milestone=await callAdminRpc("reevizit_admin_update_milestone_audited",{p_milestone_id:input.milestone_id,p_status:input.status,p_target_date:input.target_date??null,p_actor_user_id:user.id});
      sendJson(response,200,{milestone});return;
    }
    if(request.method==="POST"&&id&&action==="acceptance"){
      const input=await readJson(request);
      const project=await callAdminRpc("reevizit_admin_record_client_acceptance",{p_project_id:id,p_note:input.note??null,p_actor_user_id:user.id});
      // The database RPC writes project.client_acceptance_recorded atomically with the acceptance update.
      sendJson(response,200,{project});return;
    }
    if(request.method==="POST"&&id&&action==="revisions"){
      const input=await readJson(request);
      const project=await callAdminRpc("reevizit_admin_add_project_revision",{p_project_id:id,p_note:input.note,p_actor_user_id:user.id});
      sendJson(response,201,{project});return;
    }
    if(request.method==="PUT"&&id&&action==="deliverables"){
      const input=await readJson(request);
      const project=await callAdminRpc("reevizit_admin_set_deliverable_links",{p_project_id:id,p_links:input.links,p_actor_user_id:user.id});
      sendJson(response,200,{project});return;
    }
  }

  if(request.method==="POST"&&url.pathname==="/api/v1/admin/finance/export-jobs"){
    const input=await readJson(request),types=Array.isArray(input.types)?[...new Set(input.types)]:[];
    const fromDate=input.from?new Date(input.from):null,toDate=input.to?new Date(input.to):null;
    const supported=["payments","expenses","invoices","receipts"];
    if(!types.length||types.length>5||types.some(type=>!supported.includes(type))||!fromDate||!toDate||
      !Number.isFinite(fromDate.getTime())||!Number.isFinite(toDate.getTime())||fromDate>=toDate||toDate-fromDate>366*86400000){
      sendJson(response,422,{error:{code:"INVALID_EXPORT_REQUEST",message:"Choose valid export types and a date range no longer than one year."}});return;
    }
    const job=await createFinanceExportJob(config,user.id,types,fromDate,toDate);
    await auditDocument("finance.export_bundle_requested","finance_export",job.id,{export_reference:job.export_reference,types,date_from:fromDate.toISOString(),date_to:toDate.toISOString()});
    sendJson(response,202,{job:{id:job.id,export_reference:job.export_reference,status:job.status,attempts:job.attempts,created_at:job.created_at}});return;
  }
  const exportJobMatch=url.pathname.match(/^\/api\/v1\/admin\/finance\/export-jobs\/([0-9a-f-]{36})$/i);
  if(request.method==="GET"&&exportJobMatch){
    if(!UUID_PATTERN.test(exportJobMatch[1])){sendJson(response,404,{error:{code:"EXPORT_NOT_FOUND",message:"Export not found."}});return;}
    const result=await getFinanceExportJob(config,exportJobMatch[1],user.id);
    if(!result){sendJson(response,404,{error:{code:"EXPORT_NOT_FOUND",message:"Export not found."}});return;}
    sendJson(response,200,result);return;
  }
  if(request.method==="GET"&&url.pathname==="/api/v1/admin/finance/export"){
    const type=url.searchParams.get("type"),from=url.searchParams.get("from"),to=url.searchParams.get("to");
    const fromDate=from?new Date(from):null,toDate=to?new Date(to):null;
    const supported=["payments","expenses","invoices","receipts"];
    if(!supported.includes(type)||!fromDate||!toDate||!Number.isFinite(fromDate.getTime())||!Number.isFinite(toDate.getTime())||fromDate>=toDate){
      sendJson(response,422,{error:{code:"INVALID_EXPORT_REQUEST",message:"Choose a supported financial export and a valid date range."}});return;
    }
    const cfg={
      payments:{table:"reevizit_payments",date:"received_at",columns:["provider_reference","provider","currency","amount_received","amount_applied","status","received_at"],headers:["Reference","Provider","Currency","Received","Applied","Status","Received at"]},
      expenses:{table:"reevizit_expenses",date:"incurred_at",columns:["expense_reference","description","category","currency","amount","incurred_at"],headers:["Expense reference","Description","Category","Currency","Amount","Incurred at"]},
      invoices:{table:"reevizit_invoices",date:"issued_at",columns:["invoice_number","project_id","currency","subtotal","discount","total","amount_paid","status","issued_at","due_date"],headers:["Invoice number","Project ID","Currency","Subtotal","Discount","Total","Amount paid","Status","Issued at","Due date"]},
      receipts:{table:"reevizit_receipts",date:"issued_at",columns:["receipt_number","payment_id","invoice_id","consultation_id","currency","amount","issued_at"],headers:["Receipt number","Payment ID","Invoice ID","Consultation ID","Currency","Amount","Issued at"]},
    }[type];
    const rows=[];
    for(let offset=0;offset<10000;offset+=1000){
      const a=type==="expenses"?fromDate.toISOString().slice(0,10):fromDate.toISOString(),b=type==="expenses"?toDate.toISOString().slice(0,10):toDate.toISOString();
      const q=new URLSearchParams({select:cfg.columns.join(","),and:"("+cfg.date+".gte."+a+","+cfg.date+".lt."+b+")",order:cfg.date+".asc",limit:"1000",offset:String(offset)});
      const result=await databaseGet(cfg.table+"?"+q);rows.push(...result.data.map(item=>cfg.columns.map(column=>item[column]??"")));
      if(result.data.length<1000)break;
    }
    await auditDocument("finance.exported","finance_export",null,{type,from:fromDate.toISOString(),to:toDate.toISOString(),rows:rows.length});
    sendCsv(response,"reevizit-"+type+"-"+fromDate.toISOString().slice(0,10)+"-to-"+toDate.toISOString().slice(0,10)+".csv",cfg.headers,rows);return;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/fx-rates") {
    const result = await databaseGet("reevizit_exchange_rates?select=*&order=observed_at.desc,recorded_at.desc&limit=50");
    sendJson(response, 200, { rates: result.data }); return;
  }
  if (request.method === "POST" && url.pathname === "/api/v1/admin/finance/fx-rates") {
    const input = await readJson(request);
    const result = await callAdminRpc("reevizit_admin_record_fx_rate", {
      p_rate: Number(input.rate), p_source: input.source, p_observed_at: input.observed_at,
      p_is_override: input.is_override === true, p_actor_user_id: user.id,
    });
    sendJson(response, 201, { rate: result }); return;
  }

  if(request.method==="GET"&&url.pathname==="/api/v1/admin/operations/tasks"){
    const status=url.searchParams.get("status");
    const limit=Math.max(1,Math.min(200,Number(url.searchParams.get("limit")??"100")||100));
    const query=new URLSearchParams({select:"*",order:"priority.desc,due_at.asc,created_at.desc",limit:String(limit)});
    if(status&&["open","in_progress","waiting","completed","cancelled"].includes(status))query.set("status","eq."+status);
    const [tasks,activity]=await Promise.all([
      databaseGet("reevizit_operations_tasks?"+query.toString()),
      databaseGet("reevizit_operations_task_activity?select=*&order=created_at.desc&limit=200")
    ]);
    sendJson(response,200,{tasks:tasks.data,activity:activity.data});return;
  }
  if(request.method==="POST"&&url.pathname==="/api/v1/admin/operations/tasks"){
    const input=await readJson(request);
    if(typeof input.title!=="string"||input.title.trim().length<3||input.title.length>180||
      !["consultation_followup","payment_followup","reconciliation","expense_review","admin","other"].includes(input.task_type)||
      !["low","normal","high","urgent"].includes(input.priority??"normal")||
      (input.description!=null&&typeof input.description!=="string")||
      (input.assigned_to!=null&&!UUID_PATTERN.test(input.assigned_to))||
      (input.linked_entity_id!=null&&!UUID_PATTERN.test(input.linked_entity_id))){
      sendJson(response,422,{error:{code:"INVALID_TASK",message:"Check the task title, type, priority, assignee and linked record."}});return;
    }
    const task=await callAdminRpc("reevizit_admin_create_operations_task",{
      p_title:input.title,p_description:input.description??null,p_task_type:input.task_type,
      p_priority:input.priority??"normal",p_due_at:input.due_at?new Date(input.due_at).toISOString():null,
      p_assigned_to:input.assigned_to??null,p_linked_entity_type:input.linked_entity_type??null,
      p_linked_entity_id:input.linked_entity_id??null,p_actor_user_id:user.id
    });
    sendJson(response,201,{task});return;
  }
  const taskMatch=url.pathname.match(/^\/api\/v1\/admin\/operations\/tasks\/([^/]+)$/);
  if(request.method==="POST"&&taskMatch){
    if(!UUID_PATTERN.test(taskMatch[1])){sendJson(response,404,{error:{code:"TASK_NOT_FOUND",message:"Task not found."}});return;}
    const input=await readJson(request);
    if((input.status!=null&&!["open","in_progress","waiting","completed","cancelled"].includes(input.status))||
      (input.priority!=null&&!["low","normal","high","urgent"].includes(input.priority))||
      (input.assigned_to!=null&&!UUID_PATTERN.test(input.assigned_to))||
      (input.note!=null&&typeof input.note!=="string")){
      sendJson(response,422,{error:{code:"INVALID_TASK_UPDATE",message:"Check the task status, priority, assignee and note."}});return;
    }
    const task=await callAdminRpc("reevizit_admin_update_operations_task",{
      p_task_id:taskMatch[1],p_status:input.status??null,p_priority:input.priority??null,
      p_due_at:input.due_at?new Date(input.due_at).toISOString():null,
      p_assigned_to:input.assigned_to??null,p_note:input.note??null,p_actor_user_id:user.id
    });
    sendJson(response,200,{task});return;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/accounting") {
    const [trialBalance,profitAndLoss,journals,integrity]=await Promise.all([
      databaseGet((config.paystackMode==="test"?"reevizit_trial_balance_test":"reevizit_trial_balance")+"?select=*&order=currency.asc,account_code.asc"),
      databaseGet((config.paystackMode==="test"?"reevizit_profit_and_loss_test":"reevizit_profit_and_loss")+"?select=*&order=currency.asc"),
      databaseGet("reevizit_journal_entries?select=id,entry_number,source_type,source_id,source_event,description,currency,environment,status,effective_at,posted_at,reversal_of&environment=eq."+config.paystackMode+"&order=effective_at.desc&limit=100"),
      callAdminRpc("reevizit_admin_accounting_reconciliation",{p_environment:config.paystackMode}),
    ]);
    sendJson(response,200,{trial_balance:trialBalance.data,profit_and_loss:profitAndLoss.data,journals:journals.data,integrity,environment:config.paystackMode});
    return;
  }
  if(request.method==="GET"&&url.pathname==="/api/v1/admin/finance/accounting/reconciliation-runs"){
    const result=await databaseGet("reevizit_accounting_reconciliation_runs?select=id,reconciliation_day,run_at,status,report,environment&environment=eq."+config.paystackMode+"&order=run_at.desc&limit=90");
    sendJson(response,200,{runs:result.data});return;
  }
  if(request.method==="GET"&&url.pathname==="/api/v1/admin/finance/accounting/reports"){
    const asOf=url.searchParams.get("as_of")??"";
    if(!/^\d{4}-\d{2}-\d{2}$/.test(asOf)||!Number.isFinite(Date.parse(asOf))){
      sendJson(response,422,{error:{code:"INVALID_REPORT_DATE",message:"Choose a valid reporting date."}});return;
    }
    const [balanceSheet,receivablesAging]=await Promise.all([
      callAdminRpc("reevizit_admin_balance_sheet",{p_as_of:asOf,p_environment:config.paystackMode}),
      callAdminRpc("reevizit_admin_accounts_receivable_aging",{p_as_of:asOf,p_environment:config.paystackMode}),
    ]);
    sendJson(response,200,{balance_sheet:balanceSheet,receivables_aging:receivablesAging});return;
  }
  if (request.method === "POST" && url.pathname === "/api/v1/admin/finance/manual-payments") {
    const input=await readJson(request);
    const idempotencyKey=request.headers["idempotency-key"]??input.idempotency_key;
    if(!UUID_PATTERN.test(input.invoice_id??"")||!Number.isFinite(Number(input.amount))||Number(input.amount)<=0||
      !["NGN","USD","USDT"].includes(input.currency)||!["bank_transfer","cash","pos","other"].includes(input.method)||
      (input.reference!=null&&typeof input.reference!=="string")||
      (input.notes!=null&&typeof input.notes!=="string")||!input.received_at||!Number.isFinite(Date.parse(input.received_at))||
      typeof idempotencyKey!=="string"||!/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)){
      sendJson(response,422,{error:{code:"INVALID_MANUAL_PAYMENT",message:"Check the invoice, amount, currency, method, reference, received date and idempotency key."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_record_manual_payment",{
      p_invoice_id:input.invoice_id,p_amount:Number(input.amount),p_currency:input.currency,p_method:input.method,
      p_reference:input.reference??null,p_received_at:new Date(input.received_at).toISOString(),
      p_notes:input.notes??null,p_actor_user_id:user.id,p_environment:config.paystackMode,
      p_idempotency_key:createHash("sha256").update(config.paystackMode+":"+idempotencyKey).digest("hex"),
    });
    sendJson(response,result.reused?200:201,result);return;
  }
  const expensePaymentMatch=url.pathname.match(/^\/api\/v1\/admin\/finance\/expenses\/([^/]+)\/payment-status$/);
  if(request.method==="POST"&&expensePaymentMatch){
    if(!UUID_PATTERN.test(expensePaymentMatch[1])){sendJson(response,404,{error:{code:"EXPENSE_NOT_FOUND",message:"Expense not found."}});return;}
    const input=await readJson(request);
    const result=await callAdminRpc("reevizit_admin_set_expense_payment_status",{
      p_expense_id:expensePaymentMatch[1],p_payment_status:input.payment_status,
      p_payment_method:input.payment_method??null,p_payment_reference:input.payment_reference??null,
      p_paid_at:input.paid_at?new Date(input.paid_at).toISOString():null,p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,200,{expense:result});return;
  }
  if(request.method==="POST"&&url.pathname==="/api/v1/admin/finance/bank-statements"){
    const input=await readJson(request);
    const openingBalance=input.opening_balance==null||input.opening_balance===""?null:Number(input.opening_balance);
    const closingBalance=input.closing_balance==null||input.closing_balance===""?null:Number(input.closing_balance);
    if(!["NGN","USD","USDT"].includes(input.currency)||typeof input.account_code!=="string"||
      !Array.isArray(input.lines)||input.lines.length<1||input.lines.length>10000||
      ((openingBalance===null)!==(closingBalance===null))||
      (openingBalance!==null&&(!Number.isFinite(openingBalance)||Math.round(openingBalance*100)!==openingBalance*100))||
      (closingBalance!==null&&(!Number.isFinite(closingBalance)||Math.round(closingBalance*100)!==closingBalance*100))){
      sendJson(response,422,{error:{code:"INVALID_STATEMENT_IMPORT",message:"Provide a valid account, currency, statement rows and matching optional opening/closing balances."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_import_bank_statement",{
      p_account_code:input.account_code,p_currency:input.currency,p_statement_from:input.statement_from??null,
      p_statement_to:input.statement_to??null,p_source_filename:input.source_filename??null,
      p_opening_balance:openingBalance,p_closing_balance:closingBalance,
      p_lines:input.lines,p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,201,{result});return;
  }
  if(request.method==="POST"&&url.pathname==="/api/v1/admin/finance/paystack-settlements/sync"){
    if(!config.paystackSecretKey){sendJson(response,503,{error:{code:"PAYSTACK_NOT_CONFIGURED",message:"Paystack settlement sync requires the server-side secret key."}});return;}
    const input=await readJson(request);
    const now=new Date();
    const parseDay=(value,endOfDay=false)=>{
      if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
      const parsed=new Date(value+(endOfDay?"T23:59:59.999Z":"T00:00:00.000Z"));
      return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value?parsed:null;
    };
    const fromDate=input.from?parseDay(input.from):new Date(now.getTime()-30*86400000);
    const toDate=input.to?parseDay(input.to,true):now;
    if(!fromDate||!toDate||fromDate>toDate||toDate.getTime()-fromDate.getTime()>90*86400000){
      sendJson(response,422,{error:{code:"INVALID_SETTLEMENT_SYNC_RANGE",message:"Choose real calendar dates no more than 90 days apart."}});return;
    }
    const paystackGet=async(path)=>{
      const result=await fetch("https://api.paystack.co"+path,{
        headers:{authorization:"Bearer "+config.paystackSecretKey},
        cache:"no-store",signal:AbortSignal.timeout(15000),
      });
      const payload=await result.json().catch(()=>({}));
      if(!result.ok||payload.status!==true)throw new Error("Paystack settlement data could not be retrieved.");
      return payload;
    };
    const loadAllRows=async(path,maxRows,label)=>{
      const rows=[];
      for(let offset=0;offset<maxRows;offset+=1000){
        const page=await databaseGet(path+"&limit=1000&offset="+offset);
        rows.push(...page.data);
        if(page.data.length<1000)return rows;
      }
      const probe=await databaseGet(path+"&limit=1&offset="+maxRows);
      if(probe.data.length)throw new Error("The "+label+" history exceeds the safe sync limit. Narrow the date range or reconcile older records first.");
      return rows;
    };
    const settlementRows=[];
    for(let page=1;page<=10;page++){
      const query=new URLSearchParams({perPage:"100",page:String(page),status:"success",from:fromDate.toISOString(),to:toDate.toISOString()});
      const payload=await paystackGet("/settlement?"+query.toString());
      if(Array.isArray(payload.data))settlementRows.push(...payload.data);
      const pageCount=Number(payload.meta?.pageCount??1);
      if(!Number.isInteger(pageCount)||pageCount<1||pageCount>10){
        sendJson(response,422,{error:{code:"SETTLEMENT_SYNC_TOO_LARGE",message:"The date range contains too many settlements. Narrow the date range and sync again."}});return;
      }
      if(page>=pageCount)break;
    }

    const [eligiblePayments,existingSettlements,existingAllocations,existingIngestions]=await Promise.all([
      loadAllRows("reevizit_payments?select=id,provider_reference,provider_transaction_id,amount_received,currency,status&provider=eq.paystack&currency=eq.NGN&status=in.(confirmed,exception_review)&environment=eq."+config.paystackMode+"&order=received_at.asc",20000,"Paystack payment"),
      loadAllRows("reevizit_paystack_settlements?select=id,settlement_reference&environment=eq."+config.paystackMode+"&order=settled_at.asc",10000,"settlement"),
      loadAllRows("reevizit_paystack_settlement_payments?select=payment_id&order=payment_id.asc",20000,"settlement allocation"),
      loadAllRows("reevizit_paystack_settlement_ingestions?select=provider_settlement_id,status,settlement_id&environment=eq."+config.paystackMode+"&order=imported_at.asc",10000,"settlement ingestion"),
    ]);
    const {settlementReferences,allocatedPaymentIds,ingestionByProviderId}=buildSettlementIndexes({
      settlements:existingSettlements,allocations:existingAllocations,ingestions:existingIngestions,
    });
    const results=[];
    for(const providerSettlement of settlementRows){
      const providerId=String(providerSettlement.id??"");
      if(!/^\d{1,30}$/.test(providerId))continue;
      const settlementReference=config.paystackMode+":PAYSTACK-"+providerId;
      const previous=ingestionByProviderId.get(providerId);
      if(previous?.status==="recorded"||settlementReferences.has(settlementReference)){
        results.push({provider_settlement_id:providerId,status:"already_recorded"});continue;
      }
      if(previous?.status==="skipped"){
        results.push({provider_settlement_id:providerId,settlement_reference:settlementReference,status:"skipped"});continue;
      }
      const resultBase={
        provider_settlement_id:providerId,settlement_reference:settlementReference,
        provider_status:String(providerSettlement.status??"unknown"),
        currency:String(providerSettlement.currency??"NGN"),
        settled_at:providerSettlement.settlement_date??providerSettlement.updatedAt??providerSettlement.createdAt??null,
      };
      let transactions=[];
      let reviewReason=null;
      try{
        if(resultBase.currency!=="NGN")reviewReason="This accounting integration currently supports Paystack settlements in NGN only.";
        for(let page=1;!reviewReason&&page<=50;page++){
          const payload=await paystackGet("/settlement/"+encodeURIComponent(providerId)+"/transactions?"+new URLSearchParams({perPage:"100",page:String(page)}).toString());
          if(Array.isArray(payload.data))transactions.push(...payload.data);
          const pageCount=Number(payload.meta?.pageCount??1);
          if(!Number.isInteger(pageCount)||pageCount<1||pageCount>50){reviewReason="Settlement transaction count exceeds the safe automatic ingestion limit.";break;}
          if(page>=pageCount)break;
        }
        if(!reviewReason&&transactions.length===0)reviewReason="Paystack returned no transactions for this settlement.";
        const reconciliationResult=reconcilePaystackSettlement({
          providerSettlement,transactions,payments:eligiblePayments,allocatedPaymentIds,
        });
        const transactionSummaries=reconciliationResult.transactionSummaries;
        const allocations=reconciliationResult.allocations;
        const unmatched=reconciliationResult.unmatched;
        const finalReviewReason=reviewReason??reconciliationResult.reviewReason;
        const ingestion={
          ...resultBase,
          gross_amount:reconciliationResult.gross_amount,
          fees_amount:reconciliationResult.fees_amount,
          net_amount:reconciliationResult.net_amount,
          transaction_count:transactions.length,matched_count:allocations.length,
          unmatched_count:unmatched.length||(finalReviewReason?Math.max(0,transactions.length-allocations.length):0),
          status:finalReviewReason?"needs_review":"recorded",review_reason:finalReviewReason,
          provider_payload:{
            id:providerId,status:providerSettlement.status,currency:providerSettlement.currency,
            total_processed:providerSettlement.total_processed,total_fees:providerSettlement.total_fees,
            effective_amount:providerSettlement.effective_amount,settlement_date:providerSettlement.settlement_date,
            createdAt:providerSettlement.createdAt,updatedAt:providerSettlement.updatedAt,
          },
          transaction_summary:transactionSummaries,imported_by:user.id,updated_at:new Date().toISOString(),
        };
        if(!finalReviewReason){
          try{
            if(!ingestion.settled_at||!Number.isFinite(Date.parse(ingestion.settled_at)))throw new Error("Paystack did not return a valid settlement date.");
            const created=await callAdminRpc("reevizit_admin_record_paystack_settlement",{
              p_settlement_reference:settlementReference,p_gross_amount:ingestion.gross_amount,
              p_fees_amount:ingestion.fees_amount,p_settled_at:new Date(ingestion.settled_at).toISOString(),
              p_bank_reference:null,p_payment_allocations:allocations,
              p_notes:"Imported from Paystack settlement API id "+providerId,p_actor_user_id:user.id,p_environment:config.paystackMode,
            });
            ingestion.settlement_id=created.id??created.settlement?.id??created.settlement?.settlement?.id??null;
            if(!ingestion.settlement_id){
              const stored=await databaseGet("reevizit_paystack_settlements?select=id&environment=eq."+config.paystackMode+"&settlement_reference=eq."+encodeURIComponent(settlementReference)+"&limit=1");
              ingestion.settlement_id=stored.data[0]?.id??null;
            }
            if(!ingestion.settlement_id)throw new Error("Settlement journal was created but its record could not be resolved.");
            ingestion.status="recorded";ingestion.review_reason=null;
            for(const allocation of allocations)allocatedPaymentIds.add(allocation.payment_id);
            settlementReferences.add(settlementReference);
          }catch(error){
            ingestion.status="needs_review";
            ingestion.review_reason=error instanceof Error?error.message:"Settlement recording failed.";
          }
        }
        ingestion.environment=config.paystackMode;
        await databaseUpsert("reevizit_paystack_settlement_ingestions","environment,provider_settlement_id",ingestion);
        results.push({
          provider_settlement_id:providerId,settlement_reference:settlementReference,
          status:ingestion.status,transaction_count:ingestion.transaction_count,
          matched_count:ingestion.matched_count,unmatched_count:ingestion.unmatched_count,
          review_reason:ingestion.review_reason,
        });
      }catch(error){
        const failureReason=error instanceof Error?error.message:"Settlement ingestion failed.";
        const safeTransactions=transactions.map(tx=>({
          reference:String(tx.reference??""),amount_minor:Number.isSafeInteger(Number(tx.amount))?Number(tx.amount):null,
          fees_minor:tx.fees==null?null:(Number.isSafeInteger(Number(tx.fees))?Number(tx.fees):null),
          currency:String(tx.currency??""),status:String(tx.status??""),paid_at:tx.paid_at??tx.paidAt??null,
        }));
        await databaseUpsert("reevizit_paystack_settlement_ingestions","environment,provider_settlement_id",{
          provider_settlement_id:providerId,settlement_reference:settlementReference,environment:config.paystackMode,
          provider_status:String(providerSettlement.status??"unknown"),
          currency:String(providerSettlement.currency??"NGN"),
          settled_at:providerSettlement.settlement_date??providerSettlement.updatedAt??providerSettlement.createdAt??null,
          gross_amount:Number.isSafeInteger(Number(providerSettlement.total_processed))?Number(providerSettlement.total_processed)/100:null,
          fees_amount:Number.isSafeInteger(Number(providerSettlement.total_fees))?Number(providerSettlement.total_fees)/100:null,
          net_amount:Number.isSafeInteger(Number(providerSettlement.effective_amount))?Number(providerSettlement.effective_amount)/100:null,
          transaction_count:transactions.length,matched_count:0,unmatched_count:transactions.length,
          status:"needs_review",review_reason:failureReason,
          provider_payload:{
            id:providerId,status:providerSettlement.status,currency:providerSettlement.currency,
            total_processed:providerSettlement.total_processed,total_fees:providerSettlement.total_fees,
            effective_amount:providerSettlement.effective_amount,settlement_date:providerSettlement.settlement_date,
            createdAt:providerSettlement.createdAt,updatedAt:providerSettlement.updatedAt,
          },
          transaction_summary:safeTransactions,imported_by:user.id,updated_at:new Date().toISOString(),
        });
        results.push({provider_settlement_id:providerId,settlement_reference:settlementReference,status:"needs_review",review_reason:failureReason});
      }
    }
    await writeAudit(user.id,"paystack_settlement_sync","paystack_settlement_ingestion",null,{
      from:fromDate.toISOString(),to:toDate.toISOString(),settlements_found:settlementRows.length,
      recorded:results.filter(item=>item.status==="recorded").length,
      needs_review:results.filter(item=>item.status==="needs_review").length,
    });
    sendJson(response,200,{from:fromDate.toISOString(),to:toDate.toISOString(),settlements_found:settlementRows.length,results});return;
  }
  const settlementIngestionSkip=url.pathname.match(/^\/api\/v1\/admin\/finance\/paystack-settlement-ingestions\/([^/]+)\/skip$/);
  if(request.method==="POST"&&settlementIngestionSkip){
    if(!UUID_PATTERN.test(settlementIngestionSkip[1])){sendJson(response,404,{error:{code:"SETTLEMENT_INGESTION_NOT_FOUND",message:"Settlement ingestion not found."}});return;}
    const input=await readJson(request);
    if(typeof input.reason!=="string"||input.reason.trim().length<5||input.reason.length>1000){
      sendJson(response,422,{error:{code:"INVALID_REVIEW_REASON",message:"Provide a review reason of at least five characters."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_skip_paystack_settlement_ingestion",{
      p_ingestion_id:settlementIngestionSkip[1],p_reason:input.reason.trim(),p_actor_user_id:user.id,
    });
    await writeAudit(user.id,"paystack_settlement_ingestion_skipped","paystack_settlement_ingestion",settlementIngestionSkip[1],{reason:input.reason.trim()});
    sendJson(response,200,{ingestion:result});return;
  }
  if(request.method==="GET"&&url.pathname==="/api/v1/admin/finance/cash-flow"){
    const from=url.searchParams.get("from")??"",to=url.searchParams.get("to")??"";
    if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)){
      sendJson(response,422,{error:{code:"INVALID_CASH_FLOW_RANGE",message:"Choose valid start and end dates."}});return;
    }
    const report=await callAdminRpc("reevizit_admin_cash_flow_statement",{p_from:from,p_to:to,p_environment:config.paystackMode});
    sendJson(response,200,{report});return;
  }
  if(request.method==="GET"&&url.pathname==="/api/v1/admin/finance/bank-statements"){
    const [imports,lines,settlements,settlementIngestions]=await Promise.all([
      databaseGet("reevizit_bank_statement_imports?select=*&environment=eq."+config.paystackMode+"&order=imported_at.desc&limit=50"),
      databaseGet("reevizit_bank_statement_lines?select=*&environment=eq."+config.paystackMode+"&order=transaction_date.desc&limit=200"),
      databaseGet("reevizit_paystack_settlements?select=*&environment=eq."+config.paystackMode+"&order=settled_at.desc&limit=100"),
      databaseGet("reevizit_paystack_settlement_ingestions?select=*&environment=eq."+config.paystackMode+"&order=imported_at.desc&limit=100"),
    ]);
    sendJson(response,200,{imports:imports.data,lines:lines.data,settlements:settlements.data,settlement_ingestions:settlementIngestions.data});return;
  }
  const statementAutoMatch=url.pathname.match(/^\/api\/v1\/admin\/finance\/statement-lines\/([^/]+)\/auto-match$/);
  if(request.method==="POST"&&statementAutoMatch){
    if(!UUID_PATTERN.test(statementAutoMatch[1])){sendJson(response,404,{error:{code:"STATEMENT_LINE_NOT_FOUND",message:"Statement line not found."}});return;}
    const result=await callAdminRpc("reevizit_admin_auto_match_statement_line",{
      p_statement_line_id:statementAutoMatch[1],p_actor_user_id:user.id
    });
    sendJson(response,200,{line:result});return;
  }
  const statementIgnore=url.pathname.match(/^\/api\/v1\/admin\/finance\/statement-lines\/([^/]+)\/ignore$/);
  if(request.method==="POST"&&statementIgnore){
    if(!UUID_PATTERN.test(statementIgnore[1])){sendJson(response,404,{error:{code:"STATEMENT_LINE_NOT_FOUND",message:"Statement line not found."}});return;}
    const input=await readJson(request);
    if(typeof input.reason!=="string"||input.reason.trim().length<5||input.reason.length>1000){
      sendJson(response,422,{error:{code:"INVALID_IGNORE_REASON",message:"Provide a reason of at least five characters."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_ignore_statement_line",{
      p_statement_line_id:statementIgnore[1],p_reason:input.reason.trim(),p_actor_user_id:user.id
    });
    sendJson(response,200,{line:result});return;
  }
  const statementMatch=url.pathname.match(/^\/api\/v1\/admin\/finance\/statement-lines\/([^/]+)\/match$/);
  if(request.method==="POST"&&statementMatch){
    if(!UUID_PATTERN.test(statementMatch[1])){sendJson(response,404,{error:{code:"STATEMENT_LINE_NOT_FOUND",message:"Statement line not found."}});return;}
    const input=await readJson(request);
    for(const key of ["payment_id","settlement_id"]){if(input[key]!=null&&!UUID_PATTERN.test(input[key])){sendJson(response,422,{error:{code:"INVALID_MATCH_TARGET",message:"The selected matching record is invalid."}});return;}}
    const result=await callAdminRpc("reevizit_admin_match_statement_line",{
      p_statement_line_id:statementMatch[1],p_payment_id:input.payment_id??null,
      p_settlement_id:input.settlement_id??null,p_actor_user_id:user.id,
    });
    sendJson(response,200,{line:result});return;
  }
  if(request.method==="POST"&&url.pathname==="/api/v1/admin/finance/paystack-settlements"){
    const input=await readJson(request);
    if(!Array.isArray(input.payment_allocations)||!input.payment_allocations.length||!Number.isFinite(Number(input.gross_amount))||
      !Number.isFinite(Number(input.fees_amount))||!input.settlement_reference||!input.settled_at||
      !Number.isFinite(Date.parse(input.settled_at))){
      sendJson(response,422,{error:{code:"INVALID_SETTLEMENT",message:"Check the settlement reference, amounts, date and payment allocations."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_record_paystack_settlement",{
      p_settlement_reference:input.settlement_reference,p_gross_amount:Number(input.gross_amount),
      p_fees_amount:Number(input.fees_amount),p_settled_at:new Date(input.settled_at).toISOString(),
      p_bank_reference:input.bank_reference??null,p_payment_allocations:input.payment_allocations,
      p_notes:input.notes??null,p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    sendJson(response,201,{settlement:result});return;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/summary") {
    const from = url.searchParams.get("from"), to = url.searchParams.get("to");
    const fromDate = from ? new Date(from) : new Date(new Date().getFullYear(), 0, 1);
    const toDate = to ? new Date(to) : new Date(Date.now() + 86400000);
    if (!Number.isFinite(fromDate.getTime()) || !Number.isFinite(toDate.getTime()) || fromDate >= toDate) {
      sendJson(response, 422, { error: { code: "INVALID_DATE_RANGE", message: "Choose a valid date range." } }); return;
    }
    const summary = await callAdminRpc("reevizit_admin_finance_summary", { p_from: fromDate.toISOString(), p_to: toDate.toISOString(), p_environment: config.paystackMode });
    sendJson(response, 200, { summary, environment: config.paystackMode }); return;
  }
  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/expenses") {
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit") ?? "50") || 50));
    const path = "reevizit_expenses?select=*&environment=eq."+config.paystackMode+"&order=incurred_at.desc,created_at.desc&limit=" + limit + "&offset=" + ((page-1)*limit);
    const result = await databaseGet(path, { prefer: "count=exact" });
    sendJson(response, 200, { expenses: result.data, pagination: { page, limit, total: parseCount(result.contentRange) } }); return;
  }
  if (request.method === "POST" && url.pathname === "/api/v1/admin/finance/expenses") {
    const input = await readJson(request);
    if (!["NGN", "USD", "USDT"].includes(input.currency) ||
      !Number.isFinite(Number(input.amount)) || Number(input.amount) <= 0) {
      sendJson(response, 422, { error: { code: "INVALID_EXPENSE", message: "Choose NGN, USD or USDT and enter a positive amount." } });
      return;
    }
    const expense = await callAdminRpc("reevizit_admin_create_expense", {
      p_description: input.description, p_category: input.category, p_currency: input.currency,
      p_amount: input.amount, p_incurred_at: input.incurred_at, p_notes: input.notes ?? null, p_actor_user_id: user.id,p_environment:config.paystackMode,
    });
    sendJson(response, 201, { expense }); return;
  }
  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/payments") {
    const result = await databaseGet("reevizit_payments?select=*&environment=eq."+config.paystackMode+"&order=received_at.desc&limit=100");
    sendJson(response, 200, { payments: result.data }); return;
  }
  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/receipts") {
    const result = await databaseGet("reevizit_receipts?select=*&environment=eq."+config.paystackMode+"&order=issued_at.desc&limit=100");
    sendJson(response, 200, { receipts: result.data }); return;
  }
  if (request.method === "GET" && url.pathname === "/api/v1/admin/finance/exceptions") {
    const [exceptionResult,paymentResult,allocationResult,commitmentAllocationResult]=await Promise.all([
      databaseGet("reevizit_payment_exceptions?select=*&environment=eq."+config.paystackMode+"&order=created_at.desc&limit=100"),
      databaseGet("reevizit_payments?select=id,amount_received,amount_applied,consultation_id&environment=eq."+config.paystackMode+"&limit=500"),
      databaseGet("reevizit_payment_allocations?select=payment_id,amount&environment=eq."+config.paystackMode+"&limit=1000"),
      databaseGet("reevizit_consultation_commitment_allocations?select=payment_id,amount&environment=eq."+config.paystackMode+"&limit=500"),
    ]);
    const paymentsById=new Map(paymentResult.data.map(payment=>[payment.id,payment]));
    const allocatedByPayment=new Map();
    for(const allocation of allocationResult.data){
      allocatedByPayment.set(allocation.payment_id,(allocatedByPayment.get(allocation.payment_id)??0)+Number(allocation.amount));
    }
    const commitmentByPayment=new Map();
    for(const allocation of commitmentAllocationResult.data){
      commitmentByPayment.set(allocation.payment_id,(commitmentByPayment.get(allocation.payment_id)??0)+Number(allocation.amount));
    }
    const exceptions=exceptionResult.data.map(exception=>{
      const payment=exception.payment_id?paymentsById.get(exception.payment_id):null;
      const allocated=payment?allocatedByPayment.get(payment.id)??0:0;
      const commitmentAllocated=payment?commitmentByPayment.get(payment.id)??0:0;
      return {...exception,consultation_id:payment?.consultation_id??null,
        commitment_allocated_amount:commitmentAllocated,
        held_amount:payment?Math.max(Number(payment.amount_received)-Number(payment.amount_applied)-allocated-commitmentAllocated,0):null};
    });
    sendJson(response,200,{exceptions});return;
  }
  const consultationCommitmentAllocationMatch=url.pathname.match(/^\/api\/v1\/admin\/finance\/exceptions\/([^/]+)\/allocate-commitment$/);
  if(request.method==="POST"&&consultationCommitmentAllocationMatch){
    if(!UUID_PATTERN.test(consultationCommitmentAllocationMatch[1])){sendJson(response,404,{error:{code:"EXCEPTION_NOT_FOUND",message:"Payment exception not found."}});return;}
    const input=await readJson(request);
    const idempotencyKey=request.headers["idempotency-key"]??input.idempotency_key;
    if(typeof input.note!=="string"||input.note.trim().length<5||input.note.length>1000||
      typeof idempotencyKey!=="string"||!/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)){
      sendJson(response,422,{error:{code:"INVALID_COMMITMENT_ALLOCATION",message:"Provide a reason and a valid idempotency key."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_allocate_consultation_commitment",{
      p_exception_id:consultationCommitmentAllocationMatch[1],p_note:input.note.trim(),
      p_actor_user_id:user.id,p_idempotency_key:createHash("sha256").update(config.paystackMode+":"+idempotencyKey).digest("hex"),
      p_environment:config.paystackMode,
    });
    sendJson(response,result.reused?200:201,result);return;
  }
  const exceptionAllocationMatch=url.pathname.match(/^\/api\/v1\/admin\/finance\/exceptions\/([^/]+)\/allocate$/);
  if(request.method==="POST"&&exceptionAllocationMatch){
    if(!UUID_PATTERN.test(exceptionAllocationMatch[1])){sendJson(response,404,{error:{code:"EXCEPTION_NOT_FOUND",message:"Payment exception not found."}});return;}
    const input=await readJson(request);
    const idempotencyKey=request.headers["idempotency-key"]??input.idempotency_key;
    if(!UUID_PATTERN.test(input.target_invoice_id??"")||!Number.isFinite(Number(input.amount))||Number(input.amount)<=0||
      typeof input.note!=="string"||input.note.trim().length<5||input.note.length>1000||
      typeof idempotencyKey!=="string"||!/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)){
      sendJson(response,422,{error:{code:"INVALID_EXCEPTION_ALLOCATION",message:"Check the target invoice, amount, reason and idempotency key."}});return;
    }
    const result=await callAdminRpc("reevizit_admin_allocate_payment_exception",{
      p_exception_id:exceptionAllocationMatch[1],p_target_invoice_id:input.target_invoice_id,
      p_amount:Number(input.amount),p_note:input.note.trim(),p_actor_user_id:user.id,
      p_idempotency_key:createHash("sha256").update(config.paystackMode+":"+idempotencyKey).digest("hex"),
      p_environment:config.paystackMode,
    });
    sendJson(response,result.reused?200:201,result);return;
  }
  const exceptionMatch = url.pathname.match(/^\/api\/v1\/admin\/finance\/exceptions\/([^/]+)$/);
  if (request.method === "POST" && exceptionMatch) {
    if (!UUID_PATTERN.test(exceptionMatch[1])) { sendJson(response, 404, { error: { code: "EXCEPTION_NOT_FOUND", message: "Payment exception not found." } }); return; }
    const input = await readJson(request);
    const result = await callAdminRpc("reevizit_admin_resolve_payment_exception", {
      p_exception_id: exceptionMatch[1], p_status: input.status, p_note: input.note, p_actor_user_id: user.id,p_environment:config.paystackMode,
    });
    sendJson(response, 200, { exception: result }); return;
  }
  const consultationTopupMatch=url.pathname.match(/^\/api\/v1\/admin\/consultations\/([^/]+)\/payment-topup-attempts$/);
  if(request.method==="POST"&&consultationTopupMatch){
    if(!UUID_PATTERN.test(consultationTopupMatch[1])){sendJson(response,404,{error:{code:"CONSULTATION_NOT_FOUND",message:"Consultation not found."}});return;}
    if(!config.paystackSecretKey){sendJson(response,503,{error:{code:"PAYSTACK_NOT_CONFIGURED",message:"Paystack server credentials are not configured."}});return;}
    const input=await readJson(request);
    const idempotencyKey=request.headers["idempotency-key"]??input.idempotency_key;
    if(typeof idempotencyKey!=="string"||!/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)){
      sendJson(response,422,{error:{code:"INVALID_TOPUP_ATTEMPT",message:"Provide a valid idempotency key."}});return;
    }
    const scopedIdempotencyKey=createHash("sha256").update(config.paystackMode+":"+idempotencyKey).digest("hex");
    const created=await callAdminRpc("reevizit_admin_create_paystack_consultation_topup",{
      p_consultation_id:consultationTopupMatch[1],p_idempotency_key:scopedIdempotencyKey,p_actor_user_id:user.id,
      p_environment:config.paystackMode,
    });
    if(created.reused&&created.attempt.checkout_url){
      sendJson(response,200,{attempt:created.attempt,checkout_url:created.attempt.checkout_url,reused:true});return;
    }
    if(created.reused&&created.attempt.status!=="created"){
      sendJson(response,409,{error:{code:"TOPUP_ATTEMPT_NOT_REUSABLE",message:"This top-up attempt has already been processed. Create a new attempt."}});return;
    }
    try{
      const initialized=await fetch("https://api.paystack.co/transaction/initialize",{
        method:"POST",
        headers:{authorization:"Bearer "+config.paystackSecretKey,"content-type":"application/json"},
        body:JSON.stringify({
          email:created.email,amount:String(Math.round(Number(created.attempt.amount)*100)),currency:"NGN",
          reference:created.attempt.provider_reference,
          ...(config.paystackCallbackUrl ? {callback_url:config.paystackCallbackUrl} : {}),
          metadata:{consultation_id:consultationTopupMatch[1],attempt_id:created.attempt.id,environment:config.paystackMode,topup:true},
        }),cache:"no-store",
      });
      const providerPayload=await initialized.json().catch(()=>({}));
      if(!initialized.ok||providerPayload.status!==true||typeof providerPayload.data?.authorization_url!=="string"){
        await callAdminRpc("reevizit_admin_fail_paystack_attempt",{p_attempt_id:created.attempt.id,p_reason:"Provider initialization failed"});
        sendJson(response,502,{error:{code:"PAYSTACK_TOPUP_INITIALIZATION_FAILED",message:"Paystack could not initialize this top-up. Try a new attempt."}});return;
      }
      const attempt=await callAdminRpc("reevizit_admin_finalize_paystack_attempt",{
        p_attempt_id:created.attempt.id,p_checkout_url:providerPayload.data.authorization_url,
      });
      sendJson(response,201,{attempt,checkout_url:providerPayload.data.authorization_url,reused:false});return;
    }catch(error){
      await callAdminRpc("reevizit_admin_fail_paystack_attempt",{p_attempt_id:created.attempt.id,p_reason:"Provider initialization failed"}).catch(()=>{});
      throw error;
    }
  }


  const projectInstalmentAttemptMatch=url.pathname.match(new RegExp("^/api/v1/admin/project-instalments/([0-9a-f-]{36})/payment-attempts$","i"));
  if(request.method==="POST"&&projectInstalmentAttemptMatch){
    if(!UUID_PATTERN.test(projectInstalmentAttemptMatch[1])){sendJson(response,404,{error:{code:"INSTALMENT_NOT_FOUND",message:"Project instalment not found."}});return;}
    if(!config.paystackSecretKey){sendJson(response,503,{error:{code:"PAYSTACK_NOT_CONFIGURED",message:"Paystack server credentials are not configured."}});return;}
    const input=await readJson(request),key=request.headers["idempotency-key"]??input.idempotency_key;
    if(typeof key!=="string"||!/^[A-Za-z0-9._:-]{16,128}$/.test(key)){sendJson(response,422,{error:{code:"INVALID_INSTALMENT_ATTEMPT",message:"Provide a valid idempotency key."}});return;}
    const scoped=createHash("sha256").update(config.paystackMode+":"+key).digest("hex");
    const created=await callAdminRpc("reevizit_admin_create_project_instalment_attempt",{
      p_instalment_id:projectInstalmentAttemptMatch[1],p_idempotency_key:scoped,p_actor_user_id:user.id,p_environment:config.paystackMode,
    });
    if(created.reused){
      const reusablePending=created.attempt?.status==="pending"
        &&typeof created.attempt?.checkout_url==="string"
        &&Date.parse(created.attempt?.expires_at)>Date.now();
      if(reusablePending){sendJson(response,200,{attempt:created.attempt,checkout_url:created.attempt.checkout_url,reused:true});return;}
      if(created.attempt?.status!=="created"||created.attempt?.checkout_url){
        sendJson(response,409,{error:{code:"INSTALMENT_ATTEMPT_NOT_REUSABLE",message:"This payment attempt has expired or already been processed. Create a new request if the instalment remains open."}});return;
      }
    }
    const amountKobo=parseNgnKobo(created.attempt.amount);
    try{
      const initialized=await fetch("https://api.paystack.co/transaction/initialize",{
        method:"POST",headers:{authorization:"Bearer "+config.paystackSecretKey,"content-type":"application/json"},
        body:JSON.stringify({email:created.email,amount:String(amountKobo),currency:"NGN",reference:created.attempt.provider_reference,
          ...(config.paystackCallbackUrl?{callback_url:config.paystackCallbackUrl}:{}),
          metadata:{project_instalment_id:projectInstalmentAttemptMatch[1],attempt_id:created.attempt.id,
            invoice_id:created.attempt.invoice_id,environment:config.paystackMode,instalment:true}}),cache:"no-store",
      });
      const payload=await initialized.json().catch(()=>({}));
      if(!initialized.ok||payload.status!==true||typeof payload.data?.authorization_url!=="string"){
        await callAdminRpc("reevizit_admin_fail_paystack_attempt",{p_attempt_id:created.attempt.id,p_reason:"Provider initialization failed"});
        sendJson(response,502,{error:{code:"PAYSTACK_INSTALMENT_INITIALIZATION_FAILED",message:"Paystack could not initialize this instalment. Try a new request."}});return;
      }
      const attempt=await callAdminRpc("reevizit_admin_finalize_paystack_attempt",{p_attempt_id:created.attempt.id,p_checkout_url:payload.data.authorization_url});
      sendJson(response,201,{attempt,checkout_url:payload.data.authorization_url,reused:false});return;
    }catch(error){
      await callAdminRpc("reevizit_admin_fail_paystack_attempt",{p_attempt_id:created.attempt.id,p_reason:"Provider initialization failed"}).catch(()=>{});
      throw error;
    }
  }

  const paymentAttemptMatch = url.pathname.match(/^\/api\/v1\/admin\/invoices\/([^/]+)\/payment-attempts$/);
  if (request.method === "POST" && paymentAttemptMatch) {
    if (!UUID_PATTERN.test(paymentAttemptMatch[1])) { sendJson(response, 404, { error: { code: "INVOICE_NOT_FOUND", message: "Invoice not found." } }); return; }
    if (!config.paystackSecretKey) { sendJson(response, 503, { error: { code: "PAYSTACK_NOT_CONFIGURED", message: "Paystack server credentials are not configured." } }); return; }
    const scheduled = await databaseGet("reevizit_project_payment_instalments?invoice_id=eq."+paymentAttemptMatch[1]+"&select=id&limit=1");
    if(scheduled.data.length){sendJson(response,409,{error:{code:"FIXED_INSTALMENT_REQUEST_REQUIRED",message:"This project invoice uses fixed 50/50 instalments. Create a payment request for the exact open instalment instead."}});return;}
    const input = await readJson(request);
    const amount = Number(input.amount);
    const idempotencyKey = request.headers["idempotency-key"] ?? input.idempotency_key;
    if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount*100) <= 0 || typeof idempotencyKey !== "string") {
      sendJson(response, 422, { error: { code: "INVALID_PAYMENT_ATTEMPT", message: "Provide a valid payment amount and idempotency key." } }); return;
    }
    const scopedIdempotencyKey=createHash("sha256").update(config.paystackMode+":"+idempotencyKey).digest("hex");
    const created = await callAdminRpc("reevizit_admin_create_paystack_attempt", {
      p_invoice_id: paymentAttemptMatch[1], p_amount: amount, p_idempotency_key: scopedIdempotencyKey,
      p_actor_user_id: user.id, p_environment: config.paystackMode,
    });
    if (created.reused && created.attempt.checkout_url) {
      sendJson(response, 200, { attempt: created.attempt, checkout_url: created.attempt.checkout_url, reused: true }); return;
    }
    if (created.reused && created.attempt.status !== "created") {
      sendJson(response, 409, { error: { code: "PAYMENT_ATTEMPT_NOT_REUSABLE", message: "This payment attempt has already been processed. Create a new attempt." } }); return;
    }
    try {
      const initialized = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: { authorization: "Bearer " + config.paystackSecretKey, "content-type": "application/json" },
        body: JSON.stringify({
          email: created.email, amount: String(Math.round(amount*100)), currency: "NGN",
          reference: created.attempt.provider_reference,
          ...(config.paystackCallbackUrl ? { callback_url: config.paystackCallbackUrl } : {}),
          metadata: { invoice_id: paymentAttemptMatch[1], attempt_id: created.attempt.id, environment: config.paystackMode },
        }), cache: "no-store",
      });
      const providerPayload = await initialized.json().catch(() => ({}));
      if (!initialized.ok || providerPayload.status !== true || typeof providerPayload.data?.authorization_url !== "string") {
        await callAdminRpc("reevizit_admin_fail_paystack_attempt", { p_attempt_id: created.attempt.id, p_reason: "Provider initialization failed" });
        sendJson(response, 502, { error: { code: "PAYSTACK_INITIALIZATION_FAILED", message: "Paystack could not initialize this payment. Try a new attempt." } }); return;
      }
      const attempt = await callAdminRpc("reevizit_admin_finalize_paystack_attempt", {
        p_attempt_id: created.attempt.id, p_checkout_url: providerPayload.data.authorization_url,
      });
      sendJson(response, 201, { attempt, checkout_url: providerPayload.data.authorization_url, reused: false });
    } catch (error) {
      await callAdminRpc("reevizit_admin_fail_paystack_attempt", { p_attempt_id: created.attempt.id, p_reason: "Provider initialization failed" }).catch(() => {});
      throw error;
    }
    return;
  }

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

  if (request.method === "GET" && url.pathname === "/api/v1/admin/catalogue") {
    const [services, packages] = await Promise.all([
      databaseGet("reevizit_catalogue_services?select=*&order=updated_at.desc"),
      databaseGet("reevizit_catalogue_packages?select=*&order=display_order.asc"),
    ]);
    sendJson(response, 200, { services: services.data, packages: packages.data });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/v1/admin/catalogue") {
    const input = await readJson(request);
    const payload = servicePayload(input, true);
    if (!payload) {
      sendJson(response, 422, { error: { code: "INVALID_SERVICE", message: "Check the service name, division, slug, summary and price range." } });
      return;
    }
    const service = await callAdminRpc("reevizit_admin_create_catalogue_service_audited", {
      p_payload: payload, p_actor_user_id: user.id,
      p_metadata: { slug: payload.slug, division: payload.division },
    });
    sendJson(response, 201, { service });
    return;
  }

  const packageCreateMatch = url.pathname.match(/^\/api\/v1\/admin\/catalogue\/([^/]+)\/packages$/);
  if (request.method === "POST" && packageCreateMatch) {
    const serviceId = packageCreateMatch[1];
    if (!UUID_PATTERN.test(serviceId)) {
      sendJson(response, 404, { error: { code: "SERVICE_NOT_FOUND", message: "Service not found." } });
      return;
    }
    const payload = packagePayload(await readJson(request), true);
    if (!payload) {
      sendJson(response, 422, { error: { code: "INVALID_PACKAGE", message: "Check the package name, summary, scope and price range." } });
      return;
    }
    const item = await callAdminRpc("reevizit_admin_create_catalogue_package_audited", {
      p_service_id: serviceId, p_payload: payload, p_actor_user_id: user.id,
      p_metadata: { service_id: serviceId },
    });
    sendJson(response, 201, { package: item });
    return;
  }

  const packageUpdateMatch = url.pathname.match(/^\/api\/v1\/admin\/catalogue\/packages\/([^/]+)$/);
  if (request.method === "PATCH" && packageUpdateMatch) {
    const id = packageUpdateMatch[1];
    if (!UUID_PATTERN.test(id)) {
      sendJson(response, 404, { error: { code: "PACKAGE_NOT_FOUND", message: "Package not found." } });
      return;
    }
    const payload = packagePayload(await readJson(request));
    if (!payload || !Object.keys(payload).length) {
      sendJson(response, 422, { error: { code: "INVALID_PACKAGE", message: "Provide valid package fields to update." } });
      return;
    }
    const item = await callAdminRpc("reevizit_admin_update_catalogue_package_audited", {
      p_package_id: id, p_payload: payload, p_actor_user_id: user.id,
      p_metadata: { fields: Object.keys(payload) },
    });
    sendJson(response, 200, { package: item });
    return;
  }

  const serviceMatch = url.pathname.match(/^\/api\/v1\/admin\/catalogue\/([^/]+)$/);
  if (request.method === "PATCH" && serviceMatch) {
    const id = serviceMatch[1];
    if (!UUID_PATTERN.test(id)) {
      sendJson(response, 404, { error: { code: "SERVICE_NOT_FOUND", message: "Service not found." } });
      return;
    }
    const payload = servicePayload(await readJson(request));
    if (!payload || !Object.keys(payload).length) {
      sendJson(response, 422, { error: { code: "INVALID_SERVICE", message: "Provide valid service fields to update." } });
      return;
    }
    const service = await callAdminRpc("reevizit_admin_update_catalogue_service_audited", {
      p_service_id: id, p_payload: payload, p_actor_user_id: user.id,
      p_metadata: { fields: Object.keys(payload) },
    });
    sendJson(response, 200, { service });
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
