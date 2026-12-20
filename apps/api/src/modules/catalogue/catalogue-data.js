// Catalogue domain mapping and input validation.
function mapCatalogueService(row, packages = [], packageServices = []) {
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
    indicativePrice: row.indicative_price_min == null || row.indicative_price_max == null ? undefined : {
      min: Number(row.indicative_price_min),
      max: Number(row.indicative_price_max),
      currency: row.indicative_price_currency,
      note: row.indicative_price_note ?? undefined,
    },
    packages: packages.filter((item) => (item.service_id === row.id || packageServices.some((link) => link.package_id === item.id && link.service_id === row.id)) && (item.division == null || item.division === row.division)).map((item) => ({
      id: item.id,
      serviceId: item.service_id ?? null,
      division: item.division ?? row.division,
      name: item.name,
      summary: item.summary,
      componentServiceIds: Array.from(new Set([
        ...(item.service_id ? [item.service_id] : []),
        ...packageServices.filter((link) => link.package_id === item.id).map((link) => link.service_id),
      ])),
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
      indicativePrice: item.indicative_price_min == null || item.indicative_price_max == null ? undefined : {
        min: Number(item.indicative_price_min),
        max: Number(item.indicative_price_max),
        currency: item.indicative_price_currency,
      },
    })),
  };
}

function mapDivisionPackage(row, packageServices, services) {
  const componentServiceIds = Array.from(new Set([
    ...(row.service_id ? [row.service_id] : []),
    ...packageServices.filter((item) => item.package_id === row.id).map((item) => item.service_id),
  ]));
  const includedRows = componentServiceIds
    .map((serviceId) => ({ package_id: row.id, service_id: serviceId }))
    .map((item) => {
      const service = services.find((candidate) => candidate.id === item.service_id);
      return service ? { id: service.id, name: service.name, slug: service.slug, service, indicativePrice: service.indicative_price_min == null || service.indicative_price_max == null ? undefined : { min: Number(service.indicative_price_min), max: Number(service.indicative_price_max), currency: service.indicative_price_currency } } : null;
    })
    .filter(Boolean);
  const includedServices = includedRows.map(({ id, name, slug, indicativePrice }) => ({ id, name, slug, indicativePrice }));
  const discountPercent = Number(row.discount_percent ?? 0);
  const oneCurrency = new Set(includedRows.map((item) => item.service.indicative_price_currency)).size === 1;
  const canCalculate = includedRows.length > 0 && includedRows.length === componentServiceIds.length && oneCurrency && includedRows.every((item) =>
    item.service.indicative_price_min != null && item.service.indicative_price_max != null
  );
  const multiplier = 1 - discountPercent / 100;
  const calculatedPrice = canCalculate ? {
    min: Math.round(includedRows.reduce((sum, item) => sum + Number(item.service.indicative_price_min), 0) * multiplier * 100) / 100,
    max: Math.round(includedRows.reduce((sum, item) => sum + Number(item.service.indicative_price_max), 0) * multiplier * 100) / 100,
    currency: includedRows[0].service.indicative_price_currency,
  } : null;
  const storedPrice = row.indicative_price_min == null || row.indicative_price_max == null ? undefined : {
    min: Number(row.indicative_price_min),
    max: Number(row.indicative_price_max),
    currency: row.indicative_price_currency,
  };
  return {
    id: row.id,
    serviceId: row.service_id ?? null,
    division: row.division ?? services.find((item) => item.id === row.service_id)?.division ?? includedRows[0]?.service.division ?? null,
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
    discountPercent,
    publishedAt: row.published_at,
    displayOrder: row.display_order,
    indicativePrice: storedPrice ?? calculatedPrice,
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
  if (min == null || max == null || !["NGN", "USD", "USDT"].includes(currency)) return false;
  return Number.isFinite(Number(min)) && Number(min) >= 0 &&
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
