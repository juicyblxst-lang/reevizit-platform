# Stage 8 — Payments and Financial Systems

## 9 December 2026 — current authoritative status

This section supersedes the earlier 8 December live-database snapshots below. Historical entries are retained for provenance.

- **No refunds:** Reevizit has no refund table, workflow, policy metadata, API, RPC, webhook branch, report or admin control. Exceptional refunds, if any, are handled manually outside Reevizit and are not recorded in the website/database.
- **Sandbox/live separation is implemented and applied** through forward-only migrations `20261209170000` and `20261209180000`. Both versions are recorded in the connected Supabase ledger. Only Reevizit objects were changed; shared application objects were not touched.
- Financial records now carry immutable `test`/`live` provenance. Payment attempts, payments, events, receipts, invoices, projects, consultations, exceptions, allocations, journal entries, settlements, bank statements, expenses, finance exports, owner-confirmation records and reconciliation runs are environment-aware. Provider references, event IDs, transaction IDs, idempotency keys and settlement references are scoped by environment.
- Existing connected-project records remain sandbox data: 16 payments, 16 events, 16 receipts and 2 posted journal entries, all tagged `test`. There are zero live payments, events, receipts or journals. The two existing journal environment labels were corrected by migration `20261209180000`; no journal amounts, debit/credit lines, source IDs or posting status were changed.
- Test finance summary reports NGN 783,600 received. Live finance summary reports NGN 0 received, NGN 0 expenses and NGN 0 outstanding. Do not treat the test amount as business revenue.
- Test payment reconciliation is `reconciled` with zero discrepancies. Live payment reconciliation is `no_activity`. Test accounting reconciliation is `pending_reconciliation` only because NGN 41,600 remains in sandbox Paystack clearing without a sandbox settlement; both test journals balance and no journal is missing. Live accounting reconciliation is `reconciled` with no live activity.
- The test cash-flow report shows NGN 41,600 sandbox inflow; live cash flow is zero. Live balance sheet/trial balance are separate from the test ledger.
- The following rollback-only suites were re-run against the connected Supabase project after both migrations and passed: `accounting_invariants.sql`, `financial_lifecycle.sql`, and `paystack_owner_confirmation.sql`. The Paystack owner-confirmation test proves the same provider reference, transaction ID and event ID can exist independently in test and live.
- GitHub Actions push run #1079, pull-request run #1080 and CI run #603 passed. Feature Render API is deployed from commit `7ba25a6c85463bd4f74ca7b0d5404a7e5c8515f7`. Finance UI sandbox/live labeling is in the feature branch and passed the web production build; no Vercel deployment was initiated.
- The feature preview has Paystack mode, secret-key and callback environment variables configured; the preview does not list `PAYSTACK_WEBHOOK_SECRET`. The production Render service on `main` currently has no `PAYSTACK_MODE`, `PAYSTACK_SECRET_KEY` or `PAYSTACK_CALLBACK_URL` configured. Production settings were not changed and no live charge was initiated.
- A new Paystack Dashboard-delivered sandbox webhook and a real provider settlement were not executed in this separation pass. External provider delivery and settlement remain separate acceptance items.

Detailed evidence: `docs/ACCOUNTING-PAYSTACK-ACCEPTANCE-2026-12-09.md`.


## Approved commercial and accounting rules
- NGN and USD are separate accounting currencies.
- USDT is a separate third accounting currency; it must not silently convert into USD or NGN.
- Paystack is the intended NGN provider; owner selected sandbox-first testing. Production charges remain disabled.
- Consultation commitment is 10% and credited to the project if it proceeds; forfeiture is explicit and audited.
- Owner manually verifies payment and manually confirms/updates invoice settlement. A successful provider notification must not, by itself, mark an invoice paid.
- Duplicate, late, partial, overpaid, underpaid, wrong-currency and unmatched receipts remain visible and are not silently allocated.
- Held client funds remain liabilities until explicitly allocated or otherwise resolved under approved policy.
- Corrections use compensating entries; posted ledger records are immutable.
- Reevizit does not process or record refunds. Any exceptional refund is handled manually outside the website and outside Reevizit. The owner handles external payment capture, follow-up and payout operations.

