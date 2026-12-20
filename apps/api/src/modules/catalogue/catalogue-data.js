// Catalogue domain mapping and input validation.
function publicPrice(row) {
  if (!validPrice(row) || row.indicative_price_min == null) return undefined;
  return {
    min: Number(row.indicative_price_min),
    max: Number(row.indicative_price_max),
    currency: row.indicative_price_currency,
  };
}

function packagePrice(row, componentServiceIds, services) {
  const hasExplicitPrice = row.indicative_price_min != null ||
    row.indicative_price_max != null || row.indicative_price_currency != null;
  if (hasExplicitPrice) {
    // A fixed package price is valid only when the package still resolves to
    // at least one included service; the paid inquiry requires that same link.
    return componentServiceIds.length > 0 ? publicPrice(row) : undefined;
  }
  if (!componentServiceIds.length) return undefined;
  const includedRows = componentServiceIds.map((id) => services.find((service) => service.id === id));
  if (includedRows.some((service) => !service)) return undefined;
  const currency = includedRows[0].indicative_price_currency;
  if (new Set(includedRows.map((service) => service.indicative_price_currency)).size !== 1) return undefined;
  const now = Date.now();
  if (!includedRows.every((service) =>
    service.status === "published" && service.published_at &&
    Date.parse(service.published_at) <= now && validPrice(service)
  )) return undefined;
  const multiplier = 1 - Number(row.discount_percent ?? 0) / 100;
  return {
    min: Math.round(includedRows.reduce((sum, service) => sum + Number(service.indicative_price_min), 0) * multiplier * 100) / 100,
    max: Math.round(includedRows.reduce((sum, service) => sum + Number(service.indicative_price_max), 0) * multiplier * 100) / 100,
    currency,
  };
}

function mapCatalogueService(row, packages = [], packageServices = [], allServices = []) {
  const serviceRows = [...allServices.filter((item) => item.id !== row.id), row];
  return {
    id: row.id,
    division: row.division,
    category: row.service_category ?? "Other",
    displayOrder: Number(row.display_order ?? 100),
    exclusions: Array.isArray(row.exclusions) ? row.exclusions : [],
    name: row.name,
    slug: row.slug,
    summary: row.summary,
    description: row.description,
    deliverables: row.deliverables,
    process: row.process,
    status: row.status,
    publishedAt: row.published_at,
    indicativePrice: publicPrice(row),
    packages: packages.filter((item) =>
      (item.service_id === row.id || packageServices.some((link) => link.package_id === item.id && link.service_id === row.id)) &&
      (item.division == null || item.division === row.division)
    ).map((item) => {
      const componentServiceIds = Array.from(new Set([
        ...(item.service_id ? [item.service_id] : []),
        ...packageServices.filter((link) => link.package_id === item.id).map((link) => link.service_id),
      ]));
      return {
        id: item.id,
        serviceId: item.service_id ?? null,
        division: item.division ?? row.division,
        name: item.name,
        summary: item.summary,
        componentServiceIds,
        outcome: ({
          "Foundation": "A complete brand identity system, ready to be applied consistently across your business.",
          "Launch": "A professional website and coordinated launch materials that help your business present itself confidently to the market.",
          "Both": "A complete brand identity and professional market presence, developed as one connected engagement.",
        })[item.name] ?? null,
        scope: item.scope,
        deliverables: item.deliverables,
        status: item.status,
        publishedAt: item.published_at,
        displayOrder: item.display_order,
        indicativePrice: packagePrice(item, componentServiceIds, serviceRows),
      };
    }),
  };
}

function mapDivisionPackage(row, packageServices, services) {
  const componentServiceIds = Array.from(new Set([
    ...(row.service_id ? [row.service_id] : []),
    ...packageServices.filter((item) => item.package_id === row.id).map((item) => item.service_id),
  ]));
  const includedRows = componentServiceIds
    .map((serviceId) => services.find((candidate) => candidate.id === serviceId))
    .filter(Boolean);
  const includedServices = includedRows.map((service) => ({
    id: service.id,
    name: service.name,
    slug: service.slug,
    indicativePrice: publicPrice(service),
  }));
  return {
    id: row.id,
    serviceId: row.service_id ?? null,
    division: row.division ?? services.find((item) => item.id === row.service_id)?.division ?? includedRows[0]?.division ?? null,
    name: row.name,
    summary: row.summary,
    outcome: ({
      "Foundation": "A complete brand identity system, ready to be applied consistently across your business.",
      "Launch": "A professional website and coordinated launch materials that help your business present itself confidently to the market.",
      "Both": "A complete brand identity and professional market presence, developed as one connected engagement.",
    })[row.name] ?? null,
    scope: Array.isArray(row.scope) ? row.scope : [],
    deliverables: Array.isArray(row.deliverables) ? row.deliverables : [],
    includedServices,
    componentServiceIds,
    discountPercent: Number(row.discount_percent ?? 0),
    publishedAt: row.published_at,
    displayOrder: row.display_order,
    indicativePrice: packagePrice(row, componentServiceIds, services),
  };
}

