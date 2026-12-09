# Live Supabase forward-repair batch — 8 December 2026

## Status

**Prepared, not applied to live Supabase.** The shared database is on the Free plan, no verified off-site logical backup or restore test has been supplied, and the historical source for migration record `20261208090508` remains unrecovered. No live DDL or financial data has been changed during this repair pass.

Target project: `dddrsrplpvkncndpvxsn` (PostgreSQL 17.6; shared by Reevizit, Known and AgentForge).

## Verified baseline comparison

Baseline source: `supabase/tests/fixtures/reevizit_schema_baseline.sql`, captured from the live Reevizit schema through migration `20261206180944`. This is a schema-only fixture, not a database backup.

Read-only comparison against the current live catalog:

| Area | Baseline | Live | Result |
|---|---:|---:|---|
| Reevizit tables | 29 | 29 | Exact table-name match |
| Baseline columns | 331 | 333 | All 331 baseline column definitions match; two expected terms-acceptance columns are added |
| Constraints | 209 | 209 | Names and definitions match |
| Explicit non-constraint indexes | 45 | 45 | Names and definitions match |
| Non-internal triggers | 11 | 11 | Names and definitions match |
| Reevizit routines | 44 | 44 | 43 unchanged routine bodies match; checkout routine is the expected six-argument to eight-argument terms-acceptance replacement |
| RLS-enabled tables | 29 | 29 | All enabled |
| RLS policies | 0 | 0 | No policies |
| Reevizit sequences | 3 | 3 | Names match |

The two live-only columns are `commitment_terms_version` and `commitment_terms_accepted_at` on `public.reevizit_payment_attempts`. The live checkout routine requires and persists the accepted terms version/time. Its invoice insert omits the generated `reevizit_invoices.total` column, allowing PostgreSQL to compute it.

The 46 remaining live indexes are constraint-backed primary-key/unique indexes; the 45 explicit baseline indexes match exactly. The baseline/live column comparison accounts for generated expressions via PostgreSQL's generated-column metadata and stored expression. All live Reevizit routines are owned by `postgres`, use an empty search_path setting, and the inspected execute grants are limited to `postgres` and `service_role`.

### Live-only/platform differences and remaining grant issue

- The live project has five installed extensions: `pg_stat_statements`, `pgcrypto`, `plpgsql`, `supabase_vault`, and `uuid-ossp`. These include Supabase/platform extensions beyond the fixture's application baseline.
- `pg_cron` is not installed and `cron.job` is absent.
- All 29 Reevizit tables have RLS enabled and no Reevizit policies.
- The three Reevizit reference sequences currently grant USAGE to `anon` and `authenticated` as well as server roles. Migration `20261207125000_restrict_reevizit_reference_sequence_privileges.sql` revokes browser-role access and grants explicit server-role access.
- Global default privileges in the shared `public` schema are not to be changed by this repair.

## Migration record 20261208090508

The live ledger contains both:

- `20261206165223 — fix_generated_invoice_total_checkout`
- `20261208090508 — fix_generated_invoice_total_checkout`

Neither exact timestamped source file is present on the feature branch or `main`. GitHub's available path history did not return a recoverable commit for the old timestamped path. Do not infer that the two records are identical or that the later record is an alias for the earlier one.

The current functional invariant is independently verified: the tracked `20261208090607_fix_consultation_invoice_generated_total.sql` is recorded live, and the live eight-argument checkout routine no longer inserts into the generated invoice-total column. Therefore the **runtime defect is repaired**, while the **historical provenance of 20261208090508 remains unresolved**. Preserve that ledger row unchanged, record it as an unrecovered historical source exception, and do not replay or fabricate its SQL.

The other already-applied forward exception is `20261207118000_record_consultation_terms_acceptance.sql`, recorded live as `20261208084137 — record_consultation_terms_acceptance`. Its two columns and eight-argument checkout routine are present. Do not apply the source file again to live.

## Exact candidate forward-only batch

The following 32 tracked migrations are absent from the live migration ledger and form the candidate batch, in timestamp order. Apply each as its own reviewed migration, stopping at the first error.

