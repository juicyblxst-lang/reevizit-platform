import { packagePayload, servicePayload } from "./catalogue-data.js";

export function createCatalogueAdminRoutes({ databaseGet, sendJson, readJson, callAdminRpc, UUID_PATTERN }) {
  return async function handleCatalogueAdminRequest(request, response, url, user) {
  if (request.method === "GET" && url.pathname === "/api/v1/admin/catalogue") {
    const [services, packages] = await Promise.all([
      databaseGet("reevizit_catalogue_services?select=*&order=updated_at.desc"),
      databaseGet("reevizit_catalogue_packages?select=*&order=display_order.asc"),
    ]);
    sendJson(response, 200, { services: services.data, packages: packages.data });
    return true;
  }

  if (request.method === "POST" && url.pathname === "/api/v1/admin/catalogue") {
    const input = await readJson(request);
    const payload = servicePayload(input, true);
    if (!payload) {
      sendJson(response, 422, { error: { code: "INVALID_SERVICE", message: "Check the service name, division, slug, summary and price range." } });
      return true;
    }
    const service = await callAdminRpc("reevizit_admin_create_catalogue_service_audited", {
      p_payload: payload, p_actor_user_id: user.id,
      p_metadata: { slug: payload.slug, division: payload.division },
    });
    sendJson(response, 201, { service });
    return true;
  }

  const packageCreateMatch = url.pathname.match(/^\/api\/v1\/admin\/catalogue\/([^/]+)\/packages$/);
  if (request.method === "POST" && packageCreateMatch) {
    const serviceId = packageCreateMatch[1];
    if (!UUID_PATTERN.test(serviceId)) {
      sendJson(response, 404, { error: { code: "SERVICE_NOT_FOUND", message: "Service not found." } });
      return true;
    }
    const input = await readJson(request);
    const payload = packagePayload(input, true);
    const discountPercent = Number(input.discount_percent ?? 0);
    const discountReason = typeof input.discount_reason === "string" ? input.discount_reason.trim() : "";
    if (discountPercent > 0 && (discountReason.length < 10 || discountReason.length > 500)) {
      sendJson(response, 422, { error: { code: "DISCOUNT_REASON_REQUIRED", message: "Provide a reason of 10–500 characters for this package discount." } });
      return true;
    }
    if (!payload) {
      sendJson(response, 422, { error: { code: "INVALID_PACKAGE", message: "Check the package name, summary, scope and price range." } });
      return true;
    }
    const item = await callAdminRpc("reevizit_admin_create_catalogue_package_with_discount_reason", {
      p_service_id: serviceId, p_payload: payload, p_actor_user_id: user.id,
      p_metadata: { service_id: serviceId },
      p_discount_reason: discountPercent > 0 ? discountReason : null,
    });
    sendJson(response, 201, { package: item });
    return true;
  }

  const packageUpdateMatch = url.pathname.match(/^\/api\/v1\/admin\/catalogue\/packages\/([^/]+)$/);
  if (request.method === "PATCH" && packageUpdateMatch) {
    const id = packageUpdateMatch[1];
    if (!UUID_PATTERN.test(id)) {
      sendJson(response, 404, { error: { code: "PACKAGE_NOT_FOUND", message: "Package not found." } });
      return true;
    }
    const input = await readJson(request);
    const payload = packagePayload(input);
    if (!payload || !Object.keys(payload).length) {
      sendJson(response, 422, { error: { code: "INVALID_PACKAGE", message: "Provide valid package fields to update." } });
      return true;
    }
    const current = await databaseGet(`reevizit_catalogue_packages?id=eq.${id}&select=id,name,discount_percent,indicative_price_min,indicative_price_max,indicative_price_currency&limit=1`);
    const before = current.data?.[0];
    if (!before) {
      sendJson(response, 404, { error: { code: "PACKAGE_NOT_FOUND", message: "Package not found." } });
      return true;
    }
    const discountChanged = Object.hasOwn(payload, "discount_percent") &&
      Number(payload.discount_percent ?? 0) !== Number(before.discount_percent ?? 0);
    const discountReason = typeof input.discount_reason === "string" ? input.discount_reason.trim() : "";
    if (discountChanged && (discountReason.length < 10 || discountReason.length > 500)) {
      sendJson(response, 422, { error: { code: "DISCOUNT_REASON_REQUIRED", message: "Provide a reason of 10–500 characters when changing a package discount." } });
      return true;
    }
    const item = await callAdminRpc("reevizit_admin_update_catalogue_package_with_discount_reason", {
      p_package_id: id, p_payload: payload, p_actor_user_id: user.id,
      p_discount_reason: discountChanged ? discountReason : null,
      p_metadata: {
        fields: Object.keys(payload),
        commercial_change: Object.hasOwn(payload, "discount_percent") || Object.hasOwn(payload, "indicative_price_min") ||
          Object.hasOwn(payload, "indicative_price_max") || Object.hasOwn(payload, "indicative_price_currency"),
        before: {
          discount_percent: before.discount_percent ?? 0,
          price_min: before.indicative_price_min,
          price_max: before.indicative_price_max,
          price_currency: before.indicative_price_currency,
        },
        after: {
          discount_percent: Object.hasOwn(payload, "discount_percent") ? payload.discount_percent : before.discount_percent ?? 0,
          price_min: Object.hasOwn(payload, "indicative_price_min") ? payload.indicative_price_min : before.indicative_price_min,
          price_max: Object.hasOwn(payload, "indicative_price_max") ? payload.indicative_price_max : before.indicative_price_max,
          price_currency: Object.hasOwn(payload, "indicative_price_currency") ? payload.indicative_price_currency : before.indicative_price_currency,
        },
      },
    });
    sendJson(response, 200, { package: item });
    return true;
  }

  const serviceMatch = url.pathname.match(/^\/api\/v1\/admin\/catalogue\/([^/]+)$/);
  if (request.method === "PATCH" && serviceMatch) {
    const id = serviceMatch[1];
    if (!UUID_PATTERN.test(id)) {
      sendJson(response, 404, { error: { code: "SERVICE_NOT_FOUND", message: "Service not found." } });
      return true;
    }
    const payload = servicePayload(await readJson(request));
    if (!payload || !Object.keys(payload).length) {
      sendJson(response, 422, { error: { code: "INVALID_SERVICE", message: "Provide valid service fields to update." } });
      return true;
    }
    const service = await callAdminRpc("reevizit_admin_update_catalogue_service_audited", {
      p_service_id: id, p_payload: payload, p_actor_user_id: user.id,
      p_metadata: { fields: Object.keys(payload) },
    });
    sendJson(response, 200, { service });
    return true;
  }


    return false;
  };
}
