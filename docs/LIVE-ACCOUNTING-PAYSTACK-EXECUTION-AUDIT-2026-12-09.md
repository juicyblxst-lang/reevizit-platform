# Live Accounting and Paystack Execution Audit — 9 December 2026

## Scope and safety

This is a live-state update for Supabase project `dddrsrplpvkncndpvxsn` (Reevizit). It supersedes older PR text that said the accounting migrations had not been applied. The project is shared; only the source-controlled Reevizit migrations in this batch were applied. No Known or AgentForge objects were dropped or modified.

The logical database backup and isolated PostgreSQL 17 restore were verified locally before live DDL. The local restore contained 94 tables and preserved the 14 payments, 14 payment events and 14 receipts.

## Migration execution

All 35 matching source-controlled migration files from the feature branch (December 7 accounting/finance batch plus the December 8 forward repair, including the terms-acceptance and generated-invoice-total migrations already represented in live history) now have a corresponding logical migration name in the live migration ledger.

The Supabase migration runner generated its own timestamp versions rather than using the original source timestamps. Several retries/reapplications produced duplicate logical migration names in the ledger. Do not delete, rewrite, renumber or otherwise normalize those rows. The SQL state was independently checked after application. Future work must use a migration runner that preserves the repository's exact version identifiers or a reviewed reconciliation process; do not blindly replay this batch.

The historical missing-source exception for `20261208090508` remains unchanged: its ledger row is preserved; do not fabricate or remove its source.

## Live accounting verification

- Chart of accounts: 54 accounts, 18 each for NGN, USD and USDT.
- Duplicate account codes within a currency: 0.
- Journal entries and journal lines: 0 and 0. No historical payment backfill was performed.
- Unbalanced journal entries: 0.
- Existing payments, payment events and receipts: 14 / 14 / 14, unchanged. The owner confirmed these are sandbox/test transactions; they are not opening-balance entries.
- Refund records: 0.
- Paystack settlement records: 0.
- Relevant Reevizit finance tables have RLS enabled.
- Accounting trigger functions are not executable by anon/authenticated.
- Exactly one enabled Paystack settlement accounting trigger exists: `reevizit_paystack_settlement_accounting_post`.
- Quote-expiry cron job exists.
- Reference-sequence permissions are restricted to service_role.
- The journal posting wrapper is service_role-only; the renamed internal implementation is not executable by service_role, anon or authenticated.

The accounting ledger is installed, but it is not populated with historical balances. Opening balances must be established from verified statements, not inferred from the 14 test payments.

## CI and preview

On feature head `63507a88b543484eed0730f82843123495d7a40e`:
- GitHub Actions run #849 (`48187694733`) passed validation and database jobs.
- Database job passed isolated PostgreSQL 17 migrations, accounting invariants, financial lifecycle, reconciliation schedule, quote-expiry schedule, transactional audit, reference sequence privilege, inquiry rate-limit and Paystack owner-confirmation tests.
- Render feature API preview deployment for the same commit is `live`.

## Paystack lifecycle status

- Callback status handling and webhook-signature verification are implemented and covered by passing API tests.
- Preview Render environment lists `PAYSTACK_MODE`, `PAYSTACK_SECRET_KEY` and `PAYSTACK_CALLBACK_URL`, but does not list `PAYSTACK_WEBHOOK_SECRET`.
- Production Render service remains on `main` and has no Paystack environment variable names configured.
- No secret values were read or changed. No Paystack dashboard settings were changed. No live payment was initiated.
- The owner-selected sandbox-first end-to-end test is still blocked until the test webhook signing secret is entered through Render's secret UI and the provider webhook is configured to the preview endpoint.
- Live activation remains blocked pending merchant readiness and live secret/webhook setup, explicit first-real-transaction approval, and a production release decision.

## Release boundary

PR #1 remains Draft and unmerged. Production Render and Vercel have not been deployed with this feature branch. Do not merge, promote or enable live Paystack without explicit owner approval.


## Migration-ledger count reconciliation — 9 December 2026

A subsequent full ledger read counted 103 rows total: 99 Reevizit rows and four rows belonging to other applications. The generated 9 December version group contains 59 rows. Nineteen logical migration names occur more than once, representing 23 extra rows beyond one row per repeated name. This is consistent with retries/reapplications recorded under fresh generated versions; it does not establish duplicated journal data. The 35 logical source-controlled migrations remain represented, but the remote migration history is not one-to-one with repository filenames.

The migration ledger has been preserved unchanged. Do not use `supabase db push`, replay source migrations, or run migration-repair commands until a reviewed version-by-version reconciliation maps all generated remote versions to the exact SQL source and records the outcome. Do not delete duplicate ledger rows as an ad hoc cleanup.

A separate detailed incident record is available at `docs/LIVE-ACCOUNTING-MIGRATION-EXECUTION-INCIDENT-2026-12-09.md`.
