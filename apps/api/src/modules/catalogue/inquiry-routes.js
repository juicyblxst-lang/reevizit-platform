import { validateInquirySubmission } from "../catalogue/index.js";

export function createPublicInquiryRoute({ config, readJson, sendJson, UUID_PATTERN, supabaseHeaders, allowInquirySubmission }) {
  return async function handlePublicInquiry(request, response, url) {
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
  };
}

export function createAdminInquiryRoutes({ config, databaseGet, sendJson, readJson, supabaseHeaders, UUID_PATTERN, parseCount }) {
  return async function handleAdminInquiryRoutes(request, response, url, user) {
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
        const [inquiry, services, packages, activity, consultation] = await Promise.all([
          databaseGet(`reevizit_inquiries?id=eq.${id}&select=id,reference,name,email,phone,brief,status,submitted_at,created_at,updated_at`),
          databaseGet(`reevizit_inquiry_services?inquiry_id=eq.${id}&select=service_id,service_name_snapshot,service_slug_snapshot,service_price_min_snapshot,service_price_max_snapshot,service_currency_snapshot`),
          databaseGet(`reevizit_inquiry_packages?inquiry_id=eq.${id}&select=package_id,package_name_snapshot,package_summary_snapshot,package_price_snapshot,package_currency_snapshot`),
          databaseGet(`reevizit_inquiry_activity?inquiry_id=eq.${id}&select=id,event_type,from_status,to_status,note,actor_user_id,created_at&order=created_at.desc`),
          databaseGet(`reevizit_consultations?inquiry_id=eq.${id}&select=id,reference,client_brief,pricing_snapshot,starting_value_ngn,commitment_fee_ngn,payment_status,credit_status,paid_at&limit=1`),
        ]);
        if (!inquiry.data.length) {
          sendJson(response, 404, { error: { code: "INQUIRY_NOT_FOUND", message: "Inquiry not found." } });
          return;
        }
        sendJson(response, 200, { inquiry: inquiry.data[0], services: services.data, packages: packages.data, consultation: consultation.data[0] ?? null, activity: activity.data });
        return;
      }
    
    return false;
  };
}
