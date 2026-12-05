import { createServer } from "node:http";
import { readConfig, isSupabaseConfigured } from "./config.js";
import { createAdminSession, endAdminSession, requireAdmin } from "./admin-auth.js";

const config = readConfig();
const MAX_BODY_BYTES = 32 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function sendJson(response, statusCode, body, headers = {}) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...headers,
  });
  response.end(JSON.stringify(body));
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
  const actionMatch = url.pathname.match(/^\\/api\\/v1\\/admin\\/inquiries\\/([^/]+)\\/(status|notes)$/);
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
    const [inquiry, services, activity] = await Promise.all([
      databaseGet(`reevizit_inquiries?id=eq.${id}&select=id,reference,name,email,phone,brief,status,submitted_at,created_at,updated_at`),
      databaseGet(`reevizit_inquiry_services?inquiry_id=eq.${id}&select=service_id,service_name_snapshot,service_slug_snapshot`),
      databaseGet(`reevizit_inquiry_activity?inquiry_id=eq.${id}&select=id,event_type,from_status,to_status,note,actor_user_id,created_at&order=created_at.desc`),
    ]);
    if (!inquiry.data.length) {
      sendJson(response, 404, { error: { code: "INQUIRY_NOT_FOUND", message: "Inquiry not found." } });
      return;
    }
    sendJson(response, 200, { inquiry: inquiry.data[0], services: services.data, activity: activity.data });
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
    response.setHeader("access-control-allow-methods", "GET, POST, DELETE, OPTIONS");
    response.setHeader("access-control-allow-headers", "content-type");
  }

  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/v1/admin/")) {
      if (["POST", "DELETE"].includes(request.method) && origin && !config.allowedOrigins.includes(origin)) {
        sendJson(response, 403, { error: { code: "ORIGIN_NOT_ALLOWED", message: "Request origin is not allowed." } });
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

server.listen(config.port, "0.0.0.0", () => {
  console.log(`${config.appName} listening on port ${config.port}`);
});

function shutdown(signal) {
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
