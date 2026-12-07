# Stage 8 — Payments and Financial Systems

## Approved commercial and accounting rules
- NGN and USD are separate accounting currencies.
- USDT is a separate third accounting currency; it must not silently convert into USD or NGN.
- Paystack is the intended NGN provider; owner selected sandbox-first testing. Production charges remain disabled.
- Consultation commitment is 10%, non-refundable under the agreed arrangement and credited to the project if it proceeds; forfeiture is explicit and audited.
- Owner manually verifies payment and manually confirms/updates invoice settlement. A successful provider notification must not, by itself, mark an invoice paid.
- Duplicate, late, partial, overpaid, underpaid, wrong-currency and unmatched receipts remain visible and are not silently allocated.
- Held client funds remain liabilities until explicitly allocated or otherwise resolved under approved policy.
- Corrections use compensating entries; posted ledger records are immutable.
- Owner manually handles refunds, external payment capture, follow-up and payout operations.

## Implemented in feature branch
- [x] Double-entry chart of accounts and currency-specific account namespaces.
- [x] Immutable posted journals and explicit reversals.
- [x] Trial balance, profit and loss, balance sheet and accounts-receivable ageing.
- [x] Verified cash receipts, unapplied/excess client-funds liabilities and controlled allocations.
- [x] Consultation credit allocation, underpayment top-ups, non-refundable commitment controls and explicit forfeiture accounting.
- [x] Versioned consultation commitment acceptance is required by the API and checkout RPC; accepted terms version and timestamp are persisted on the payment attempt.
- [x] Manual invoice payment capture with idempotency.
- [x] Manual/offline invoice refund capture with amount limits, actor/reason/reference audit and balanced posting.
- [x] Consultation commitment refunds blocked through supported refund paths.
- [x] Paystack payment initialization and HMAC-SHA512 webhook signature verification.
- [x] Duplicate webhook idempotency, distinct duplicate transaction handling and late/expired payment exceptions.
- [x] Paystack refund event handling and refund ledger adjustments.
- [x] CSV bank statement import with duplicate protection, exact auto-match, manual matching and audited ignore.
- [x] Paystack settlement ingestion, matching and review register.
- [x] Balanced settlement journal posting: net to bank, fee to processing expense and gross out of Paystack clearing.
- [x] Daily reconciliation schedule at 02:00 Africa/Lagos.
- [x] Journal-derived cash-flow reporting with ledger-derived opening/closing balances distinguished from verified bank balances.
- [x] Finance export jobs persisted in Supabase, worker processing, retry/backoff, stale-worker recovery, private Storage artifacts and expiring signed downloads.
- [x] Admin finance and operations interfaces for implemented workflows.
- [x] Separate NGN, USD and USDT accounting currency treatment; no silent FX conversion.

## Critical owner-decision conflict requiring implementation
- [ ] **Manual invoice payment confirmation is not yet faithfully implemented for Paystack invoice webhooks.** The current SQL function `reevizit_process_paystack_event` inserts a successful payment, increases `reevizit_invoices.amount_paid`, and can set invoice status to `paid` inside the webhook transaction. This conflicts with the owner's explicit rule that a successful payment notification must not automatically mark an invoice paid.
- [ ] Implement a reviewed two-step flow: verified provider event is recorded as received/pending owner verification; owner explicitly confirms the payment before invoice balance/status and final accounting allocation are posted. Preserve idempotency, exceptions, receipts and balanced journals. Consultation commitment checkout behavior must be reviewed separately so this change does not break its approved 10% flow.
- [ ] Add database lifecycle tests proving webhook receipt alone does not settle an invoice and owner confirmation does so exactly once.
- [ ] Ensure the admin finance UI exposes a clear owner verification action with confirmation and audit evidence.

## Automated verification
- [x] GitHub Actions feature workflow includes API syntax, API tests, Next.js production build, isolated PostgreSQL 17/pg_cron setup, schema-only Reevizit baseline restore, December 7 migrations, accounting invariants, financial lifecycle tests and inquiry rate-limit tests.
- [x] Latest checked feature-head run before the current admin-cookie hardening patch: #47839363348, completed successfully.
- [x] GitHub Actions run #47873316733 passed after the admin-cookie hardening patch; this validates the code change and the feature workflow on that commit.
- [ ] This is not a clean replay of missing historical Stage 7/8 migrations and not a managed Supabase production integration test.

## Still outstanding
- [ ] Paystack sandbox credentials and webhook/callback configuration must be supplied and verified through Render/Paystack dashboards; no secrets in chat or Git.
- [ ] Full provider sandbox lifecycle testing against the deployed feature API.
- [ ] Verify consultation terms acceptance evidence through sandbox checkout and admin/payment record review.
- [ ] Verify the owner payment-confirmation workflow described above.
- [ ] Verify quote expiry/payment expiry scheduling on deployed infrastructure.
- [ ] Live FX source retrieval/review/override workflow requires end-to-end testing.
- [ ] USDT provider, network, token contract, custody/settlement destination and confirmation policy remain unresolved.
- [ ] **USDT precision limitation:** inspected live payment-related amount columns use numeric scale 2. Token-level sub-cent amounts cannot be represented faithfully. Do not activate USDT payments until precision-safe amount handling is implemented consistently.
- [ ] Production migration-history reconciliation and a separately approved live migration plan remain required.

## Live database boundary
The connected Supabase project is shared with other applications. The December 7 accounting and inquiry-rate-limit migrations were applied only in isolated PostgreSQL CI, not to live Supabase. The isolated CI run is not permission or proof to mutate production.

## Completion gate
**Stage 8 source implementation and isolated SQL verification are substantial but incomplete.** The owner's manual payment-confirmation rule is a functional mismatch that must be corrected before payment lifecycle acceptance. Provider sandbox testing, admin verification, USDT precision/provider decisions and safe production migration planning remain outstanding.
