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
    const payload = packagePayload(await readJson(request), true);
    if (!payload) {
      sendJson(response, 422, { error: { code: "INVALID_PACKAGE", message: "Check the package name, summary, scope and price range." } });
      return true;
    }
    const item = await callAdminRpc("reevizit_admin_create_catalogue_package_audited", {
      p_service_id: serviceId, p_payload: payload, p_actor_user_id: user.id,
      p_metadata: { service_id: serviceId },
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
    const payload = packagePayload(await readJson(request));
    if (!payload || !Object.keys(payload).length) {
      sendJson(response, 422, { error: { code: "INVALID_PACKAGE", message: "Provide valid package fields to update." } });
      return true;
    }
    const item = await callAdminRpc("reevizit_admin_update_catalogue_package_audited", {
      p_package_id: id, p_payload: payload, p_actor_user_id: user.id,
      p_metadata: { fields: Object.keys(payload) },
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
