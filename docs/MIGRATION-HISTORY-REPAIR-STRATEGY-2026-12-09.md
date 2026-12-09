# Reevizit migration-history alignment and execution-order repair

**Branch:** `feature/branding-catalogue`  
**Supabase project:** `dddrsrplpvkncndpvxsn`  
**Prepared:** 9 December 2026  
**Mode:** forward-only, additive migration-history repair; preserve every existing remote row.

## Decision and scope

The owner has directed that missing historical source files are not to be reconstructed. Preserve the remote ledger as evidence, learn from the runner behavior, align the current repository versions to the already-applied database state, and move forward. Do not replay already-applied DDL, delete/renumber existing remote migration rows, reset the shared project, or touch the Known/AgentForge objects.

The local PostgreSQL 17 logical backup and isolated restore were completed before the live accounting migration work. The restore was checked at 94 tables with 14 payments, 14 payment events and 14 receipts. The backup remains the recovery point; no additional restore is needed for this metadata-only repair.

## Findings

- Current feature migration files before cleanup: **57**.
- Live Supabase migration ledger: **104 rows**, including **4 other-application rows**.
- Distinct live logical migration names: **81**.
- Repeated logical names: **19**, producing **23 extra rows**. Eighteen repeated groups have identical stored SQL fingerprints; `fix_generated_invoice_total_checkout` has two different SQL fingerprints and is historical, not a duplicate to delete.
- **51/57** current source files have a live logical-name counterpart; only **2/57** already use the exact source version and name.
- The 36 files dated Dec 7/8 were compared to stored live SQL and match after SQL whitespace/comment normalization. The 12 represented Dec 6 consultation migrations also match stored live SQL. The Dec 5 Stage 5 foundation matches after whitespace normalization.
- The current Stage 9 financial reconciliation source differs from its stored historical SQL, but the live function is a later superset that includes consultation reconciliation. Do not replay the older source.
- The current branding catalogue source differs from the stored historical SQL, but the live catalogue schema and populated service/package data reflect later catalogue work. Do not replay its older seed state.
- The remaining unmatched catalogue migrations have their effects in the live schema/data: service catalogue records, category/exclusion columns and values, and cleaned published price notes.
- The old six-argument public checkout RPC is superseded and explicitly dropped by the later eight-argument consultation-terms migration.
- The non-refundable enforcement is present in the later manual refund controls and the live refund function. The later owner decision is that consultation commitments are non-refundable.
- `20261206001300_restore_existing_refund_policy_for_commitments.sql` is not represented in the live ledger and conflicts with the final owner decision. It must not remain as a pending migration that could restore refundability.

## Execution dependency order

The existing `reevizit-checks.yml` database job is the authoritative CI execution order: it restores the schema-only Reevizit baseline, applies `20261207*.sql` in lexicographic filename order, then applies `20261208*.sql` in lexicographic filename order, and runs the accounting/lifecycle invariants after those batches. This sequence is correct; do not parallelize migrations.

### Dec 7 dependency phases

### 1. Accounting core

**Range:** `20261207090000_double_entry_accounting_foundation.sql → 20261207092000_internal_operations_task_queue.sql`

Creates the chart of accounts, journal engine, payment/reconciliation base and operations queue. This is the foundation for every subsequent accounting control.

### 2. Posting and source-document matching

**Range:** `20261207093000_invoice_and_consultation_accounting_posting.sql → 20261207103000_statement_import_deduplication.sql`

Adds invoice/consultation posting, statement auto-matching, reconciliation controls, cash summaries, receipt/forfeiture handling, daily schedule, idempotent capture, ignore controls and statement import deduplication.

### 3. Payment allocation and bank reconciliation

**Range:** `20261207104000_verify_statement_match_targets.sql → 20261207112000_add_usdt_as_third_accounting_currency.sql`

Validates match targets; adds exception-fund and full-settlement allocation, receipt/commitment credit, balance sheet and AR aging, Paystack clearing, statement opening/closing, bank reconciliation, consultation top-ups and separate USDT accounting.

### 4. Refund, settlement and operational controls

**Range:** `20261207113000_async_finance_export_jobs.sql → 20261207121000_daily_quote_expiry_schedule.sql`

