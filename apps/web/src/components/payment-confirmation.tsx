"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Result = { status: "loading" | "confirmed" | "processing" | "review_required" | "failed" | "error"; reference: string };

export function PaymentConfirmation({ reference }: { reference: string }) {
  const [result, setResult] = useState<Result>({ status: "loading", reference });
  useEffect(() => {
    let active = true;
    if (!reference) { setResult({ status: "error", reference: "" }); return; }
    fetch("/api/v1/payments/verify?reference=" + encodeURIComponent(reference), { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error?.message ?? "Payment verification is not available yet.");
        return data;
      })
      .then((data) => { if (active) setResult({ status: data.status ?? "processing", reference }); })
      .catch(() => { if (active) setResult({ status: "error", reference }); });
    return () => { active = false; };
  }, [reference]);

  if (result.status === "loading") return <div className="checkout-shell"><p>Verifying your payment with Paystack…</p></div>;
  if (result.status === "confirmed") return (
    <div className="checkout-shell checkout-confirmation">
      <span className="checkout-confirmation-icon">✓</span>
      <p className="eyebrow">PAYMENT CONFIRMED</p>
      <h2>Your consultation is secured.</h2>
      <p>We’ve confirmed your payment and recorded your consultation request. The Reevizit team will follow up using the contact details you provided.</p>
      <small>Payment reference: {reference}</small>
      <Link className="button button-dark" href="/">Back to Reevizit</Link>
    </div>
  );
  const pending = result.status === "processing" || result.status === "review_required" || result.status === "error";
  return (
    <div className="checkout-shell checkout-confirmation">
      <span className="checkout-confirmation-icon">…</span>
      <p className="eyebrow">PAYMENT STATUS</p>
      <h2>{result.status === "failed" ? "Payment wasn’t completed." : "We’re still confirming your payment."}</h2>
      <p>{result.status === "failed" ? "No successful payment has been recorded for this reference. You can return to checkout and try again." : "Paystack has returned you to Reevizit, but we haven’t recorded a final confirmation yet. Please retry verification in a moment before making another payment."}</p>
      {reference && <small>Payment reference: {reference}</small>}
      <button className="button button-dark" type="button" onClick={() => window.location.reload()}>{pending ? "Check payment again" : "Refresh status"}</button>
      <Link href="/services" className="checkout-confirmation-back">Return to services</Link>
    </div>
  );
}
