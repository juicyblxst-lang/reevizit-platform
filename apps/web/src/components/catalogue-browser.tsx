"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type PublicPrice = { min: number; max: number; currency: "NGN" | "USD"; note?: string };
type ServicePackage = {
  id: string;
  name: string;
  summary: string;
  outcome?: string | null;
  scope: string[];
  indicativePrice?: PublicPrice;
};
type PublicService = {
  id: string;
  division: "design" | "technology";
  category: string;
  displayOrder: number;
  name: string;
  slug: string;
  summary: string;
  description?: string;
  deliverables?: string[];
  exclusions?: string[];
  packages?: ServicePackage[];
  indicativePrice?: PublicPrice;
};
type IncludedService = { id: string; name: string; slug: string; indicativePrice?: PublicPrice };
type PublicPackage = {
  id: string;
  division: "design" | "technology";
  name: string;
  summary: string;
  outcome?: string | null;
  scope: string[];
  discountPercent?: number;
  includedServices: IncludedService[];
  indicativePrice?: PublicPrice;
};
type ExchangeRate = {
  baseCurrency: "USD";
  quoteCurrency: "NGN";
  rate: number;
  source: string;
  observedAt: string;
} | null;

type DisplayCurrency = "USD" | "NGN";

const currency = (value: number, code: DisplayCurrency) => new Intl.NumberFormat(code === "USD" ? "en-US" : "en-NG", {
  style: "currency", currency: code, maximumFractionDigits: code === "USD" ? 2 : 0,
}).format(value);

function convertAmount(value: number, from: DisplayCurrency, to: DisplayCurrency, exchangeRate: ExchangeRate) {
  if (from === to) return value;
  if (!exchangeRate?.rate) return null;
  const converted = from === "USD" ? value * exchangeRate.rate : value / exchangeRate.rate;
  return to === "NGN" ? Math.round(converted / 100) * 100 : Math.round(converted * 100) / 100;
}

function isStartingFrom(price: PublicPrice | undefined) {
  return Boolean(price?.note?.startsWith("Starting from"));
}

function formatPrice(price: PublicPrice | undefined, exchangeRate: ExchangeRate, displayCurrency: DisplayCurrency) {
  if (!price) return null;
  const min = convertAmount(price.min, price.currency, displayCurrency, exchangeRate);
  const max = convertAmount(price.max, price.currency, displayCurrency, exchangeRate);
  if (min === null || max === null) return currency(price.min, price.currency) + " (rate unavailable)";
  if (isStartingFrom(price)) return currency(min, displayCurrency);
  return min === max ? currency(min, displayCurrency) : currency(min, displayCurrency) + " – " + currency(max, displayCurrency);
}

function formatCommitment(price: PublicPrice | undefined, exchangeRate: ExchangeRate, displayCurrency: DisplayCurrency) {
  if (!price) return null;
  const amount = convertAmount(price.min * 0.1, price.currency, displayCurrency, exchangeRate);
  return amount === null ? "Consultation commitment · rate unavailable" : "Consultation commitment · " + currency(amount, displayCurrency);
}

function separatePriceLabel(item: PublicPackage, exchangeRate: ExchangeRate, displayCurrency: DisplayCurrency) {
  const prices = item.includedServices.map((service) => service.indicativePrice);
  if (!prices.length || prices.some((price) => !price)) return null;
  const min = prices.reduce((sum, price) => sum + (price?.min ?? 0), 0);
  const max = prices.reduce((sum, price) => sum + (price?.max ?? 0), 0);
  const sourceCurrency = prices[0]!.currency;
  const convertedMin = convertAmount(min, sourceCurrency, displayCurrency, exchangeRate);
  const convertedMax = convertAmount(max, sourceCurrency, displayCurrency, exchangeRate);
  if (convertedMin === null || convertedMax === null) return null;
  return convertedMin === convertedMax ? currency(convertedMin, displayCurrency) : currency(convertedMin, displayCurrency) + " – " + currency(convertedMax, displayCurrency);
}

function savingsLabel(item: PublicPackage, exchangeRate: ExchangeRate, displayCurrency: DisplayCurrency) {
  if (!item.indicativePrice || !item.includedServices.length) return null;
  const prices = item.includedServices.map((service) => service.indicativePrice);
  if (prices.some((price) => !price)) return null;
  const sourceCurrency = prices[0]!.currency;
  const min = prices.reduce((sum, price) => sum + (price?.min ?? 0), 0);
  const max = prices.reduce((sum, price) => sum + (price?.max ?? 0), 0);
  const savedMin = Math.max(0, min - item.indicativePrice.min);
  const savedMax = Math.max(0, max - item.indicativePrice.max);
  const convertedMin = convertAmount(savedMin, sourceCurrency, displayCurrency, exchangeRate);
  const convertedMax = convertAmount(savedMax, sourceCurrency, displayCurrency, exchangeRate);
  if (convertedMin === null || convertedMax === null || convertedMin <= 0) return null;
  return convertedMin === convertedMax ? "Save " + currency(convertedMin, displayCurrency) : "Save " + currency(convertedMin, displayCurrency) + " – " + currency(convertedMax, displayCurrency);
}

