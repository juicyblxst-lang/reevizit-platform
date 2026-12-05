"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Price = { min: number; max: number; currency: "USD" | "NGN" };
type Service = { id: string; name: string; slug: string; summary: string; indicativePrice?: Price };
type Package = { id: string; name: string; summary: string; includedServices: Array<{ id: string; name: string }>; indicativePrice?: Price; discountPercent?: number };
type Catalogue = { services: Service[]; packages: Package[]; exchangeRate: { rate: number; source: string; observedAt: string } | null };

const money = (amount: number, currency: "USD" | "NGN") => new Intl.NumberFormat(currency === "USD" ? "en-US" : "en-NG", {
  style: "currency", currency, maximumFractionDigits: 0,
}).format(amount);
const naira = (amount: number) => "₦" + new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(Math.round(amount / 100) * 100);

export function ConsultationCheckout({ initialServiceIds, initialPackageIds }: { initialServiceIds: string[]; initialPackageIds: string[] }) {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedMethod, setSelectedMethod] = useState<"paystack" | "crypto">("paystack");

  useEffect(() => {
    let active = true;
    fetch("/api/v1/catalogue", { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("Catalogue unavailable"); return response.json(); })
      .then((data) => { if (active) setCatalogue(data); })
      .catch(() => { if (active) setCatalogue(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const selected = useMemo(() => {
    if (!catalogue) return null;
    const packages = catalogue.packages.filter((item) => initialPackageIds.includes(item.id));
    const packageServiceIds = new Set(packages.flatMap((item) => item.includedServices.map((service) => service.id)));
    const services = catalogue.services.filter((item) => initialServiceIds.includes(item.id) && !packageServiceIds.has(item.id));
    const includedServices = catalogue.services.filter((item) => packageServiceIds.has(item.id));
    const allSelected = [...services, ...includedServices];
    const selectedPackages = packages;
    const allItems = [...services, ...packages];
    const valid = allItems.length > 0 && allItems.every((item) => item.indicativePrice && item.indicativePrice.currency === "USD");
    if (!valid) return { services, packages, includedServices, totalMin: 0, totalMax: 0, feeMin: 0, feeMax: 0, valid: false };
    const totalMin = allItems.reduce((sum, item) => sum + (item.indicativePrice?.min ?? 0), 0);
    const totalMax = allItems.reduce((sum, item) => sum + (item.indicativePrice?.max ?? 0), 0);
    return { services, packages: selectedPackages, includedServices, totalMin, totalMax, feeMin: totalMin * 0.1, feeMax: totalMax * 0.1, valid: true };
  }, [catalogue, initialServiceIds, initialPackageIds]);

  if (loading) return <div className="checkout-panel"><p>Loading your selection…</p></div>;
  if (!catalogue || !selected || !selected.valid) return (
    <div className="checkout-panel" role="status">
      <h2>We couldn’t load your selection.</h2>
      <p>Please return to the services catalogue and choose your services again.</p>
      <Link className="button button-dark" href="/services">Back to services</Link>
    </div>
  );
  if (!selected.services.length && !selected.packages.length) return (
    <div className="checkout-panel">
      <h2>No services selected yet.</h2>
      <p>Choose a service or package first, then continue to consultation checkout.</p>
      <Link className="button button-dark" href="/services">Browse services</Link>
    </div>
  );

  const fx = catalogue.exchangeRate?.rate;
  const feeUsd = selected.feeMin === selected.feeMax ? money(selected.feeMin, "USD") : money(selected.feeMin, "USD") + " – " + money(selected.feeMax, "USD");
  const feeNgn = fx ? (selected.feeMin === selected.feeMax ? naira(selected.feeMin * fx) : naira(selected.feeMin * fx) + " – " + naira(selected.feeMax * fx)) : "NGN conversion unavailable";

  return (
    <div className="checkout-layout">
      <section className="checkout-panel">
        <p className="eyebrow">YOUR CONSULTATION</p>
        <h2>Let’s get the conversation started.</h2>
        <p className="checkout-intro">To secure a dedicated consultation with the Reevizit team, a 10% commitment fee is required based on the indicative starting value of your selected work.</p>
        <p className="checkout-intro">Your payment secures time with our team to understand your goals, clarify the scope and agree on the right next steps. It is not the full project payment, and the amount paid is credited toward your final project quotation.</p>

        <div className="checkout-selection">
          <div className="checkout-section-heading"><span>SELECTED WORK</span><Link href="/services">Edit selection</Link></div>
          {selected.packages.map((item) => <div className="checkout-line" key={item.id}><div><strong>{item.name}</strong><small>Complete package · includes {item.includedServices.map((service) => service.name).join(", ")}</small></div><strong>{money(item.indicativePrice!.min, "USD")}</strong></div>)}
          {selected.services.map((item) => <div className="checkout-line" key={item.id}><div><strong>{item.name}</strong><small>Individual service</small></div><strong>{money(item.indicativePrice!.min, "USD")}</strong></div>)}
          <div className="checkout-total"><span>Indicative selection total</span><strong>{selected.totalMin === selected.totalMax ? money(selected.totalMin, "USD") : money(selected.totalMin, "USD") + " – " + money(selected.totalMax, "USD")}</strong></div>
          <div className="checkout-fee"><div><span>Consultation / commitment fee (10%)</span><strong>{feeUsd}</strong></div><div><span>Estimated NGN equivalent</span><strong>{feeNgn}</strong></div><small>{fx ? "Converted using the latest available " + catalogue.exchangeRate!.source + " reference rate. The final amount is confirmed before payment." : "The current NGN reference rate is unavailable. USD amount shown."}</small></div>
        </div>

        <div className="checkout-reassurance"><span aria-hidden="true">✓</span><p><strong>No full project payment is being requested here.</strong> This payment reserves your consultation and is credited toward the agreed project total if you proceed.</p></div>
      </section>

      <section className="checkout-panel checkout-payment-panel">
        <p className="eyebrow">SECURE PAYMENT</p>
        <h2>Choose how you’d like to pay.</h2>
        <p className="checkout-muted">Enter your details so we can identify your payment and follow up about your consultation.</p>
        <div className="checkout-fields">
          <label className="form-field"><span>Full name *</span><input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required /></label>
          <label className="form-field"><span>Email address *</span><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label className="form-field"><span>Phone number <em>(optional)</em></span><input type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
        </div>
        <div className="checkout-methods">
          <span className="checkout-methods-label">PAYMENT METHOD</span>
          <button type="button" className={"checkout-method" + (selectedMethod === "paystack" ? " is-selected" : "")} onClick={() => setSelectedMethod("paystack")}>
            <span><strong>Paystack</strong><small>Card · Bank transfer · USSD</small></span><span className="checkout-method-status">Setup pending</span>
          </button>
          <button type="button" className={"checkout-method" + (selectedMethod === "crypto" ? " is-selected" : "")} onClick={() => setSelectedMethod("crypto")}>
            <span><strong>Cryptocurrency</strong><small>USDT · provider and network to be confirmed</small></span><span className="checkout-method-status">Setup pending</span>
          </button>
        </div>
        <button className="button button-dark checkout-pay-button" type="button" disabled={!name.trim() || !email.trim()}>
          {selectedMethod === "paystack" ? "Continue to Paystack" : "Continue to crypto payment"} <span aria-hidden="true">↗</span>
        </button>
        <p className="checkout-setup-note">Online payment is not activated yet. We’re connecting the payment providers before enabling checkout, so no payment will be attempted from this preview.</p>
      </section>
    </div>
  );
}
