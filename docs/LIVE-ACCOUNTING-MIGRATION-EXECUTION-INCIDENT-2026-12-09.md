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



## Exact source-to-ledger inventory reconciliation — 9 December 2026

A fresh comparison was performed against the full `feature/branding-catalogue/supabase/migrations` directory and the live Supabase migration ledger.

- Source-controlled migration files in the branch: **56**.
- Live migration ledger rows: **103**.
- Live rows belonging to other applications: **4**.
- Reevizit live ledger rows: **99**.
- Unique logical migration names across the full live ledger: **80**.
- Repeated logical migration names: **19**, producing **23 additional rows**.
- Source migration files whose logical name appears in the live ledger: **50 of 56**.
- Source files with exact source-version AND logical-name matches in the live ledger: **2 of 56**.
- Six source filenames have no exact logical-name match in the live ledger:
  - `20261205130000_public_consultation_checkout.sql`
  - `20261205150000_professional_services_catalogue.sql`
  - `20261205160000_catalogue_categories_and_exclusions.sql`
  - `20261205170000_catalogue_price_note_cleanup.sql`
  - `20261206000900_enforce_nonrefundable_consultation_commitments.sql`
  - `20261206001300_restore_existing_refund_policy_for_commitments.sql`
- Twenty-six unique Reevizit ledger names have no same-named source file in the current branch. These include the earlier Stage 7/8/9 migration names whose original source SQL is not present in this branch, plus older repair names. They must not be mapped to a similarly named current migration without inspecting the actual SQL and schema effect.

The **35 source-controlled accounting/payment batch migrations** (the December 7 accounting sequence plus December 8 terms/idempotency repairs) are represented by logical name in the live ledger. This confirms presence in the ledger, not one-to-one version identity. The generated 9 December rows must still be mapped to source file hashes and execution results before migration repair.

### Consequence

The six unmatched source files are catalogue/consultation changes outside the accounting batch; this report does not infer that they are absent from the live schema or that differently named migrations are equivalent. The 35 accounting/payment source migration names are represented, and live accounting objects and runtime invariants were separately checked. Preserve the live ledger and do not run a normal migration push until the full source-SQL-to-version manifest has been reviewed.



## Paystack signing-secret clarification — 9 December 2026

Reviewed the current official Paystack webhook documentation and the feature-branch verifier implementation.

- Paystack test and live modes use separate webhook signing secrets. The modern `Paystack-Signature` uses a timestamped HMAC-SHA512 over `timestamp.rawBody`, with the whole `whsec_` secret; the verifier checks a 300-second window and accepts multiple `v1` signatures during secret rotation.
- Paystack also continues to send the legacy `X-Paystack-Signature` while the corresponding secret API key remains active.
- The Reevizit verifier supports the legacy header using the mode-matched secret API key when modern signing is not required. It requires the modern signing secret in live mode. Therefore, a missing preview `PAYSTACK_WEBHOOK_SECRET` does **not by itself** prevent a test-mode webhook test if the preview is actually running with a valid `sk_test_` key and Paystack test webhook URL is configured.
- Generating and configuring a test `whsec_` remains recommended so the modern signature path can also be exercised before production. Live mode continues to require `PAYSTACK_WEBHOOK_SECRET` and refuses the legacy fallback.

The preview Render key-name audit cannot reveal secret values or confirm the configured mode. Do not infer the preview key prefix or mode solely from variable names. Verify mode/key consistency from the Render service's successful startup and the Paystack test-mode Dashboard before sending a test transaction.


---

## Final migration-history alignment — 9 December 2026

This section supersedes earlier pending-reconciliation warnings in this incident record.

- The owner directed that missing historical source files should not be reconstructed. The existing remote ledger was preserved as evidence.
- The feature branch initially contained 57 SQL migration files. The obsolete `20261206001300_restore_existing_refund_policy_for_commitments.sql` was removed because it was not represented in live history and contradicted the final owner decision that consultation commitments are non-refundable.
- The remaining 56 source migration versions are now all present in the live ledger. Fifty-four version-only alignment rows were added; the two already-exact source versions were left untouched.
- Live migration ledger is now 158 rows. All 104 pre-existing rows remain; zero existing rows were deleted or rewritten. No source migration SQL was re-executed as part of the repair.
- The 36 Dec 7/8 migration files and 12 represented Dec 6 consultation migrations were compared with stored SQL; the Stage 5 foundation matched after whitespace normalization. The older Stage 9 reconciliation function and branding catalogue SQL were superseded by more complete live state and were not replayed.
- Current CI database execution order is confirmed by `.github/workflows/reevizit-checks.yml`: schema-only baseline, all `20261207*.sql` in filename order, then all `20261208*.sql` in filename order, followed by the accounting, reconciliation, financial lifecycle, inquiry-rate-limit, and Paystack owner-confirmation tests.
- GitHub Actions on feature head `5d1bc195d3a97722e2d699d6f1d507b55b6a7e4`: Reevizit checks run **#884** passed both database and validate jobs; CI run **#514** passed.
- Current live snapshot: 54 accounts (18 NGN, 18 USD, 18 USDT); 16 payments, 16 events, 16 receipts; 2 balanced journal entries with 4 lines; zero unbalanced journals, refunds, settlements and payment exceptions. The two new Paystack test payments arrived on 9 December and each produced a balanced journal.
- PR #1 remains Draft and unmerged. Production and live Paystack configuration remain untouched.

The detailed mapping, dependency phases and forward operating rule are in `docs/MIGRATION-HISTORY-REPAIR-STRATEGY-2026-12-09.md`.
