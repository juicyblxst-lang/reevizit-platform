# Paystack live-payment readiness — 8 December 2026

## Executive decision

**Do not enable real charges yet.** The application-side Paystack path has passed isolated tests and has additional live-mode safeguards, but the live database still has no double-entry ledger or Paystack invoice owner-confirmation queue, and the current historical payment rows cannot be classified as test versus live from stored data.

No paid Supabase plan, paid staging branch, or paid backup product has been enabled. No production API environment variables, production secrets, live Paystack dashboard settings, live database schema, or live payment state have been changed.

## Source-code snapshot

Pre-transition snapshot: `78fdb9f3ceadc282c6268a40ac50160a892fb69c` on `feature/branding-catalogue`, documented in `docs/PAYSTACK-LIVE-TRANSITION-SNAPSHOT-2026-12-08.md`.

Current feature branch at the time of this readiness review: `1f4a6a8bb69b38955484750f4ee5de4b77c5fc27`.

The feature PR remains Draft, open and unmerged. The Render production API service remains on `main`; no production deployment was triggered by this work.

## Finance and database assessment

### What is well designed in the feature implementation

- Currency-separated chart of accounts for NGN and USD, with USDT added as an independent third currency; no automatic cross-currency netting.
- Debit/credit journals must balance within one currency before posting.
- Posted journal entries and lines are immutable; corrections use reversing journals.
- Journal posting uses a unique source/event key and transaction-scoped advisory lock.
- Payment and successful-refund triggers post accounting entries.
- Paystack receipts enter clearing accounts; settlements, fees and unmatched items have dedicated reconciliation workflows.
- Manual payment/refund operations use idempotency keys and request fingerprints.
- Underpayment, overpayment, duplicate, late and unmatched payment cases are represented as exceptions.
- Successful invoice webhooks are queued for owner confirmation rather than immediately marking the invoice paid.
- Isolated PostgreSQL tests cover accounting invariants, lifecycle cases, permissions, concurrency, schedules and Paystack owner confirmation.

### What is not live yet

The connected Supabase project currently has 29 Reevizit tables and the existing operational payment/invoice records, but these objects are absent:

- `reevizit_accounts`
- `reevizit_journal_entries`
- `reevizit_journal_lines`
- `reevizit_paystack_invoice_verifications`
- `reevizit_inquiry_rate_limits`
- `reevizit_paystack_settlements`

Therefore the existing operational payment records are not yet posted to a live double-entry ledger. The tested accounting migrations are not installed in the live project.

### Existing payment records and cutover issue

A read-only aggregate query returned:

- 14 Paystack payment records marked `confirmed`, all NGN, totalling ₦742,000.
- 11 invoice payments totalling ₦679,600.
- 3 consultation commitment payments totalling ₦62,400.
- 14 Paystack `charge.success` event rows marked processed.
- 11 invoices currently marked paid; 3 consultations paid and one consultation pending.

The live schema does not persist the Paystack `domain` (test/live) on the historical payment, event or attempt rows. The payment-event table stores a payload hash, not the original event payload; the inspected attempt `provider_payload` values are empty. Thus these existing rows cannot be reliably classified as sandbox or real-money transactions from the database alone.

Do not backfill them into the new ledger as real receipts without verifying their Paystack environment and settlement status. A cutover decision is required:
- If all 14 are sandbox/test transactions, preserve them as legacy operational test records and begin accounting from an agreed live cutover date.
- If any are real, reconcile each against Paystack settlement records and the bank statement before recording opening balances.

The accounting foundation migration does not automatically backfill historical payment rows into journals. Opening balances and the ledger cutover date must be explicit and reconciled.

### Database efficiency and security checks

The live-vs-baseline definition comparison found:
- 29/29 table names match.
- All 331 baseline column definitions match, plus two live terms-acceptance columns.
- 209/209 constraint definitions match.
- 45/45 explicit index definitions match.
- 11/11 trigger definitions match.
- All 29 Reevizit tables have RLS enabled and no browser-role table grants; Reevizit is using the server/service-role access model.

Supabase database checks completed with no critical findings. The shared project does have warnings:
- `public.handle_new_user()` is a SECURITY DEFINER function executable by anon/authenticated.
- `public.set_updated_at` has a mutable search_path.
- 17 RLS initialization-plan performance warnings were reported on other shared-project tables.
- Reevizit tables with RLS enabled and no policies are consistent with the current service-role-only design; do not add broad public policies.