## Implemented in feature branch
- [x] Double-entry chart of accounts and currency-specific account namespaces.
- [x] Immutable posted journals and explicit reversals.
- [x] Trial balance, profit and loss, balance sheet and accounts-receivable ageing.
- [x] Verified cash receipts, unapplied/excess client-funds liabilities and controlled allocations.
- [x] Consultation credit allocation, underpayment top-ups and explicit forfeiture accounting.
- [x] Versioned consultation commitment acceptance is required by the API and checkout RPC; accepted terms version and timestamp are persisted on the payment attempt.
- [x] Manual invoice payment capture with idempotency.
- [x] Paystack payment initialization and HMAC-SHA512 webhook signature verification.
- [x] Duplicate webhook idempotency, distinct duplicate transaction handling and late/expired payment exceptions.
- [x] CSV bank statement import with duplicate protection, exact auto-match, manual matching and audited ignore.
- [x] Paystack settlement ingestion, matching and review register.
- [x] Balanced settlement journal posting: net to bank, fee to processing expense and gross out of Paystack clearing.
- [x] Daily reconciliation schedule at 02:00 Africa/Lagos.
- [x] Journal-derived cash-flow reporting with ledger-derived opening/closing balances distinguished from verified bank balances.
- [x] Finance export jobs persisted in Supabase, worker processing, retry/backoff, stale-worker recovery, private Storage artifacts and expiring signed downloads.
- [x] Admin finance and operations interfaces for implemented workflows.
- [x] Separate NGN, USD and USDT accounting currency treatment; no silent FX conversion.

## Manual invoice confirmation — implemented and isolated-test verified
- [x] Added forward-only migration `20261207120000_paystack_invoice_owner_confirmation.sql`: successful Paystack invoice webhooks create a pending verification record and do not create a payment, issue a receipt, post journals, or change invoice amount/status.
- [x] Added an owner-only admin RPC that locks the pending verification, invokes the existing payment processor inside the same transaction, stores the resulting payment ID and confirmation actor/time, and writes financial activity plus audit evidence.
- [x] Repeated pending webhook notifications reuse the original pending verification record; after confirmation, the original immutable provider event ledger makes later webhook retries idempotent.
- [x] Added authenticated admin API endpoints to list pending verifications and confirm a selected record.
- [x] Added an admin finance queue with amount/reference details and an explicit confirmation prompt before posting.
- [x] Added `supabase/tests/paystack_owner_confirmation.sql`: verifies webhook-only receipt does not settle invoice/create payment/receipt; repeated webhook reuses pending record; owner confirmation settles exactly once; repeated owner confirmation is idempotent; audit evidence is present.
- [x] Expanded `supabase/tests/paystack_owner_confirmation.sql` verifies partial, overpayment and late receipts remain pending before owner confirmation and then route to the correct exception; overpayment applies only the amount due. Passed isolated PostgreSQL CI run #561.
- [x] Existing financial lifecycle tests still pass, including the approved consultation commitment payment and credit lifecycle. The new invoice-only gate deliberately excludes consultation commitments.
- [x] GitHub Actions Reevizit checks run **#47877322110 (run #482)** passed on feature head `a1eceded034921ae8e1f9fcfb336eeb6a0ddc1ed`: API syntax, API unit tests, web production build, isolated PostgreSQL migration application, accounting invariants, financial lifecycle tests, inquiry rate-limit tests and the new Paystack owner-confirmation lifecycle test.
- [ ] Observe a real Paystack Dashboard-delivered sandbox event through the deployed preview and verify owner confirmation in the admin UI. Database owner-confirmation lifecycle tests passed against the connected Supabase project.

## Automated verification
- [x] GitHub Actions feature workflow includes API syntax, API tests, Next.js production build, isolated PostgreSQL 17/pg_cron setup, schema-only Reevizit baseline restore, December 7 migrations, accounting invariants, financial lifecycle tests and inquiry rate-limit tests.
- [x] Isolated SQL test verifies the daily accounting reconciliation cron job, schedule and same-day run-history idempotency; quote-expiry schedule is independently tested as well.
- [x] Latest checked feature-head run before the current admin-cookie hardening patch: #47839363348, completed successfully.
- [x] GitHub Actions run #47873316733 passed after the admin-cookie hardening patch; this validates the code change and the feature workflow on that commit.
- [x] Full feature CI run #551 passed the isolated PostgreSQL migration suite, accounting invariants, financial lifecycle, inquiry rate-limit and commercial audit wrapper tests; API syntax/tests, web build and public-build credential scan also passed.
- [ ] This is not a clean replay of missing historical Stage 7/8 migrations and not a managed Supabase production integration test.

