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

const currency = (value: number, code: "USD" | "NGN") => new Intl.NumberFormat(code === "USD" ? "en-US" : "en-NG", {
  style: "currency", currency: code, maximumFractionDigits: 0,
}).format(value);

function formatPrice(price: PublicPrice | undefined, exchangeRate: ExchangeRate) {
  if (!price) return null;
  if (price.min !== price.max) return currency(price.min, price.currency) + " – " + currency(price.max, price.currency);
  const primary = currency(price.min, price.currency);
  if (price.currency === "USD" && exchangeRate) return primary + "  ·  " + currency(Math.round(price.min * exchangeRate.rate / 100) * 100, "NGN");
  return primary;
}

function separatePriceLabel(item: PublicPackage) {
  const prices = item.includedServices.map((service) => service.indicativePrice);
  if (!prices.length || prices.some((price) => !price || price.currency !== "USD")) return null;
  const min = prices.reduce((sum, price) => sum + (price?.min ?? 0), 0);
  const max = prices.reduce((sum, price) => sum + (price?.max ?? 0), 0);
  return min === max ? currency(min, "USD") : currency(min, "USD") + " – " + currency(max, "USD");
}

function savingsLabel(item: PublicPackage) {
  if (!item.indicativePrice || !item.includedServices.length) return null;
  const prices = item.includedServices.map((service) => service.indicativePrice);
  if (prices.some((price) => !price || price.currency !== "USD")) return null;
  const min = prices.reduce((sum, price) => sum + (price?.min ?? 0), 0);
  const max = prices.reduce((sum, price) => sum + (price?.max ?? 0), 0);
  const savedMin = Math.round((min - item.indicativePrice.min) * 100) / 100;
  const savedMax = Math.round((max - item.indicativePrice.max) * 100) / 100;
  if (savedMin <= 0) return null;
  return savedMin === savedMax ? "Save " + currency(savedMin, "USD") : "Save " + currency(savedMin, "USD") + " – " + currency(savedMax, "USD");
}

const divisionCopy = {
  design: { eyebrow: "DESIGN STUDIO", title: "Design that gives your business its edge.", intro: "From a clear brand identity to a complete digital launch, choose the creative work that moves your business forward." },
  technology: { eyebrow: "TECHNOLOGY STUDIO", title: "Technology built to do real work.", intro: "Practical AI, financial infrastructure and trading systems — scoped around the way your business actually operates." },
};