export function CatalogueBrowser({
  services,
  packages,
  exchangeRate,
  selectedDivision,
  initialCurrency,
  selectedCategory,
}: {
  services: PublicService[];
  packages: PublicPackage[];
  exchangeRate: ExchangeRate;
  selectedDivision: "all" | "design" | "technology";
  initialCurrency: DisplayCurrency;
  selectedCategory?: string;
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedPackageIds, setSelectedPackageIds] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [activeDesignPackageByService, setActiveDesignPackageByService] = useState<Record<string, string>>({});
  const [displayCurrency, setDisplayCurrency] = useState<DisplayCurrency>(initialCurrency === "NGN" && !exchangeRate?.rate ? "USD" : initialCurrency);
  const designCategory = { name: "Creative & Digital Experiences", slug: "creative-digital-experiences" };
  const technologyCategorySlugs = new Set(["digital-platforms-experiences", "business-systems-operations", "ai-intelligent-automation", "fintech-payment-infrastructure"]);
  const technologyCategories = [
    { name: "Digital Platforms & Experiences", slug: "digital-platforms-experiences" },
    { name: "Business Systems & Operations", slug: "business-systems-operations" },
    { name: "AI & Intelligent Automation", slug: "ai-intelligent-automation" },
    { name: "Fintech & Payment Infrastructure", slug: "fintech-payment-infrastructure" },
  ];
  const serviceCategorySlug = (value: string) => value.toLowerCase().trim().replace(/&/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const isStandaloneTechnologyService = (service: PublicService) => service.division === "technology" && service.slug === "production-payment-verification";
  const visibleServices = services.filter((service) => {
    if (selectedDivision !== "all" && service.division !== selectedDivision) return false;
    if (service.division === "design" && selectedDivision === "design" && selectedCategory && selectedCategory !== designCategory.slug) return false;
    if (service.division === "technology" && selectedDivision === "technology" && selectedCategory) {
      if (selectedCategory === "standalone") return isStandaloneTechnologyService(service);
      return !isStandaloneTechnologyService(service) && serviceCategorySlug(service.category) === selectedCategory && technologyCategorySlugs.has(selectedCategory);
    }
    return true;
  });
  const visiblePackages = packages.filter((item) => selectedDivision === "all" || item.division === selectedDivision);
  const grouped = useMemo(() => {
    const map = new Map<string, PublicService[]>();
    for (const service of visibleServices) {
      if (isStandaloneTechnologyService(service)) continue;
      const key = service.category || (service.division === "design" ? "Other Design Services" : "Other Technology Services");
      map.set(key, [...(map.get(key) ?? []), service]);
    }
    return Array.from(map.entries());
  }, [visibleServices]);
  const standaloneServices = visibleServices.filter(isStandaloneTechnologyService);
  const params = new URLSearchParams();
  if (selectedIds.length) params.set("services", selectedIds.join(","));
  if (selectedPackageIds.length) params.set("packages", selectedPackageIds.join(","));
  params.set("currency", displayCurrency);
  if (selectedDivision !== "all") params.set("division", selectedDivision);
  const checkoutHref = params.size ? "/checkout?" + params.toString() : "/checkout";
  const selectionCount = selectedIds.length + selectedPackageIds.length;
  const selectedPackages = packages.filter((item) => selectedPackageIds.includes(item.id));
  const includedBySelectedPackages = new Set(selectedPackages.flatMap((item) => item.includedServices.map((service) => service.id)));
  const selectedItems = [
    ...services.filter((service) => selectedIds.includes(service.id) && !includedBySelectedPackages.has(service.id)),
    ...selectedPackages,
  ];
  const selectionStartingUsd = selectedItems.reduce((sum, item) => {
    if (!item.indicativePrice) return sum;
    return sum + (convertAmount(item.indicativePrice.min, item.indicativePrice.currency, "USD", exchangeRate) ?? 0);
  }, 0);
  const selectionFeeUsd = Math.round(selectionStartingUsd * 10) / 100;
  const selectionFeeNgn = exchangeRate?.rate ? Math.round((selectionFeeUsd * exchangeRate.rate) / 100) * 100 : null;
  const selectionFeeLabel = displayCurrency === "USD"
    ? currency(selectionFeeUsd, "USD")
    : selectionFeeNgn === null ? "Rate unavailable" : currency(selectionFeeNgn, "NGN");

  function toggleService(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < 20 ? [...current, id] : current);
  }

  function togglePackage(id: string) {
    setSelectedPackageIds((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < 10 ? [...current, id] : current);
  }

  function toggleExpanded(id: string) {
    setExpanded((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  const isWaitlist = (service: PublicService) => !service.indicativePrice;
  const packageIsWaitlist = (item: PublicPackage) => !item.indicativePrice;

  if (selectedDivision === "all") {
    return (
      <div className="catalogue-browser catalogue-professional">
        <div className="catalogue-controls catalogue-toolbar">
          <label className="currency-switcher"><span className="visually-hidden">Display currency</span>
            <select value={displayCurrency} onChange={(event) => setDisplayCurrency(event.target.value as DisplayCurrency)}>
              <option value="USD">USD ($)</option>
              <option value="NGN" disabled={!exchangeRate?.rate}>NGN (₦)</option>
            </select>
          </label>
        </div>
        <nav className="technology-browser-categories" aria-label="Choose a division">
          <Link className="technology-browser-category" href={"/services?division=design&currency=" + displayCurrency}>
            <span className="technology-browser-category-index">01</span>
            <strong>Design</strong>
            <span className="technology-browser-category-arrow" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M7 7h10v10" /></svg>
            </span>
          </Link>
          <Link className="technology-browser-category" href={"/services?division=technology&currency=" + displayCurrency}>
            <span className="technology-browser-category-index">02</span>
            <strong>Technology</strong>
            <span className="technology-browser-category-arrow" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M7 7h10v10" /></svg>
            </span>
          </Link>
        </nav>
      </div>
    );
  }

  if (selectedDivision === "design" && !selectedCategory) {
    return (
      <div className="catalogue-browser catalogue-professional">
        <div className="catalogue-controls catalogue-toolbar">
          <nav className="catalogue-filters" aria-label="Filter services by division">
            <Link aria-current="page" href={"/services?division=design&currency=" + displayCurrency}>Design</Link>
            <Link href={"/services?division=technology&currency=" + displayCurrency}>Technology</Link>
          </nav>
          <label className="currency-switcher"><span className="visually-hidden">Display currency</span>
            <select value={displayCurrency} onChange={(event) => setDisplayCurrency(event.target.value as DisplayCurrency)}>
              <option value="USD">USD ($)</option>
              <option value="NGN" disabled={!exchangeRate?.rate}>NGN (₦)</option>
            </select>
          </label>
        </div>
        <nav className="technology-browser-categories" aria-label="Design categories">
          <Link className="technology-browser-category" href={"/services?division=design&category=" + designCategory.slug + "&currency=" + displayCurrency}>
            <span className="technology-browser-category-index">01</span>
            <strong>{designCategory.name}</strong>
            <span className="technology-browser-category-arrow" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M7 17 17 7M7 7h10v10" />
              </svg>
            </span>
          </Link>
        </nav>
      </div>
    );
  }

  if (selectedDivision === "design" && selectedCategory === designCategory.slug) {
    const designServices = visibleServices.filter((service) => service.division === "design" && service.category === designCategory.name && service.packages?.length);
    return (
      <div className="catalogue-browser catalogue-professional">
        <div className="technology-browser-back">
          <Link href={"/services?division=design&currency=" + displayCurrency}>← All Design categories</Link>
        </div>
        <div className="catalogue-controls catalogue-toolbar">
          <nav className="catalogue-filters" aria-label="Filter services by division">
            <Link href={"/services?currency=" + displayCurrency}>All</Link>
            <Link aria-current="page" href={"/services?division=design&currency=" + displayCurrency}>Design</Link>
            <Link href={"/services?division=technology&currency=" + displayCurrency}>Technology</Link>
          </nav>
          <label className="currency-switcher"><span className="visually-hidden">Display currency</span>
            <select value={displayCurrency} onChange={(event) => setDisplayCurrency(event.target.value as DisplayCurrency)}>
              <option value="USD">USD ($)</option>
              <option value="NGN" disabled={!exchangeRate?.rate}>NGN (₦)</option>
            </select>
          </label>
        </div>
        <section className="catalogue-section catalogue-category-section">
          <div className="catalogue-section-heading">
            <div><p className="eyebrow">DESIGN / CATEGORY</p><h2>{designCategory.name}</h2>
              <p>Choose a service to explore its available packages. Only one package is displayed at a time.</p>
            </div>
            <span className="catalogue-category-count">{designServices.length} {designServices.length === 1 ? "service" : "services"}</span>
          </div>
          <div className="technology-service-selector">
            {designServices.map((service) => {
              const servicePackages = service.packages ?? [];
              const isOpen = expanded.includes("service:" + service.id);
              const selectedPackage = servicePackages.find((item) => selectedPackageIds.includes(item.id));
              const activePackageId = activeDesignPackageByService[service.id] ?? selectedPackage?.id ?? servicePackages[0]?.id;
              const activePackage = servicePackages.find((item) => item.id === activePackageId);
              return (
                <article className={"catalogue-outcome-group technology-service-panel" + (isOpen ? " is-open" : "")} key={service.id}>
                  <button type="button" className="catalogue-scope-toggle technology-service-heading" aria-expanded={isOpen} onClick={() => toggleExpanded("service:" + service.id)}>
                    <span><strong>{service.name}</strong><small>{servicePackages.length} package options · {service.summary}</small></span>
                    <span aria-hidden="true">{isOpen ? "−" : "+"}</span>
                  </button>
                  {isOpen && activePackage && (
                    <div className="technology-service-detail">
                      <div className="technology-package-tabs" role="group" aria-label={"Choose a package for " + service.name}>
                        {servicePackages.map((item) => (
                          <button type="button" key={item.id} className={"technology-package-tab" + (activePackage.id === item.id ? " is-active" : "")}
                            aria-pressed={activePackage.id === item.id}
                            onClick={() => setActiveDesignPackageByService((current) => ({ ...current, [service.id]: item.id }))}>
                            {item.name}
                          </button>
                        ))}
                      </div>
                      <div className="catalogue-service-card technology-selected-package">
                        <div className="catalogue-service-topline"><span>{designCategory.name}</span><span className="catalogue-status">Available</span></div>
                        <h3>{activePackage.name}</h3>
                        <p className="catalogue-best-for"><span className="catalogue-best-for-label">BEST FOR</span>{activePackage.summary}</p>
                        {activePackage.outcome && <div className="catalogue-package-outcome"><h4>What you receive</h4><p>{activePackage.outcome}</p></div>}
                        <button type="button" className="catalogue-scope-toggle" aria-expanded={expanded.includes(activePackage.id)} onClick={() => toggleExpanded(activePackage.id)}>
                          {expanded.includes(activePackage.id) ? "Hide what’s included" : "What’s included"} <span aria-hidden="true">{expanded.includes(activePackage.id) ? "−" : "+"}</span>
                        </button>
                        {expanded.includes(activePackage.id) && <div className="catalogue-scope-content catalogue-bundle-includes"><ul>{activePackage.scope.map((line) => <li key={line}>{line}</li>)}</ul></div>}
                        <div className="catalogue-service-price">
                          {activePackage.indicativePrice ? <><small className="catalogue-price-kicker">STARTING FROM</small><strong>{formatPrice(activePackage.indicativePrice, exchangeRate, displayCurrency)}</strong><small>{formatCommitment(activePackage.indicativePrice, exchangeRate, displayCurrency)}</small></> : <><strong>In development</strong><small>Pricing announced at launch</small></>}
                        </div>
                        {!activePackage.indicativePrice ? <button type="button" className="catalogue-service-action catalogue-waitlist-action" disabled>Join the waitlist</button> : (
                          <label className={"catalogue-service-action catalogue-brief-action" + (selectedPackageIds.includes(activePackage.id) ? " is-selected" : "")}>
                            <input className="catalogue-brief-checkbox" type="checkbox" checked={selectedPackageIds.includes(activePackage.id)} onChange={() => {
                              setSelectedPackageIds((current) => current.includes(activePackage.id)
                                ? current.filter((id) => id !== activePackage.id)
                                : [...current.filter((id) => !servicePackages.some((candidate) => candidate.id === id)), activePackage.id]);
                            }} />
                            <span>{selectedPackageIds.includes(activePackage.id) ? "Added to brief" : "Add to brief"}</span>
                            <span className="catalogue-brief-indicator" aria-hidden="true">{selectedPackageIds.includes(activePackage.id) ? "✓" : "+"}</span>
                          </label>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
        {selectionCount > 0 && (
          <div className="catalogue-selection-bar catalogue-selection-bar-pro">
            <div><strong>{selectionCount} {selectionCount === 1 ? "selection" : "selections"} in your brief</strong><p>Private consultation · 10% commitment · {selectionFeeLabel}</p></div>
            <Link className="button button-dark" href={checkoutHref}>Continue to define your brief</Link>
          </div>
        )}
      </div>
    );
  }

  if (selectedDivision === "technology" && !selectedCategory) {
    return (
      <div className="catalogue-browser catalogue-professional">
        <div className="catalogue-controls catalogue-toolbar">
          <nav className="catalogue-filters" aria-label="Filter services by division">
            <Link href={"/services?currency=" + displayCurrency}>All</Link>
            <Link href={"/services?division=design&currency=" + displayCurrency}>Design</Link>
            <Link aria-current="page" href={"/services?division=technology&currency=" + displayCurrency}>Technology</Link>
          </nav>
          <label className="currency-switcher">
            <span className="visually-hidden">Display currency</span>
            <select value={displayCurrency} onChange={(event) => setDisplayCurrency(event.target.value as DisplayCurrency)}>
              <option value="USD">USD ($)</option>
              <option value="NGN" disabled={!exchangeRate?.rate}>NGN (₦)</option>
            </select>
          </label>
        </div>
        <nav className="technology-browser-categories" aria-label="Technology categories">
          {technologyCategories.map((category, index) => (
            <Link className="technology-browser-category" key={category.slug} href={"/services?division=technology&category=" + category.slug + "&currency=" + displayCurrency}>
              <span className="technology-browser-category-index">{String(index + 1).padStart(2, "0")}</span>
              <strong>{category.name}</strong>
              <span className="technology-browser-category-arrow" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M7 17 17 7M7 7h10v10" />
                </svg>
              </span>
            </Link>
          ))}
        </nav>
      </div>
    );
  }

  if (selectedDivision === "technology" && selectedCategory && selectedCategory !== "standalone") {
    const technologyServices = visibleServices.filter((service) => service.division === "technology" && service.packages?.length);
    return (
      <div className="catalogue-browser catalogue-professional">
        <div className="technology-browser-back">
          <Link href={"/services?division=technology&currency=" + displayCurrency}>← All Technology categories</Link>
        </div>
        <div className="catalogue-controls catalogue-toolbar">
          <nav className="catalogue-filters" aria-label="Filter services by division">
            <Link href={"/services?currency=" + displayCurrency}>All</Link>
            <Link href={"/services?division=design&currency=" + displayCurrency}>Design</Link>
            <Link aria-current="page" href={"/services?division=technology&currency=" + displayCurrency}>Technology</Link>
          </nav>
          <label className="currency-switcher"><span className="visually-hidden">Display currency</span>
            <select value={displayCurrency} onChange={(event) => setDisplayCurrency(event.target.value as DisplayCurrency)}>
              <option value="USD">USD ($)</option>
              <option value="NGN" disabled={!exchangeRate?.rate}>NGN (₦)</option>
            </select>
          </label>
        </div>
        <section className="catalogue-section catalogue-category-section">
          <div className="catalogue-section-heading">
            <div><p className="eyebrow">TECHNOLOGY / CATEGORY</p><h2>{technologyServices[0]?.category ?? "Technology services"}</h2>
              <p>Choose a service to compare its packages. Only one package is displayed at a time.</p>
            </div>
            <span className="catalogue-category-count">{technologyServices.length} {technologyServices.length === 1 ? "service" : "services"}</span>
          </div>
          <div className="technology-service-selector">
            {technologyServices.map((service) => {
              const isOpen = expanded.includes("service:" + service.id);
              const selectedPackage = service.packages?.find((item) => selectedPackageIds.includes(item.id));
              const activePackageId = activeDesignPackageByService["technology:" + service.id] ?? selectedPackage?.id ?? service.packages?.[0]?.id;
              const activePackage = service.packages?.find((item) => item.id === activePackageId);
              const activePackageName = activePackage?.name ?? "Foundation";
              return (
                <article className={"catalogue-outcome-group technology-service-panel" + (isOpen ? " is-open" : "")} key={service.id}>
                  <button type="button" className="catalogue-scope-toggle technology-service-heading" aria-expanded={isOpen} onClick={() => toggleExpanded("service:" + service.id)}>
                    <span><strong>{service.name}</strong><small>{service.packages?.length ?? 0} package options · {service.summary}</small></span>
                    <span aria-hidden="true">{isOpen ? "−" : "+"}</span>
                  </button>
                  {isOpen && activePackage && (
                    <div className="technology-service-detail">
                      <div className="technology-package-tabs" role="group" aria-label={"Choose a package for " + service.name}>
                        {service.packages?.map((item) => (
                          <button type="button" key={item.id} className={"technology-package-tab" + (activePackage.id === item.id ? " is-active" : "")}
                            aria-pressed={activePackage.id === item.id}
                            onClick={() => setActiveDesignPackageByService((current) => ({ ...current, ["technology:" + service.id]: item.id }))}>
                            {item.name}
                          </button>
                        ))}
                      </div>
                      <div className="catalogue-service-card technology-selected-package">
                        <div className="catalogue-service-topline"><span>{service.category}</span><span className="catalogue-status">Available</span></div>
                        <h3>{activePackage.name}</h3>
                        <p className="catalogue-best-for"><span className="catalogue-best-for-label">BEST FOR</span>{activePackage.summary}</p>
                        <div className="catalogue-package-outcome">
                          <h4>What you receive</h4><p>{service.summary}</p>
                          <small className="catalogue-scope-bridge">We’ll refine the scope together during your private consultation, so the recommended solution reflects your actual business needs.</small>
                        </div>
                        <button type="button" className="catalogue-scope-toggle" aria-expanded={expanded.includes(activePackage.id)} onClick={() => toggleExpanded(activePackage.id)}>
                          {expanded.includes(activePackage.id) ? "Hide what’s included" : "What’s included"} <span aria-hidden="true">{expanded.includes(activePackage.id) ? "−" : "+"}</span>
                        </button>
                        {expanded.includes(activePackage.id) && <div className="catalogue-scope-content catalogue-bundle-includes"><ul>{activePackage.scope.map((line) => <li key={line}>{line}</li>)}</ul></div>}
                        <div className="catalogue-service-price">
                          {activePackage.indicativePrice ? <><small className="catalogue-price-kicker">STARTING FROM</small><strong>{formatPrice(activePackage.indicativePrice, exchangeRate, displayCurrency)}</strong><small>{formatCommitment(activePackage.indicativePrice, exchangeRate, displayCurrency)}</small></> : <><strong>In development</strong><small>Pricing announced at launch</small></>}
                        </div>
                        {!activePackage.indicativePrice ? <button type="button" className="catalogue-service-action catalogue-waitlist-action" disabled>Join the waitlist</button> : (
                          <label className={"catalogue-service-action catalogue-brief-action" + (selectedPackageIds.includes(activePackage.id) ? " is-selected" : "")}>
                            <input className="catalogue-brief-checkbox" type="checkbox" checked={selectedPackageIds.includes(activePackage.id)} onChange={() => setSelectedPackageIds((current) => current.includes(activePackage.id) ? current.filter((id) => id !== activePackage.id) : [...current.filter((id) => !service.packages?.some((candidate) => candidate.id === id)), activePackage.id])} />
                            <span>{selectedPackageIds.includes(activePackage.id) ? "Added to brief" : "Add to brief"}</span>
                            <span className="catalogue-brief-indicator" aria-hidden="true">{selectedPackageIds.includes(activePackage.id) ? "✓" : "+"}</span>
                          </label>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
        {selectionCount > 0 && (
          <div className="catalogue-selection-bar catalogue-selection-bar-pro">
            <div><strong>{selectionCount} {selectionCount === 1 ? "selection" : "selections"} in your brief</strong><p>Private consultation · 10% commitment · {selectionFeeLabel}</p></div>
            <Link className="button button-dark" href={checkoutHref}>Continue to define your brief</Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="catalogue-browser catalogue-professional">
      {selectedDivision === "technology" && selectedCategory && selectedCategory !== "standalone" && (
        <div className="technology-browser-back">
          <Link href={"/services?division=technology&currency=" + displayCurrency}>← All Technology categories</Link>
        </div>
      )}
      <div className="catalogue-controls catalogue-toolbar">
        <nav className="catalogue-filters" aria-label="Filter services by division">
          <Link aria-current={selectedDivision === "design" ? "page" : undefined} href={"/services?division=design&currency=" + initialCurrency}>Design</Link>
          <Link aria-current={selectedDivision === "technology" ? "page" : undefined} href={"/services?division=technology&currency=" + initialCurrency}>Technology</Link>
        </nav>
        <label className="currency-switcher"><span className="visually-hidden">Display currency</span>
          <select value={displayCurrency} onChange={(event) => setDisplayCurrency(event.target.value as DisplayCurrency)}>
            <option value="USD">USD ($)</option>
            <option value="NGN" disabled={!exchangeRate?.rate}>NGN (₦)</option>
          </select>
        </label>
      </div>

      {(!selectedCategory || selectedCategory === "standalone") && visiblePackages.length > 0 && (
        <section className="catalogue-section catalogue-bundles-section">
          <div className="catalogue-professional-grid catalogue-bundle-grid">
            {visiblePackages.map((item) => {
              const waitlist = packageIsWaitlist(item);
              const isSelected = selectedPackageIds.includes(item.id);
              const savings = savingsLabel(item, exchangeRate, displayCurrency);
              return (
                <article className={"catalogue-service-card catalogue-bundle-card" + (/foundation\s*\+\s*launch/i.test(item.name) ? " catalogue-bundle-featured" : "") + (isSelected ? " is-selected" : "")} key={item.id}>
                  <div className="catalogue-service-topline"><span>{item.division === "technology" ? "TECHNOLOGY ENGAGEMENT" : "BRANDING & IDENTITY"}</span></div>
                  <h3>{item.name}</h3>
                  <p className="catalogue-best-for"><span className="catalogue-best-for-label">BEST FOR</span>{item.summary}</p>
                  {item.outcome && <div className="catalogue-package-outcome"><h4>What you receive</h4><p>{item.outcome}</p><small className="catalogue-scope-bridge">We’ll refine the scope together during your private consultation, so the recommended solution reflects your actual business needs.</small></div>}
                  <button type="button" className="catalogue-scope-toggle" aria-expanded={expanded.includes(item.id)} onClick={() => toggleExpanded(item.id)}>
                    {expanded.includes(item.id) ? "Hide what’s included" : "What’s included"} <span aria-hidden="true">{expanded.includes(item.id) ? "−" : "+"}</span>
                  </button>
                  {expanded.includes(item.id) && (
                    <div className="catalogue-scope-content catalogue-bundle-includes">
                      <ul>{item.scope.map((line) => <li key={line}>{line}</li>)}</ul>
                    </div>
                  )}
                  <div className="catalogue-service-price">
                    {item.indicativePrice ? <>{isStartingFrom(item.indicativePrice) && <small className="catalogue-price-kicker">STARTING AT</small>}<strong>{formatPrice(item.indicativePrice, exchangeRate, displayCurrency)}</strong><small>{formatCommitment(item.indicativePrice, exchangeRate, displayCurrency)}</small></> : <><strong>In development</strong><small>Pricing announced at launch</small></>}
                  </div>
                  {waitlist ? (
                    <button type="button" className="catalogue-service-action catalogue-waitlist-action" disabled aria-disabled="true">Join the waitlist</button>
                  ) : (
                    <label className={"catalogue-service-action catalogue-brief-action" + (isSelected ? " is-selected" : "")}>
                      <input className="catalogue-brief-checkbox" type="checkbox" checked={isSelected} onChange={() => togglePackage(item.id)} />
                      <span>{isSelected ? "Added to brief" : "Add to brief"}</span>
                      <span className="catalogue-brief-indicator" aria-hidden="true">{isSelected ? "✓" : "+"}</span>
                    </label>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {grouped.map(([category, items]) => (
        <section className="catalogue-section catalogue-category-section" key={category}>
          <div className="catalogue-section-heading">
            <div><p className="eyebrow">{selectedDivision === "technology" || items[0]?.division === "technology" ? "TECHNOLOGY" : "DESIGN"}</p><h2>{category}</h2></div>
            <span className="catalogue-category-count">{items.length} {items.length === 1 ? "service" : "services"}</span>
          </div>
          <div className="catalogue-professional-grid">
            {items.map((service) => {
              if (service.division === "technology" && service.packages?.length) {
                return (
                  <div className="catalogue-outcome-group" key={service.id}>
                    <div className="catalogue-section-heading catalogue-outcome-heading">
                      <div><p className="eyebrow">{service.category}</p><h3>{service.name}</h3></div>
                      <span className="catalogue-category-count">{service.packages.length} packages</span>
                    </div>
                    <div className="catalogue-professional-grid">
                      {service.packages.map((item) => {
                        const waitlist = !item.indicativePrice;
                        const isSelected = selectedPackageIds.includes(item.id);
                        const isExpanded = expanded.includes(item.id);
                        return (
                          <article className={"catalogue-service-card catalogue-bundle-card" + (isSelected ? " is-selected" : "")} key={item.id}>
                            <div className="catalogue-service-topline"><span>{service.category}</span></div>
                            <h3>{item.name}</h3>
                            <p className="catalogue-best-for"><span className="catalogue-best-for-label">BEST FOR</span>{item.summary}</p>
                            <div className="catalogue-package-outcome">
                              <h4>What you receive</h4>
                              <p>{service.summary}</p>
                              <small className="catalogue-scope-bridge">We’ll refine the scope together during your private consultation, so the recommended solution reflects your actual business needs.</small>
                            </div>
                            <div className="catalogue-service-price">
                              {item.indicativePrice ? <><small className="catalogue-price-kicker">STARTING FROM</small><strong>{formatPrice(item.indicativePrice, exchangeRate, displayCurrency)}</strong><small>{formatCommitment(item.indicativePrice, exchangeRate, displayCurrency)}</small></> : <><strong>In development</strong><small>Pricing announced at launch</small></>}
                            </div>
                            <button type="button" className="catalogue-scope-toggle" aria-expanded={isExpanded} onClick={() => toggleExpanded(item.id)}>
                              {isExpanded ? "Hide what’s included" : "What’s included"} <span aria-hidden="true">{isExpanded ? "−" : "+"}</span>
                            </button>
                            {isExpanded && <div className="catalogue-scope-content catalogue-bundle-includes"><ul>{item.scope.map((line) => <li key={line}>{line}</li>)}</ul></div>}
                            {waitlist ? (
                              <button type="button" className="catalogue-service-action catalogue-waitlist-action" disabled aria-disabled="true">Join the waitlist</button>
                            ) : (
                              <label className={"catalogue-service-action catalogue-brief-action" + (isSelected ? " is-selected" : "")}>
                                <input className="catalogue-brief-checkbox" type="checkbox" checked={isSelected} onChange={() => togglePackage(item.id)} />
                                <span>{isSelected ? "Added to brief" : "Add to brief"}</span>
                                <span className="catalogue-brief-indicator" aria-hidden="true">{isSelected ? "✓" : "+"}</span>
                              </label>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  </div>
                );
              }
              const waitlist = isWaitlist(service);
              const isSelected = selectedIds.includes(service.id);
              const isExpanded = expanded.includes(service.id);
              return (
                <article className={"catalogue-service-card" + (isSelected ? " is-selected" : "")} key={service.id}>
                  <div className="catalogue-service-topline"><span>{service.category}</span>{!waitlist && <span className="catalogue-status">Available</span>}</div>
                  <h3>{service.name}</h3>
                  <p className="catalogue-best-for">{service.summary}</p>
                  <div className="catalogue-service-price">
                    {service.indicativePrice ? <>{isStartingFrom(service.indicativePrice) && <small className="catalogue-price-kicker">STARTING AT</small>}<strong>{formatPrice(service.indicativePrice, exchangeRate, displayCurrency)}</strong><small>{formatCommitment(service.indicativePrice, exchangeRate, displayCurrency)}</small></> : <><strong>In development</strong><small>Pricing announced at launch</small></>}
                  </div>
                  <button type="button" className="catalogue-scope-toggle" aria-expanded={isExpanded} onClick={() => toggleExpanded(service.id)}>
                    {isExpanded ? "Hide service details" : "What’s included"} <span aria-hidden="true">{isExpanded ? "−" : "+"}</span>
                  </button>
                  {isExpanded && (
                    <div className="catalogue-scope-content">
                      {service.description && <p>{service.description}</p>}
                      {service.deliverables?.length ? <><h4>Deliverables</h4><ul>{service.deliverables.map((line) => <li key={line}>{line}</li>)}</ul></> : null}
                      {service.exclusions?.length ? <><h4>Not included</h4><ul className="catalogue-exclusions">{service.exclusions.map((line) => <li key={line}>{line}</li>)}</ul></> : null}
                    </div>
                  )}
                  {waitlist ? (
                    <button type="button" className="catalogue-service-action catalogue-waitlist-action" disabled aria-disabled="true">Join the waitlist</button>
                  ) : (
                    <label className={"catalogue-service-action catalogue-brief-action" + (isSelected ? " is-selected" : "")}>
                      <input className="catalogue-brief-checkbox" type="checkbox" checked={isSelected} onChange={() => toggleService(service.id)} />
                      <span>{isSelected ? "Added to brief" : "Add to brief"}</span>
                      <span className="catalogue-brief-indicator" aria-hidden="true">{isSelected ? "✓" : "+"}</span>
                    </label>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ))}




      {standaloneServices.length > 0 && (
        <section className="catalogue-section catalogue-category-section catalogue-standalone-section">
          <div className="catalogue-section-heading">
            <div><p className="eyebrow">TECHNOLOGY · STANDALONE</p><h2>Standalone service</h2></div>
            <span className="catalogue-category-count">{standaloneServices.length} {standaloneServices.length === 1 ? "service" : "services"}</span>
          </div>
          <div className="catalogue-professional-grid">
            {standaloneServices.map((service) => {
              const waitlist = isWaitlist(service);
              const isSelected = selectedIds.includes(service.id);
              const isExpanded = expanded.includes(service.id);
              return (
                <article className={"catalogue-service-card" + (isSelected ? " is-selected" : "")} key={service.id}>
                  <div className="catalogue-service-topline"><span>STANDALONE · NOT IN A CATEGORY</span>{!waitlist && <span className="catalogue-status">Available</span>}</div>
                  <h3>{service.name}</h3>
                  <p className="catalogue-best-for">{service.summary}</p>
                  <div className="catalogue-service-price">
                    {service.indicativePrice ? <><strong>{formatPrice(service.indicativePrice, exchangeRate, displayCurrency)}</strong><small>{formatCommitment(service.indicativePrice, exchangeRate, displayCurrency)}</small></> : <><strong>In development</strong><small>Pricing announced at launch</small></>}
                  </div>
                  <button type="button" className="catalogue-scope-toggle" aria-expanded={isExpanded} onClick={() => toggleExpanded(service.id)}>
                    {isExpanded ? "Hide service details" : "What’s included"} <span aria-hidden="true">{isExpanded ? "−" : "+"}</span>
                  </button>
                  {isExpanded && (
                    <div className="catalogue-scope-content">
                      {service.description && <p>{service.description}</p>}
                      {service.deliverables?.length ? <><h4>Deliverables</h4><ul>{service.deliverables.map((line) => <li key={line}>{line}</li>)}</ul></> : null}
                      {service.exclusions?.length ? <><h4>Not included</h4><ul className="catalogue-exclusions">{service.exclusions.map((line) => <li key={line}>{line}</li>)}</ul></> : null}
                    </div>
                  )}
                  {waitlist ? <button type="button" className="catalogue-service-action catalogue-waitlist-action" disabled aria-disabled="true">Join the waitlist</button> : (
                    <label className={"catalogue-service-action catalogue-brief-action" + (isSelected ? " is-selected" : "")}>
                      <input className="catalogue-brief-checkbox" type="checkbox" checked={isSelected} onChange={() => toggleService(service.id)} />
                      <span>{isSelected ? "Added to brief" : "Add to brief"}</span>
                      <span className="catalogue-brief-indicator" aria-hidden="true">{isSelected ? "✓" : "+"}</span>
                    </label>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {selectionCount > 0 && (
        <div className="catalogue-selection-bar catalogue-selection-bar-pro">
          <div>
            <strong>{selectedItems[0] ? (selectedItems[0].name + " · " + ("category" in selectedItems[0] ? selectedItems[0].category : selectedItems[0].division === "design" ? "Design" : "Technology")) : "Your selection"}</strong>
            <p>Private consultation · 10% commitment · {selectionFeeLabel}</p>
          </div>
          <Link className="button button-dark" href={checkoutHref}>Continue to define your brief</Link>
        </div>
      )}

    </div>
  );
}