These shared-project warnings have not been changed because the database is shared with Known and AgentForge.

## Paystack hardening implemented on the feature branch

The feature API now enforces:

1. Test mode remains the default.
2. Live mode requires both `PAYSTACK_MODE=live` and a separate `PAYSTACK_LIVE_ENABLED=true` flag.
3. Live mode requires an `sk_live_` secret key.
4. Live mode requires a Paystack webhook signing secret.
5. Live mode requires a fixed HTTPS callback URL whose origin is in `CORS_ALLOWED_ORIGINS`.
6. Transaction verification checks the Paystack response domain against the configured environment.
7. Webhook events must include a valid `domain` of `test` or `live`, and it must match the configured environment.
8. Live mode accepts the modern timestamped `Paystack-Signature` header only; the deprecated `X-Paystack-Signature` fallback remains available only outside live mode.
9. Signature verification uses the raw body and a five-minute timestamp tolerance.

Paystack's current documentation recommends the modern `Paystack-Signature` header and marks `X-Paystack-Signature` deprecated. The webhook guide also describes delivery retries when the endpoint does not acknowledge with HTTP 200. See:
- https://paystack.com/docs/v2/developer-tools/integration/webhooks
- https://paystack.com/docs/payments/webhooks/

## Verification evidence

- GitHub Actions run #770 passed the full isolated database migration suite on the narrowed cron-grant change.
- GitHub Actions run #788 passed after the strict Paystack domain check and live-mode callback gate.
- GitHub Actions run #799 passed after live-mode enforcement of the modern timestamped webhook signature and the corresponding API tests.
- The API tests, web build, public-build secret scan and isolated PostgreSQL database tests passed on the latest tested feature commit.

The Render feature-preview service is configured for automatic deployment from `feature/branding-catalogue`; the latest code deployment was still in progress at the time this document was prepared. The production Render service `reevizit-api` is configured to deploy from `main` and currently has no Paystack environment-variable keys configured. Secret values were not read or exposed.

## Next steps before real charges

1. Confirm whether the 14 existing confirmed Paystack records are all sandbox/test transactions.
2. Complete the agreed forward-only database migration batch on live Supabase, including the accounting engine and invoice owner-confirmation controls. No paid staging branch is required; the batch already passed in isolated PostgreSQL. The shared database is on the Free plan, so no managed staging branch has been created.
3. Verify post-migration ledger invariants, account chart, sequence permissions, cron jobs, payment/refund triggers and owner-confirmation behavior in the live database.
4. Record an explicit ledger cutover date and opening balances, or formally start at zero after confirming historical payments are sandbox-only.
5. Configure the production Render service with live Paystack credentials through the Render Dashboard. Never paste secrets into GitHub or chat. Required variables: `PAYSTACK_MODE=live`, `PAYSTACK_LIVE_ENABLED=true`, `PAYSTACK_SECRET_KEY=sk_live_…`, `PAYSTACK_WEBHOOK_SECRET`, `PAYSTACK_CALLBACK_URL`, and a production allowlist containing that callback origin.
6. Configure the live webhook in the Paystack Dashboard to `https://reevizit-api.onrender.com/api/v1/webhooks/paystack` and subscribe to the required charge/refund events. Keep the test and live dashboard environments distinct.
7. Deploy the reviewed feature code to the production API only after the database and environment are ready. Run a low-value owner-controlled live transaction, verify it server-side, confirm the correct journal, then reconcile the Paystack settlement to the bank.
8. Keep live refunds and owner confirmation manual until their live workflows are separately accepted.

## Current status

**Application-side Paystack safeguards: implemented and isolated-test passed.**  
**Finance design: strong foundation, with live ledger cutover and historical payment classification still open.**  
**Live Paystack: not enabled.**  
**Production API: not changed.**  
**Live Supabase: not changed.**


## 8 December follow-up — historical cutover and idempotency

