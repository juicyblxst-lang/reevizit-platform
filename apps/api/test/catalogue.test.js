import test from "node:test";
import assert from "node:assert/strict";
import {
  DIVISIONS,
  INQUIRY_INITIAL_STATUS,
  CONSULTATION_COMMITMENT_TERMS_VERSION,
  hasAcceptedConsultationCommitmentTerms,
  validateInquirySubmission,
  listPublicServices,
  findPublicServiceBySlug,
  toPublicServiceRecord,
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
    packageIds: ["package-a"],
    ignoredBrowserField: "not trusted",
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.value, {
    name: "Ada Lovelace",
    email: "ada@example.com",
    phone: null,
    brief: "We need a new website for our growing business.",
    serviceIds: ["service-a", "service-b"],
    packageIds: ["package-a"],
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
  for (const field of ["name", "email", "phone", "brief", "serviceIds"]) assert.ok(result.errors[field]);
  assert.equal("value" in result, false);
});

test("non-object inquiry input is rejected", () => {
  assert.equal(validateInquirySubmission(null).valid, false);
  assert.equal(validateInquirySubmission([]).valid, false);
});

test("public catalogue excludes draft, archived, malformed and future records", () => {
  const services = [
    { id: "1", division: "design", name: "Design", summary: "Public service", slug: "published", status: "published", publishedAt: "2026-01-01T00:00:00.000Z" },
    { id: "2", division: "design", name: "Draft", summary: "Draft", slug: "draft", status: "draft", publishedAt: null },
    { id: "3", division: "technology", name: "Archived", summary: "Archived", slug: "archived", status: "archived", publishedAt: "2026-01-01T00:00:00.000Z" },
    { id: "4", division: "technology", name: "Missing date", summary: "No date", slug: "missing-date", status: "published", publishedAt: null },
    { id: "5", division: "technology", name: "Future", summary: "Future", slug: "future", status: "published", publishedAt: "2999-01-01T00:00:00.000Z" },
  ];
  assert.deepEqual(listPublicServices(services).map((service) => service.slug), ["published"]);
  assert.equal(findPublicServiceBySlug(services, "published").id, "1");
  assert.equal(findPublicServiceBySlug(services, "draft"), null);
  assert.equal(findPublicServiceBySlug(services, "unknown"), null);
});

test("malformed catalogue input produces an empty public list", () => {
  assert.deepEqual(listPublicServices(null), []);
});

test("service selection IDs are compared after trimming", () => {
  const result = validateInquirySubmission({
    name: "Ada Lovelace",
    email: "ada@example.com",
    brief: "We need a new website for our growing business.",
    serviceIds: ["service-a", " service-a "],
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.serviceIds);
});

test("public service projection excludes private fields and unpublished packages", () => {
  const service = {
    id: "service-1",
    division: "design",
    name: "Brand identity",
    slug: "brand-identity",
    summary: "A visual identity project.",
    status: "published",
    publishedAt: "2026-01-01T00:00:00.000Z",
    adminNotes: "Private internal note",
    internalCost: 900,
    packages: [
      { id: "pkg-public", name: "Core", summary: "Core scope", status: "published", publishedAt: "2026-01-01T00:00:00.000Z", adminMargin: 80 },
      { id: "pkg-draft", name: "Draft", summary: "Not public", status: "draft", publishedAt: null },
    ],
  };
  const result = toPublicServiceRecord(service);
  assert.equal(result.adminNotes, undefined);
  assert.equal(result.internalCost, undefined);
  assert.deepEqual(result.packages.map((item) => item.id), ["pkg-public"]);
  assert.equal(result.packages[0].adminMargin, undefined);
});


test("consultation commitment acceptance requires the exact current terms version",()=>{
 assert.equal(CONSULTATION_COMMITMENT_TERMS_VERSION,"consultation-commitment-v1");
 assert.equal(hasAcceptedConsultationCommitmentTerms({commitmentTermsAccepted:true,commitmentTermsVersion:CONSULTATION_COMMITMENT_TERMS_VERSION}),true);
 assert.equal(hasAcceptedConsultationCommitmentTerms({commitmentTermsAccepted:false,commitmentTermsVersion:CONSULTATION_COMMITMENT_TERMS_VERSION}),false);
 assert.equal(hasAcceptedConsultationCommitmentTerms({commitmentTermsAccepted:true,commitmentTermsVersion:"old-version"}),false);
 assert.equal(hasAcceptedConsultationCommitmentTerms(null),false);
});
