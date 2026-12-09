# Reevizit main-branch and live-database comparison

**Inspection date:** 2026-12-07  
**Repository:** `juicyblxst-lang/reevizit-platform`  
**Main inspected at:** `8613b13a3bcc077c121c83d254ee282225e06ef8`  
**Feature branch inspected at:** `83aca660c8f4e25d330296a2e25cdb3d472dc0ec`  
**Supabase project:** `dddrsrplpvkncndpvxsn`  
**Mode:** GitHub source inspection plus read-only Supabase inspection. No database writes, migration applications, data updates, settings changes, or credential access were performed.

## Executive finding

The original historical migration gap is real and is more visible on `main`:

- The complete `main` Git tree contains 60 tracked files.
- `main` contains **3 SQL files** under `supabase/migrations/`.
- The feature branch contains **53 SQL migration files**.
- The connected Supabase project reports **44 migration records**, of which **40 are Reevizit** and 4 belong to other applications.
- The latest recorded migration is `20261206180944` (`use_currency_aware_credit_in_invoice_creation`).
- Of the 40 Reevizit history records, the earlier reconciliation identifies 1 exact version/file match, 15 likely logical counterparts under different filenames/timestamps, and 24 historical versions whose original SQL source is absent from the feature branch.
- The three SQL files on `main` are also present on the feature branch. The two other `main` files are the financial reconciliation report and the restored admin-controlled refund policy. Neither restores the missing Stage 7/8 migration history.

The source search did not recover the missing migrations from the `main` tree or the repository's migration-path commit history. GitHub code searches for the Stage 7 foundation migration name and its exact historical version returned no matching code result. This is evidence that the source is not in the inspected current repository content; it is not proof that no external archive or inaccessible historical copy exists.

## What is in main

The three files in `main/supabase/migrations/` are:

1. `20261205061913_create_reevizit_stage5_foundation.sql`
2. `20261205080900_stage_9_financial_reconciliation_report.sql`
3. `20261206001300_restore_existing_refund_policy_for_commitments.sql`

The main branch's migration directory does **not** contain the original Stage 7 quote/project/invoice foundation, Stage 8 payment/ledger/refund/FX history, or the original Stage 9 security/integrity-hardening migration. The repository history for this directory does not supply those original SQL sources either.

The feature branch has later forward migrations and a schema-only CI fixture. Those are useful implementation and test evidence, but they do not recreate the missing original historical source files.

## Live migration ledger

Read-only Supabase migration listing returned 44 records:

- 4 records from other applications (Known/AgentForge and existing shared-project history).
- 40 Reevizit records, ending at `20261206180944`.
- No migration was applied during this inspection.

The following 24 Reevizit versions are recorded in Supabase but have no original source file or clear same-version source in the feature branch:

| Version | Recorded name |
|---|---|
| `20261205062740` | `reevizit_admin_inquiry_actions` |
| `20261205064626` | `stage_7_quotes_projects_invoices_foundation` |
| `20261205064830` | `stage_7_quote_and_invoice_creation_rpcs` |
| `20261205065137` | `stage_7_quote_project_invoice_operations` |
| `20261205065225` | `stage_7_project_acceptance_deliverables_and_invoice_editing` |
| `20261205065510` | `stage_7_complete_quote_version_snapshots` |
| `20261205065622` | `stage_7_invoice_permissions_and_quote_consistency` |
| `20261205065741` | `stage_8_payments_finance_ledger_foundation` |
| `20261205070332` | `stage_8_payment_processing_and_finance_rpcs` |
| `20261205070451` | `stage_8_payment_sequence_grants_and_idempotency_lock` |
| `20261205070719` | `stage_8_paystack_refunds_and_net_revenue` |
| `20261205070848` | `stage_8_fx_rate_history_and_issue_snapshots` |
| `20261205070937` | `stage_8_harden_payment_replay_refunds_and_expiry` |
| `20261205071141` | `stage_8_align_refund_webhooks_and_fx_issue_rules` |
| `20261205071330` | `stage_8_serialize_refunds_and_match_provider_events` |
| `20261205071513` | `stage_8_limit_overpayment_application_to_authorized_amount` |
| `20261205071851` | `stage_8_fix_refund_state_races_and_payment_ledger` |
| `20261205072033` | `stage_8_remove_legacy_refund_rpcs_and_validate_currency` |
| `20261205072121` | `stage_8_remove_legacy_refund_rpc_overloads` |
| `20261205072318` | `stage_8_remove_refund_webhook_rpc_overload` |
| `20261205072343` | `stage_8_unique_provider_refund_ids` |
| `20261205080500` | `stage_9_reevizit_security_and_integrity_hardening` |
| `20261206165001` | `allow_weekend_fx_reference_rate_grace` |
| `20261206165223` | `fix_generated_invoice_total_checkout` |