- Owner confirmed all 14 existing confirmed Paystack payments are sandbox/test transactions. Their operational records remain unchanged and are excluded from automatic ledger backfill. A zero opening balance applies only to these sandbox records; actual cash, bank, clearing, receivable and client-funds opening balances must still be established from real statements before live accounting is considered complete.
- Added a journal idempotency hardening migration as the 33rd forward migration. It rejects same-source/event retries whose description, currency, metadata or journal lines differ; exact retries reuse the original journal. Null source IDs are serialized and deduplicated by source type/event.
- Added regression tests to the accounting invariant SQL. These tests still require a passing CI run before migration application.
- The connected Supabase tools do not provide a logical database export/download or isolated restore action, and the database connection credential is not available to this execution. A free client-side PostgreSQL 17 backup/restore runbook is committed at `docs/SHARED-SUPABASE-LOGICAL-BACKUP-RUNBOOK-2026-12-08.md`.
- **No backup has been obtained or restore-verified. No live Supabase DDL has been applied. No production Paystack configuration has changed.** The 33-migration batch remains blocked until backup evidence is provided and restore verification passes.


## 8 December execution update — payment callback hardening

### Verified endpoints

The current production service configuration identifies:
- API base: `https://reevizit-api.onrender.com`
- Paystack webhook endpoint: `https://reevizit-api.onrender.com/api/v1/webhooks/paystack`
- Vercel production domain: `https://reevizit.vercel.app`
- Checkout confirmation callback: `https://reevizit.vercel.app/checkout/confirmation`

The callback origin `https://reevizit.vercel.app` must be present in production `CORS_ALLOWED_ORIGINS`. The production environment values are not exposed by the connected Render audit, so the actual allowlist value still requires dashboard verification.

### Provider status handling fix

The Verify Transaction API can return `ongoing`, `pending`, `processing`, `queued`, `failed`, `abandoned`, `reversed`, and `success`. The callback previously treated every non-success status as a final failure. This could incorrectly fail an attempt while Paystack was still processing it.

The API now:
- Keeps `ongoing`, `pending`, `processing`, and `queued` in a processing response without changing the payment record.
- Maps only `failed` and `abandoned` to a failed payment event.
- Sends `reversed` to a review-required response without silently rewriting the original payment.
- Rejects unknown provider statuses without changing the payment record.

Unit tests cover the classification. The webhook verifier continues to validate raw request bytes, modern timestamped `Paystack-Signature` with the `whsec_` signing secret, a 300-second timestamp window and constant-time HMAC comparison. Live mode requires the modern signature; the deprecated header is not accepted in live mode.

### Environment status observed

Production Render service currently has no Paystack variables configured. This is intentional and safe. The feature-preview service has `PAYSTACK_MODE`, `PAYSTACK_SECRET_KEY` and `PAYSTACK_CALLBACK_URL`; it does not currently have `PAYSTACK_WEBHOOK_SECRET` or `PAYSTACK_LIVE_ENABLED`.

Before a live attempt, configure on the production API service:
- `PAYSTACK_MODE=live`
- `PAYSTACK_LIVE_ENABLED=true`
- `PAYSTACK_SECRET_KEY=sk_live_...`
- `PAYSTACK_WEBHOOK_SECRET=whsec_...` (live-mode signing secret from Paystack)
- `PAYSTACK_CALLBACK_URL=https://reevizit.vercel.app/checkout/confirmation`
- `CORS_ALLOWED_ORIGINS` must include `https://reevizit.vercel.app`

Configure the live Paystack Dashboard webhook to the production endpoint above. Test and live signing secrets and webhook configurations are separate. Do not activate these settings or make a live charge until the database and production release gates are complete and the owner explicitly approves the first real transaction.

The API code and endpoint names are prepared; production environment values and Paystack Dashboard settings remain untouched.


### Latest isolated verification

GitHub Actions run **#840** passed both validation and database jobs on code commit `1e67cf509122721237a9c670a481e73265100c32`. This includes API tests for pending/reversed Paystack verification statuses, web production build and secret scan, plus the full PostgreSQL 17 migration/test suite. This does not change production configuration or authorize a live charge.

## Corrected live readiness status — 9 December 2026

The logical database backup and isolated restore are complete. The forward accounting/payment migration objects have now been applied to live Supabase; see the live execution record in docs/LIVE-SUPABASE-FORWARD-REPAIR-BATCH-2026-12-08.md.

