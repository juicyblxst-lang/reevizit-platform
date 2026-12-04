import test from "node:test";
import assert from "node:assert/strict";
import {
  DIVISIONS,
  INQUIRY_INITIAL_STATUS,
  validateInquirySubmission,
  listPublicServices,
  findPublicServiceBySlug,
} from "../../../packages/shared/src/index.js";

test("catalogue divisions and initial inquiry status are fixed domain values", () => {
  assert.deepEqual(DIVISIONS, ["design", "technology"]);
  assert.equal(INQUIRY_INITIAL_STATUS, "pending_review");
});

test("valid inquiry input is normalized and phone remains optional", () => {
  const result = validateInquirySubmission({
    name: "  Ada Lovelace ",
    email: " ADA@EXAMPLE.COM ",
    brief: "We need a new website for our growing business.",
    serviceIds: ["service-a", "service-b"],
    ignoredBrowserField: "not trusted",
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.value, {
    name: "Ada Lovelace",
    email: "ada@example.com",
    phone: null,
    brief: "We need a new website for our growing business.",
    serviceIds: ["service-a", "service-b"],
  });
});

test("invalid inquiry input returns field errors and no normalized payload", () => {
  const result = validateInquirySubmission({
    name: "A",
    email: "not-an-email",
    phone: "x".repeat(33),
    brief: "too short",
    serviceIds: ["same", "same"],
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.name);
  assert.ok(result.errors.email);
  assert.ok(result.errors.phone);
  assert.ok(result.errors.brief);
  assert.ok(result.errors.serviceIds);
  assert.equal("value" in result, false);
});

test("non-object inquiry input is rejected", () => {
  assert.equal(validateInquirySubmission(null).valid, false);
  assert.equal(validateInquirySubmission([]).valid, false);
});

test("public catalogue excludes draft, archived and unpublished records", () => {
  const services = [
    { id: "1", slug: "published", status: "published", publishedAt: "2026-01-01T00:00:00.000Z" },
    { id: "2", slug: "draft", status: "draft", publishedAt: null },
    { id: "3", slug: "archived", status: "archived", publishedAt: "2026-01-01T00:00:00.000Z" },
    { id: "4", slug: "missing-date", status: "published", publishedAt: null },
    { id: "5", slug: "bad-date", status: "published", publishedAt: "not-a-date" },
  ];
  assert.deepEqual(listPublicServices(services).map((service) => service.slug), ["published"]);
  assert.equal(findPublicServiceBySlug(services, "published").id, "1");
  assert.equal(findPublicServiceBySlug(services, "draft"), null);
  assert.equal(findPublicServiceBySlug(services, "unknown"), null);
});

test("malformed catalogue input produces an empty public list", () => {
  assert.deepEqual(listPublicServices(null), []);
});