Adds async export jobs, manual refund/duplicate controls, Paystack settlement ingestion and journal posting, consultation terms acceptance, inquiry rate limits, owner confirmation and quote-expiry scheduling.

### 5. Audit and privilege hardening

**Range:** `20261207122000_transactional_commercial_audit_wrappers.sql → 20261207125000_restrict_reevizit_reference_sequence_privileges.sql`

Wraps commercial/catalogue audit writes transactionally and restricts reference sequence privileges. These are intentionally late because they wrap or tighten objects created earlier.

### Dec 8 forward repairs

1. `20261208090607_fix_consultation_invoice_generated_total.sql` — final generated-invoice total correction; exact source version already exists in the live ledger.
2. `20261208093000_harden_journal_idempotency.sql` — final journal retry/idempotency hardening; depends on the journal foundation and posting wrappers.
3. `20261208131000_automatic_paystack_invoice_settlement.sql` — final settlement-to-invoice posting automation; depends on settlement ingestion and settlement journal posting.

### Ordering rules

- Chart of accounts and journal primitives precede all posting and reconciliation functions.
- Payment capture and invoice/consultation posting precede receipt generation and allocation.
- Statement import/deduplication precedes auto-matching and bank reconciliation.
- Opening/closing balances precede bank statement balance reconciliation.
- Paystack settlement ingestion precedes settlement journal posting; the final automatic settlement wrapper comes last.
- Audit wrappers and sequence privilege restrictions run after the business objects they wrap or constrain.
- Run the full CI database job after any migration file change. It is the executable test of this order against the PostgreSQL 17 schema baseline.

## Source-version alignment register

