# Reevizit — payment and finance transition snapshot

**Snapshot commit:** `78fdb9f3ceadc282c6268a40ac50160a892fb69c`  
**Branch:** `feature/branding-catalogue`  
**PR #1:** Draft, open, unmerged  
**Live Supabase project:** `dddrsrplpvkncndpvxsn` (shared project)

This file records the exact code checkpoint before the live-payment hardening work. It is a source-control snapshot, not a database backup and not a restore point for live data.

## What is verified at this checkpoint

- GitHub Actions run #770 passed on `ab48e4f93a751c8d3c0511a035c280ff77eed4bc`; this includes API tests/build and the isolated PostgreSQL 17 migration suite applying the December 7/8 candidate migrations against the schema-only Reevizit fixture.
- Live Reevizit schema has 29 tables; all 331 baseline column definitions match, plus the two live terms-acceptance fields; 209 constraints, 45 explicit indexes and 11 triggers match baseline definitions.
- Existing live application rows are present (see exact per-table counts in `docs/LIVE-SUPABASE-FORWARD-REPAIR-BATCH-2026-12-08.md`).
- Paystack test flow has previously been exercised in the feature environment, but this snapshot does not claim a live Paystack provider transaction or live settlement test.

## Finance design checkpoint

The feature-branch accounting design includes:
- currency-specific charts of accounts for NGN and USD, with USDT added as a separate third currency in a later migration;
- balanced debit/credit journal posting in PostgreSQL transactions;
- posted journal immutability and reversal entries instead of editing posted history;
- source-event uniqueness and transaction-scoped locking for journal idempotency;
- payment/refund posting hooks;
- Paystack clearing, fees and settlement reconciliation;
- explicit exception handling for partial, overpaid, underpaid, duplicate, late and unmatched payments;
- owner review before invoice Paystack webhook confirmation;
- accounting invariants and financial lifecycle tests.

Important boundaries:
- The accounting migrations are **not installed in live Supabase** at this snapshot. The live database therefore does not yet have the double-entry ledger tables, journal-posting functions, or accounting triggers.
- Historical payments are not automatically backfilled into a new journal ledger by the foundation migration. An approved opening-balance / historical cutover method is still required before reporting historical balances from the ledger.
- USDT token-level sub-cent precision is not supported by the current two-decimal model. Do not enable USDT customer payments.
- The 32-migration forward batch and exact exclusions are documented in `docs/LIVE-SUPABASE-FORWARD-REPAIR-BATCH-2026-12-08.md`.
- The unresolved historical migration row `20261208090508` remains preserved and is not replayed or fabricated.

## Paystack security checkpoint

Current feature code:
- initializes transactions server-side using the secret key;
- uses provider-generated references and an idempotent database checkout attempt;
- verifies callback references server-side with Paystack's Verify Transaction endpoint;
- checks NGN currency and integer kobo amount format before calling the database event processor;
- validates webhook signatures against the raw request body;
- uses event IDs to make provider events idempotent;
- keeps invoice webhook success pending owner confirmation, while the consultation commitment flow follows its separate confirmation path.

The live payment environment is not verified here. Render secret values are intentionally not read into repository or chat context. Live mode must remain disabled until the live ledger is installed and verified, the deployed production API is configured with the matching live secret and callback, the Paystack live webhook is registered, and a low-value owner-controlled live transaction is reconciled end-to-end.

## Snapshot restore/reference procedure

For source rollback, check out commit `78fdb9f3ceadc282c6268a40ac50160a892fb69c` or compare the current feature branch against it. Do not reset or force-push the branch. This checkpoint does not restore database state, secrets, Render environment values, Paystack dashboard configuration, or transactions.

**No production deployment, live Paystack charge, live database migration, or live environment-variable change is authorized by this snapshot document.**
