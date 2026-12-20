import test from "node:test";
import assert from "node:assert/strict";
import { createCatalogueAdminRoutes } from "../src/modules/catalogue/admin-routes.js";

const serviceId = "11111111-1111-4111-8111-111111111111";
const packageId = "22222222-2222-4222-8222-222222222222";
const actorId = "33333333-3333-4333-8333-333333333333";

function harness({ input, currentPackage } = {}) {
  const calls = [];
  let responseBody;
  let responseStatus;
  const route = createCatalogueAdminRoutes({
    databaseGet: async () => ({ data: currentPackage ? [currentPackage] : [] }),
    sendJson: (_response, status, body) => { responseStatus = status; responseBody = body; },
    readJson: async () => input ?? {},
    callAdminRpc: async (name, args) => { calls.push({ name, args }); return { id: packageId }; },
    UUID_PATTERN: /^[0-9a-f-]{36}$/i,
  });
  const response = {};
  const user = { id: actorId };
  return {
    calls, response,
    get status() { return responseStatus; },
    get body() { return responseBody; },
    run: (method, path) => route({ method }, response, { pathname: path }, user),
  };
}

test("catalogue package creation rejects a discount without a reason before calling the database", async () => {
  const h = harness({ input: { name: "Foundation", summary: "Package", discount_percent: 15 } });
  assert.equal(await h.run("POST", `/api/v1/admin/catalogue/${serviceId}/packages`), true);
  assert.equal(h.status, 422);
  assert.equal(h.body.error.code, "DISCOUNT_REASON_REQUIRED");
  assert.equal(h.calls.length, 0);
});

test("catalogue package creation sends the authenticated actor and discount reason to the audited RPC", async () => {
  const h = harness({ input: {
    name: "Foundation", summary: "Package", discount_percent: 15,
    discount_reason: "Approved introductory commercial adjustment",
  } });
  await h.run("POST", `/api/v1/admin/catalogue/${serviceId}/packages`);
  assert.equal(h.status, 201);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].name, "reevizit_admin_create_catalogue_package_with_discount_reason");
  assert.equal(h.calls[0].args.p_actor_user_id, actorId);
  assert.equal(h.calls[0].args.p_discount_reason, "Approved introductory commercial adjustment");
});

test("catalogue package discount changes reject a missing reason", async () => {
  const h = harness({
    input: { discount_percent: 20 },
    currentPackage: { id: packageId, discount_percent: 15, indicative_price_min: 1000, indicative_price_max: 1000, indicative_price_currency: "NGN" },
  });
  await h.run("PATCH", `/api/v1/admin/catalogue/packages/${packageId}`);
  assert.equal(h.status, 422);
  assert.equal(h.body.error.code, "DISCOUNT_REASON_REQUIRED");
  assert.equal(h.calls.length, 0);
});

test("catalogue package discount changes persist actor, reason and before/after context", async () => {
  const h = harness({
    input: { discount_percent: 20, discount_reason: "Approved revised commercial terms" },
    currentPackage: { id: packageId, discount_percent: 15, indicative_price_min: 1000, indicative_price_max: 1200, indicative_price_currency: "NGN" },
  });
  await h.run("PATCH", `/api/v1/admin/catalogue/packages/${packageId}`);
  assert.equal(h.status, 200);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].name, "reevizit_admin_update_catalogue_package_with_discount_reason");
  assert.equal(h.calls[0].args.p_actor_user_id, actorId);
  assert.equal(h.calls[0].args.p_discount_reason, "Approved revised commercial terms");
  assert.equal(h.calls[0].args.p_metadata.before.discount_percent, 15);
  assert.equal(h.calls[0].args.p_metadata.after.discount_percent, 20);
});
