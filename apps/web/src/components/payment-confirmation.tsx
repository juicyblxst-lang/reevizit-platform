"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Receipt = {
  receiptNumber: string;
  invoiceNumber: string | null;
  projectNumber: string | null;
  consultationReference: string | null;
  amount: number;
  currency: string;
  commitmentFeeUsd?: number;
  startingValueUsd?: number;
  paidAt: string | null;
  services: string[];
  packages: string[];
};
type Result = {
  status: "loading" | "confirmed" | "processing" | "review_required" | "failed" | "error";
  reference: string;
  receipt?: Receipt | null;
};

const WHATSAPP_NUMBER = "2349133072627";

const formatMoney = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);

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
      .then((data) => {
        if (active) setResult({
          status: data.status ?? "processing",
          reference,
          receipt: data.status === "confirmed" ? data.receipt ?? null : null,
        });
      })
      .catch(() => { if (active) setResult({ status: "error", reference }); });
    return () => { active = false; };
  }, [reference]);

  const whatsappMessage = useMemo(() => {
    const receipt = result.receipt;
    if (!receipt) return "";
    const selected = [
      ...receipt.packages.map((name) => "Package: " + name),
      ...receipt.services.map((name) => "Service: " + name),
    ];
    return [
      "Hi Reevizit,",
      "",
      "I've paid the non-refundable consultation commitment fee and would like to schedule my consultation.",
      "",
      "PAYMENT RECEIPT",
      "Receipt number: " + receipt.receiptNumber,
      "Payment reference: " + result.reference,
      "Amount received: " + formatMoney(receipt.amount, receipt.currency),
      "Payment status: PAID",
      "Payment method: Paystack",
      receipt.paidAt ? "Date paid: " + new Date(receipt.paidAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "",
      receipt.projectNumber ? "Project reference: " + receipt.projectNumber : "",
      receipt.consultationReference ? "Consultation reference: " + receipt.consultationReference : "",
      "",
      "SELECTED PACKAGE(S) AND SERVICE(S)",
      ...(selected.length ? selected : ["Details available on request"]),
      "",
      "Please let me know the next steps for scheduling my consultation.",
      "",
      "Thank you.",
    ].filter((line) => line !== "").join("\n");
  }, [result.receipt, result.reference]);

  const whatsappUrl = whatsappMessage
    ? "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(whatsappMessage)
    : "";

  if (result.status === "loading") return <div className="checkout-shell"><p>Verifying your payment with Paystack…</p></div>;
  if (result.status === "confirmed") return (
    <div className="checkout-shell checkout-confirmation">
      <span className="checkout-confirmation-icon">✓</span>
      <p className="eyebrow">PAYMENT CONFIRMED</p>
      <h2>Your consultation commitment is secured.</h2>
      <p>We’ve confirmed your non-refundable commitment payment. Send your receipt to our team on WhatsApp so we can arrange your consultation. If we agree to proceed with a project, this payment will be credited toward the agreed project budget.</p>
      {result.receipt ? (
        <section className="checkout-card" aria-label="Payment receipt">
          <div className="checkout-card-heading">
            <span className="checkout-step-number">✓</span>
            <div><h2>Payment receipt</h2><p>Your verified payment details</p></div>
          </div>
          <div className="checkout-summary-math">
            <div><span>Official receipt number</span><strong>{result.receipt.receiptNumber}</strong></div>
            {result.receipt.invoiceNumber && <div><span>Invoice number</span><strong>{result.receipt.invoiceNumber}</strong></div>}
            <div><span>Amount received</span><strong>{formatMoney(result.receipt.amount, result.receipt.currency)}</strong></div>
            {result.receipt.commitmentFeeUsd != null && <div><span>Commitment credit if project proceeds</span><strong>{formatMoney(result.receipt.commitmentFeeUsd, "USD")}</strong></div>}
            {result.receipt.startingValueUsd != null && <div><span>Selected work starting value</span><strong>{formatMoney(result.receipt.startingValueUsd, "USD")}</strong></div>}
            <div><span>Payment method</span><strong>Paystack</strong></div>
            <div><span>Payment status</span><strong>PAID</strong></div>
            {result.receipt.paidAt && <div><span>Date paid</span><strong>{new Date(result.receipt.paidAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</strong></div>}
            {result.receipt.projectNumber && <div><span>Project</span><strong>{result.receipt.projectNumber}</strong></div>}
            {result.receipt.consultationReference && <div><span>Consultation reference</span><strong>{result.receipt.consultationReference}</strong></div>}
            <div><span>Payment reference</span><strong>{result.reference}</strong></div>
          </div>
          {(result.receipt.packages.length > 0 || result.receipt.services.length > 0) && (
            <div className="checkout-summary-items">
              {result.receipt.packages.map((name) => <div className="checkout-summary-item" key={"package-" + name}><strong>{name}</strong><small>Selected package</small></div>)}
              {result.receipt.services.map((name) => <div className="checkout-summary-item" key={"service-" + name}><strong>{name}</strong><small>Selected service</small></div>)}
            </div>
          )}
        </section>
      ) : (
        <p>Your payment is verified. Your receipt details are still being prepared; you can still contact the team using your payment reference.</p>
      )}
      {result.receipt && <a className="button button-light" href={"/api/v1/payments/receipt?reference=" + encodeURIComponent(result.reference)} target="_blank" rel="noopener noreferrer">Download official receipt <span aria-hidden="true">↓</span></a>}
      {whatsappUrl ? (
        <a className="button button-dark" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
          Continue to WhatsApp <span aria-hidden="true">↗</span>
        </a>
      ) : (
        <a className="button button-dark" href={"https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent("Hi Reevizit, my payment was confirmed. My payment reference is " + result.reference + ". I'd like to schedule my consultation.")} target="_blank" rel="noopener noreferrer">
          Contact Reevizit on WhatsApp <span aria-hidden="true">↗</span>
        </a>
      )}
      <small>WhatsApp will open with your receipt and selected services ready. Review the message and tap Send to reach our team.</small>
      <Link className="checkout-confirmation-back" href="/">Back to Reevizit</Link>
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