1. `20261207090000_double_entry_accounting_foundation.sql`
2. `20261207091000_manual_payments_and_reconciliation.sql`
3. `20261207092000_internal_operations_task_queue.sql`
4. `20261207093000_invoice_and_consultation_accounting_posting.sql`
5. `20261207094000_statement_auto_matching.sql`
6. `20261207095000_accounting_reconciliation_controls.sql`
7. `20261207096000_cash_summary_paid_expenses_only.sql`
8. `20261207097000_accounting_receipts_and_commitment_forfeiture.sql`
9. `20261207100000_daily_accounting_reconciliation_schedule.sql`
10. `20261207101000_idempotent_manual_payment_capture.sql`
11. `20261207102000_statement_line_ignore_control.sql`
12. `20261207103000_statement_import_deduplication.sql`
13. `20261207104000_verify_statement_match_targets.sql`
14. `20261207105000_invoice_exception_fund_allocation.sql`
15. `20261207106000_require_full_settlement_payment_allocation.sql`
16. `20261207106100_payment_allocation_receipts_and_commitment_credit.sql`
17. `20261207107000_balance_sheet_and_ar_aging_reports.sql`
18. `20261207108000_reconcile_paystack_clearing_balances.sql`
19. `20261207109000_statement_opening_closing_balances.sql`
20. `20261207110000_reconcile_bank_statement_balances.sql`
21. `20261207111000_consultation_underpayment_topups.sql`
22. `20261207112000_add_usdt_as_third_accounting_currency.sql`
23. `20261207113000_async_finance_export_jobs.sql`
24. `20261207114000_manual_refunds_and_duplicate_payment_controls.sql`
25. `20261207115000_paystack_settlement_ingestion_and_cash_flow.sql`
26. `20261207116000_post_paystack_settlement_journals.sql`
27. `20261207119000_inquiry_rate_limits.sql`
28. `20261207120000_paystack_invoice_owner_confirmation.sql`
29. `20261207121000_daily_quote_expiry_schedule.sql`
30. `20261207122000_transactional_commercial_audit_wrappers.sql`
31. `20261207124000_transactional_catalogue_audit_wrappers.sql`
32. `20261207125000_restrict_reevizit_reference_sequence_privileges.sql`

### Explicit exclusions

- `20261207118000_record_consultation_terms_acceptance.sql`: already applied live under version `20261208084137`; do not replay.
- `20261208090607_fix_consultation_invoice_generated_total.sql`: already applied live and verified; do not replay.
- `20261208090508`: source not recovered; preserve the ledger record and do not replay.
- `20261206165223` and the other historical files missing from the repository: do not reconstruct or replay.
- Timestamp-renamed historical counterparts under the 20261205/20261206 feature filenames: do not replay against the shared live database.

## Shared infrastructure boundary

Migration `20261207100000` installs `pg_cron` and schedules the Reevizit daily accounting reconciliation. Migration `20261207121000` schedules daily quote expiry and depends on `cron.job`. Migration `20261207119000` optionally schedules stale rate-limit cleanup when pg_cron exists.

The original accounting-schedule migration granted privileges on **all** tables in the shared `cron` schema to `postgres`. That broad grant has been removed from the feature branch; only schema USAGE for `postgres` remains. The migrations create Reevizit-named jobs only. Enabling the pg_cron extension is still a shared project-level dependency and must be included in the approved change window.

## Isolated test evidence

GitHub Actions run #764 passed on the previous feature head `4133a8aa3cef3c940dcc54d3d7cc00f47871a72c`. The database job restores the schema-only baseline into disposable PostgreSQL 17 with pg_cron, applies the December 7 and December 8 migration files in order, and runs accounting invariants, scheduling controls, permissions checks, concurrency checks, commercial-audit atomicity, financial lifecycle, inquiry-rate-limit and Paystack owner-confirmation tests.

That run validates the complete candidate migration chain against the captured fixture. It is not a managed Supabase branch or a full restore of the shared live project. After narrowing the cron grant, GitHub Actions run **#770** passed on commit `ab48e4f93a751c8d3c0511a035c280ff77eed4bc` ([run details](https://github.com/juicyblxst-lang/reevizit-platform/actions/runs/48174476438)). Both validation and database jobs passed. The isolated database job restored the baseline, applied all December 7 and December 8 migration files, and passed accounting invariants, schedule checks, private-note access, sequence privilege checks, concurrent document numbering, concurrent quote revisions, quote-expiry schedule, commercial audit atomicity, financial lifecycle, inquiry rate-limit and Paystack owner-confirmation tests. This includes the narrowed cron grant.

## Live apply gates