Current verified live state:
- Chart of accounts contains 18 accounts for each of NGN, USD and USDT.
- Journal tables exist and currently contain zero entries/lines; no legacy sandbox payments were backfilled.
- The 14 legacy sandbox payments, 14 events and 14 receipts remain unchanged.
- RLS is enabled on 48 Reevizit tables; no public/ordinary-user table policies are present.
- Accounting and Paystack privileged functions are service-role-only.
- Daily reconciliation, inquiry cleanup and quote-expiry schedules are active.
- Migration ledger has 103 records and repeated names/versions from the apply workflow. All 34 expected source migration names are represented, but the ledger needs a deliberate reconciliation before future CLI migration sync.

Latest GitHub Actions run #851 passed both validation and database jobs on the current feature commit. API tests, web production build, public-build secret scan, isolated PostgreSQL 17 migration suite, accounting invariants and Paystack owner-confirmation lifecycle tests passed.

### Paystack remaining gates

- Production Render API reevizit-api still has no Paystack environment variables. No live credentials have been configured.
- Feature preview currently has PAYSTACK_MODE, PAYSTACK_SECRET_KEY and PAYSTACK_CALLBACK_URL; it still lacks PAYSTACK_WEBHOOK_SECRET and PAYSTACK_LIVE_ENABLED.
- The Paystack Dashboard webhook configuration has not been changed.
- Preview webhook end-to-end verification needs the actual test-mode webhook signing secret from Paystack. Do not invent or substitute a signing secret.
- Production still requires the live secret key, live webhook signing secret, explicit PAYSTACK_LIVE_ENABLED=true, HTTPS callback/CORS verification, and an owner-approved first low-value live transaction.
- No production deployment, live credential, Paystack Dashboard setting, charge or refund has been changed.

**Status: accounting schema installed and CI-verified; live ledger smoke tests and migration-ledger reconciliation remain. Paystack application code is CI-verified; provider webhook verification and production credentials remain. Real-money mode remains disabled.**


## Live rollback-only smoke tests — 9 December 2026

Executed directly against the live Reevizit database as service_role inside explicit transactions, then rolled back:
- Journal posting created a balanced two-line test entry; an exact retry reused the same entry; a changed payload for the same source/event was rejected as an idempotency conflict.
- Paystack charge event with an unknown reference was safely classified as ignored and recorded an exception inside the test transaction; exact repeated event returned duplicate_event.
- Paystack refund event with an unknown transaction reference was safely classified as unmatched_refund; exact repeated event returned duplicate_event.
- Post-rollback read-only verification found zero smoke-test journal rows, zero smoke-test payment events/exceptions, and unchanged counts: 14 payments, 14 payment events, 14 receipts, zero journal entries and zero journal lines.

These tests verify database-side posting idempotency and unmatched/duplicate event behavior without leaving test records. They do not substitute for a real Paystack sandbox webhook delivery/signature test, settlement ingestion against provider data, or a real refund workflow.



## Paystack signing-secret clarification — 9 December 2026

Reviewed the current official Paystack webhook documentation and the feature-branch verifier implementation.

- Paystack test and live modes use separate webhook signing secrets. The modern `Paystack-Signature` uses a timestamped HMAC-SHA512 over `timestamp.rawBody`, with the whole `whsec_` secret; the verifier checks a 300-second window and accepts multiple `v1` signatures during secret rotation.
- Paystack also continues to send the legacy `X-Paystack-Signature` while the corresponding secret API key remains active.
- The Reevizit verifier supports the legacy header using the mode-matched secret API key when modern signing is not required. It requires the modern signing secret in live mode. Therefore, a missing preview `PAYSTACK_WEBHOOK_SECRET` does **not by itself** prevent a test-mode webhook test if the preview is actually running with a valid `sk_test_` key and Paystack test webhook URL is configured.
- Generating and configuring a test `whsec_` remains recommended so the modern signature path can also be exercised before production. Live mode continues to require `PAYSTACK_WEBHOOK_SECRET` and refuses the legacy fallback.

The preview Render key-name audit cannot reveal secret values or confirm the configured mode. Do not infer the preview key prefix or mode solely from variable names. Verify mode/key consistency from the Render service's successful startup and the Paystack test-mode Dashboard before sending a test transaction.