The 15 likely logical counterparts described in `supabase/tests/MIGRATION_HISTORY_RECONCILIATION.md` must be treated as candidate equivalences only. A matching purpose or object name does not prove identical SQL, ordering, grants, policies, trigger behavior, or data effects.

## Live schema inventory and comparison

The live `public` schema listing returned 53 tables:

- 29 `public.reevizit_*` tables.
- 24 other public tables belonging to the shared environment and other applications.
- All 29 Reevizit tables reported row-level security enabled.

The Reevizit tables currently present are:

| Table | Columns | Rows reported |
|---|---:|---:|
| `reevizit_catalogue_services` | 19 | 12 |
| `reevizit_catalogue_packages` | 16 | 4 |
| `reevizit_inquiries` | 11 | 7 |
| `reevizit_inquiry_services` | 4 | 7 |
| `reevizit_inquiry_activity` | 8 | 7 |
| `reevizit_audit_log` | 7 | 0 |
| `reevizit_document_counters` | 3 | 2 |
| `reevizit_quotes` | 20 | 0 |
| `reevizit_quote_versions` | 15 | 0 |
| `reevizit_quote_version_items` | 7 | 0 |
| `reevizit_projects` | 19 | 7 |
| `reevizit_project_milestones` | 10 | 0 |
| `reevizit_invoices` | 21 | 7 |
| `reevizit_invoice_items` | 7 | 7 |
| `reevizit_project_activity` | 9 | 7 |
| `reevizit_document_activity` | 7 | 7 |
| `reevizit_payment_attempts` | 15 | 11 |
| `reevizit_payments` | 15 | 10 |
| `reevizit_payment_events` | 9 | 10 |
| `reevizit_payment_exceptions` | 12 | 0 |
| `reevizit_refunds` | 15 | 0 |
| `reevizit_exchange_rates` | 9 | 2 |
| `reevizit_payment_links` | 16 | 11 |
| `reevizit_receipts` | 9 | 10 |
| `reevizit_expenses` | 10 | 0 |
| `reevizit_financial_activity` | 7 | 11 |
| `reevizit_catalogue_package_services` | 2 | 12 |
| `reevizit_inquiry_packages` | 7 | 0 |
| `reevizit_consultations` | 22 | 4 |

The schema-only fixture at `supabase/tests/fixtures/reevizit_schema_baseline.sql` states that it was captured from the connected project's migration state through `20261206180944`. I compared its 29 Reevizit table definitions with the current read-only Supabase table inventory:

- 29 of 29 table names match.
- Every one of the 29 tables has the same column-name set in the fixture and live inventory.
- No missing or extra Reevizit columns were found by this comparison.

**Scope limitation:** this comparison establishes table-name and column-name agreement only. It is not yet a complete structural equivalence proof. Column types/precision, nullability, defaults, check constraints, primary/foreign keys, indexes, RLS policies, grants, function definitions and overloads, trigger definitions, scheduled jobs, extensions, and storage objects still need a full canonical comparison. The fixture is schema-only and is not a production backup.

Read-only routine/trigger inspection also confirmed that the live database already contains substantial Reevizit application behavior, including admin inquiry/project/quote/invoice/payment/FX routines, Paystack event processing, consultation checkout and credit routines, immutable activity/payment/receipt triggers, and FX snapshot triggers. That confirms why replaying old foundation migrations is unsafe: many target objects already exist and have active behavior.

