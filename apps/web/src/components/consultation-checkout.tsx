"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CONSULTATION_COMMITMENT_TERMS_VERSION, formatDisplayMoney, roundDisplayPrice } from "@reevizit/shared";
import { clearCheckoutIdempotencyKey, getOrCreateCheckoutIdempotencyKey, rememberCheckoutIdempotencyReference } from "../lib/checkout-idempotency.js";

type Price = { min: number; max: number; currency: "USD" | "NGN" };
type Service = { id: string; name: string; slug: string; summary: string; indicativePrice?: Price };
type Package = { id: string; division: "design" | "technology"; name: string; summary: string; includedServices: Array<{ id: string; name: string }>; componentServiceIds?: string[]; indicativePrice?: Price; discountPercent?: number };
type Catalogue = { services: Service[]; packages: Package[]; exchangeRate: { rate: number; source: string; observedAt: string } | null };
type PricingLine = { id: string; name: string; currency: "NGN"; amount_ngn: number; amount_max_ngn?: number; pricing_source?: "package" | "components" };
type Pricing = { currency: "NGN"; starting_value_ngn: number; commitment_rate: number; commitment_fee_ngn: number; services: PricingLine[]; packages: PricingLine[] };
type PriceSnapshotLine = { id: string; min: number; max: number; currency: "NGN" | "USD" };
type PriceChange = { previous: PriceSnapshotLine; current?: PriceSnapshotLine };

const money = (amount: number, currency: "USD" | "NGN", price = false) => formatDisplayMoney(amount, currency, { price });

