export const DIVISIONS = Object.freeze(["design", "technology"]);
export const CATALOGUE_STATUSES = Object.freeze(["draft", "published", "archived", "disabled"]);
export const INQUIRY_INITIAL_STATUS = "pending_review";
export const CONSULTATION_COMMITMENT_TERMS_VERSION = "consultation-commitment-v1";

export function hasAcceptedConsultationCommitmentTerms(input) {
  return isRecord(input) && input.commitmentTermsAccepted === true &&
    input.commitmentTermsVersion === CONSULTATION_COMMITMENT_TERMS_VERSION;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isPublishedAtOrBeforeNow(value) {
  if (typeof value !== "string") return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp <= Date.now();
}

function publicPriceRange(value) {
  if (!isRecord(value)) return undefined;
  const { min, max, currency, note } = value;
  if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min) return undefined;
  if (currency !== "NGN" && currency !== "USD") return undefined;
  const result = { min, max, currency };
  if (typeof note === "string") result.note = note;
  return result;
}

function publicPackage(value) {
  if (!isRecord(value) || value.status !== "published" || !isPublishedAtOrBeforeNow(value.publishedAt)) return null;
  if (typeof value.name !== "string" || !value.name.trim()) return null;
  if (typeof value.summary !== "string" || !value.summary.trim()) return null;
  const result = { name: value.name, summary: value.summary };
  if (typeof value.id === "string") result.id = value.id;
  if (Array.isArray(value.scope)) result.scope = value.scope.filter((item) => typeof item === "string");
  if (Array.isArray(value.deliverables)) result.deliverables = value.deliverables.filter((item) => typeof item === "string");
  const price = publicPriceRange(value.indicativePrice);
  if (price) result.indicativePrice = price;
  if (Number.isFinite(value.displayOrder)) result.displayOrder = value.displayOrder;
  return result;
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
  const rawPackageIds = input.packageIds === undefined ? [] : input.packageIds;
  let serviceIds = [];
  let packageIds = [];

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

  if (!Array.isArray(rawPackageIds) || rawPackageIds.length > 10) {
    errors.packageIds = "Choose up to 10 packages.";
  } else {
    packageIds = rawPackageIds.map((id) => typeof id === "string" ? id.trim() : id);
    const validIds = packageIds.every((id) => typeof id === "string" && id.length > 0 && id.length <= 64);
    if (!validIds || new Set(packageIds).size !== packageIds.length) {
      errors.packageIds = "Selected packages must be valid, unique identifiers.";
    }
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    value: { name, email, phone: phone || null, brief, serviceIds, packageIds },
  };
}

export function isPubliclyPublishedService(service) {
  if (!isRecord(service) || service.status !== "published") return false;
  if (typeof service.slug !== "string" || !service.slug.trim()) return false;
  if (typeof service.id !== "string" || !service.id) return false;
  if (service.division !== "design" && service.division !== "technology") return false;
  if (typeof service.name !== "string" || !service.name.trim()) return false;
  if (typeof service.summary !== "string" || !service.summary.trim()) return false;
  return isPublishedAtOrBeforeNow(service.publishedAt);
}

/** Return only fields intentionally approved for public exposure. */
export function toPublicServiceRecord(service) {
  if (!isPubliclyPublishedService(service)) return null;
  const result = {
    id: service.id,
    division: service.division,
    name: service.name,
    slug: service.slug,
    summary: service.summary,
    publishedAt: service.publishedAt,
  };
  if (typeof service.category === "string") result.category = service.category;
  if (Number.isFinite(service.displayOrder)) result.displayOrder = service.displayOrder;
  if (Array.isArray(service.exclusions)) result.exclusions = service.exclusions.filter((item) => typeof item === "string");
  if (typeof service.description === "string") result.description = service.description;
  if (Array.isArray(service.deliverables)) result.deliverables = service.deliverables.filter((item) => typeof item === "string");
  if (Array.isArray(service.process)) result.process = service.process.filter((item) => typeof item === "string");
  if (Array.isArray(service.packages)) result.packages = service.packages.map(publicPackage).filter(Boolean);
  const price = publicPriceRange(service.indicativePrice);
  if (price) result.indicativePrice = price;
  return result;
}

export function listPublicServices(services) {
  if (!Array.isArray(services)) return [];
  return services.map(toPublicServiceRecord).filter(Boolean);
}

export function findPublicServiceBySlug(services, slug) {
  if (typeof slug !== "string" || !slug.trim()) return null;
  return listPublicServices(services).find((service) => service.slug === slug) ?? null;
}
