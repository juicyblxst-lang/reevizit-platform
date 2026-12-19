"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CONSULTATION_COMMITMENT_TERMS_VERSION, formatDisplayMoney, roundDisplayPrice } from "@reevizit/shared";

type Price = { min: number; max: number; currency: "USD" | "NGN" };
type Service = { id: string; name: string; slug: string; summary: string; indicativePrice?: Price };
type Package = { id: string; division: "design" | "technology"; name: string; summary: string; includedServices: Array<{ id: string; name: string }>; componentServiceIds?: string[]; indicativePrice?: Price; discountPercent?: number };
type Catalogue = { services: Service[]; packages: Package[]; exchangeRate: { rate: number; source: string; observedAt: string } | null };

const money = (amount: number, currency: "USD" | "NGN", price = false) => formatDisplayMoney(amount, currency, { price });

function convertAmount(amount: number, from: "USD" | "NGN", to: "USD" | "NGN", rate: number) {
  if (from === to) return amount;
  const converted = from === "USD" ? amount * rate : amount / rate;
  return to === "NGN" ? Math.round(converted / 100) * 100 : Math.round(converted * 100) / 100;
}

export function ConsultationCheckout({ initialServiceIds, initialPackageIds, initialCurrency, backHref }: { initialServiceIds: string[]; initialPackageIds: string[]; initialCurrency: "USD" | "NGN"; backHref: string }) {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [displayCurrency, setDisplayCurrency] = useState<"USD" | "NGN">(initialCurrency);
  const [showConsent, setShowConsent] = useState(true);
  const [paymentTermsAccepted, setPaymentTermsAccepted] = useState(false);
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
  }, []);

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
    const packageServiceIds = new Set(packages.flatMap((item) => item.componentServiceIds ?? item.includedServices.map((service) => service.id)));
    const services = catalogue.services.filter((item) => initialServiceIds.includes(item.id) && !packageServiceIds.has(item.id));
    const items = [...services, ...packages];
    const validPrices = items.length > 0 && items.every((item) =>
      item.indicativePrice != null &&
      Number.isFinite(item.indicativePrice.min) &&
      Number.isFinite(item.indicativePrice.max) &&
      item.indicativePrice.min > 0 &&
      ["USD", "NGN"].includes(item.indicativePrice.currency)
    );
    const rate = catalogue.exchangeRate?.rate ?? 0;
    const needsFx = items.some((item) => item.indicativePrice?.currency === "USD");
    if (!validPrices || (needsFx && (!Number.isFinite(rate) || rate <= 0))) {
      return { services, packages, totalMin: 0, totalMax: 0, feeUsd: 0, feeNgn: 0, valid: false, serviceIds: [] as string[] };
    }
    const toNgn = (amount: number, currency: "USD" | "NGN") => currency === "NGN" ? amount : amount * rate;
    const totalMin = items.reduce((sum, item) => sum + toNgn(item.indicativePrice!.min, item.indicativePrice!.currency), 0);
    const totalMax = items.reduce((sum, item) => sum + toNgn(item.indicativePrice!.max, item.indicativePrice!.currency), 0);
    const feeNgn = Math.max(100, Math.round((totalMin * 0.10) / 100) * 100);
    const feeUsd = rate > 0 ? Math.round((feeNgn / rate) * 100) / 100 : 0;
    // Package components are resolved server-side from the package record.
    // Only standalone services explicitly selected by the client are sent as service IDs.
    const serviceIds = Array.from(new Set(services.map((service) => service.id)));
    return { services, packages, totalMin, totalMax, feeUsd, feeNgn, valid: feeNgn > 0, serviceIds };
  }, [catalogue, initialServiceIds, initialPackageIds]);

  async function startPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected?.valid || !nameLooksValid || !emailLooksValid || !phoneLooksValid || !paymentTermsAccepted || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const idempotencyKey = typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : "rvz-" + Date.now() + "-" + Math.random().toString(36).slice(2);
      const response = await fetch("/api/v1/consultations/checkout", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
        body: JSON.stringify({ serviceIds: selected.serviceIds, packageIds: initialPackageIds, name: name.trim(), email: email.trim(), phone: phone.trim(), idempotencyKey, commitmentTermsAccepted: paymentTermsAccepted, commitmentTermsVersion: CONSULTATION_COMMITMENT_TERMS_VERSION }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || typeof payload.checkoutUrl !== "string") {
        throw new Error(payload.error?.message ?? "We couldn’t start your payment. Please try again.");
      }
      window.location.assign(payload.checkoutUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn’t start your payment. Please try again.");
      setSubmitting(false);
    }
  }

  if (loading) return <div className="checkout-shell"><p>Preparing your checkout…</p></div>;
  if (!catalogue || !selected || !selected.services.length && !selected.packages.length) return (
    <div className="checkout-shell" role="status">
      <h2>We couldn’t load your selection.</h2>
      <p>Please return to the services catalogue and choose your services again.</p>
      <Link className="button button-dark" href="/services">Back to services</Link>
    </div>
  );
  if (!selected.valid) return (
    <div className="checkout-shell" role="status">
      <h2>Checkout is temporarily unavailable.</h2>
      <p>We need a current USD to NGN reference rate before we can confirm the exact amount. Please try again shortly.</p>
      <Link className="button button-dark" href="/services">Back to services</Link>
    </div>
  );

  const rate = catalogue.exchangeRate?.rate ?? 0;
  const feeUsd = money(selected.feeUsd, "USD");
  const feeNgn = money(selected.feeNgn, "NGN");
  const displayFee = displayCurrency === "USD" ? feeUsd : feeNgn;
  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const nameLooksValid = name.trim().length >= 2 && name.trim().length <= 120;
  const phoneDigits = phone.replace(/\D/g, "");
  const phoneLooksValid = /^\+?[0-9][0-9\s().-]*$/.test(phone.trim()) && phoneDigits.length >= 7 && phoneDigits.length <= 15;
  const displayTotalMin = money(roundDisplayPrice(displayCurrency === "NGN" ? selected.totalMin : selected.totalMin / rate, displayCurrency), displayCurrency);
  const displayTotalMax = money(roundDisplayPrice(displayCurrency === "NGN" ? selected.totalMax : selected.totalMax / rate, displayCurrency), displayCurrency);
  const displayRange = selected.totalMin === selected.totalMax ? displayTotalMin : displayTotalMin + " – " + displayTotalMax;

  return (
    <div className="checkout-standard">
      {showConsent && portalReady && createPortal(
        <div className="consent-backdrop">
          <section className="consent-dialog" role="dialog" aria-modal="true" aria-labelledby="checkout-consent-title">
            <div className="consent-dialog-topline">
              <p className="eyebrow">A QUICK CLARIFICATION</p>
            </div>
            <h2 id="checkout-consent-title">A little about the consultation</h2>
            <p>The next step is a private working session with our team. We’ll take time to understand your goals, clarify what you need, and outline a considered path forward.</p>
            <p>The consultation commitment secures this dedicated session. It is non-refundable and credited toward your agreed project fees if you proceed.</p>
            <div className="consent-actions">
              <Link className="button button-quiet" href={backHref}>Back to starting points</Link>
              <button className="button button-dark" type="button" onClick={() => setShowConsent(false)}>Continue</button>
            </div>
          </section>
        </div>,
        document.body,
      )}
      <div className="checkout-steps" aria-label="Private engagement progress">
        <span className="is-complete"><i aria-hidden="true">✓</i><b>Your starting point</b></span><span className="is-current"><i aria-hidden="true">2</i><b>Private consultation</b></span><span><i aria-hidden="true">3</i><b>Next steps</b></span>
      </div>
      <form className="checkout-standard-grid" onSubmit={startPayment}>
        <div className="checkout-main-column">
          <section className="checkout-card checkout-contact-card" aria-labelledby="checkout-contact-heading">
            <div className="checkout-card-heading"><span className="checkout-step-number">01</span><div><h2 id="checkout-contact-heading">Your contact details</h2><p>Tell us how to reach you about your consultation.</p></div></div>
            <label className="checkout-email-field">Full name<input type="text" name="name" autoComplete="name" required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="Your full name" /></label>
            <label className="checkout-email-field">Email address<input type="email" name="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
            <label className="checkout-email-field">Phone number<input type="tel" name="phone" autoComplete="tel" required minLength={7} maxLength={32} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+234 ..." /></label>
          </section>
          <section className="checkout-card">
            <div className="checkout-card-heading"><span className="checkout-step-number">02</span><div><h2>Reserve your consultation</h2><p>Secure your private consultation session with our team.</p></div></div>
            <div className="checkout-provider-option is-selected">
              <span className="checkout-radio" aria-hidden="true"><i /></span>
              <span className="checkout-provider-copy"><strong>Paystack</strong><small>Secure checkout for cards, bank transfer and USSD</small><small className="checkout-provider-context">For your private consultation—not the full project.</small></span>
              <span className="checkout-provider-due"><small>Due today</small><strong>{displayFee}</strong></span><span className="checkout-provider-wordmark">paystack</span>
            </div>
            <div className="checkout-provider-details">
              <span aria-hidden="true">⌑</span>
              <p>You’ll continue to Paystack’s secure payment page, where the available payment options will be shown for your transaction.</p>
            </div>

          </section>

          <section className="checkout-reassurance checkout-reassurance-standard">
            <span aria-hidden="true">✓</span><p><strong>A considered first step.</strong> This session moves us from an initial direction toward a clearly defined solution. We’ll review your goals, clarify the scope, and outline the next steps together. The consultation commitment is non-refundable and separate from subsequent project fees.</p>
          </section>
          {error && <p className="checkout-error" role="alert">{error}</p>}
          <label className="checkout-terms-acknowledgement">
            <input type="checkbox" checked={paymentTermsAccepted} onChange={(event) => setPaymentTermsAccepted(event.target.checked)} />
            <span>I understand that the consultation commitment is non-refundable and credited toward the agreed project fees if I proceed.</span>
          </label>
          <button className="button button-dark checkout-pay-button" type="submit" disabled={!nameLooksValid || !emailLooksValid || !phoneLooksValid || !paymentTermsAccepted || submitting}>
            {submitting ? "Connecting to Paystack…" : "Book private consultation · " + displayFee} 
          </button>

        </div>

        <aside className="checkout-summary-card">
          <div className="checkout-summary-title"><h2>Your starting point</h2><label className="currency-switcher"><span className="visually-hidden">Display currency</span><select value={displayCurrency} onChange={(event) => setDisplayCurrency(event.target.value as "USD" | "NGN")}><option value="USD">USD ($)</option><option value="NGN">NGN (₦)</option></select></label><Link href={"/services?division=" + (new URLSearchParams(typeof window !== "undefined" ? window.location.search : "").get("division") ?? "all") + "&currency=" + displayCurrency}>Edit</Link></div>
          <p className="checkout-summary-caption">The direction you’ve selected to explore</p>
          <div className="checkout-summary-items">
            {selected.packages.map((item) => <div className="checkout-summary-item" key={item.id}><div><strong>{item.name}</strong><small>{(item.division === "technology" ? "Technology" : "Branding & Identity") + " · " + item.name + " engagement"}</small></div><strong>{money(convertAmount(item.indicativePrice!.min, item.indicativePrice!.currency, displayCurrency, rate), displayCurrency, true)}</strong></div>)}
            {selected.services.map((item) => <div className="checkout-summary-item" key={item.id}><div><strong>{item.name}</strong><small>Selected service</small></div><strong>{money(convertAmount(item.indicativePrice!.min, item.indicativePrice!.currency, displayCurrency, rate), displayCurrency, true)}</strong></div>)}
          </div>
          <div className="checkout-summary-math"><div><span>Selected engagement starting value</span><strong>{displayRange}</strong></div><div><span>Consultation commitment</span><strong>10%</strong></div></div>
          <div className="checkout-summary-due"><span>Private consultation commitment</span><strong>{displayFee}</strong><small>Calculated from the selected engagement starting value of {displayTotalMin}</small></div>
          <p className="checkout-summary-next-step">This step reserves the session where your scope and solution are defined.</p>
        </aside>
      </form>
    </div>
  );
}
