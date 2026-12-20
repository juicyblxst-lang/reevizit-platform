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


test("unpriced service packages expose the same discounted component range used by consultation pricing", () => {
  const service = {
    id: "service-technology",
    division: "technology",
    name: "Business Platform",
    slug: "business-platform",
    status: "published",
    published_at: "2026-12-01T00:00:00.000Z",
    indicative_price_min: 10000,
    indicative_price_max: 12000,
    indicative_price_currency: "NGN",
  };
  const mapped = mapDivisionPackage({
    id: "package-platform",
    service_id: service.id,
    division: "technology",
    name: "Platform package",
    summary: "Platform package",
    status: "published",
    discount_percent: 10,
    indicative_price_min: null,
    indicative_price_max: null,
    indicative_price_currency: null,
  }, [], [service]);
  assert.deepEqual(mapped.indicativePrice, { min: 9000, max: 10800, currency: "NGN" });
});

test("unpriced packages with archived or future components are not presented as checkout-ready", () => {
  const archived = {
    id: "service-archived",
    division: "design",
    name: "Archived component",
    slug: "archived-component",
    status: "archived",
    published_at: "2026-12-01T00:00:00.000Z",
    indicative_price_min: 10000,
    indicative_price_max: 12000,
    indicative_price_currency: "NGN",
  };
  const mapped = mapDivisionPackage({
    id: "package-unpriced-archived",
    service_id: archived.id,
    division: "design",
    name: "Unpriced archived package",
    summary: "Unpriced archived package",
    status: "published",
    discount_percent: 0,
    indicative_price_min: null,
    indicative_price_max: null,
    indicative_price_currency: null,
  }, [], [archived]);
  assert.equal(mapped.indicativePrice, undefined);

  const future = {
    ...archived,
    id: "service-future",
    status: "published",
    published_at: "2999-01-01T00:00:00.000Z",
  };
  const futureMapped = mapDivisionPackage({
    id: "package-unpriced-future",
    service_id: future.id,
    division: "design",
    name: "Unpriced future package",
    summary: "Unpriced future package",
    status: "published",
    discount_percent: 0,
    indicative_price_min: null,
    indicative_price_max: null,
    indicative_price_currency: null,
  }, [], [future]);
  assert.equal(futureMapped.indicativePrice, undefined);
});

test("mixed-currency components do not produce a misleading package price", () => {
  const ngn = {
    id: "service-ngn", status: "published", published_at: "2026-12-01T00:00:00.000Z",
    indicative_price_min: 1000, indicative_price_max: 1000, indicative_price_currency: "NGN",
  };
  const usd = {
    id: "service-usd", status: "published", published_at: "2026-12-01T00:00:00.000Z",
    indicative_price_min: 10, indicative_price_max: 10, indicative_price_currency: "USD",
  };
  const mapped = mapDivisionPackage({
    id: "package-mixed-currency", service_id: ngn.id, division: "technology",
    name: "Mixed currency package", summary: "Mixed currency package",
    discount_percent: 0, indicative_price_min: null, indicative_price_max: null,
    indicative_price_currency: null,
  }, [{ package_id: "package-mixed-currency", service_id: usd.id }], [ngn, usd]);
  assert.equal(mapped.indicativePrice, undefined);
});

test("explicitly priced packages without included services are not exposed as selectable", () => {
  const mapped = mapDivisionPackage({
    id: "package-empty-priced",
    service_id: null,
    division: "technology",
    name: "Empty package",
    summary: "Invalid package",
    status: "published",
    indicative_price_min: 1000,
    indicative_price_max: 1000,
    indicative_price_currency: "NGN",
  }, [], []);
  assert.deepEqual(mapped.componentServiceIds, []);
  assert.equal(mapped.indicativePrice, undefined);
});

test("service-scoped package fallback pricing uses all included service snapshots", () => {
  const service = {
    id: "service-parent",
    division: "technology",
    name: "Parent",
    slug: "parent",
    status: "published",
    published_at: "2026-12-01T00:00:00.000Z",
    indicative_price_min: 10000,
    indicative_price_max: 10000,
    indicative_price_currency: "NGN",
  };
  const component = {
    id: "service-component",
    division: "technology",
    name: "Component",
    slug: "component",
    status: "published",
    published_at: "2026-12-01T00:00:00.000Z",
    indicative_price_min: 5000,
    indicative_price_max: 6000,
    indicative_price_currency: "NGN",
  };
  const mapped = mapCatalogueService(service, [{
    id: "package-linked",
    service_id: service.id,
    name: "Linked package",
    summary: "Linked package",
    status: "published",
    discount_percent: 10,
    indicative_price_min: null,
    indicative_price_max: null,
    indicative_price_currency: null,
  }], [{ package_id: "package-linked", service_id: component.id }], [service, component]);
  assert.deepEqual(mapped.packages[0].indicativePrice, { min: 13500, max: 14400, currency: "NGN" });
});

test("catalogue price validation rejects zero-value and unsupported USDT price records", () => {
  const base = { name: "Valid service", summary: "A valid service" };
  assert.equal(packagePayload({ ...base, indicative_price_min: 0, indicative_price_max: 0, indicative_price_currency: "NGN" }, true), null);
  assert.equal(packagePayload({ ...base, indicative_price_min: 100, indicative_price_max: 100, indicative_price_currency: "USDT" }, true), null);
});
