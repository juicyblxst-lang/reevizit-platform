import { listPublicServices, findPublicServiceBySlug } from "@reevizit/shared";
import { mapCatalogueService, mapDivisionPackage } from "./catalogue-data.js";

const SERVICES_QUERY = "reevizit_catalogue_services?select=id,division,service_category,display_order,exclusions,name,slug,summary,description,deliverables,process,status,published_at,indicative_price_min,indicative_price_max,indicative_price_currency,indicative_price_note&status=eq.published&order=division.asc,display_order.asc,name.asc";
const SERVICE_BY_SLUG_QUERY = "reevizit_catalogue_services?select=id,division,service_category,display_order,exclusions,name,slug,summary,description,deliverables,process,status,published_at,indicative_price_min,indicative_price_max,indicative_price_currency,indicative_price_note&slug=eq.";
const PACKAGES_QUERY = "reevizit_catalogue_packages?select=id,service_id,division,name,summary,scope,deliverables,status,published_at,display_order,discount_percent,indicative_price_min,indicative_price_max,indicative_price_currency&status=eq.published&order=display_order.asc";
const PACKAGE_SERVICES_QUERY = "reevizit_catalogue_package_services?select=package_id,service_id";

export function createCataloguePublicRoutes({ databaseGet, getCurrentPublicFxRate, sendJson }) {
  return async function handleCataloguePublicRequest(request, response, url) {
    if (request.method === "GET" && url.pathname === "/api/v1/catalogue") {
      const [services, packages, packageServices, latestRate] = await Promise.all([
        databaseGet(SERVICES_QUERY),
        databaseGet(PACKAGES_QUERY),
        databaseGet(PACKAGE_SERVICES_QUERY),
        getCurrentPublicFxRate(),
      ]);
      const mapped = services.data.map((item) => mapCatalogueService(item, packages.data, packageServices.data, services.data));
      const now = Date.now();
      const divisionPackages = packages.data
        .filter((item) => item.status === "published" && item.published_at && Date.parse(item.published_at) <= now)
        .map((item) => mapDivisionPackage(item, packageServices.data, services.data))
        .filter((item) => item.division === "design" || item.division === "technology");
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
      const [services, packages, packageServices, latestRate] = await Promise.all([
        databaseGet(SERVICES_QUERY),
        databaseGet(PACKAGES_QUERY),
        databaseGet(PACKAGE_SERVICES_QUERY),
        getCurrentPublicFxRate(),
      ]);
      const serviceRow = services.data.find((item) => item.slug === slug);
      const service = serviceRow ? findPublicServiceBySlug([
        mapCatalogueService(serviceRow, packages.data, packageServices.data, services.data),
      ], slug) : null;
      if (!service) {
        sendJson(response, 404, { error: { code: "SERVICE_NOT_FOUND", message: "Service not found." } });
        return true;
      }
      sendJson(response, 200, { service, exchangeRate: latestRate });
      return true;
    }
    return false;
  };
}
