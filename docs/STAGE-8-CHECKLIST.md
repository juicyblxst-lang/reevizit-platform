# Stage 8 — Payments and Financial Systems

## Purpose
Implement the payment ledger and finance operations without treating browser redirects as proof of payment. Provider callbacks must be signature-verified, matched against invoice/reference/amount/currency, and processed idempotently. Reconciliation—not the checkout page—is the financial source of truth.

## Approved commercial and financial rules
- NGN is primary; USD is an alternate quote/invoice currency.
- Paystack is the planned NGN payment provider. Nigeria eligibility, account readiness, current fees and supported payment methods must be verified before live activation.
- USDT is a separate managed crypto payment route; provider, supported chain/network, token contract and settlement destination are not selected/verified yet.
- Commitment fee is generally 5–10% and credited to the project; final payment arrangements follow approved quote terms (full payment or 50/50).
- Payment links expire and cannot be reactivated; issue a new link. Three unsuccessful attempts expire a link.
- Duplicate payment events are idempotently recognized; captured duplicates are exceptions for review.
- Crypto underpayment, wrong network, wrong asset, late/expired invoice payments and overpayments require manual exception review.
- One payment settles one invoice. Partial payments are supported.
- Overpayment excess is recorded as an exception for refund/review; never silently allocate to another invoice.
- Refunds are explicit records and reduce revenue only when confirmed.
- No payment confirmation emails. Provide on-screen/downloadable receipts after verified settlement.
- FX rate source, observed timestamp, rate snapshot and override history are recorded; rates lock when a payment obligation/link is issued.
- Finance dashboard: received revenue, outstanding invoices, refunds, expenses and net recorded cash position; NGN/USD remain separate. Financial exports only.

## Schema groundwork applied
- [x] Payment attempts with provider, reference, idempotency key, currency, amount, expiry and status.
- [x] Payment ledger, unique provider transaction/reference constraints, and immutable payment events.
- [x] Payment exceptions for duplicates, under/overpayment, wrong network, expired/cancelled invoice, unmatched and currency/provider mismatch.
- [x] Refund records.
- [x] FX rate observations and admin overrides.
- [x] Payment link records with expiry/status.
- [x] Receipt records.
- [x] Expense records and financial activity.
- [x] RLS enabled and anon/authenticated table grants revoked for the Stage 8 tables.
- [x] Immutable triggers on payment events, confirmed payment ledger entries, receipts and financial activity.

## Implementation checkpoints
- [ ] Verify Paystack merchant readiness, webhook signing secret, allowed currencies, fees and Nigeria payment methods before enabling.
- [ ] Select and verify USDT processor/network/token contract/destination and confirmation policy; do not invent or enable unsupported routes.
- [ ] Implement secure payment-attempt creation with idempotency and invoice amount/currency checks.
- [ ] Implement Paystack initialization and signed webhook verification; never trust browser redirects.
- [ ] Implement USDT payment instructions and provider/chain verification only after selection.
- [ ] Implement atomic payment confirmation, invoice balance/status updates and duplicate detection.
- [ ] Implement exception review workflows for overpayment, underpayment, wrong network, expired/cancelled invoice and unmatched transfers.
- [ ] Implement refunds and revenue adjustments as compensating ledger records.
- [ ] Implement payment-link expiry and three-failure policy.
- [ ] Implement receipt numbering, PDF generation and download.
- [ ] Implement FX source ingestion/manual override, quote/invoice rate snapshots and locking.
- [ ] Implement expense recording and separate-currency finance dashboard.
- [ ] Implement financial exports with access controls and audit.
- [ ] Add tests for webhook signatures, replay/idempotency, race conditions, amounts/currency, partial payments, refunds, FX and reconciliation.
- [ ] Connect admin UI and verify end-to-end using provider test/sandbox mode before any live funds.
- [ ] Verify production secrets and webhook URLs without committing secrets.

## Asterisked constraints / gates
- [*] No Paystack credentials or verified merchant configuration have been supplied in this task; live provider setup cannot be completed or tested.
- [*] USDT processor/network/token and destination remain undecided; no crypto payment route may be activated until these are confirmed.
- [*] No dedicated Reevizit Render API service or production secret configuration exists yet; end-to-end payment tests are blocked until deployment setup.
- [*] The Stage 7 invoice workflow currently supports draft/issue, but its payment balances are not authoritative until payment ledger reconciliation is implemented.

## Security invariants
- Service-role key remains server-side only.
- Webhook signature verification precedes all financial mutation.
- Provider event ID, provider transaction ID, provider reference and idempotency key are unique and replay-safe.
- Currency, amount, invoice status, link expiry and payment destination are checked server-side.
- Browser redirects never confirm payment.
- Ledger rows and receipts are immutable; corrections use explicit compensating records.
- Financial data is never exposed through public catalogue endpoints.
- No test-mode event may be mistaken for live settlement.

## Completion gate
Stage 8 is complete only after provider-independent ledger invariants, provider test-mode integrations, admin exception/refund/receipt/FX/finance flows and reconciliation tests pass. Database tables alone are groundwork, not payment processing.
