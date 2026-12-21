const hasValue = (value) => value !== null && value !== undefined && value !== "";

const money = (amount, currency) => {
  if (!hasValue(amount) || !currency || !Number.isFinite(Number(amount))) return null;
  return new Intl.NumberFormat("en-NG", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amount));
};

export function buildReceiptLines({ receipt, payment, customer = {}, project = {}, invoice = {}, consultation = null }) {
  if (!receipt?.receipt_number || !payment || payment.status !== "confirmed") {
    throw new Error("A receipt can only be rendered from a confirmed payment and an issued receipt record.");
  }
  if (!receipt.currency || !hasValue(receipt.amount) || !hasValue(payment.provider_reference) ||
      !hasValue(payment.confirmed_at ?? payment.received_at)) {
    throw new Error("The confirmed payment record is incomplete; receipt generation is blocked.");
  }
  if (String(receipt.currency).toUpperCase() !== String(payment.currency).toUpperCase() ||
      Number(receipt.amount) !== Number(payment.amount_applied)) {
    throw new Error("Receipt and confirmed payment records do not agree; receipt generation is blocked.");
  }

  const currency = String(receipt.currency).toUpperCase();
  const lines = [
    "REEVIZIT",
    "PAYMENT RECEIPT",
    "",
    "RECEIPT NUMBER",
    receipt.receipt_number,
    "",
    "PAYMENT CONFIRMED",
    money(receipt.amount, currency),
    "",
    "CUSTOMER",
    ...(hasValue(customer.name) ? ["Name: " + customer.name] : []),
    ...(hasValue(customer.email) ? ["Email: " + customer.email] : []),
    ...(hasValue(customer.phone) ? ["Phone: " + customer.phone] : []),
  ];

  if (hasValue(consultation?.reference)) lines.push("", "CONSULTATION", "Reference: " + consultation.reference);
  if (hasValue(project.number) || hasValue(project.title) || hasValue(invoice.number)) {
    lines.push("", "PROJECT");
    if (hasValue(project.number)) lines.push("Project reference: " + project.number);
    if (hasValue(project.title)) lines.push("Project: " + project.title);
    if (hasValue(invoice.number)) lines.push("Invoice: " + invoice.number);
  }

  lines.push(
    "",
    "PAYMENT DETAILS",
    "Description: " + (consultation ? "10% Non-Refundable Consultation Commitment Fee" : (project.title || "Project payment")),
    "Payment method: " + String(payment.provider).toUpperCase(),
    "Payment reference: " + payment.provider_reference,
    "Date paid: " + (payment.confirmed_at ?? payment.received_at),
    "Amount received: " + money(receipt.amount, currency),
  );

  if (consultation) {
    lines.push("", "CONSULTATION CREDIT");
    if (hasValue(consultation.credit_status)) lines.push("Credit status: " + consultation.credit_status);
    lines.push("The consultation commitment is non-refundable and is credited toward the agreed project price if the project proceeds.");
  } else if (hasValue(invoice.total) && hasValue(invoice.amount_paid)) {
    const total = Number(invoice.total);
    const paid = Number(invoice.amount_paid);
    if (Number.isFinite(total) && Number.isFinite(paid) && total >= 0 && paid >= 0 && paid <= total) {
      lines.push("", "PROJECT FINANCIAL SUMMARY", "Agreed project total: " + money(total, invoice.currency || currency),
        "Previously paid before this transaction: " + money(Math.max(0, paid - Number(receipt.amount)), invoice.currency || currency),
        "Outstanding after this payment: " + money(total - paid, invoice.currency || currency));
    }
  }

  lines.push(
    "",
    "IMPORTANT",
    "This receipt confirms the payment shown above. It does not, by itself, confirm that the full project fee has been settled.",
    "",
    "REEVIZIT.CO",
    "Thank you for choosing Reevizit.",
  );
  return lines;
}