export function CatalogueBrowser({
  services,
  packages,
  exchangeRate,
  selectedDivision,
}: {
  services: PublicService[];
  packages: PublicPackage[];
  exchangeRate: ExchangeRate;
  selectedDivision: "all" | "design" | "technology";
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedPackageIds, setSelectedPackageIds] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string[]>([]);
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
  const checkoutHref = params.size ? "/checkout?" + params.toString() : "/checkout";
  const selectionCount = selectedIds.length + selectedPackageIds.length;
  const rateDate = exchangeRate ? new Date(exchangeRate.observedAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : null;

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
      <div className="catalogue-intro-strip">
        <div><span>01</span><p>Choose the service or launch kit that fits your goal</p></div>
        <div><span>02</span><p>Review what’s included and the starting price</p></div>
        <div><span>03</span><p>Pay a 10% consultation commitment to get started</p></div>
      </div>

      {selectedDivision === "all" ? (
        <div className="catalogue-division-intros">
          <section className="catalogue-division-intro">
            <p className="eyebrow">{divisionCopy.design.eyebrow}</p>
            <h2>{divisionCopy.design.title}</h2>
            <p>{divisionCopy.design.intro}</p>
            <Link href="/services?division=design">Explore Design <span aria-hidden="true">↗</span></Link>
          </section>
          <section className="catalogue-division-intro">
            <p className="eyebrow">{divisionCopy.technology.eyebrow}</p>
            <h2>{divisionCopy.technology.title}</h2>
            <p>{divisionCopy.technology.intro}</p>
            <Link href="/services?division=technology">Explore Technology <span aria-hidden="true">↗</span></Link>
          </section>
        </div>
      ) : (
        <section className="catalogue-division-intro catalogue-division-intro-single">
          <p className="eyebrow">{divisionCopy[selectedDivision].eyebrow}</p>
          <h2>{divisionCopy[selectedDivision].title}</h2>
          <p>{divisionCopy[selectedDivision].intro}</p>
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
              const waitlist = isWaitlist(service);
              const isSelected = selectedIds.includes(service.id);
              const isExpanded = expanded.includes(service.id);
              return (
                <article className={"catalogue-service-card" + (isSelected ? " is-selected" : "")} key={service.id}>
                  <div className="catalogue-service-topline"><span>{service.category}</span>{waitlist ? <span className="catalogue-status catalogue-status-waitlist">Coming soon</span> : <span className="catalogue-status">Available</span>}</div>
                  <h3>{service.name}</h3>
                  <p className="catalogue-best-for">{service.summary}</p>
                  <div className="catalogue-service-price">
                    {service.indicativePrice ? <><strong>{formatPrice(service.indicativePrice, exchangeRate)}</strong><small>{service.indicativePrice.min === service.indicativePrice.max ? "Listed price" : "Indicative project range"}</small></> : <><strong>Coming soon</strong><small>Waitlist open · pricing announced at launch</small></>}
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
                    <Link className="catalogue-service-action catalogue-waitlist-action" href={"/inquiry?services=" + encodeURIComponent(service.id)}>Join the waitlist <span aria-hidden="true">↗</span></Link>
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
              const savings = savingsLabel(item);
              return (
                <article className={"catalogue-service-card catalogue-bundle-card" + (isSelected ? " is-selected" : "")} key={item.id}>
                  <div className="catalogue-service-topline"><span>DESIGN LAUNCH KIT</span>{waitlist ? <span className="catalogue-status catalogue-status-waitlist">Waitlist open</span> : <span className="catalogue-status catalogue-status-saving">Save 10%</span>}</div>
                  <h3>{item.name}</h3>
                  <p className="catalogue-best-for">{item.summary}</p>
                  <div className="catalogue-bundle-includes"><h4>Included services</h4><ul>{item.includedServices.map((service) => <li key={service.id}>{service.name}</li>)}</ul></div>
                  <div className="catalogue-service-price">
                    {item.indicativePrice ? <><small>Bought separately: {separatePriceLabel(item)}</small><strong>{formatPrice(item.indicativePrice, exchangeRate)}</strong><small>Bundle price · {savings ?? "10% bundle saving"}</small></> : <><strong>Coming soon</strong><small>Pricing unlocks when all included services launch</small></>}
                  </div>
                  {waitlist ? (
                    <Link className="catalogue-service-action catalogue-waitlist-action" href={"/inquiry?packages=" + encodeURIComponent(item.id)}>Join the waitlist <span aria-hidden="true">↗</span></Link>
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

      <div className="catalogue-pricing-footnote">
        <p>Prices are shown in USD; project ranges are indicative. NGN equivalents are estimates using the latest available {exchangeRate?.source ?? "reference"} rate{rateDate ? " observed " + rateDate : ""}. Your final project scope and quotation are confirmed during consultation.</p>
        <p>The 10% consultation commitment is calculated from the selected services’ starting value and is not the full project cost.</p>
      </div>

      <div className="catalogue-selection-bar catalogue-selection-bar-pro">
        <div><strong>{selectionCount} {selectionCount === 1 ? "item" : "items"} selected</strong><p>{selectionCount ? "Your selection is ready for consultation checkout." : "Select a service or launch kit to continue."}</p></div>
        <Link className="button button-dark" aria-disabled={!selectionCount} tabIndex={selectionCount ? 0 : -1} href={checkoutHref}>Continue to checkout <span aria-hidden="true">↗</span></Link>
      </div>
    </div>
  );
}
