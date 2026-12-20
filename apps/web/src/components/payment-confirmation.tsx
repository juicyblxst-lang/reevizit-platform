"use client";

import Link from "next/link";
import { formatDisplayMoney } from "@reevizit/shared";
import { clearCheckoutIdempotencyForReference } from "../lib/checkout-idempotency.js";
import { useEffect, useMemo, useState } from "react";

type Receipt = {
  receiptNumber: string;
  invoiceNumber: string | null;
  projectNumber: string | null;
  consultationReference: string | null;
  amount: number;
  currency: string;
  isConsultationPayment?: boolean;
  startingValueAmount?: number | null;
  startingValueCurrency?: string | null;
  paidAt: string | null;
  services: string[];
  packages: string[];
};
type Result = {
  status: "loading" | "confirmed" | "processing" | "review_required" | "failed" | "error";
  reference: string;
  receipt?: Receipt | null;
  retryCheckoutUrl?: string | null;
};

const WHATSAPP_NUMBER = "2349133072627";

const formatMoney = (amount: number, currency: string) => formatDisplayMoney(amount, currency);

export function PaymentConfirmation({ reference }: { reference: string }) {
  const [result, setResult] = useState<Result>({ status: "loading", reference });
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    if (!reference) { setResult({ status: "error", reference: "" }); return; }

    const verify = async () => {
      attempts += 1;
      try {
        const response = await fetch("/api/v1/payments/verify?reference=" + encodeURIComponent(reference), { cache: "no-store" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok && response.status !== 202) {
          throw new Error(data.error?.message ?? "Payment verification is not available yet.");
        }
        const status = data.status ?? "processing";
        const receipt = status === "confirmed" ? data.receipt ?? null : null;
        const retryCheckoutUrl = typeof data.retryCheckoutUrl === "string" && data.retryCheckoutUrl.startsWith("/checkout?")
          ? data.retryCheckoutUrl : null;

        if (active) setResult({ status, reference, receipt, retryCheckoutUrl });
        if (status === "confirmed" || status === "failed") {
          clearCheckoutIdempotencyForReference(reference);
        }
        if (status === "confirmed") {
          try {
            window.sessionStorage.removeItem("reevizit:consultation-checkout:idempotency:v1");
            window.sessionStorage.removeItem("reevizit:consultation-checkout:draft:" + reference);
          } catch {
            // Receipt confirmation must remain successful if browser storage is unavailable.
          }
        }
        const needsAnotherCheck = status === "processing" || status === "review_required" ||
          (status === "confirmed" && !receipt);
        if (active && needsAnotherCheck && attempts < 9) {
          timer = setTimeout(verify, 3000);
        }
      } catch {
        if (active && attempts < 4) {
          timer = setTimeout(verify, 3000);
        } else if (active) {
          setResult({ status: "error", reference });
        }
      }
    };

    void verify();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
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
      "I've paid the consultation commitment fee and would like to schedule my consultation.",
      "",
      "PAYMENT RECEIPT",
      "Receipt number: " + receipt.receiptNumber,
      "Payment reference: " + result.reference,
      ...(receipt.isConsultationPayment && receipt.startingValueAmount != null
        ? ["Selected work starting value (catalogue estimate): " + formatMoney(receipt.startingValueAmount, receipt.startingValueCurrency ?? receipt.currency)]
        : []),
      ...(receipt.isConsultationPayment
        ? ["Consultation commitment fee paid (10%): " + formatMoney(receipt.amount, receipt.currency)]
        : ["Amount received: " + formatMoney(receipt.amount, receipt.currency)]),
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
      <p className="eyebrow">CONSULTATION CONFIRMED</p>
      <h2>Your next step starts here.</h2>
      <p>Your consultation commitment has been received and your selected direction is on record. Send your receipt to our team on WhatsApp so we can review your brief and coordinate the consultation.</p>
      {result.receipt ? (
        <section className="checkout-card" aria-label="Payment receipt">
          <div className="checkout-card-heading">
            <div><h2>Receipt for your consultation</h2></div>
          </div>
          <div className="checkout-summary-math">
            <div><span>Official receipt number</span><strong>{result.receipt.receiptNumber}</strong></div>
            {result.receipt.isConsultationPayment && result.receipt.startingValueAmount != null && <div><span>Selected work starting value</span><strong>{formatMoney(result.receipt.startingValueAmount, result.receipt.startingValueCurrency ?? result.receipt.currency)}</strong></div>}
            <div><span>{result.receipt.isConsultationPayment ? "Commitment fee paid" : "Amount received"}</span><strong>{formatMoney(result.receipt.amount, result.receipt.currency)}</strong></div>
            {result.receipt.paidAt && <div><span>Date paid</span><strong>{new Date(result.receipt.paidAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</strong></div>}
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
      <div className="payment-confirmation-actions">
        {result.receipt && <a className="button button-light" href={"/api/v1/payments/receipt?reference=" + encodeURIComponent(result.reference)} target="_blank" rel="noopener noreferrer">Download receipt</a>}
        {whatsappUrl ? (
          <a className="button button-dark" href={whatsappUrl} target="_blank" rel="noopener noreferrer">Continue to WhatsApp</a>
        ) : (
          <a className="button button-dark" href={"https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent("Hi Reevizit, my payment was confirmed. My payment reference is " + result.reference + ". I'd like to schedule my consultation.")} target="_blank" rel="noopener noreferrer">Continue to WhatsApp</a>
        )}
      </div>
    </div>
  );
  const pending = result.status === "processing" || result.status === "review_required" || result.status === "error";
  return (
    <div className="checkout-shell checkout-confirmation">
      <span className="checkout-confirmation-icon">…</span>
      <p className="eyebrow">PAYMENT STATUS</p>
      <h2>{result.status === "failed" ? "Payment wasn’t completed." : result.status === "review_required" ? "Your payment needs a manual review." : "We’re still confirming your payment."}</h2>
      <p>{result.status === "failed"
        ? "No successful payment has been recorded for this reference. You can return to checkout and try again."
        : result.status === "review_required"
          ? "We’ve held this payment for a reconciliation check. Please do not make another payment. Contact Reevizit and share the payment reference below."
          : "Paystack has returned you to Reevizit, but we haven’t recorded a final confirmation yet. Please retry verification in a moment before making another payment."}</p>
      {reference && <small>Payment reference: {reference}</small>}
      <button className="button button-dark" type="button" onClick={() => window.location.reload()}>{pending ? "Check payment again" : "Refresh status"}</button>
      {result.status === "failed" && result.retryCheckoutUrl ? (
        <Link href={result.retryCheckoutUrl} className="checkout-confirmation-back">Review your selection and try again</Link>
      ) : (
        <Link href="/services" className="checkout-confirmation-back">Return to services</Link>
      )}
    </div>
  );
}