## Still outstanding
- [x] Feature preview has PAYSTACK_MODE, PAYSTACK_SECRET_KEY and PAYSTACK_CALLBACK_URL configured (values not exposed). [ ] Verify an actual Dashboard-delivered webhook; PAYSTACK_WEBHOOK_SECRET is not listed. Production main service has no Paystack variables configured.
- [ ] Full provider sandbox lifecycle testing against the deployed feature API.
- [ ] Verify consultation terms acceptance evidence through sandbox checkout and admin/payment record review.
- [ ] Verify the owner payment-confirmation workflow in the deployed feature admin UI using a real sandbox webhook; the database lifecycle and environment-isolation tests pass.
- [ ] Verify quote expiry/payment expiry scheduling on deployed infrastructure.
- [ ] Live FX source retrieval/review/override workflow requires end-to-end testing.
- [ ] USDT provider, network, token contract, custody/settlement destination and confirmation policy remain unresolved.
- [ ] **USDT precision limitation:** inspected live payment-related amount columns use numeric scale 2. Token-level sub-cent amounts cannot be represented faithfully. Do not activate USDT payments until precision-safe amount handling is implemented consistently.
- [ ] Production migration-history reconciliation and a separately approved live migration plan remain required.

## Live database boundary
The connected Supabase project is shared with other applications. The Reevizit-only no-refund and environment-separation migrations are now applied and recorded. They changed only Reevizit objects; shared application objects were not modified. Production Render remains on main and its Paystack settings were not changed.

## Completion gate
**Stage 8 implementation and database acceptance are substantially complete.** Sandbox/live separation is applied and verified against the connected Supabase project; the feature API is deployed. Remaining items are observed external Paystack webhook/settlement delivery, admin UI confirmation with a real sandbox event, USDT precision/provider decisions and a separately approved production rollout.


## 8 December 2026 — targeted live migration exception

The consultation-terms migration `20261207118000_record_consultation_terms_acceptance.sql` was applied to the connected Supabase project on 8 December and recorded by Supabase as `20261208084137`. The live database now exposes the eight-argument `reevizit_public_create_consultation_checkout` function expected by the feature API, including required terms-acceptance evidence. The migration also requests a PostgREST schema reload.

This is a **single, specifically verified migration exception**. It does not mean the remaining December 7 feature migrations or historical Stage 7/8 migration-source gaps have been resolved. No Paystack sandbox payment has yet been completed after this migration; deployed end-to-end payment acceptance remains outstanding.


## Live database migration status — historical snapshot (8 December 2026; superseded by 9 December status above)

- [x] Confirmed live migration ledger: 43 Reevizit rows (47 total shared-project rows), latest Reevizit version `20261208090607`.
- [x] Confirmed feature CI run #758 passed on `bf5307a4f07c42a932933dcc1ecd4cdbc79d19dd` with isolated PostgreSQL forward-migration tests.
- [ ] Live Paystack invoice owner-confirmation queue/RPC is absent; do not treat successful invoice webhooks as owner-confirmed settlement until the approved forward migration is installed and verified.

- [ ] Live double-entry/accounting forward migration set is not reconciled/applied to the live schema.
- [ ] Live `pg_cron` is absent. Daily accounting reconciliation and daily quote expiry are not established. The accounting schedule migration installs pg_cron; quote-expiry migration depends on `cron.job`.
- [ ] Live inquiry rate-limit table/RPC is absent; inquiry submission remains fail-closed in the feature implementation until the corresponding migration is installed.
- [ ] Complete live-vs-fixture object-definition/grant comparison, establish staging and backup/PITR evidence, then prepare a reviewed forward-only migration batch.
- [ ] Complete sandbox lifecycle acceptance and owner manual-confirmation tests before any live-mode payment decision.

**No live Paystack charge was performed.** Production Paystack settings remain absent and unchanged. Environment separation is complete in the connected database and feature API; external provider acceptance and a separately approved production rollout remain prerequisites to live payment activation.