1. Obtain a fresh full logical backup of the **shared database**, including the other applications' data, and verify that it restores to an isolated PostgreSQL instance. The schema-only fixture is not a backup.
2. The connected Supabase organization is on the Free plan. Supabase's current backup guidance says automatic daily backups are for Pro, Team and Enterprise; Free projects should maintain their own logical exports. No backup or restore evidence has been verified in this task.
3. A Supabase development branch was not created. The last branch cost quote was US$0.01344/hour; no recurring cost was incurred and no branch cost approval is assumed.
4. Confirm the pg_cron project-level extension change and scheduled jobs in the maintenance window.
5. Capture pre-apply counts and financial invariants; confirm the exact candidate list and current ledger immediately before application.
6. Apply the 32 migrations one at a time. Do not edit migration history manually, run blind `db push`, reset the database, or modify non-Reevizit objects.
7. After each migration, verify its ledger entry and expected objects. After the batch, rerun the schema/permissions manifest, accounting invariants, journal balance checks, reconciliation checks, sequence grants, cron schedules, rate-limit tests and Paystack owner-confirmation tests.
8. Keep Paystack in sandbox mode. This database batch does not itself establish merchant readiness, owner-admin authorization, end-to-end provider acceptance, or USDT sub-cent precision.

## Current decision

**Do not apply to live yet.** The candidate batch is prepared and the baseline comparison is complete, but a verified full logical backup/restore is a hard prerequisite on this Free-plan shared project. The 20261208090508 historical provenance remains an explicit exception and must not be falsified to unblock forward repair.


## Pre-apply Reevizit row-count snapshot

Captured read-only on 8 December 2026 before any candidate live migration. These are exact `count(*)` results and provide a comparison point for post-apply verification; they are not a substitute for a backup.

| Table | Rows | Table | Rows |
|---|---:|---|---:|
| `reevizit_audit_log` | 0 | `reevizit_catalogue_package_services` | 12 |
| `reevizit_catalogue_packages` | 4 | `reevizit_catalogue_services` | 12 |
| `reevizit_consultations` | 4 | `reevizit_document_activity` | 11 |
| `reevizit_document_counters` | 2 | `reevizit_exchange_rates` | 29 |
| `reevizit_expenses` | 0 | `reevizit_financial_activity` | 15 |
| `reevizit_inquiries` | 11 | `reevizit_inquiry_activity` | 11 |
| `reevizit_inquiry_packages` | 2 | `reevizit_inquiry_services` | 17 |
| `reevizit_invoice_items` | 11 | `reevizit_invoices` | 11 |
| `reevizit_payment_attempts` | 15 | `reevizit_payment_events` | 14 |
| `reevizit_payment_exceptions` | 0 | `reevizit_payment_links` | 15 |
| `reevizit_payments` | 14 | `reevizit_project_activity` | 11 |
| `reevizit_project_milestones` | 0 | `reevizit_projects` | 11 |
| `reevizit_quote_version_items` | 0 | `reevizit_quote_versions` | 0 |
| `reevizit_quotes` | 0 | `reevizit_receipts` | 14 |
| `reevizit_refunds` | 0 | | |



## 8 December follow-up — idempotency hardening and backup gate

- Added candidate migration `20261208093000_harden_journal_idempotency.sql` as migration 33, to run after the original 32-migration batch.
- It wraps the existing journal-posting implementation and checks the full semantic retry payload (description, currency, metadata, ordered account/debit/credit/memo lines) before reusing an existing source/event journal. A changed payload raises a unique-violation conflict. Null source IDs are serialized and deduplicated by source type/event instead of bypassing the existing partial unique index.
- The previous implementation is retained as a private internal function; the service-role public entry point performs the conflict check. No historical posted journal is rewritten.
- Added regression assertions to `supabase/tests/accounting_invariants.sql` for exact retries, conflicting retries, and null-source retries; also added standalone `supabase/tests/journal_idempotency.sql`.
- The 33-migration batch has **not** been applied to live Supabase. The idempotency migration is feature-branch source only until backup/restore verification is complete.
- The available Supabase connector has no logical export/download or restore action, and no database connection credential is available in this execution. Added `docs/SHARED-SUPABASE-LOGICAL-BACKUP-RUNBOOK-2026-12-08.md` for a free client-side PostgreSQL 17 custom-format dump and isolated restore verification. The backup has **not** been obtained or verified.
- Therefore the live DDL gate remains closed. Do not apply any of the 33 migrations until the full shared-database dump is supplied and the isolated restore evidence passes.


## 8 December execution update — migration-history exception, settlement fix and CI

### Historical migration version 20261208090508

The live migration ledger currently contains:
- `20261208084137` — `record_consultation_terms_acceptance`
- `20261208090508` — `fix_generated_invoice_total_checkout`
- `20261208090607` — `fix_consultation_invoice_generated_total`

