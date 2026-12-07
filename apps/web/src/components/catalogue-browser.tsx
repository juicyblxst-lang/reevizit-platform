"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type PublicPrice = { min: number; max: number; currency: "NGN" | "USD"; note?: string };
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
  indicativePrice?: PublicPrice;
};
type IncludedService = { id: string; name: string; slug: string; indicativePrice?: PublicPrice };
type PublicPackage = {
  id: string;
  division: "design" | "technology";
  name: string;
  summary: string;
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

function formatPrice(price: PublicPrice | undefined, exchangeRate: ExchangeRate, displayCurrency: DisplayCurrency) {
  if (!price) return null;
  const min = convertAmount(price.min, price.currency, displayCurrency, exchangeRate);
  const max = convertAmount(price.max, price.currency, displayCurrency, exchangeRate);
  if (min === null || max === null) return currency(price.min, price.currency) + " (rate unavailable)";
  return min === max ? currency(min, displayCurrency) : currency(min, displayCurrency) + " – " + currency(max, displayCurrency);
}

function formatCommitment(price: PublicPrice | undefined, exchangeRate: ExchangeRate, displayCurrency: DisplayCurrency) {
  if (!price) return null;
  const amount = convertAmount(price.min * 0.1, price.currency, displayCurrency, exchangeRate);
  return amount === null ? "10% to start · rate unavailable" : "10% to start · " + currency(amount, displayCurrency);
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
}: {
  services: PublicService[];
  packages: PublicPackage[];
  exchangeRate: ExchangeRate;
  selectedDivision: "all" | "design" | "technology";
  initialCurrency: DisplayCurrency;
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedPackageIds, setSelectedPackageIds] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [displayCurrency, setDisplayCurrency] = useState<DisplayCurrency>(initialCurrency);
  const [showConsent, setShowConsent] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const visibleServices = services.filter((service) => selectedDivision === "all" || service.division === selectedDivision);
  const visiblePackages = packages.filter((item) => selectedDivision === "all" || item.division === selectedDivision);
  const grouped = useMemo(() => {
    const map = new Map<string, PublicService[]>();
    for (const service of visibleServices) {
      const key = service.category || (service.division === "design" ? "Other Design Services" : "Other Technology Services");
      map.set(key, [...(map.get(key) ?? []), service]);
    }
    return Array.from(map.entries());
  }, [visibleServices]);
  const params = new URLSearchParams();
  if (selectedIds.length) params.set("services", selectedIds.join(","));
  if (selectedPackageIds.length) params.set("packages", selectedPackageIds.join(","));
  params.set("currency", displayCurrency);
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
  const packageIsWaitlist = (item: PublicPackage) => !item.indicativePrice || item.includedServices.some((service) => !service.indicativePrice);

  return (
    <div className="catalogue-browser catalogue-professional">
      <div className="catalogue-controls">
        <p>{selectedDivision === "all" ? "All services" : selectedDivision === "design" ? "Design services" : "Technology services"}</p>
        <label className="currency-switcher">Display currency
          <select value={displayCurrency} onChange={(event) => setDisplayCurrency(event.target.value as DisplayCurrency)}>
            <option value="USD">USD ($)</option>
            <option value="NGN">NGN (₦)</option>
          </select>
        </label>
      </div>

      {grouped.map(([category, items]) => (
        <section className="catalogue-section catalogue-category-section" key={category}>
          <div className="catalogue-section-heading">
            <div><p className="eyebrow">{selectedDivision === "technology" || items[0]?.division === "technology" ? "TECHNOLOGY" : "DESIGN"}</p><h2>{category}</h2></div>
            <span className="catalogue-category-count">{items.length} {items.length === 1 ? "service" : "services"}</span>
          </div>
          <div className="catalogue-professional-grid">
            {items.map((service) => {
              const waitlist = isWaitlist(service);
              const isSelected = selectedIds.includes(service.id);
              const isExpanded = expanded.includes(service.id);
              return (
                <article className={"catalogue-service-card" + (isSelected ? " is-selected" : "")} key={service.id}>
                  <div className="catalogue-service-topline"><span>{service.category}</span>{waitlist ? <span className="catalogue-status catalogue-status-waitlist">Coming soon</span> : <span className="catalogue-status">Available</span>}</div>
                  <h3>{service.name}</h3>
                  <p className="catalogue-best-for">{service.summary}</p>
                  <div className="catalogue-service-price">
                    {service.indicativePrice ? <><strong>{formatPrice(service.indicativePrice, exchangeRate, displayCurrency)}</strong><small>{formatCommitment(service.indicativePrice, exchangeRate, displayCurrency)}</small></> : <><strong>Coming soon</strong><small>Waitlist open · pricing announced at launch</small></>}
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
                    <Link className="catalogue-service-action catalogue-waitlist-action" href={"/inquiry?services=" + encodeURIComponent(service.id)}>Join the waitlist </Link>
                  ) : (
                    <label className={"catalogue-service-action" + (isSelected ? " is-selected" : "")}>
                      <input type="checkbox" checked={isSelected} onChange={() => toggleService(service.id)} />
                      <span>{isSelected ? "Added to selection" : "Select this service"}</span>
                      <span aria-hidden="true">{isSelected ? "✓" : "+"}</span>
                    </label>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ))}

      {visiblePackages.length > 0 && (
        <section className="catalogue-section catalogue-bundles-section">
          <div className="catalogue-section-heading">
            <div><p className="eyebrow">CURATED COMBINATIONS</p><h2>Launch kits</h2><p>Related services brought together in one package. Every priced launch kit saves 10% compared with buying its included services separately.</p></div>
          </div>
          <div className="catalogue-professional-grid catalogue-bundle-grid">
            {visiblePackages.map((item) => {
              const waitlist = packageIsWaitlist(item);
              const isSelected = selectedPackageIds.includes(item.id);
              const savings = savingsLabel(item, exchangeRate, displayCurrency);
              return (
                <article className={"catalogue-service-card catalogue-bundle-card" + (isSelected ? " is-selected" : "")} key={item.id}>
                  <div className="catalogue-service-topline"><span>DESIGN LAUNCH KIT</span>{waitlist ? <span className="catalogue-status catalogue-status-waitlist">Waitlist open</span> : <span className="catalogue-status catalogue-status-saving">Save 10%</span>}</div>
                  <h3>{item.name}</h3>
                  <p className="catalogue-best-for">{item.summary}</p>
                  <div className="catalogue-bundle-includes"><h4>Included services</h4><ul>{item.includedServices.map((service) => <li key={service.id}>{service.name}</li>)}</ul></div>
                  <div className="catalogue-service-price">
                    {item.indicativePrice ? <><small>Separate total: {separatePriceLabel(item, exchangeRate, displayCurrency)}</small><strong>{formatPrice(item.indicativePrice, exchangeRate, displayCurrency)}</strong><small>{formatCommitment(item.indicativePrice, exchangeRate, displayCurrency)}</small><small>{savings ?? "10% bundle saving"}</small></> : <><strong>Coming soon</strong><small>Pricing unlocks when all included services launch</small></>}
                  </div>
                  {waitlist ? (
                    <Link className="catalogue-service-action catalogue-waitlist-action" href={"/inquiry?packages=" + encodeURIComponent(item.id)}>Join the waitlist </Link>
                  ) : (
                    <label className={"catalogue-service-action" + (isSelected ? " is-selected" : "")}>
                      <input type="checkbox" checked={isSelected} onChange={() => togglePackage(item.id)} />
                      <span>{isSelected ? "Added to selection" : "Select this launch kit"}</span>
                      <span aria-hidden="true">{isSelected ? "✓" : "+"}</span>
                    </label>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      <div className="catalogue-selection-bar catalogue-selection-bar-pro">
        <div><strong>{selectionCount} {selectionCount === 1 ? "item" : "items"} selected</strong><p>{selectionCount ? "10% consultation commitment: " + selectionFeeLabel : "Select a service or launch kit to continue."}</p></div>
        <button className="button button-dark" type="button" disabled={!selectionCount} onClick={() => { setConsentChecked(false); setShowConsent(true); }}>Continue to checkout</button>
      </div>
      {showConsent && (
        <div className="consent-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setShowConsent(false); }}>
          <section className="consent-dialog" role="dialog" aria-modal="true" aria-labelledby="consent-title">
            <p className="eyebrow">BEFORE YOU CONTINUE</p>
            <h2 id="consent-title">A quick note on the commitment.</h2>
            <p>The 10% consultation commitment is non-refundable. If you proceed with a project, it is credited toward your final agreed price. If you decide not to proceed, the commitment is forfeited. It is not the full project payment.</p>
            <label className="consent-check"><input type="checkbox" checked={consentChecked} onChange={(event) => setConsentChecked(event.target.checked)} /> I understand and agree.</label>
            <div className="consent-actions">
              <button className="button button-quiet" type="button" onClick={() => setShowConsent(false)}>Go back</button>
              <button className="button button-dark" type="button" disabled={!consentChecked} onClick={() => { window.location.assign(checkoutHref); }}>Agree &amp; continue</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
