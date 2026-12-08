# Reevizit migration repair decision — 2026-12-07

## Decision

Do not attempt to recreate the missing historical Stage 7/8/9 migration files as if they were the original sources. The connected Supabase project confirms that those historical versions are already recorded as applied. The original SQL bodies are not present in the inspected repository history or the recovered project archive.

Treat this as a **migration provenance and clean-rebuild gap**, not evidence that the live database is missing the corresponding application schema.

## Evidence captured

- Supabase project: `dddrsrplpvkncndpvxsn`.
- Live migration ledger: 44 records total; 40 Reevizit records and 4 records belonging to other applications in this shared project.
- Latest live Reevizit migration observed: `20261206180944` (`use_currency_aware_credit_in_invoice_creation`).
- The live ledger includes the historical Stage 7 versions `20261205064626` through `20261205065622`, Stage 8 versions `20261205065741` through `20261205072343`, and Stage 9 hardening version `20261205080500`.
- The current repository still lacks the original SQL bodies for 24 recorded Reevizit migration versions. A migration ledger row proves that a version was recorded as applied; it does not contain the original SQL body.
- The existing schema-only fixture `supabase/tests/fixtures/reevizit_schema_baseline.sql` is a capture of the live Reevizit schema through migration state `20261206180944`. It contains schema definitions, not production customer/payment rows.
- The live catalog inspection showed 29 Reevizit tables with RLS enabled, 209 constraints, 91 indexes, 44 routines, 3 sequences, 11 non-internal triggers, and no Reevizit RLS policies. This is a partial inventory, not yet a complete privilege/security equivalence proof.

## Safe repair path

1. **Preserve history.** Do not edit `supabase_migrations.schema_migrations`, invent historical SQL, backdate new files, replay old migrations, reset production, or run a blind `db push`.
2. **Preserve production data.** No production migration, data mutation, payment, refund, credential change, or deployment is authorized by this repair decision.
3. **Keep the live-state fixture as the test baseline.** The fixture is the known starting schema for isolated validation. Keep its provenance and capture migration state explicit. Do not describe it as a full backup.
4. **Use forward-only migrations from the current state.** New schema changes must have new timestamps later than the captured baseline and explicit preconditions/postconditions. They must be tested against the fixture before any production consideration.
5. **Keep the original migration gap documented.** Record the 24 missing source versions in the reconciliation register. If original SQL is later found, archive it separately with source/provenance and compare it; do not replay it just because it was recovered.
6. **Prove the full live state before production changes.** Capture and compare column types/precision, nullability/defaults, constraints, indexes, routines and overloads, owners/security/search paths/execute grants, triggers, table grants/default privileges, extensions, scheduled jobs, storage buckets/policies, and relevant enum/domain types. Exclude Known/AgentForge objects and migration records from Reevizit scope.
7. **Test on a disposable database.** Restore the schema-only fixture, apply only the forward migrations intended for that baseline, run API tests, SQL invariants, financial lifecycle tests, concurrency/idempotency tests, and security checks. A passing isolated run is not proof of production deployment.
8. **Require owner approval before production.** Verify a restorable backup/PITR point, capture preflight assertions, approve the exact migration commit and change window, halt on any mismatch, then compare the post-migration manifest and accounting invariants.

## Important current-state distinction

The live migration ledger ends at `20261206180944`. The December 7 feature migrations—including `20261207114000_manual_refunds_and_duplicate_payment_controls.sql` and later migrations—are repository changes, not confirmed live database changes. In the observed live schema, `reevizit_refunds_provider_check` still allowed `paystack` and `crypto_manual`; the new manual refund provider values were not yet present. Do not represent offline refund capture as live until its migration is separately reviewed, tested, approved, and applied.

## Accounting safeguards

- Consultation commitment payments remain non-refundable.
- Existing payment rows and immutable financial records must not be rewritten to make migration history look complete.
- Refunds must be represented as refund records and compensating journal entries, not edits to original payment records.
- NGN/USD two-decimal precision and the known USDT sub-cent precision limitation remain separate accounting design issues; do not silently alter numeric precision as part of migration provenance repair.

## Status

This document records the safe repair decision and execution guardrails. It does not claim that a full object-level manifest has been completed, that the production schema is fully equivalent to the repository, or that any production repair has been applied.


## Execution update — 8 December 2026

A fresh read-only inspection was performed against the connected project after the earlier repair decision. The live ledger now contains 47 total rows: 43 Reevizit and 4 other-application rows, latest Reevizit version `20261208090607`. The earlier 44/40 count in this document is historical and superseded. The current reconciliation is maintained in `supabase/tests/MIGRATION_HISTORY_RECONCILIATION.md`.

The original missing Stage 7/8/9 SQL was not recovered from the current repository or the previously inspected project archive. The faithful decision remains not to invent original SQL or rewrite history. The repair method is to preserve the live ledger, establish a fully compared current-state baseline, and use narrowly scoped forward-only migrations.

Fresh live checks found the Reevizit object inventory at 29 tables, 462 columns, 209 constraints, 91 indexes, 44 routines and 11 non-internal triggers. All Reevizit tables have RLS enabled; no Reevizit RLS policies exist, and the inspected table grants are limited to `postgres` and `service_role`. `pg_cron` is not installed. The inquiry rate-limit objects and Paystack invoice owner-confirmation queue/RPC are absent from live.

The live ledger also contains `20261208090508` / `fix_generated_invoice_total_checkout`, for which no exact source file exists in the current feature branch. Its relationship to the earlier missing `20261206165223` record remains unresolved. The tracked `20261208090607` repair source is present and recorded live.

Reevizit CI run #758 passed on feature head `bf5307a4f07c42a932933dcc1ecd4cdbc79d19dd`, applying the forward migration set and tests in isolated PostgreSQL. This does not establish live schema equivalence.

No live database mutation was performed. A Supabase development-branch quote was US$0.01344/hour; no branch was created. The complete manifest comparison, isolated staging, backup/PITR verification and approved change window remain prerequisites before live DDL.