| Source version | Migration file | Existing remote version(s) by logical name | Treatment |
|---|---|---|---|
| `20261205061913` | `20261205061913_create_reevizit_stage5_foundation.sql` | `20261205061913` | Already aligned: exact local version and name exists |
| `20261205080900` | `20261205080900_stage_9_financial_reconciliation_report.sql` | `20261205080930` | SUPERSEDED: live reconciliation function is a later superset including consultations |
| `20261205120000` | `20261205120000_branding_catalogue.sql` | `20261205120405` | SUPERSEDED: live catalogue schema/data reflect later catalogue changes; do not replay older seed state |
| `20261205130000` | `20261205130000_public_consultation_checkout.sql` | — | SUPERSEDED: old 6-arg RPC is dropped by the later 8-arg terms-acceptance migration |
| `20261205150000` | `20261205150000_professional_services_catalogue.sql` | — | EFFECT PRESENT: current catalogue service rows and package state already populated |
| `20261205160000` | `20261205160000_catalogue_categories_and_exclusions.sql` | — | EFFECT PRESENT: columns and service category/exclusion values verified live |
| `20261205170000` | `20261205170000_catalogue_price_note_cleanup.sql` | — | EFFECT PRESENT: published USD price notes already reflect cleanup |
| `20261206000100` | `20261206000100_standalone_consultation_commitments.sql` | `20261206174331` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261206000200` | `20261206000200_consultation_payment_links_and_credit.sql` | `20261206174620` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261206000300` | `20261206000300_keep_commitment_pending_on_failed_charge.sql` | `20261206174825` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261206000400` | `20261206000400_connect_consultation_credit_to_project_creation.sql` | `20261206175044` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261206000500` | `20261206000500_apply_consultation_credit_to_project_balance.sql` | `20261206175147` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261206000600` | `20261206000600_apply_commitment_credit_to_project_invoice.sql` | `20261206175306` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261206000700` | `20261206000700_currency_safe_consultation_credit_application.sql` | `20261206175421` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261206000800` | `20261206000800_reconcile_consultation_commitments.sql` | `20261206175919` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261206000900` | `20261206000900_enforce_nonrefundable_consultation_commitments.sql` | — | SUPERSEDED: later manual-refund controls enforce the same non-refundable commitment rule |
| `20261206001100` | `20261206001100_block_refunds_for_consultation_commitments.sql` | `20261206180421` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261206001200` | `20261206001200_include_consultations_in_finance_summary.sql` | `20261206180501` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261206001300` | `20261206001300_restore_existing_refund_policy_for_commitments.sql` | — | REMOVE: conflicts with final owner decision; not applied remotely |
| `20261206001400` | `20261206001400_route_consultation_refund_requests_to_manual_review.sql` | `20261206180819` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261206001500` | `20261206001500_use_currency_aware_credit_in_invoice_creation.sql` | `20261206180944` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207090000` | `20261207090000_double_entry_accounting_foundation.sql` | `20261209010852` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207091000` | `20261207091000_manual_payments_and_reconciliation.sql` | `20261209010910` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207092000` | `20261207092000_internal_operations_task_queue.sql` | `20261209010939` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207093000` | `20261207093000_invoice_and_consultation_accounting_posting.sql` | `20261209011008`, `20261209011146` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207094000` | `20261207094000_statement_auto_matching.sql` | `20261209011056`, `20261209011151` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207095000` | `20261207095000_accounting_reconciliation_controls.sql` | `20261209011153`, `20261209011207` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207096000` | `20261207096000_cash_summary_paid_expenses_only.sql` | `20261209011154`, `20261209011158`, `20261209011214` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207097000` | `20261207097000_accounting_receipts_and_commitment_forfeiture.sql` | `20261209011159`, `20261209011202`, `20261209011204`, `20261209011219` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207100000` | `20261207100000_daily_accounting_reconciliation_schedule.sql` | `20261209011205`, `20261209011211` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207101000` | `20261207101000_idempotent_manual_payment_capture.sql` | `20261209011209`, `20261209011215` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207102000` | `20261207102000_statement_line_ignore_control.sql` | `20261209011212`, `20261209011217` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207103000` | `20261207103000_statement_import_deduplication.sql` | `20261209011216`, `20261209011221` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207104000` | `20261207104000_verify_statement_match_targets.sql` | `20261209011224` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207105000` | `20261207105000_invoice_exception_fund_allocation.sql` | `20261209011227` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207106000` | `20261207106000_require_full_settlement_payment_allocation.sql` | `20261209011230` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207106100` | `20261207106100_payment_allocation_receipts_and_commitment_credit.sql` | `20261209011234` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207107000` | `20261207107000_balance_sheet_and_ar_aging_reports.sql` | `20261209011237` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207108000` | `20261207108000_reconcile_paystack_clearing_balances.sql` | `20261209011240` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207109000` | `20261207109000_statement_opening_closing_balances.sql` | `20261209011243` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207110000` | `20261207110000_reconcile_bank_statement_balances.sql` | `20261209011247`, `20261209011252` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207111000` | `20261207111000_consultation_underpayment_topups.sql` | `20261209011250`, `20261209011256` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207112000` | `20261207112000_add_usdt_as_third_accounting_currency.sql` | `20261209011254`, `20261209011300` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207113000` | `20261207113000_async_finance_export_jobs.sql` | `20261209011257`, `20261209011303` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207114000` | `20261207114000_manual_refunds_and_duplicate_payment_controls.sql` | `20261209011301` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207115000` | `20261207115000_paystack_settlement_ingestion_and_cash_flow.sql` | `20261209011305`, `20261209011306` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207116000` | `20261207116000_post_paystack_settlement_journals.sql` | `20261209011308`, `20261209011311` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207118000` | `20261207118000_record_consultation_terms_acceptance.sql` | `20261208084137` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207119000` | `20261207119000_inquiry_rate_limits.sql` | `20261209011312` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207120000` | `20261207120000_paystack_invoice_owner_confirmation.sql` | `20261209011316` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207121000` | `20261207121000_daily_quote_expiry_schedule.sql` | `20261209011321` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207122000` | `20261207122000_transactional_commercial_audit_wrappers.sql` | `20261209011324`, `20261209011335` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207124000` | `20261207124000_transactional_catalogue_audit_wrappers.sql` | `20261209011328`, `20261209011338` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261207125000` | `20261207125000_restrict_reevizit_reference_sequence_privileges.sql` | `20261209011331`, `20261209011334`, `20261209011341` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261208090607` | `20261208090607_fix_consultation_invoice_generated_total.sql` | `20261208090607` | Already aligned: exact local version and name exists |
| `20261208093000` | `20261208093000_harden_journal_idempotency.sql` | `20261209011337` | Verified source SQL represented by generated live version(s); align local version additively |
| `20261208131000` | `20261208131000_automatic_paystack_invoice_settlement.sql` | `20261209013721` | Verified source SQL represented by generated live version(s); align local version additively |

## Repair operation

Use the official Supabase CLI semantics for `supabase migration repair <version...> --status applied`: marking a version applied inserts a migration-history record; it does not execute the SQL. Apply that operation only to source versions whose effects are already present or superseded in the verified live schema. Do not use `--status reverted`.

To avoid rerunning any source SQL, the equivalent database operation is an additive insert of the missing source version strings into `supabase_migrations.schema_migrations(version)`, guarded by `ON CONFLICT (version) DO NOTHING`. Existing generated versions, their statements, names and timestamps remain untouched. This is a metadata-only alignment; it does not run DDL or alter business data.

Completed before alignment: removed the single pending migration that contradicted the owner decision, `20261206001300_restore_existing_refund_policy_for_commitments.sql`. Git history preserves the file's prior existence; the current branch no longer advertises it as a migration to apply.

After the additive alignment:

1. Verify the local source version set has one matching remote version per retained source migration.
2. Verify all pre-existing generated remote versions remain present and unchanged.
3. Verify no duplicate version primary keys and no source migration is pending.
4. Verify 54 source-version records were added (57 initial files minus the one obsolete file, minus the two already-exact versions).
5. Recheck Reevizit financial invariants. The later live snapshot is 16 payments, 16 payment events, 16 receipts, 2 balanced journal entries / 4 lines, 0 refunds, 0 settlements and 0 payment exceptions; two additional confirmed Paystack test payments arrived after the earlier 14/14/14 snapshot.
6. Run the Supabase project health/issues checks and the feature-branch CI database job.

## Release boundary

PR #1 remains Draft and unmerged. No production deployment, Paystack live credential, webhook, or real charge is part of this repair. Sandbox testing remains separate from migration-history alignment.

## Outcome tracking

- [x] Remove obsolete refund-policy migration from current feature branch.
- [x] Additive source-version alignment applied to live ledger.
- [x] Live ledger re-read confirms all retained source versions aligned.
- [x] Reevizit data invariants rechecked.
- [x] Feature CI rerun and green.
- [x] PR #1 kept Draft/unmerged.

## Execution result — 9 December 2026

- Removed the obsolete refund-policy migration from the feature branch. Removal commit: `5d1bc195d3a97722e2d699d6f1d507b55b6a7e4`.
- Added **54** missing source-version records to the live migration ledger. This was metadata-only; no migration SQL was replayed.
- Re-read confirms **56/56** retained feature source versions are present. The ledger contains **158 rows**: the original **104** rows remain, plus 54 source-version alignment rows. No old row was deleted or rewritten.
- The six historical source-name gaps were handled by live-effect/supersession review; no missing historical files were reconstructed. The old checkout RPC is dropped by the newer terms-acceptance migration; current refund behavior follows the final non-refundable owner rule.
- Current live finance snapshot: 54 accounts (18 NGN, 18 USD, 18 USDT); 16 payments, 16 payment events, 16 receipts; 2 journal entries / 4 journal lines; 0 unbalanced entries; 0 refunds; 0 settlements; 0 payment exceptions. The two additional payments are confirmed Paystack test transactions received on 9 December; each has one balanced two-line journal entry.
- GitHub Actions on feature head `5d1bc195d3a97722e2d699d6f1d507b55b6a7e4` passed: Reevizit checks run **#884** (database and validate jobs) and CI run **#514**.
- PR #1 remains Draft and unmerged. Production and Paystack live settings were not changed.
- Supabase lint still reports a duplicate pair of equivalent indexes on `reevizit_refunds.idempotency_key`, plus shared-project warnings (including the public `handle_new_user()` function and auth RLS init-plan notices). These are separate schema/security/performance cleanup items, not migration-history blockers; no shared-app objects were changed during this repair.

## Forward operating rule

Use the Supabase CLI migration workflow for future changes. Never apply a repository migration through a runner that generates a different version and then repeatedly retry it. After any intentional out-of-band application, reconcile the exact source version once using the documented additive `migration repair --status applied` semantics. Do not reconstruct old history, delete generated ledger rows, or reset the shared project.
