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
- [x] Implement secure payment-attempt creation with idempotency and invoice amount/currency checks.
- [x] Implement Paystack initialization and HMAC-SHA512 verification of the Paystack `x-paystack-signature` header; never trust browser redirects.
- [ ] Implement USDT payment instructions and provider/chain verification only after selection.
- [x] Implement atomic payment confirmation, invoice balance/status updates, provider-event replay checks and duplicate-transaction exceptions.
- [x] Implement administrator exception listing and resolution for overpayment, underpayment, expired/cancelled invoices and unmatched transfers. [*] Crypto-specific exception workflows remain dormant until a provider/network is selected.
- [x] Implement Paystack refund requests, idempotency keys, amount reservation and verified refund-event ledger adjustments. [*] Provider sandbox lifecycle tests remain outstanding.
- [x] Implement payment-attempt expiry RPC and three-failure expiration behavior. [*] No scheduler is configured to invoke expiry automatically.
- [x] Implement sequential receipt records and protected PDF download endpoint.
- [x] Implement audited manual FX observations/overrides and USD quote/invoice rate snapshots at issue time. [*] Automatic NFEM source ingestion is not configured.
- [x] Implement expense recording and separate-currency finance dashboard.
- [x] Implement financial CSV exports for payments, refunds and expenses with admin authentication, bounded date ranges, formula-injection protection and audit events.
- [x] Add unit tests for webhook signature verification and event parsing. [*] Database concurrency, refund lifecycle and end-to-end reconciliation tests remain outstanding.
- [x] Connect admin finance UI for checkout initialization, ledger, exceptions, refunds, receipts, FX and expenses. [*] Provider sandbox end-to-end run requires merchant credentials and deployed API.
- [ ] Verify production secrets and webhook URLs without committing secrets.

## Asterisked constraints / gates
- [*] No Paystack credentials or verified merchant configuration have been supplied in this task; live provider setup cannot be completed or tested.
- [*] USDT processor/network/token and destination remain undecided; no crypto payment route may be activated until these are confirmed.
- [x] Dedicated Reevizit Render API service and Vercel web project have been created and linked to the repository. [*] Render still needs the Supabase service-role key and Paystack merchant credentials; Vercel and Render production workflows are not yet end-to-end verified.
- [*] Stage 7 invoice creation/issue is implemented. Invoice balances become authoritative only through verified Stage 8 payment/refund ledger events; this still requires real provider sandbox reconciliation.

## Stage 8 operational hardening added during deployment
- [x] Add a read-only financial reconciliation report comparing invoice balances to applied payments less successful refunds, original receipts to applied payments, overpayments, successful refunds against payment application, open exceptions, pending refunds and webhook events needing review.
- [x] Restrict reconciliation RPC execution to `service_role` and expose it only through the authenticated admin API.
- [x] Add the reconciliation panel to the admin finance page. It reports `no_activity` for an empty ledger; this is not represented as proof of payment processing.
- [x] Revoke public execution on Reevizit-only helper functions and add indexes covering the remaining Reevizit foreign keys.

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
**Stage 8 is implemented in substantial part, but is not production-complete.** It can only be signed off after Paystack sandbox lifecycle tests, database concurrency/reconciliation tests, configured expiry scheduling, selected USDT provider/network if crypto remains in scope, finance exports, deployed API secrets/webhook configuration, and real admin end-to-end verification. Database tables and a passing build alone are not payment processing.
