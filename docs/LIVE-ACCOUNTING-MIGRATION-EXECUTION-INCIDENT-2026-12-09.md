# Live Accounting Migration Execution Incident — 9 December 2026

## Scope and authorization

The owner authorized execution of the accounting migration and Paystack lifecycle preparation after a local PostgreSQL 17 logical backup was restored and checked. The restored database contained 94 tables and matching counts for 14 payments, 14 payment events and 14 receipts. The original backup was retained.

## Current live database state

Read-only checks against Supabase project `dddrsrplpvkncndpvxsn` found:

- `reevizit_accounts`: 54 active rows — 18 NGN, 18 USD and 18 USDT; no duplicate account codes.
- `reevizit_journal_entries`: 0 rows.
- `reevizit_journal_lines`: 0 rows.
- `reevizit_payments`: 14 rows.
- `reevizit_payment_events`: 14 rows.
- `reevizit_receipts`: 14 rows.
- `reevizit_paystack_settlements`: 0 rows.
- Accounting tables, statement tables, settlement table, owner-confirmation table and inquiry-rate-limit table exist.
- The inspected new finance tables have RLS enabled and zero direct policies.
- The journal-posting, Paystack event-processing and manual-refund RPCs inspected are not executable by anon/authenticated and are executable by service_role.
- Posted journal entry/line immutability triggers exist. Settlement and refund accounting triggers exist.
- The journal-posting wrapper compares retry payloads and rejects a conflicting duplicate payload.
- No journal backfill was run. The 14 sandbox/test payment records were left untouched.

## Migration-history incident

The Supabase `apply_migration` connector assigned a fresh timestamp version to each application instead of using the source migration filename version. Repeated retries during sequential application created multiple ledger rows with the same logical migration name.

All 35 logical source-controlled Reevizit migration files in this batch are represented in the live ledger. Current migration ledger: 103 rows total (99 Reevizit rows and 4 other-application rows). The 9 December generated-version group contains 59 records. There are 19 migration names repeated, representing 23 extra rows beyond one row per repeated name.

This is a migration-history integrity issue. It does not establish duplicate journal data; the journal tables remain empty. Some repeated SQL operations were idempotent and their resulting schema objects were inspected, but the migration ledger no longer maps one-to-one to the checked-in migration filenames.

**Do not run `supabase db push`, replay these source migrations, delete ledger rows, or mark migrations reverted until a reviewed reconciliation plan maps every generated remote version to the exact source SQL and confirms which repeats were harmless.** Preserve the current ledger as evidence. Do not fabricate no-op source files to disguise the mismatch.

## Accounting migration status

The live database contains the chart of accounts, immutable journal tables, journal-posting function and idempotency wrapper, invoice/consultation posting, statement import/matching and reconciliation objects, manual payment/refund controls, settlement ingestion/posting, reporting, finance export, daily schedule, USDT accounting currency, inquiry rate limiting, owner confirmation and transactional audit wrappers.

This is an object-presence and permission audit, not a full live financial acceptance test. No production journal entry was created. The existing 14 sandbox payment records remain excluded from accounting backfill. Real opening bank/clearing balances still require verified statements.

## Paystack runtime status

- Feature-branch callback status handling and webhook signature verification code were already covered by CI.
- Production Render API `reevizit-api` is on `main`; its environment key list contains no Paystack variables.
- Feature preview Render API `reevizit-api-catalogue-preview` is on `feature/branding-catalogue`; its key list contains `PAYSTACK_CALLBACK_URL`, `PAYSTACK_MODE` and `PAYSTACK_SECRET_KEY`, but not `PAYSTACK_WEBHOOK_SECRET` or `PAYSTACK_LIVE_ENABLED`.
- Secret values were not read or changed.
- Production callback is `https://reevizit.vercel.app/checkout/confirmation`.
- Production webhook endpoint is `https://reevizit-api.onrender.com/api/v1/webhooks/paystack`.
- No live credentials, Paystack dashboard settings, real charge, production deployment or PR merge were changed.

## Required next actions

1. Preserve the backup and current migration ledger.
2. Build a version-by-version reconciliation manifest for the 59 generated remote versions, mapping each to the exact source file and execution result. Do not infer mappings from names alone.
3. Verify the full live schema against the feature branch and isolated PostgreSQL test suite; add a disposable transaction-scoped live invariant test only after confirming it can be fully rolled back.
4. Reconcile the duplicate remote migration rows using an explicitly reviewed Supabase CLI migration-repair procedure; do not do this by ad hoc SQL.
5. Re-run CI after the reconciliation artifacts are committed.
6. Configure the missing sandbox webhook secret in the preview service through the Render dashboard and complete provider sandbox checkout, verify, webhook, duplicate, refund and settlement tests.
7. Only after the owner approves the production release gate should production Paystack secrets, dashboard configuration, deployment or real transactions be considered.

## Release boundary

PR #1 remains Draft and unmerged. Production Render and Paystack live settings remain untouched. The database is partially operational for the accounting foundation but is **not yet certified production-ready** because migration-history reconciliation and full live financial acceptance remain outstanding.
