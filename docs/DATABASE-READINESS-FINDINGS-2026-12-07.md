# Reevizit database readiness findings — 2026-12-07 (continued)

## Validation runner

The latest feature-branch commit at the time of inspection is `50ade3b7bb456bf65c65950d428626744bcb8ec0`.

GitHub Actions created Reevizit checks run `47900555237` for the prior branch head, but it completed with `startup_failure` and returned zero jobs. The run therefore did not execute either the API or isolated database job. GitHub's retry endpoint rejected a retry because the run was not retryable. Do not describe the test suite as passing or failing: it did not start.

The Vercel check continues to report `build-rate-limit`. This is an account/platform build quota failure and does not establish a source compilation result.

## pg_cron compatibility

The live database extension inventory did not include `pg_cron`, and querying `cron.job` returned relation-not-found. The original inquiry rate-limit migration unconditionally called `cron.schedule`, which would fail on this live state.

The branch migration `20261207119000_inquiry_rate_limits.sql` was updated so scheduling is conditional on the presence of `cron.schedule(text,text,text)`. If pg_cron is not enabled, the inquiry rate-limit table/function can still be installed; a notice is raised and cleanup is not scheduled. The cleanup function remains available for a later cron setup. The isolated CI environment installs pg_cron, so the scheduling regression remains testable there.

Supabase's current documentation says Cron is powered by pg_cron and must be enabled in the project's Integrations dashboard before scheduling jobs. See https://supabase.com/docs/guides/cron/install and https://supabase.com/docs/guides/cron.

## Live accounting schema observations

The live Reevizit schema contains 29 tables, including payments, refunds, receipts, expenses and financial_activity. It does not currently contain a chart-of-accounts, journal-entry header, or journal-line table (searched names containing ledger, journal, account, and reconciliation returned no rows). This means a persistent double-entry general ledger is not present in the live schema snapshot inspected here.

The live schema does have a reconciliation routine named `reevizit_admin_financial_reconciliation()`, but its existence does not establish a journal-based ledger or prove reconciliation completeness. This requires a source-level review of the routine and the branch's pending accounting migrations.

Currency constraints observed in live schema:
- Quotes, quote versions, invoices, expenses, catalogue indicative prices and inquiry package snapshots are restricted to NGN/USD.
- Payment attempts, payment links, payments, receipts and refunds allow NGN/USD/USDT.
- Payment provider checks currently allow Paystack and crypto_manual on attempts, links, payments and refunds.
- Financial amount columns are generally numeric(18,2); FX rates are numeric(20,8). This confirms the known two-decimal USDT accounting limitation.
- The live FX table models USD as base and NGN as quote; it is not a general FX matrix.

Do not infer that USDT is already a complete third accounting currency just because payment-related tables accept its code. The quote/invoice/expense constraints and the absence of a live general ledger show that end-to-end USDT accounting remains incomplete in this live schema.

## Safety and current state

- No live DDL, DML, grants, migration application, payment, refund, or deployment was performed.
- The sequence privilege migration and regression test remain branch-only.
- The sequence grants in live Supabase are unchanged.
- The rate-limit cleanup scheduler is not active in live Supabase because pg_cron is not enabled.
- Full object equivalence and accounting lifecycle correctness remain unproven pending isolated CI execution and detailed routine/ledger review.
