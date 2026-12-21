import { mkdir, writeFile } from "node:fs/promises";
import { createInvoicePdf, createQuotationPdf } from "../src/commercial-document-pdf.js";

const output = new URL("./artifacts/", import.meta.url);
await mkdir(output, { recursive: true });
const quote = {
  quote_number: "RVQ-2026-0001", client_name: "Ada Client",
  client_email: "ada@example.test", created_at: "2026-12-21T10:00:00Z", currency: "NGN", status: "issued",
  valid_until: "2026-12-31",
};
const version = {
  version_number: 2, title: "Customer Portal",
  scope: "A secure customer portal for account access and service management.",
  client_objective: "Improve customer access to account information and service requests.",
  assumptions: "Client supplies approved content and brand assets.",
  exclusions: "Third-party fees and ongoing hosting excluded.",
  estimated_duration: "8–10 weeks",
  terms: "10% consultation commitment credit; 40% commencement and 50% completion.",
  subtotal: 5000000, discount: 0, total: 5000000, currency: "NGN",
};
const quoteItems = [
  { description: "Customer portal UX and development", quantity: 1, unit_price: 5000000, line_total: 5000000 },
  { description: "Quality assurance and launch support", quantity: 1, unit_price: 0, line_total: 0 },
];
const invoice = {
  invoice_number: "RVI-2026-0001", currency: "NGN", status: "issued",
  issued_at: "2026-12-21T10:00:00Z", due_date: "2026-12-28",
  subtotal: 5000000, discount: 0, consultation_credit_applied: 500000, total: 4500000,
};
const project = {
  client_name: "Ada Client", client_email: "ada@example.test",
  project_number: "PRJ-1", title: "Customer Portal",
};
const invoiceItems = [
  { description: "Customer portal development", quantity: 1, unit_price: 5000000, line_total: 5000000 },
];
const instalments = [
  { instalment_type: "commencement", amount: 2000000, currency: "NGN", status: "pending" },
  { instalment_type: "completion", amount: 2500000, currency: "NGN", status: "pending" },
];
await writeFile(new URL("quotation-sample.pdf", output), createQuotationPdf({ quote, version, items: quoteItems }));
await writeFile(new URL("invoice-sample.pdf", output), createInvoicePdf({ invoice, items: invoiceItems, project, instalments }));
console.log("Generated quotation-sample.pdf and invoice-sample.pdf");