The original source file for `20261208090508` is not present in the feature branch and has not been reconstructed. This is now treated as a **closed historical-source exception**, not a reason to block forward work:
- Preserve the existing migration-history row; do not delete, edit, fabricate or replay it.
- Read-only live inspection confirms `reevizit_invoices.total` is generated as `subtotal - discount - consultation_credit_applied`.
- Read-only live inspection of the current eight-argument consultation checkout RPC confirms its invoice insert omits the generated `total` column.
- The accepted terms version and acceptance timestamp columns are present.
- The later source-controlled migration `20261208090607_fix_consultation_invoice_generated_total.sql` is also recorded in the live ledger and verifies/rebuilds the checkout RPC against its current signature.

Proceed using the verified current schema and later forward-only migrations. Do not recreate the missing historical file merely to make filenames line up.

### Settlement journal defect

CI exposed that Paystack settlement journal posting had two writers:
- An `AFTER INSERT` trigger on `reevizit_paystack_settlements` already posted the canonical journal.
- The settlement RPC also called `reevizit_post_journal`, attempting a second journal with different memo/metadata values for the same source/event.

The settlement RPC now relies on the trigger as the single journal writer. The accounting invariant now asserts the trigger exists and is enabled, the trigger function posts the bank/fees/clearing lines, and the RPC does not issue a duplicate journal. The cash-flow lifecycle test now uses Africa/Lagos reporting dates, matching the report's documented timezone.

### CI verification

GitHub Actions run **#828** on commit `7986ac1288cf6db451cd9021cb011822b08c8569` passed both jobs:
- API syntax, API tests, web production build and public-build secret scan.
- PostgreSQL 17 baseline restore and all December 7/8 candidate migrations in isolation.
- Accounting invariants, journal idempotency, schedules, permissions, sequence grants, concurrency, commercial audit atomicity, financial lifecycle, inquiry rate limits and Paystack owner-confirmation tests.

This is isolated CI evidence, not a live migration or a production release.

### Current live database read-only check

The current live database still has no Reevizit chart-of-accounts or journal tables. The 14 confirmed legacy Paystack payments, their 14 payment events and 14 receipts remain present; the confirmed NGN payment total remains ₦742,000. Those 14 payments remain owner-confirmed sandbox transactions and must not be backfilled into the new ledger.

No accounting migration from the candidate batch was applied by this execution. The full logical backup and isolated restore verification remain outstanding. Keep live DDL closed until that backup is produced and verified.


### Latest verification after Paystack callback hardening

GitHub Actions run **#840** also passed both validation and database jobs on code commit `1e67cf509122721237a9c670a481e73265100c32`. The API test suite now covers Paystack pending, failed, abandoned, reversed and unknown verification states. The full PostgreSQL 17 migration suite again passed, including the single-writer settlement journal invariant and the complete financial lifecycle. Live DDL remains gated only by the verified full backup/restore requirement and the pre-apply live-state reconciliation.


## Live execution follow-up — 9 December 2026

### Logical backup and restore verification

Owner-created PostgreSQL 17.12 custom-format dump from the live PostgreSQL 17.6 Supabase database. Archive inspection reported 935 TOC entries. Local restore completed successfully into isolated PostgreSQL 17 after excluding Supabase Vault-specific extension/schema/secret rows from the local restore list and creating the missing local `authenticated` role. The restored database contains 94 tables across auth, public, realtime, storage and supabase_migrations. The three critical payment tables contain 14 payments, 14 payment events and 14 receipts, matching the live audit. Original dump was preserved. This verifies the application database restore; Vault secret recovery was not tested.

### Forward accounting and payment schema application

The live Reevizit Supabase project now has the accounting foundation and subsequent accounting/payment-control objects installed. Read-only verification confirms:
- 54 chart-of-account rows: 18 each for NGN, USD and USDT.
- Journal entries and journal lines tables exist and are RLS-enabled.
- Paystack settlement, invoice-owner-confirmation, inquiry-rate-limit, finance-export and operations-task tables exist and are RLS-enabled.
- Journal posting entry point is executable by service_role only; anon/authenticated cannot execute it. The internal posting implementation is not directly executable by public roles or service_role.
- A rollback-only live SQL test confirmed exact journal retries are reused and conflicting retries are rejected. The temporary test journal was rolled back; no test journal remains.
- Zero unbalanced posted journals.
- Existing payment/event/receipt counts remain 14/14/14. No historical payment rows were backfilled; no opening-balance journal was created.
- Daily accounting reconciliation, inquiry-rate-limit cleanup and quote-expiry cron jobs are present and active.

