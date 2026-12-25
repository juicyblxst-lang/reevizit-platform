"use client";

import { useState } from "react";
import { formatDisplayMoney, roundDisplayPrice } from "@reevizit/shared";

type Price = { min: number; max: number; currency: "NGN" | "USD"; note?: string };
type BrandPackage = {
  id: string;
  name: string;
  summary?: string;
  outcome?: string | null;
  scope?: string[];
  indicativePrice?: Price;
};
type Rate = { rate: number } | null;

const packageNames = ["Foundation", "Launch", "Both"];

function displayPrice(price: Price | undefined, rate: Rate) {
  if (!price) return "View package pricing";
  if (price.currency === "NGN") {
    return formatDisplayMoney(roundDisplayPrice(price.min, "NGN"), "NGN");
  }
  if (!rate?.rate) return formatDisplayMoney(price.min, "USD");
  return formatDisplayMoney(roundDisplayPrice(price.min / rate.rate, "USD"), "USD");
}

export function BrandPackageSelector({ packages, exchangeRate }: { packages: BrandPackage[]; exchangeRate: Rate }) {
  const available = packageNames.map((name) =>
    packages.find((item) => item.name?.trim().toLowerCase() === name.toLowerCase())
      ?? packages.find((item) => item.name?.trim().toLowerCase().startsWith(name.toLowerCase() + " "))
  );
  const [activeName, setActiveName] = useState("Foundation");
  const activeIndex = packageNames.indexOf(activeName);
  const active = available[activeIndex];
  const title = active?.name ?? activeName;

  return (
    <div className="rv-brand-selector" aria-label="Explore branding packages">
      <div className="rv-brand-selector-card" aria-live="polite">
        <div className="rv-brand-selector-card-top">
          <span>REEVIZIT / BRANDING</span>
          <span>{activeName.toUpperCase()}</span>
        </div>
        <div className="rv-brand-selector-price">
          <span>PACKAGE PRICE</span>
          <strong>{displayPrice(active?.indicativePrice, exchangeRate)}</strong>
          {active?.indicativePrice?.note && <small>{active.indicativePrice.note}</small>}
        </div>
        <h3>{title}</h3>
        <p>{active?.summary ?? "Explore the package scope, deliverables and current pricing in the Reevizit catalogue."}</p>
        {active?.outcome && <p className="rv-brand-selector-outcome">{active.outcome}</p>}
        {active?.scope && active.scope.length > 0 && (
          <ul>{active.scope.slice(0, 5).map((line) => <li key={line}>{line}</li>)}</ul>
        )}
        <a href={active ? "/services?division=design&package=" + encodeURIComponent(active.id) : "/services?division=design"}>
          Explore {activeName} <span aria-hidden="true">↗</span>
        </a>
      </div>
      <div className="rv-brand-selector-tabs" role="group" aria-label="Select a branding package">
        {packageNames.map((name) => (
          <button key={name} type="button" className={activeName === name ? "is-active" : ""} aria-pressed={activeName === name} onClick={() => setActiveName(name)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