export function ConsultationCheckout({ initialServiceIds, initialPackageIds, initialCurrency, initialPriceSnapshot, retryReference, backHref }: { initialServiceIds: string[]; initialPackageIds: string[]; initialCurrency: "USD" | "NGN"; initialPriceSnapshot: PriceSnapshotLine[]; retryReference: string; backHref: string }) {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [pricing, setPricing] = useState<Pricing | null>(null);
  const [pricingLoading, setPricingLoading] = useState(true);
  const [pricingError, setPricingError] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [recoveryReference, setRecoveryReference] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [brief, setBrief] = useState("");
  const [idempotencyState, setIdempotencyState] = useState<{ fingerprint: string; key: string }>({ fingerprint: "", key: "" });
  const [priceAcknowledged, setPriceAcknowledged] = useState(false);
  const [displayCurrency, setDisplayCurrency] = useState<"USD" | "NGN">(initialCurrency);
  const [showConsent, setShowConsent] = useState(true);
  const [paymentTermsAccepted, setPaymentTermsAccepted] = useState(false);
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!retryReference) return;
    try {
      const stored = window.sessionStorage.getItem("reevizit:consultation-checkout:draft:" + retryReference);
      if (!stored) return;
      const draft = JSON.parse(stored);
      if (typeof draft.name === "string") setName(draft.name);
      if (typeof draft.email === "string") setEmail(draft.email);
      if (typeof draft.phone === "string") setPhone(draft.phone);
      if (typeof draft.brief === "string") setBrief(draft.brief);
    } catch {
      try {
        window.sessionStorage.removeItem("reevizit:consultation-checkout:draft:" + retryReference);
      } catch {
        // Draft restoration is optional when browser storage is unavailable.
      }
    }
  }, [retryReference]);

  useEffect(() => {
    if (catalogue && (!catalogue.exchangeRate || catalogue.exchangeRate.rate <= 0) && displayCurrency === "USD") {
      setDisplayCurrency("NGN");
    }
  }, [catalogue, displayCurrency]);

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
    // Package components are resolved by the backend. Only standalone selections
    // are passed as service IDs, so they are not priced twice.
    const serviceIds = Array.from(new Set(services.map((service) => service.id)));
    return { services, packages, serviceIds };
  }, [catalogue, initialServiceIds, initialPackageIds]);

  const priceChanges = useMemo<PriceChange[]>(() => {
    if (!catalogue || initialPriceSnapshot.length === 0) return [];
    const currentItems = new Map<string, PriceSnapshotLine>();
    for (const item of [...catalogue.services, ...catalogue.packages]) {
      if (item.indicativePrice) {
        currentItems.set(item.id, {
          id: item.id,
          min: item.indicativePrice.min,
          max: item.indicativePrice.max,
          currency: item.indicativePrice.currency,
        });
      }
    }
    return initialPriceSnapshot.flatMap((previous) => {
      const current = currentItems.get(previous.id);
      return !current || current.min !== previous.min || current.max !== previous.max || current.currency !== previous.currency
        ? [{ previous, current }]
        : [];
    });
  }, [catalogue, initialPriceSnapshot]);

  useEffect(() => {
    if (!selected) return;
    if (!selected.services.length && !selected.packages.length) {
      setPricing(null);
      setPricingError("Choose at least one service or package.");
      setPricingLoading(false);
      return;
    }
    let active = true;
    setPricingLoading(true);
    setPricingError("");
    setPricing(null);
    fetch("/api/v1/consultations/pricing", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serviceIds: selected.serviceIds, packageIds: initialPackageIds }),
      cache: "no-store",
    })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.pricing) {
          throw new Error(payload.error?.message ?? "This selection is not ready for checkout.");
        }
        return payload.pricing as Pricing;
      })
      .then((value) => { if (active) setPricing(value); })
      .catch((cause) => {
        if (active) setPricingError(cause instanceof Error ? cause.message : "We could not confirm this selection's price.");
      })
      .finally(() => { if (active) setPricingLoading(false); });
    return () => { active = false; };
  }, [selected, initialPackageIds]);

  async function startPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !pricing || !nameLooksValid || !emailLooksValid || !phoneLooksValid || brief.trim().length < 20 || brief.trim().length > 5000 || (priceChanges.length > 0 && !priceAcknowledged) || !paymentTermsAccepted || submitting) return;
    setSubmitting(true);
    setError("");
    setRecoveryReference("");
    try {
      const identity = await getOrCreateCheckoutIdempotencyKey({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        brief: brief.trim(),
        serviceIds: [...selected.serviceIds].sort(),
        packageIds: [...initialPackageIds].sort(),
        expectedPricingSnapshot: pricing,
        commitmentTermsAccepted: true,
        commitmentTermsVersion: CONSULTATION_COMMITMENT_TERMS_VERSION,
      }, retryReference, idempotencyState);
      const requestKey = identity.key;
      setIdempotencyState({ fingerprint: identity.fingerprint, key: requestKey });
      const response = await fetch("/api/v1/consultations/checkout", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": requestKey },
        body: JSON.stringify({ serviceIds: selected.serviceIds, packageIds: initialPackageIds, name: name.trim(), email: email.trim(), phone: phone.trim(), brief: brief.trim(), expectedPricingSnapshot: pricing, idempotencyKey: requestKey, commitmentTermsAccepted: paymentTermsAccepted, commitmentTermsVersion: CONSULTATION_COMMITMENT_TERMS_VERSION }),
      });
      const payload = await response.json().catch(() => ({}));
      if (typeof payload.reference === "string") {
        rememberCheckoutIdempotencyReference(payload.reference, identity.storageKey);
        if (payload.error?.code !== "PAYSTACK_INITIALIZATION_FAILED") {
          setRecoveryReference(payload.reference);
        }
        try {
          window.sessionStorage.setItem(
            "reevizit:consultation-checkout:draft:" + payload.reference,
            JSON.stringify({ name: name.trim(), email: email.trim(), phone: phone.trim(), brief: brief.trim() })
          );
        } catch {
          // Draft restoration is optional; the server-side checkout remains authoritative.
        }
      }
      if (!response.ok || typeof payload.checkoutUrl !== "string") {
        if (payload.error?.code === "PAYMENT_ATTEMPT_NOT_REUSABLE" || payload.error?.code === "PAYSTACK_INITIALIZATION_FAILED") {
          clearCheckoutIdempotencyKey(identity.storageKey);
          if (typeof payload.reference === "string") {
            // A definitive provider rejection is safe to retry with a new key.
            try {
              window.sessionStorage.removeItem("reevizit:consultation-checkout:idempotency-reference:v2:" + payload.reference);
            } catch {
              // Browser storage cleanup is best-effort.
            }
          }
          setRecoveryReference("");
          setIdempotencyState({ fingerprint: "", key: "" });
        }
        const errorMessage = payload.error?.message ?? "We couldn’t start your payment. Please try again.";
        throw new Error(typeof payload.reference === "string" ? errorMessage + " Payment reference: " + payload.reference : errorMessage);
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
  if (pricingLoading) return <div className="checkout-shell"><p>Confirming your NGN consultation amount…</p></div>;
  if (!pricing) return (
    <div className="checkout-shell" role="status">
      <h2>Checkout is not ready for this selection.</h2>
      <p>{pricingError || "We could not confirm an authoritative NGN price for this selection."}</p>
      <p>Only approved NGN catalogue prices can be used to calculate the consultation commitment.</p>
      <Link className="button button-dark" href="/services">Back to services</Link>
    </div>
  );

  const rate = catalogue.exchangeRate?.rate ?? 0;
  const displayAmount = (amountNgn: number) => displayCurrency === "USD" && rate > 0
    ? money(roundDisplayPrice(amountNgn / rate, "USD"), "USD", true)
    : money(amountNgn, "NGN");
  const displayFee = displayCurrency === "USD" && rate > 0
    ? money(roundDisplayPrice(pricing.commitment_fee_ngn / rate, "USD"), "USD", true)
    : money(pricing.commitment_fee_ngn, "NGN");
  const displayTotal = displayAmount(pricing.starting_value_ngn);
  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const nameLooksValid = name.trim().length >= 2 && name.trim().length <= 120;
  const phoneDigits = phone.replace(/\D/g, "");
  const phoneLooksValid = /^\+?[0-9][0-9\s().-]*$/.test(phone.trim()) && phoneDigits.length >= 7 && phoneDigits.length <= 15;
  const displayRange = displayTotal;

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
          <section className="checkout-card" aria-labelledby="checkout-brief-heading">
            <div className="checkout-card-heading"><span className="checkout-step-number">02</span><div><h2 id="checkout-brief-heading">Tell us about your project</h2><p>Share what you are building, what you need, and the outcome you want to achieve.</p></div></div>
            <label className="checkout-email-field">Project brief
              <textarea name="brief" required minLength={20} maxLength={5000} rows={6} value={brief} onChange={(event) => setBrief(event.target.value)} placeholder="Describe your project, goals, current situation and what you want Reevizit to help you achieve." />
            </label>
            <small>{brief.trim().length}/5000 characters · Minimum 20</small>
          </section>
          <section className="checkout-card">
            <div className="checkout-card-heading"><span className="checkout-step-number">03</span><div><h2>Reserve your consultation</h2><p>Secure your private consultation session with our team.</p></div></div>
            <div className="checkout-provider-option is-selected">
              <span className="checkout-radio" aria-hidden="true"><i /></span>
              <span className="checkout-provider-copy"><strong>Paystack</strong><small>Secure checkout for cards, bank transfer and USSD</small><small className="checkout-provider-context">For your private consultation—not the full project.</small></span>
              <span className="checkout-provider-due"><small>Due today</small><strong>{displayFee}</strong></span><span className="checkout-provider-wordmark">paystack</span>
            </div>
            <div className="checkout-provider-details">
              <span aria-hidden="true">⌑</span>
              <p>You’ll continue to Paystack’s secure payment page. The amount charged is fixed in NGN; changing the display currency does not change your payment.</p>
            </div>

          </section>

          <section className="checkout-reassurance checkout-reassurance-standard">
            <span aria-hidden="true">✓</span><p><strong>A considered first step.</strong> This session moves us from an initial direction toward a clearly defined solution. We’ll review your goals, clarify the scope, and outline the next steps together. The consultation commitment is non-refundable and separate from subsequent project fees.</p>
          </section>
          {priceChanges.length > 0 && (
            <section className="checkout-card" role="alert" aria-labelledby="checkout-price-change-heading">
              <h2 id="checkout-price-change-heading">Your selection has changed</h2>
              <p>One or more catalogue prices changed since you made your selection. Review the updated prices before continuing.</p>
              {priceChanges.map(({ previous, current }) => (
                <p key={previous.id}>
                  <strong>{catalogue?.packages.find((item) => item.id === previous.id)?.name ?? catalogue?.services.find((item) => item.id === previous.id)?.name ?? "Selected item"}</strong>
                  {" · "}{money(previous.min, previous.currency, true)}
                  {" → "}{current ? money(current.min, current.currency, true) : "No longer available"}
                </p>
              ))}
              <label className="checkout-terms-acknowledgement">
                <input type="checkbox" checked={priceAcknowledged} onChange={(event) => setPriceAcknowledged(event.target.checked)} />
                <span>I acknowledge the updated catalogue pricing and want to continue with the revised amount.</span>
              </label>
            </section>
          )}
          {error && (
            <div className="checkout-error" role="alert">
              <p>{error}</p>
              {recoveryReference && (
                <Link className="checkout-confirmation-back" href={"/checkout/confirmation?reference=" + encodeURIComponent(recoveryReference)}>
                  Check payment status
                </Link>
              )}
            </div>
          )}
          <label className="checkout-terms-acknowledgement">
            <input type="checkbox" checked={paymentTermsAccepted} onChange={(event) => setPaymentTermsAccepted(event.target.checked)} />
            <span>I understand that the consultation commitment is non-refundable and credited toward the agreed project fees if I proceed.</span>
          </label>
          <button className="button button-dark checkout-pay-button" type="submit" disabled={!nameLooksValid || !emailLooksValid || !phoneLooksValid || brief.trim().length < 20 || brief.trim().length > 5000 || (priceChanges.length > 0 && !priceAcknowledged) || !paymentTermsAccepted || submitting}>
            {submitting ? "Connecting to Paystack…" : "Book private consultation · " + displayFee} 
          </button>

        </div>

        <aside className="checkout-summary-card">
          <div className="checkout-summary-title"><h2>Your starting point</h2><label className="currency-switcher"><span className="visually-hidden">Display currency</span><select value={displayCurrency} onChange={(event) => setDisplayCurrency(event.target.value as "USD" | "NGN")}><option value="USD" disabled={!rate}>USD ($)</option><option value="NGN">NGN (₦)</option></select></label><Link href={"/services?division=" + (new URLSearchParams(typeof window !== "undefined" ? window.location.search : "").get("division") ?? "all") + "&currency=" + displayCurrency}>Edit</Link></div>
          <p className="checkout-summary-caption">The direction you’ve selected to explore</p>
          <div className="checkout-summary-items">
            {selected.packages.map((item) => {
              const line = pricing.packages.find((entry) => entry.id === item.id);
              return <div className="checkout-summary-item" key={item.id}><div><strong>{item.name}</strong><small>{(item.division === "technology" ? "Technology" : "Branding & Identity") + " · " + item.name + " engagement"}</small></div><strong>{line ? displayAmount(line.amount_ngn) : "—"}</strong></div>;
            })}
            {selected.services.map((item) => {
              const line = pricing.services.find((entry) => entry.id === item.id);
              return <div className="checkout-summary-item" key={item.id}><div><strong>{item.name}</strong><small>Selected service</small></div><strong>{line ? displayAmount(line.amount_ngn) : "—"}</strong></div>;
            })}
          </div>
          <div className="checkout-summary-math"><div><span>Selected engagement starting value</span><strong>{displayRange}</strong></div><div><span>Consultation commitment</span><strong>10%</strong></div></div>
          <div className="checkout-summary-due"><span>Private consultation commitment</span><strong>{displayFee}</strong><small>Calculated from the authoritative NGN starting value of {money(pricing.starting_value_ngn, "NGN")}. Paystack will charge the exact NGN commitment.</small></div>
          <p className="checkout-summary-next-step">This step reserves the session where your scope and solution are defined.</p>
        </aside>
      </form>
    </div>
  );
}