### Migration ledger caution

The Supabase migration apply workflow generated current-time version identifiers rather than preserving the source filenames' timestamps. During execution, repeated apply attempts produced duplicate migration-history names/versions for some idempotent DDL batches. The final journal-idempotency SQL is present and its runtime behavior was verified, although an apply attempt encountered a version-key collision before a clean history record was confirmed. Do not delete, rewrite or fabricate migration-history rows. Treat the ledger as requiring a separate reconciliation against actual schema state and source migrations before any future CLI `db push` or automated migration sync. The original historical missing source version remains preserved.

### Paystack lifecycle status

Feature-branch API code for Paystack pending/reversed/unknown status handling, webhook signature validation, live-mode gates and owner confirmation passed CI run #840 (both validate and PostgreSQL database jobs). The Render feature API is live on `feature/branding-catalogue`; production API remains on `main`. Preview Render environment currently lists PAYSTACK_MODE, PAYSTACK_SECRET_KEY and PAYSTACK_CALLBACK_URL, but does not list PAYSTACK_WEBHOOK_SECRET or PAYSTACK_LIVE_ENABLED. Production API lists no Paystack variables. No Paystack Dashboard webhook configuration, live credentials, production environment or real charge was changed. Sandbox webhook end-to-end verification remains blocked on the preview webhook signing secret and provider dashboard configuration. Real-money mode remains disabled.

## Corrected live execution status — 9 December 2026 (supersedes earlier pre-backup status)

The owner completed a PostgreSQL 17 logical dump and isolated restore. The restored application database had 94 tables; the three legacy payment tables restored with 14 payments, 14 payment events and 14 receipts.

The live forward accounting/payment migrations were subsequently applied. Reconciliation against the source migration directory confirms all 34 expected source migration names are represented in the live Supabase migration ledger. The ledger currently contains 103 records, including repeated migration names/version entries produced during repeated apply attempts. **Do not delete, rewrite, or fabricate migration history. Do not run a routine supabase db push or automated migration sync until the ledger is reconciled against the live schema and source.** The missing historical source version remains preserved as a closed exception.

Live read-only verification:
- Chart of accounts: 54 rows, comprising 18 each for NGN, USD and USDT.
- Journal entry and journal line tables exist; there are currently zero journal entries and zero journal lines.
- No unbalanced journals exist. No historical sandbox payment was backfilled.
- Legacy payments/events/receipts remain 14/14/14.
- 48 Reevizit tables have RLS enabled and currently have zero table policies; privileged server-side access remains through the service role.
- Journal posting, Paystack event processing and refund event processing functions are executable by service_role; anon and authenticated cannot execute them.
- Daily accounting reconciliation, inquiry rate-limit cleanup and quote-expiry cron jobs are present and active.

The earlier statements in this document that the live DDL gate was still closed and that no accounting migrations had been applied are superseded by this section.

### Current remaining work
1. Reconcile the 103-row migration ledger into a documented baseline without deleting history or risking a future db push.
2. Perform controlled live smoke tests of journal posting, exact retry, conflicting retry, manual refund controls, settlement ingestion and owner-confirmation behavior. The CI suite passes, but the live DB has not yet recorded production journal entries.
3. Establish real-world opening balances from bank/clearing statements before any non-test payment is posted.
4. Complete preview Paystack webhook verification using the actual test webhook signing secret and Paystack Dashboard configuration.
5. Production Paystack remains disabled and production deployment remains on main; no live credentials or live charge have been used.


## Live rollback-only smoke tests — 9 December 2026

Executed directly against the live Reevizit database as service_role inside explicit transactions, then rolled back:
- Journal posting created a balanced two-line test entry; an exact retry reused the same entry; a changed payload for the same source/event was rejected as an idempotency conflict.
- Paystack charge event with an unknown reference was safely classified as ignored and recorded an exception inside the test transaction; exact repeated event returned duplicate_event.
- Paystack refund event with an unknown transaction reference was safely classified as unmatched_refund; exact repeated event returned duplicate_event.
- Post-rollback read-only verification found zero smoke-test journal rows, zero smoke-test payment events/exceptions, and unchanged counts: 14 payments, 14 payment events, 14 receipts, zero journal entries and zero journal lines.

These tests verify database-side posting idempotency and unmatched/duplicate event behavior without leaving test records. They do not substitute for a real Paystack sandbox webhook delivery/signature test, settlement ingestion against provider data, or a real refund workflow.
