import test from "node:test";
import assert from "node:assert/strict";
import { mapCatalogueService, mapDivisionPackage, packagePayload } from "../src/modules/catalogue/catalogue-data.js";

test("service-scoped packages inherit their parent service division and component identity", () => {
  const service = {
    id: "service-brand",
    division: "design",
    name: "Branding",
    slug: "branding",
    indicative_price_min: null,
    indicative_price_max: null,
    indicative_price_currency: null,
  };
  const mapped = mapDivisionPackage({
    id: "package-foundation",
    division: null,
    service_id: service.id,
    name: "Foundation",
    summary: "Foundation package",
    status: "published",
    indicative_price_min: 4500000,
    indicative_price_max: 4500000,
    indicative_price_currency: "NGN",
  }, [], [service]);

  assert.equal(mapped.division, "design");
  assert.deepEqual(mapped.componentServiceIds, [service.id]);
  assert.equal(mapped.indicativePrice.min, 4500000);
});

test("explicitly priced packages retain archived component identity without republishing components", () => {
  const publishedBranding = {
    id: "service-brand",
    division: "design",
    name: "Branding",
    slug: "branding",
    status: "published",
    indicative_price_min: null,
    indicative_price_max: null,
  };
  const archivedIdentity = "service-identity-archived";
  const mapped = mapDivisionPackage({
    id: "package-both",
    division: null,
    service_id: null,
    name: "Both",
    summary: "Combined package",
    status: "published",
    indicative_price_min: 12000000,
    indicative_price_max: 12000000,
    indicative_price_currency: "NGN",
  }, [
    { package_id: "package-both", service_id: publishedBranding.id },
    { package_id: "package-both", service_id: archivedIdentity },
  ], [publishedBranding]);

  assert.equal(mapped.division, "design");
  assert.deepEqual(new Set(mapped.componentServiceIds), new Set([publishedBranding.id, archivedIdentity]));
  assert.deepEqual(mapped.includedServices.map((item) => item.id), [publishedBranding.id]);
  assert.equal(mapped.indicativePrice.min, 12000000);
  assert.match(mapped.outcome, /brand identity and professional market presence/i);
});

test("service package projection uses the canonical Both package identity", () => {
  const service = {
    id: "service-brand",
    division: "design",
    name: "Branding",
    slug: "branding",
    status: "published",
    published_at: "2026-12-01T00:00:00.000Z",
  };
  const mapped = mapCatalogueService(service, [{
    id: "package-both",
    service_id: null,
    name: "Both",
    summary: "Combined package",
    status: "published",
    published_at: "2026-12-01T00:00:00.000Z",
    indicative_price_min: 12000000,
    indicative_price_max: 12000000,
    indicative_price_currency: "NGN",
  }], [{ package_id: "package-both", service_id: service.id }]);

  assert.equal(mapped.packages[0].name, "Both");
  assert.match(mapped.packages[0].outcome, /brand identity and professional market presence/i);
  assert.deepEqual(mapped.packages[0].componentServiceIds, [service.id]);
});


test("package discounts accept only bounded percentages and normalize null to zero", () => {
  const base = { name: "Foundation", summary: "A defined package" };
  assert.equal(packagePayload({ ...base, discount_percent: 0 }, true).discount_percent, 0);
  assert.equal(packagePayload({ ...base, discount_percent: 100 }, true).discount_percent, 100);
  assert.equal(packagePayload({ ...base, discount_percent: null }, true).discount_percent, 0);
  assert.equal(packagePayload({ ...base, discount_percent: -0.01 }, true), null);
  assert.equal(packagePayload({ ...base, discount_percent: 100.01 }, true), null);
  assert.equal(packagePayload({ ...base, discount_percent: "not-a-number" }, true), null);
});
