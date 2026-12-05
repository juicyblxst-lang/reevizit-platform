"use client";

import Link from "next/link";
import { useState } from "react";

type PublicPrice = { min: number; max: number; currency: "NGN" | "USD"; note?: string };
type PublicService = {
  id: string;
  division: "design" | "technology";
  name: string;
  slug: string;
  summary: string;
  indicativePrice?: PublicPrice;
};
type PublicPackage = {
  id: string;
  division: "design" | "technology";
  name: string;
  summary: string;
  scope: string[];
  discountPercent?: number;
  includedServices: Array<{ id: string; name: string; slug: string }>;
  indicativePrice?: PublicPrice;
};
type ExchangeRate = {
  baseCurrency: "USD";
  quoteCurrency: "NGN";
  rate: number;
  source: string;
  observedAt: string;
} | null;

function formatNaira(value: number) {
  const rounded = Math.round(value / 100) * 100;
  return "₦" + new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(rounded);
}

function formatPrice(price: PublicPrice | undefined, exchangeRate: ExchangeRate) {
  if (!price) return null;
  const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  if (price.min === price.max) {
    if (price.currency === "USD") {
      const usd = "From $" + formatter.format(price.min);
      return exchangeRate ? usd + " · " + formatNaira(price.min * exchangeRate.rate) : usd + " · NGN rate unavailable";
    }
    return "From " + formatNaira(price.min);
  }
  const symbol = price.currency === "NGN" ? "₦" : "$";
  return symbol + formatter.format(price.min) + " – " + symbol + formatter.format(price.max);
}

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
  const visibleServices = services.filter((service) => selectedDivision === "all" || service.division === selectedDivision);
  const visiblePackages = packages.filter((item) => selectedDivision === "all" || item.division === selectedDivision);
  const inquiryParams = new URLSearchParams();
  if (selectedIds.length) inquiryParams.set("services", selectedIds.join(","));
  if (selectedPackageIds.length) inquiryParams.set("packages", selectedPackageIds.join(","));
  const checkoutHref = inquiryParams.size ? "/checkout?" + inquiryParams.toString() : "/checkout";

  function toggleService(id: string) {
    const nextIds = selectedIds.includes(id)
      ? selectedIds.filter((item) => item !== id)
      : selectedIds.length < 20 ? [...selectedIds, id] : selectedIds;
    setSelectedIds(nextIds);
    setSelectedPackageIds((current) => current.filter((packageId) => {
      const selectedPackage = packages.find((item) => item.id === packageId);
      return selectedPackage && selectedPackage.includedServices.every((service) => nextIds.includes(service.id));
    }));
  }

  function togglePackage(item: PublicPackage) {
    const ids = item.includedServices.map((service) => service.id);
    if (!ids.length) return;
    if (selectedPackageIds.includes(item.id)) {
      setSelectedPackageIds((current) => current.filter((id) => id !== item.id));
      setSelectedIds((current) => current.filter((id) => !ids.includes(id)));
    } else {
      setSelectedPackageIds((current) => [...current, item.id]);
      setSelectedIds((current) => [...new Set([...current, ...ids])].slice(0, 20));
    }
  }

  const rateDate = exchangeRate ? new Date(exchangeRate.observedAt).toLocaleDateString("en-NG", {
    day: "numeric", month: "short", year: "numeric",
  }) : null;
  const packageIncludedIds = new Set(selectedPackageIds.flatMap((id) => packages.find((item) => item.id === id)?.includedServices.map((service) => service.id) ?? []));
  const standaloneSelectedCount = selectedIds.filter((id) => !packageIncludedIds.has(id)).length;

  return (
    <div className="catalogue-browser">
      <section className="catalogue-section" aria-labelledby="catalogue-individual-heading">
        <div className="catalogue-section-heading">
          <div>
            <p className="eyebrow">AVAILABLE SERVICES</p>
            <h2 id="catalogue-individual-heading">Individual services</h2>
            <p>Choose one service or combine several to suit the work you have in mind.</p>
          </div>
        </div>
        {visibleServices.length ? (
          <div className="catalogue-grid">
            {visibleServices.map((service) => (
              <article className="catalogue-card" key={service.id}>
                <p className="eyebrow">{service.division === "design" ? "DESIGN" : "TECHNOLOGY"}</p>
                <h3>{service.name}</h3>
                <p>{service.summary}</p>
                {service.indicativePrice && <strong className="catalogue-price">{formatPrice(service.indicativePrice, exchangeRate)}</strong>}
                <div className="catalogue-card-actions">
                  <label className="catalogue-select">
                    <input type="checkbox" checked={selectedIds.includes(service.id)} onChange={() => toggleService(service.id)} />
                    <span>Select service</span>
                  </label>
                  <Link className="division-link" href={"/services/" + encodeURIComponent(service.slug)}>View details <span aria-hidden="true">↗</span></Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <section className="service-empty-state">
            <h2>No services published in this division yet.</h2>
            <p>We are adding the available services to this catalogue. Please check back soon.</p>
          </section>
        )}
      </section>

      {visiblePackages.length > 0 && (
        <section className="catalogue-section" aria-labelledby="catalogue-packages-heading">
          <div className="catalogue-section-heading">
            <div>
              <p className="eyebrow">CURATED OFFERINGS</p>
              <h2 id="catalogue-packages-heading">Packages</h2>
              <p>Complete service combinations for a more comprehensive result.</p>
            </div>
          </div>
          <div className="catalogue-grid">
            {visiblePackages.map((item) => {
              const includedIds = item.includedServices.map((service) => service.id);
              const isSelected = selectedPackageIds.includes(item.id);
              return (
                <article className="catalogue-card catalogue-package-card" key={item.id}>
                  <p className="eyebrow">{item.division === "design" ? "DESIGN PACKAGE" : "TECHNOLOGY PACKAGE"}</p>
                  <h3>{item.name}</h3>
                  <p>{item.summary}</p>
                  <span className="catalogue-discount">{item.discountPercent ? item.discountPercent + "% PACKAGE DISCOUNT" : "PACKAGE OFFER"}</span>
                  {item.indicativePrice && <strong className="catalogue-price">{formatPrice(item.indicativePrice, exchangeRate)}</strong>}
                  <div className="catalogue-package-includes">
                    <span>INCLUDES</span>
                    <ul>
                      {item.includedServices.map((service) => <li key={service.id}>{service.name}</li>)}
                    </ul>
                  </div>
                  <label className="catalogue-select">
                    <input type="checkbox" checked={isSelected} onChange={() => togglePackage(item)} disabled={!includedIds.length} />
                    <span>Select complete package</span>
                  </label>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {exchangeRate && (
        <p className="catalogue-rate-note">
          NGN estimates use the latest available {exchangeRate.source} reference rate, observed {rateDate}. Final project pricing is confirmed during consultation.
        </p>
      )}
      {!exchangeRate && (
        <p className="catalogue-rate-note">USD starting prices are shown. NGN equivalents will appear when the latest reference rate is available.</p>
      )}

      <div className="catalogue-selection-bar">
        <p>{standaloneSelectedCount} individual {standaloneSelectedCount === 1 ? "service" : "services"} · {selectedPackageIds.length} {selectedPackageIds.length === 1 ? "package" : "packages"}</p>
        <Link className="button button-dark" aria-disabled={!selectedIds.length && !selectedPackageIds.length} tabIndex={selectedIds.length || selectedPackageIds.length ? 0 : -1} href={checkoutHref}>
          Continue with selection <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </div>
  );
}