function validText(value, min, max) {
  return typeof value === "string" && value.trim().length >= min && value.trim().length <= max;
}

function validStringArray(value, maxItems = 30) {
  return Array.isArray(value) && value.length <= maxItems && value.every((item) => validText(item, 1, 300));
}

function validPrice(input) {
  const min = input.indicative_price_min;
  const max = input.indicative_price_max;
  const currency = input.indicative_price_currency;
  if (min == null && max == null && currency == null) return true;
  if (min == null || max == null || !["NGN", "USD"].includes(currency)) return false;
  return Number.isFinite(Number(min)) && Number(min) > 0 &&
    Number.isFinite(Number(max)) && Number(max) >= Number(min);
}

function packagePayload(input, creating = false) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const allowedStatuses = ["draft", "published", "archived", "disabled"];
  if (creating && (!validText(input.name, 1, 160) || !validText(input.summary, 1, 500))) return null;
  if (input.name !== undefined && !validText(input.name, 1, 160)) return null;
  if (input.summary !== undefined && !validText(input.summary, 1, 500)) return null;
  if (input.scope !== undefined && !validStringArray(input.scope)) return null;
  if (input.deliverables !== undefined && !validStringArray(input.deliverables)) return null;
  if (input.status !== undefined && !allowedStatuses.includes(input.status)) return null;
  if (input.display_order !== undefined && (!Number.isInteger(input.display_order) || input.display_order < 0 || input.display_order > 10000)) return null;
  if (input.discount_percent !== undefined && input.discount_percent !== null &&
      (!Number.isFinite(Number(input.discount_percent)) || Number(input.discount_percent) < 0 || Number(input.discount_percent) > 100)) return null;
  if (!validPrice(input)) return null;
  const fields = ["name", "summary", "scope", "deliverables", "status", "indicative_price_min", "indicative_price_max", "indicative_price_currency", "display_order", "discount_percent"];
  const result = Object.fromEntries(fields.filter((key) => Object.hasOwn(input, key)).map((key) => [key, input[key]]));
  if (Object.hasOwn(result, "discount_percent") && result.discount_percent == null) result.discount_percent = 0;
  if (result.status === "published") result.published_at = new Date().toISOString();
  return result;
}

function servicePayload(input, creating = false) {
  const allowedDivisions = ["design", "technology"];
  const allowedStatuses = ["draft", "published", "archived", "disabled"];
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const fields = ["division", "service_category", "display_order", "exclusions", "name", "slug", "summary", "description", "deliverables", "process", "status", "indicative_price_min", "indicative_price_max", "indicative_price_currency", "indicative_price_note"];
  if (creating && (!allowedDivisions.includes(input.division) || !validText(input.name, 1, 160) ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug ?? "") || !validText(input.summary, 1, 500))) return null;
  if (input.division !== undefined && !allowedDivisions.includes(input.division)) return null;
  if (input.service_category !== undefined && !validText(input.service_category, 1, 80)) return null;
  if (input.display_order !== undefined && (!Number.isInteger(input.display_order) || input.display_order < 0 || input.display_order > 10000)) return null;
  if (input.exclusions !== undefined && !validStringArray(input.exclusions)) return null;
  if (input.name !== undefined && !validText(input.name, 1, 160)) return null;
  if (input.slug !== undefined && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug)) return null;
  if (input.summary !== undefined && !validText(input.summary, 1, 500)) return null;
  if (input.description !== undefined && input.description !== null && (typeof input.description !== "string" || input.description.length > 10000)) return null;
  if (input.deliverables !== undefined && !validStringArray(input.deliverables)) return null;
  if (input.process !== undefined && !validStringArray(input.process)) return null;
  if (input.status !== undefined && !allowedStatuses.includes(input.status)) return null;
  if (!validPrice(input)) return null;
  const result = Object.fromEntries(fields.filter((key) => Object.hasOwn(input, key)).map((key) => [key, input[key]]));
  if (result.status === "published") result.published_at = new Date().toISOString();
  return result;
}

export {
  mapCatalogueService,
  mapDivisionPackage,
  validText,
  validStringArray,
  validPrice,
  packagePayload,
  servicePayload,
};