## What this means

The live database is not empty or missing all the application schema. It already has the core Reevizit tables and functions, with non-zero records in catalogue, inquiry, project, invoice, payment, payment-event, receipt, consultation, and other operational tables.

The central problem is **migration provenance and drift control**:

1. The database says historical migrations ran.
2. The original SQL for many of those historical steps is not present in `main` or the current feature branch.
3. Some feature-branch migrations appear to be later logical equivalents, but their filenames/versions do not match the database ledger.
4. The live schema fixture matches the live table/column inventory, but that does not establish equivalence of every database object or prove that a clean replay is possible.

Do not infer that the live database needs the missing tables recreated. Most of those tables already exist.

## Forward-only repair plan

This plan deliberately does not rewrite history or replay the missing migrations. It creates a verifiable path from the actual live state to the desired current state.

### Phase 0 — Freeze and protect

- Keep production migration execution paused.
- Keep `main` unchanged until the repair plan is reviewed.
- Do not reset the project, drop/recreate schemas, delete data, or manually insert/update `supabase_migrations.schema_migrations`.
- Do not run `supabase db push` as a shortcut.
- Keep the shared Known/AgentForge objects and their migration records out of Reevizit repair scope.
- Confirm a restorable provider-managed backup/PITR point and retention window before any future production DDL. Do not assume a backup exists merely because the project is hosted.

**Exit condition:** owner and operator know the exact target project, backup/restore path, and approved change window.

### Phase 1 — Produce a complete read-only schema manifest

Capture the live state, with a timestamp and project ref, for:

- Tables, columns, types, precision, nullability, defaults, generated/identity properties.
- Primary keys, foreign keys, unique/check/exclusion constraints.
- Indexes and sequences.
- Views and materialized views.
- Functions/procedures including full definitions, owners, security mode, search paths, overloads and execute grants.
- Triggers and trigger functions.
- RLS enabled state, policies, table grants and default privileges.
- Extensions and versions.
- pg_cron jobs and other scheduled tasks.
- Storage buckets and policies relevant to Reevizit.
- Relevant enum/domain/type definitions.

Use read-only catalog queries and supported Supabase inspection tools. Never export customer rows or secrets as part of the schema manifest.

**Exit condition:** versioned live manifest plus a second independently captured manifest agree.

### Phase 2 — Establish the intended schema from source

- Use the feature branch's current migrations, application SQL calls, database types, tests, and schema-only fixture to define intended behavior.
- Mark every object as one of: exact match, safe additive change, incompatible difference, unexplained live-only object, or unresolved source.
- For each of the 15 likely logical counterparts, compare SQL semantics—not just names—including object definitions, constraints, privileges, RLS, triggers, and data transformations.
- Keep the 24 missing original migrations as unresolved provenance entries. Do not fabricate their original SQL.
- Resolve known precision limitations (especially USDT) as a separate reviewed design decision; do not silently change monetary precision during migration-history repair.

**Exit condition:** every Reevizit object has an explicit expected state and a documented difference classification.

### Phase 3 — Write forward-only repair migrations

- Create new, chronologically later migrations with fresh unique timestamps using the Supabase CLI's migration-generation workflow.
- Each migration must inspect/validate its preconditions and make only the necessary forward change.
- Prefer additive, idempotent DDL where safe; use explicit guards and fail closed when the observed state is unexpected.
- Avoid dropping/recreating existing tables, rewriting payment history, or changing existing ledger entries.
- Preserve immutable payment, receipt, audit and activity records.
- Use transactional DDL where supported. For operations that cannot safely run transactionally, document lock impact, recovery and retry behavior.
- Keep each repair narrowly scoped (e.g. missing index, wrong grant, policy mismatch, function-definition correction) rather than one giant "rebuild everything" migration.
- Do not add a migration-history row just to make the ledger look complete.

**Exit condition:** each migration has a reviewed before/after diff, preconditions, postconditions, rollback/recovery notes, and an isolated test.

