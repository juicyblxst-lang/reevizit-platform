import test from "node:test";
import assert from "node:assert/strict";
import { createCataloguePublicRoutes } from "../src/modules/catalogue/routes.js";

test("service detail route calculates package price from the same published component set as catalogue listing", async () => {
  const services = [
    {
      id: "service-parent", division: "technology", service_category: "Business Systems",
      name: "Parent service", slug: "parent-service", summary: "Parent service summary",
      status: "published", published_at: "2026-12-01T00:00:00.000Z",
      indicative_price_min: 10000, indicative_price_max: 10000, indicative_price_currency: "NGN",
    },
    {
      id: "service-component", division: "technology", service_category: "Business Systems",
      name: "Included component", slug: "included-component", summary: "Component summary",
      status: "published", published_at: "2026-12-01T00:00:00.000Z",
      indicative_price_min: 5000, indicative_price_max: 6000, indicative_price_currency: "NGN",
    },
  ];
  const packages = [{
    id: "package-linked", service_id: "service-parent", division: "technology",
    name: "Linked package", summary: "A package with two service components",
    scope: [], deliverables: [], status: "published", published_at: "2026-12-01T00:00:00.000Z",
    discount_percent: 10, indicative_price_min: null, indicative_price_max: null,
    indicative_price_currency: null,
  }];
  const packageServices = [{ package_id: "package-linked", service_id: "service-component" }];
  const route = createCataloguePublicRoutes({
    databaseGet: async (query) => {
      if (query.startsWith("reevizit_catalogue_services?")) return { data: services };
      if (query.startsWith("reevizit_catalogue_packages?")) return { data: packages };
      if (query.startsWith("reevizit_catalogue_package_services?")) return { data: packageServices };
      throw new Error("Unexpected catalogue query: " + query);
    },
    getCurrentPublicFxRate: async () => null,
    sendJson: (_response, status, body) => { result = { status, body }; },
  });
  let result;
  const handled = await route(
    { method: "GET", headers: {} },
    {},
    new URL("https://reevizit.test/api/v1/catalogue/parent-service"),
  );
  assert.equal(handled, true);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.service.packages[0].indicativePrice, {
    min: 13500, max: 14400, currency: "NGN",
  });
  assert.deepEqual(result.body.service.packages[0].componentServiceIds, [
    "service-parent", "service-component",
  ]);
});
