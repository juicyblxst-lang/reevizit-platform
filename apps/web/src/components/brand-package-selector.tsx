"use client";

import { useState } from "react";
import { formatDisplayMoney, roundDisplayPrice } from "@reevizit/shared";

type Price = { min: number; max: number; currency: "NGN" | "USD"; note?: string };
type BrandPackage = {
  id: string;
  name: string;
  summary: string;
  outcome?: string | null;
  scope: string[];
  indicativePrice?: Price;
};
type Rate = { rate: number } | null;

function displayPrice(price: Price | undefined, rate: Rate) {
  if (!price) return "Pricing to be confirmed";
  if (price.currency === "NGN") {
    const amount = roundDisplayPrice(price.min, "NGN");
    return formatDisplayMoney(amount, "NGN");
  }
  if (!rate?.rate) return formatDisplayMoney(price.min, "USD");
  const amount = roundDisplayPrice(price.min / rate.rate, "USD");
  return formatDisplayMoney(amount, "USD");
}

export function BrandPackageSelector({ packages, exchangeRate }: { packages: BrandPackage[]; exchangeRate: Rate }) {
  const available = ["Foundation", "Launch", "Both"]
    .map((name) => packages.find((item) => item.name.toLowerCase() === name.toLowerCase()))
    .filter((item): item is BrandPackage => Boolean(item));
  const [activeId, setActiveId] = useState(available[0]?.id ?? "");
  const active = available.find((item) => item.id === activeId) ?? available[0];
  if (!active) return null;

  return (
    <div className="rv-brand-selector" aria-label="Explore branding packages">
      <div className="rv-brand-selector-card" aria-live="polite">
        <div className="rv-brand-selector-card-top">
          <span>REEVIZIT / BRANDING</span>
          <span>{active.name.toUpperCase()}</span>
        </div>
        <div className="rv-brand-selector-price">
          <span>PACKAGE PRICE</span>
          <strong>{displayPrice(active.indicativePrice, exchangeRate)}</strong>
          {active.indicativePrice?.note && <small>{active.indicativePrice.note}</small>}
        </div>
        <h3>{active.name}</h3>
        <p>{active.summary}</p>
        {active.outcome && <p className="rv-brand-selector-outcome">{active.outcome}</p>}
        {active.scope.length > 0 && (
          <ul>
            {active.scope.slice(0, 5).map((line) => <li key={line}>{line}</li>)}
          </ul>
        )}
        <a href={"/services?division=design&package=" + encodeURIComponent(active.id)}>Explore this package <span aria-hidden="true">↗</span></a>
      </div>
      <div className="rv-brand-selector-tabs" role="group" aria-label="Select a branding package">
        {["Foundation", "Launch", "Both"].map((name) => {
          const item = available.find((candidate) => candidate.name.toLowerCase() === name.toLowerCase());
          if (!item) return null;
          return (
            <button key={item.id} type="button" className={active.id === item.id ? "is-active" : ""} aria-pressed={active.id === item.id} onClick={() => setActiveId(item.id)}>
              {name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