### Phase 4 — Validate on a disposable database

- Restore the schema-only fixture into disposable PostgreSQL with the required Supabase-compatible auth/storage stubs and extensions.
- Apply the proposed forward-only repair migrations in order.
- Run existing SQL invariants and financial lifecycle tests.
- Add regression tests for any discovered schema drift.
- Test duplicate/retry behavior, concurrency, RLS, grants, function overload resolution, trigger side effects, and scheduled jobs.
- Compare the resulting schema manifest to the intended manifest.
- Run Supabase security advisors and review all findings.

The fixture does not contain customer data and cannot prove production data transformations. Any migration that transforms existing data needs a separately designed synthetic-data test and a production preflight query.

**Exit condition:** clean isolated application, all regression tests pass, schema diff is exactly the intended diff, and no unresolved critical security finding remains.

### Phase 5 — Production preflight and controlled application

Only after explicit owner approval:

- Confirm fresh provider-managed backup/PITR recovery point and test restore procedure.
- Capture pre-migration schema manifest and relevant row-count/integrity checks.
- Run read-only preflight assertions against the live project.
- Apply only the reviewed forward-only migrations in a controlled window.
- Stop immediately if a precondition differs from the approved manifest.
- Re-capture the schema manifest and run post-migration assertions.
- Verify critical flows with safe test records/provider sandbox only; never create a real charge or refund without explicit approval.
- Preserve logs and exact migration commit SHA.

**Exit condition:** post-migration manifest matches the approved target, financial invariants reconcile, and owner signs off.

### Phase 6 — Restore ongoing migration discipline

- Make the repository's migration directory the single source of truth for all new schema changes.
- Require every schema change to arrive as a reviewed migration and pass CI.
- Keep a machine-generated schema manifest and drift check in CI.
- Keep shared-project migrations clearly namespaced and documented.
- Do not attempt to backfill historical migration files with invented SQL. If original sources are recovered later, archive them with provenance and mark their relationship to the live ledger explicitly.

## What is still needed before a safe production connection

The current evidence is enough to write the plan, but not enough to certify production schema equivalence or authorize live DDL. The remaining technical work is the full object-level manifest/diff and a reviewed set of narrow forward repairs. The remaining owner/operator input is confirmation of the exact production backup/PITR recovery point and approval of a production change window after the dry run.

No live database change has been made by this report.


## Additional live object-catalogue check

A second read-only PostgreSQL catalogue query returned the following Reevizit-prefixed object counts:

| Object type | Live count |
|---|---:|
| Constraints | 209 |
| Indexes (including indexes backing constraints) | 91 |
| RLS policies | 0 |
| Routines/functions | 44 |
| Sequences | 3 |
| Non-internal triggers | 11 |
| Views | 0 |

The schema-only fixture contains 29 Reevizit tables, 45 explicit `CREATE INDEX` statements, 0 policy declarations, 44 Reevizit function definitions, 3 Reevizit sequences, and 11 trigger declarations. The live routine/sequence/trigger counts and the absence of RLS policy declarations agree with the fixture's object counts. The index counts are not directly comparable: the live `pg_indexes` count includes indexes automatically created for primary-key/unique constraints, whereas the fixture's 45 count counts explicit `CREATE INDEX` statements only. A name-and-definition-level index comparison is still required.

**Security interpretation:** all 29 Reevizit tables report RLS enabled, and the catalogue query returned no policies for those tables. That means ordinary roles subject to RLS receive no row access through those tables unless access is mediated by an appropriately privileged server-side path. This may be intentional because the application routes privileged operations through its server/service-role layer, but it must be verified against the actual API role and grants before calling the integration safe. Do not "fix" this by adding broad `anon` or `authenticated` policies. Confirm the server never exposes the service-role credential and that each exposed RPC has narrowly scoped execute grants.

This adds evidence that the current schema-only fixture is a useful structural baseline. It still does not prove the live definitions and grants are identical: function bodies, overloads, owners, security modes, search paths, execute grants, trigger definitions, index definitions, and role/table grants must be diffed by object identity and definition before any live repair.
