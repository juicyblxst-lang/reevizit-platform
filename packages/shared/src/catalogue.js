export const DIVISIONS = Object.freeze(["design", "technology"]);
export const CATALOGUE_STATUSES = Object.freeze(["draft", "published", "archived"]);
export const INQUIRY_INITIAL_STATUS = "pending_review";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PUBLIC_SERVICE_FIELDS = [
  "id", "division", "name", "slug", "summary", "description",
  "deliverables", "process", "packages", "indicativePrice", "publishedAt",
];

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Normalize and validate untrusted public inquiry input.
 * Persistence, rate limiting and published-service lookup belong to the API layer.
 */
export function validateInquirySubmission(input) {
  const errors = {};
  if (!isRecord(input)) {
    return { valid: false, errors: { form: "Submit a valid inquiry object." } };
  }

  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  const brief = typeof input.brief === "string" ? input.brief.trim() : "";
  const rawServiceIds = input.serviceIds === undefined ? [] : input.serviceIds;
  let serviceIds = [];

  if (name.length < 2 || name.length > 120) {
    errors.name = "Enter a name between 2 and 120 characters.";
  }
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  if (phone.length > 32) {
    errors.phone = "Phone number must be 32 characters or fewer.";
  }
  if (brief.length < 20 || brief.length > 5000) {
    errors.brief = "Describe the project in 20 to 5,000 characters.";
  }
  if (!Array.isArray(rawServiceIds) || rawServiceIds.length > 20) {
    errors.serviceIds = "Choose up to 20 services.";
  } else {
    serviceIds = rawServiceIds.map((id) => typeof id === "string" ? id.trim() : id);
    const validIds = serviceIds.every((id) => typeof id === "string" && id.length > 0 && id.length <= 64);
    if (!validIds || new Set(serviceIds).size !== serviceIds.length) {
      errors.serviceIds = "Selected services must be valid, unique identifiers.";
    }
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    value: { name, email, phone: phone || null, brief, serviceIds },
  };
}

/** Public reads must use this same publication predicate. */
export function isPubliclyPublishedService(service) {
  if (!isRecord(service) || service.status !== "published") return false;
  if (typeof service.slug !== "string" || !service.slug.trim()) return false;
  if (typeof service.publishedAt !== "string") return false;
  const publishedTime = Date.parse(service.publishedAt);
  return Number.isFinite(publishedTime) && publishedTime <= Date.now();
}

/** Return only fields intentionally approved for public exposure. */
export function toPublicServiceRecord(service) {
  if (!isPubliclyPublishedService(service)) return null;
  const publicRecord = {};
  for (const field of PUBLIC_SERVICE_FIELDS) {
    if (service[field] !== undefined) publicRecord[field] = service[field];
  }
  return publicRecord;
}

export function listPublicServices(services) {
  if (!Array.isArray(services)) return [];
  return services.map(toPublicServiceRecord).filter(Boolean);
}

export function findPublicServiceBySlug(services, slug) {
  if (typeof slug !== "string" || !slug.trim()) return null;
  return listPublicServices(services).find((service) => service.slug === slug) ?? null;
}
