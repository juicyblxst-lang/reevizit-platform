"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { CONSULTATION_COMMITMENT_TERMS_VERSION, formatDisplayMoney } from "@reevizit/shared";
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

export function ConsultationCheckout({ initialServiceIds, initialPackageIds, initialPriceSnapshot, retryReference, backHref }: { initialServiceIds: string[]; initialPackageIds: string[]; initialPriceSnapshot: PriceSnapshotLine[]; retryReference: string; backHref: string }) {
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
  const [paymentTermsAccepted, setPaymentTermsAccepted] = useState(false);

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

  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const nameLooksValid = name.trim().length >= 2 && name.trim().length <= 120;
  const phoneDigits = phone.replace(/\D/g, "");
  const phoneLooksValid = /^\+?[0-9][0-9\s().-]*$/.test(phone.trim()) && phoneDigits.length >= 7 && phoneDigits.length <= 15;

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
        if (payload.error?.code !== "PAYSTACK_INITIALIZATION_FAILED") setRecoveryReference(payload.reference);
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

  if (loading) return <div className="checkout-shell checkout-loading" role="status" aria-live="polite"><span className="checkout-loading-mark" aria-hidden="true">R</span><div className="checkout-loading-copy"><strong>Preparing your checkout</strong><span>Loading your selected engagement and details.</span></div><div className="checkout-loading-track" aria-hidden="true"><i /></div></div>;
  if (!catalogue || !selected || (!selected.services.length && !selected.packages.length)) return (
    <div className="checkout-shell" role="status">
      <h2>We couldn’t load your selection.</h2>
      <p>Please return to the services catalogue and choose your services again.</p>
      <Link className="button button-dark" href="/services">Back to services</Link>
    </div>
  );
  if (pricingLoading) return <div className="checkout-shell checkout-loading" role="status" aria-live="polite"><span className="checkout-loading-mark" aria-hidden="true">R</span><div className="checkout-loading-copy"><strong>Confirming your consultation amount</strong><span>Checking the current approved NGN price for your selection.</span></div><div className="checkout-loading-track" aria-hidden="true"><i /></div></div>;
  if (!pricing) return (
    <div className="checkout-shell" role="status">
      <h2>Checkout is not ready for this selection.</h2>
      <p>{pricingError || "We could not confirm an authoritative NGN price for this selection."}</p>
      <p>Only approved NGN catalogue prices can be used to calculate the consultation commitment.</p>
      <Link className="button button-dark" href="/services">Back to services</Link>
    </div>
  );

  const displayAmount = (amountNgn: number) => money(amountNgn, "NGN");
  const displayFee = money(pricing.commitment_fee_ngn, "NGN");

  return (
    <div className="checkout-standard checkout-refined">
      <div className="checkout-steps" aria-label="Checkout progress">
        <span className="is-complete"><i aria-hidden="true">✓</i><b>Selection</b></span>
        <span className="is-current"><i aria-hidden="true">2</i><b>Your details</b></span>
        <span><i aria-hidden="true">3</i><b>Payment</b></span>
      </div>

      <form className="checkout-standard-grid checkout-refined-grid" onSubmit={startPayment}>
        <div className="checkout-main-column">
          <section className="checkout-card checkout-contact-card" aria-labelledby="checkout-contact-heading">
            <div className="checkout-card-heading">
              <span className="checkout-step-number">01</span>
              <div><h2 id="checkout-contact-heading">Your details</h2><p>How should we reach you about your consultation?</p></div>
            </div>
            <div className="checkout-fields-grid">
              <label className="checkout-email-field">Full name<input type="text" name="name" autoComplete="name" required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="Your full name" /></label>
              <label className="checkout-email-field">Email address<input type="email" name="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
              <label className="checkout-email-field checkout-field-wide">Phone number<input type="tel" name="phone" autoComplete="tel" required minLength={7} maxLength={32} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+234 ..." /></label>
            </div>
          </section>

          <section className="checkout-card" aria-labelledby="checkout-brief-heading">
            <div className="checkout-card-heading">
              <span className="checkout-step-number">02</span>
              <div><h2 id="checkout-brief-heading">Tell us about your project</h2><p>A short brief helps our team prepare for a useful first conversation.</p></div>
            </div>
            <label className="checkout-email-field">Project brief
              <textarea name="brief" required minLength={20} maxLength={5000} rows={5} value={brief} onChange={(event) => setBrief(event.target.value)} placeholder="What are you looking to build, establish or improve?" />
            </label>
            <div className="checkout-brief-meta"><small>Minimum 20 characters</small><small>{brief.trim().length.toLocaleString("en-NG")}/5,000</small></div>
          </section>

          <section className="checkout-card checkout-payment-card" aria-labelledby="checkout-payment-heading">
            <div className="checkout-card-heading">
              <span className="checkout-step-number">03</span>
              <div><h2 id="checkout-payment-heading">Secure your consultation</h2><p>Your commitment is payable in naira and processed securely by Paystack.</p></div>
            </div>
            <div className="checkout-provider-option is-selected">
              <span className="checkout-radio" aria-hidden="true"><i /></span>
              <span className="checkout-provider-copy"><strong>Paystack</strong><small>Cards, bank transfer and USSD</small></span>
              <span className="checkout-provider-due"><small>Pay today</small><strong>{displayFee}</strong></span>
              <span className="checkout-provider-wordmark">paystack</span>
            </div>
            <p className="checkout-payment-note">You’ll continue to Paystack to complete your payment. Your charge is fixed in NGN.</p>
          </section>

          {priceChanges.length > 0 && (
            <section className="checkout-card checkout-price-change" role="alert" aria-labelledby="checkout-price-change-heading">
              <h2 id="checkout-price-change-heading">Your selection has changed</h2>
              <p>Catalogue pricing changed since you made your selection. Review the update before continuing.</p>
              {priceChanges.map(({ previous, current }) => (
                <p key={previous.id}>
                  <strong>{catalogue.packages.find((item) => item.id === previous.id)?.name ?? catalogue.services.find((item) => item.id === previous.id)?.name ?? "Selected item"}</strong>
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

          <div className="checkout-finalize">
            {error && (
              <div className="checkout-error" role="alert">
                <p>{error}</p>
                {recoveryReference && <Link className="checkout-confirmation-back" href={"/checkout/confirmation?reference=" + encodeURIComponent(recoveryReference)}>Check payment status</Link>}
              </div>
            )}
            <label className="checkout-terms-acknowledgement">
              <input type="checkbox" checked={paymentTermsAccepted} onChange={(event) => setPaymentTermsAccepted(event.target.checked)} />
              <span>I understand that the consultation commitment is non-refundable and will be credited toward the agreed project fees if I proceed. <Link href="/policies/terms-of-service">Terms apply.</Link></span>
            </label>
            <button className="button button-dark checkout-pay-button" type="submit" disabled={!nameLooksValid || !emailLooksValid || !phoneLooksValid || brief.trim().length < 20 || brief.trim().length > 5000 || (priceChanges.length > 0 && !priceAcknowledged) || !paymentTermsAccepted || submitting}>
              {submitting ? "Connecting to Paystack…" : "Secure consultation · " + displayFee}
            </button>
            <p className="checkout-final-note">Your selection, brief and confirmed price are saved with your consultation request.</p>
          </div>
        </div>

        <aside className="checkout-summary-card checkout-summary-refined" aria-label="Order summary">
          <div className="checkout-summary-title"><div><p className="eyebrow">YOUR SELECTION</p><h2>Your starting point</h2></div><Link href={"/services?division=" + (new URLSearchParams(typeof window !== "undefined" ? window.location.search : "").get("division") ?? "all")}>Edit</Link></div>
          <p className="checkout-summary-caption">The engagement you’ve selected</p>
          <div className="checkout-summary-items">
            {selected.packages.map((item) => {
              const line = pricing.packages.find((entry) => entry.id === item.id);
              return (
                <div className="checkout-summary-item checkout-summary-item-refined" key={item.id}>
                  <div><strong>{item.name}</strong><small>{item.division === "technology" ? "Technology engagement" : "Design engagement"}</small></div>
                  <strong>{line ? displayAmount(line.amount_ngn) : "—"}</strong>
                  {item.includedServices.length > 0 && (
                    <details className="checkout-inclusions">
                      <summary>View included services <span aria-hidden="true">＋</span></summary>
                      <ul>{item.includedServices.map((service) => <li key={service.id}>{service.name}</li>)}</ul>
                    </details>
                  )}
                </div>
              );
            })}
            {selected.services.map((item) => {
              const line = pricing.services.find((entry) => entry.id === item.id);
              return <div className="checkout-summary-item checkout-summary-item-refined" key={item.id}><div><strong>{item.name}</strong><small>Selected service</small></div><strong>{line ? displayAmount(line.amount_ngn) : "—"}</strong></div>;
            })}
          </div>
          <div className="checkout-summary-math">
            <div><span>Engagement starting value</span><strong>{displayAmount(pricing.starting_value_ngn)}</strong></div>
            <div><span>Consultation commitment</span><strong>10%</strong></div>
          </div>
          <div className="checkout-summary-due">
            <span>Due today</span>
            <strong>{displayFee}</strong>
            <small>Calculated from your confirmed NGN engagement value. This is the consultation commitment, not the full project fee.</small>
          </div>
          <details className="checkout-summary-explainer">
            <summary>What does this payment cover?</summary>
            <p>It secures your private consultation. If you proceed, the commitment is credited toward the agreed project fees.</p>
          </details>
        </aside>
      </form>
    </div>
  );
}
