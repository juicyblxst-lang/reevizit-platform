"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";

type Price = { min: number; max: number; currency: "USD" | "NGN" };
type Service = { id: string; name: string; slug: string; summary: string; indicativePrice?: Price };
type Package = { id: string; name: string; summary: string; includedServices: Array<{ id: string; name: string }>; indicativePrice?: Price; discountPercent?: number };
type Catalogue = { services: Service[]; packages: Package[]; exchangeRate: { rate: number; source: string; observedAt: string } | null };

const money = (amount: number, currency: "USD" | "NGN") => new Intl.NumberFormat(currency === "USD" ? "en-US" : "en-NG", {
  style: "currency", currency, maximumFractionDigits: currency === "USD" ? 2 : 0,
}).format(amount);

function convertAmount(amount: number, from: "USD" | "NGN", to: "USD" | "NGN", rate: number) {
  if (from === to) return amount;
  const converted = from === "USD" ? amount * rate : amount / rate;
  return to === "NGN" ? Math.round(converted / 100) * 100 : Math.round(converted * 100) / 100;
}

export function ConsultationCheckout({ initialServiceIds, initialPackageIds, initialCurrency }: { initialServiceIds: string[]; initialPackageIds: string[]; initialCurrency: "USD" | "NGN" }) {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [displayCurrency, setDisplayCurrency] = useState<"USD" | "NGN">(initialCurrency);
  const [showConsent, setShowConsent] = useState(true);
  const [consentChecked, setConsentChecked] = useState(false);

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
    const items = [...services, ...packages];
    const valid = items.length > 0 && items.every((item) => item.indicativePrice?.currency === "USD" && Number.isFinite(item.indicativePrice.min));
    if (!valid) return { services, packages, totalMin: 0, totalMax: 0, feeUsd: 0, feeNgn: 0, valid: false, serviceIds: [] as string[] };
    const totalMin = items.reduce((sum, item) => sum + (item.indicativePrice?.min ?? 0), 0);
    const totalMax = items.reduce((sum, item) => sum + (item.indicativePrice?.max ?? 0), 0);
    const feeUsd = Math.round(totalMin * 10) / 100;
    const feeNgn = catalogue.exchangeRate?.rate ? Math.round((feeUsd * catalogue.exchangeRate.rate) / 100) * 100 : 0;
    const serviceIds = Array.from(new Set([...initialServiceIds, ...packages.flatMap((item) => item.includedServices.map((service) => service.id))]));
    return { services, packages, totalMin, totalMax, feeUsd, feeNgn, valid: Boolean(catalogue.exchangeRate?.rate && feeNgn > 0), serviceIds };
  }, [catalogue, initialServiceIds, initialPackageIds]);

  async function startPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected?.valid || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const idempotencyKey = typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : "rvz-" + Date.now() + "-" + Math.random().toString(36).slice(2);
      const response = await fetch("/api/v1/consultations/checkout", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
        body: JSON.stringify({ serviceIds: selected.serviceIds, packageIds: initialPackageIds, email: email.trim(), idempotencyKey }),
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

  const rate = catalogue.exchangeRate!.rate;
  const totalUsd = selected.totalMin === selected.totalMax ? money(selected.totalMin, "USD") : money(selected.totalMin, "USD") + " – " + money(selected.totalMax, "USD");
  const feeUsd = money(selected.feeUsd, "USD");
  const feeNgn = money(selected.feeNgn, "NGN");
  const displayFee = displayCurrency === "USD" ? feeUsd : feeNgn;
  const displayTotalMin = money(convertAmount(selected.totalMin, "USD", displayCurrency, rate), displayCurrency);
  const displayTotalMax = money(convertAmount(selected.totalMax, "USD", displayCurrency, rate), displayCurrency);
  const displayRange = selected.totalMin === selected.totalMax ? displayTotalMin : displayTotalMin + " – " + displayTotalMax;
  const rateDate = new Date(catalogue.exchangeRate!.observedAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="checkout-standard">
      {showConsent && (
        <div className="consent-backdrop">
          <section className="consent-dialog" role="dialog" aria-modal="true" aria-labelledby="checkout-consent-title">
            <p className="eyebrow">BEFORE YOU PAY</p>
            <h2 id="checkout-consent-title">Please confirm.</h2>
            <p>The 10% consultation commitment is non-refundable. If you proceed with a project, it is credited toward your final agreed price. If you do not proceed, it is forfeited. This is not the full project payment.</p>
            <label className="consent-check"><input type="checkbox" checked={consentChecked} onChange={(event) => setConsentChecked(event.target.checked)} /> I understand and agree.</label>
            <div className="consent-actions">
              <Link className="button button-quiet" href={"/services?currency=" + displayCurrency}>Back to services</Link>
              <button className="button button-dark" type="button" disabled={!consentChecked} onClick={() => setShowConsent(false)}>Agree &amp; continue</button>
            </div>
          </section>
        </div>
      )}
      <div className="checkout-currency-row">
        <span>Display currency</span>
        <label className="currency-switcher"><span className="visually-hidden">Display currency</span>
          <select value={displayCurrency} onChange={(event) => setDisplayCurrency(event.target.value as "USD" | "NGN")}>
            <option value="USD">USD ($)</option>
            <option value="NGN">NGN (₦)</option>
          </select>
        </label>
      </div>
      <div className="checkout-steps" aria-label="Checkout progress">
        <span className="is-complete"><i>1</i> Your selection</span><span className="is-current"><i>2</i> Payment</span><span><i>3</i> Confirmation</span>
      </div>
      <form className="checkout-standard-grid" onSubmit={startPayment}>
        <div className="checkout-main-column">
          <section className="checkout-card">
            <div className="checkout-card-heading"><span className="checkout-step-number">01</span><div><h2>Your payment email</h2><p>Enter the email address you want attached to your Paystack payment and receipt.</p></div></div>
            <label className="checkout-email-field">Email address<input type="email" name="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
          </section>
          <section className="checkout-card">
            <div className="checkout-card-heading"><span className="checkout-step-number">02</span><div><h2>Payment method</h2><p>Choose a secure way to complete your consultation payment.</p></div></div>
            <div className="checkout-provider-option is-selected">
              <span className="checkout-radio" aria-hidden="true"><i /></span>
              <span className="checkout-provider-copy"><strong>Paystack</strong><small>Secure checkout for cards, bank transfer and USSD</small></span>
              <span className="checkout-provider-wordmark">paystack</span>
            </div>
            <div className="checkout-provider-details">
              <span aria-hidden="true">⌑</span>
              <p>You’ll continue to Paystack’s secure payment page, where the available payment options will be shown for your transaction.</p>
            </div>
            <div className="checkout-trust-row"><span>✓ Secure payment</span><span>✓ Payment confirmation</span><span>✓ No full project payment</span></div>
          </section>

          <section className="checkout-reassurance checkout-reassurance-standard">
            <span aria-hidden="true">✓</span><p><strong>Your consultation is the next step.</strong> The 10% commitment secures a conversation with our team to understand your goals, clarify the scope and agree on the right next steps. It is credited toward your final project quotation if you proceed.</p>
          </section>
          {error && <p className="checkout-error" role="alert">{error}</p>}
          <button className="button button-dark checkout-pay-button" type="submit" disabled={submitting}>
            {submitting ? "Connecting to Paystack…" : "Pay securely"} 
          </button>
          <p className="checkout-secure-caption">You’ll review and complete your payment on Paystack. Reevizit does not store your card details.</p>
        </div>

        <aside className="checkout-summary-card">
          <div className="checkout-summary-title"><h2>Order summary</h2><Link href={"/services?currency=" + displayCurrency}>Edit</Link></div>
          <p className="checkout-summary-caption">Your selected services</p>
          <div className="checkout-summary-items">
            {selected.packages.map((item) => <div className="checkout-summary-item" key={item.id}><div><strong>{item.name}</strong><small>Package · {item.includedServices.length} included services</small></div><strong>{money(convertAmount(item.indicativePrice!.min, "USD", displayCurrency, rate), displayCurrency)}</strong></div>)}
            {selected.services.map((item) => <div className="checkout-summary-item" key={item.id}><div><strong>{item.name}</strong><small>Individual service</small></div><strong>{money(convertAmount(item.indicativePrice!.min, "USD", displayCurrency, rate), displayCurrency)}</strong></div>)}
          </div>
          <div className="checkout-summary-math"><div><span>Starting total</span><strong>{displayRange}</strong></div><div><span>Consultation commitment</span><strong>10%</strong></div></div>
          <div className="checkout-summary-due"><span>Due today</span><strong>{displayFee}</strong><small>Based on {displayTotalMin} starting value</small></div>
          <p className="checkout-summary-note checkout-payment-currency-note">Paystack charge: <strong>{feeNgn} (NGN)</strong>. {displayCurrency === "USD" ? "USD is shown as an equivalent at the reference rate." : "The amount above is the NGN charge."}</p>
          <div className="checkout-summary-fx"><span>USD / NGN reference</span><strong>{rate.toLocaleString("en-NG", { maximumFractionDigits: 2 })}</strong><small>{catalogue.exchangeRate!.source} · {rateDate}</small></div>
          <p className="checkout-summary-note">The remaining project cost is discussed and quoted after your consultation. This is not a full project payment.</p>
        </aside>
      </form>
    </div>
  );
}
