# Reevizit migration-history reconciliation

Status: the feature branch has been reconciled with the current `main` head. The historical migration-source gap remains documented and must be resolved before a clean reset or any production migration.

## Safety and environment

- The connected Supabase project `dddrsrplpvkncndpvxsn` was inspected read-only. No production migrations, rows, settings, branches, or secrets were changed.
- The project is shared with Known and AgentForge. Four migration-history entries dated `202608`/`202609` belong to those other applications and are not treated as Reevizit migrations.
- Supabase records 44 migrations total, of which 40 are Reevizit migrations through `20261206180944`.
- The feature branch contains 47 SQL migration files. Only one file has an exact version match with the Reevizit migration history: `20261205061913_create_reevizit_stage5_foundation.sql`.
- The feature branch has no `supabase/config.toml`, and the historical Stage 7/8 source migrations are not present in the repository or in the retrieved project-history archive.

## Migration-history mismatch

Of the 40 Reevizit migrations recorded in Supabase:

- 1 has an exact version-and-file match in the branch.
- 15 have a likely logical counterpart in the branch under a different timestamp and/or slightly different migration name.
- 24 have no corresponding source migration file or clear same-name counterpart in the branch.

The most important missing original source groups are:

- Stage 7: quote, project, invoice, quote-version, and commercial-operation migrations.
- Stage 8: payment processing, Paystack refunds, FX history, refund race/idempotency controls, and payment-ledger migrations.
- Stage 9: the original security/integrity hardening migration.
- Earlier Reevizit admin inquiry actions and two checkout/FX corrections.

The database records these migration versions, but their original SQL files are absent from the feature branch:

- `20261205062740` — `reevizit_admin_inquiry_actions`
- `20261205064626` — `stage_7_quotes_projects_invoices_foundation`
- `20261205064830` — `stage_7_quote_and_invoice_creation_rpcs`
- `20261205065137` — `stage_7_quote_project_invoice_operations`
- `20261205065225` — `stage_7_project_acceptance_deliverables_and_invoice_editing`
- `20261205065510` — `stage_7_complete_quote_version_snapshots`
- `20261205065622` — `stage_7_invoice_permissions_and_quote_consistency`
- `20261205065741` — `stage_8_payments_finance_ledger_foundation`
- `20261205070332` — `stage_8_payment_processing_and_finance_rpcs`
- `20261205070451` — `stage_8_payment_sequence_grants_and_idempotency_lock`
- `20261205070719` — `stage_8_paystack_refunds_and_net_revenue`
- `20261205070848` — `stage_8_fx_rate_history_and_issue_snapshots`
- `20261205070937` — `stage_8_harden_payment_replay_refunds_and_expiry`
- `20261205071141` — `stage_8_align_refund_webhooks_and_fx_issue_rules`
- `20261205071330` — `stage_8_serialize_refunds_and_match_provider_events`
- `20261205071513` — `stage_8_limit_overpayment_application_to_authorized_amount`
- `20261205071851` — `stage_8_fix_refund_state_races_and_payment_ledger`
- `20261205072033` — `stage_8_remove_legacy_refund_rpcs_and_validate_currency`
- `20261205072121` — `stage_8_remove_legacy_refund_rpc_overloads`
- `20261205072318` — `stage_8_remove_refund_webhook_rpc_overload`
- `20261205072343` — `stage_8_unique_provider_refund_ids`
- `20261205080500` — `stage_9_reevizit_security_and_integrity_hardening`
- `20261206165001` — `allow_weekend_fx_reference_rate_grace`
- `20261206165223` — `fix_generated_invoice_total_checkout`

Other database-recorded Reevizit migrations have a same-name or likely logical counterpart under a different branch timestamp. These are not interchangeable migration-history records and must not be silently marked applied or replayed.

## Branch reconciliation and main conflict

- `main` was at `8613b13a3bcc077c121c83d254ee282225e06ef8`.
- The main-only refund-policy migration at `20261206001300_restore_existing_refund_policy_for_commitments.sql` was checked on both branches; its Git blob SHA is identical.
- A merge commit was created on `feature/branding-catalogue` with both the feature and main commits as parents. The feature tree was preserved; no production branch was changed.
- Current branch comparison: feature is ahead of main and **0 commits behind**. Pull request #1 is still open and draft; it has not been merged.
- The feature branch retains the later consultation-refund routing protection and the December 7 manual-refund guard. Consultation commitment payments remain non-refundable through the supported invoice refund workflows.

## Latest validation result

Validated implementation/test commit: `0753e962d3c977abc2137d4cf4f8e9371255aa65`. The follow-up report-only commit does not change application or migration code.

GitHub Actions run #229 completed successfully on that exact commit:

- API syntax check: passed.
- API unit tests: passed.
- Web production build: passed.
- Isolated PostgreSQL 17 startup with pg_cron: passed.
- Schema-only baseline restore: passed.
- All December 7 accounting migrations applied in order: passed.
- Accounting invariant tests: passed.
- Financial lifecycle integration tests: passed.

The lifecycle suite includes the verified Paystack commitment-payment webhook path, manual partial and full refunds, Paystack refund webhook idempotency, preservation of immutable payment rows, bank statement matching, held-funds allocation, settlement journal posting, commitment-refund rejection, commitment forfeiture, financial statements, and the 02:00 Africa/Lagos cron schedule.

The connected Supabase project was rechecked after CI: migration history remains at `20261206180944`, with 44 recorded migrations and no Supabase development branches. No production state was changed.

## Isolated database validation

A schema-only fixture, `supabase/tests/fixtures/reevizit_schema_baseline.sql`, was captured from the connected database at its recorded Reevizit state through `20261206180944`. It contains no production rows, customer data, credentials, or API keys.

The CI database job restores this fixture into a disposable PostgreSQL 17 instance with `pg_cron` and minimal auth/storage test stubs, applies every `20261207*.sql` migration in timestamp order, then runs:

- `supabase/tests/accounting_invariants.sql`
- `supabase/tests/financial_lifecycle.sql`

This proves the incremental December 7 migrations can be applied to the observed pre-accounting schema when the CI job passes. It is not a clean replay of the missing Stage 7/8 history and is not a full Supabase managed-service integration test.

## Defects found and corrected during validation

- Fixed malformed SQL dollar-quote delimiters in the duplicate-payment migration.
- Corrected the reversal invariant so it sums the original journal and its linked reversal entry.
- Kept verified payment rows strictly immutable. Manual and Paystack refund workflows now record refund state, invoice adjustments, audit activity and compensating journals without changing the original payment row.
- Added integration coverage for manual refund idempotency, Paystack refund webhook idempotency, refund journal posting, and preservation of the original payment record.

## Known product/accounting limitation

- NGN and USD use two-decimal accounting precision.
- USDT is a separate currency and chart-of-accounts namespace, but the current payment, receipt, journal-line and allocation amount columns/functions still use two decimal places. Sub-cent USDT amounts cannot be represented faithfully.
- The USDT network/token precision must be confirmed before safely changing the amount model. Do not treat USDT as production-ready for token-level accounting precision until that dependency is resolved and all amount validation, allocation, reporting and export paths are updated consistently.

## Required before any production migration

1. Recover the original Stage 7/8/9 SQL migration sources from a verified archive or original authoring environment.
2. Reconcile the timestamp/name mismatches with those original sources; do not create fake replacement history entries.
3. Compare recovered SQL against the current schema-only fixture and identify any out-of-band schema changes.
4. Prepare a reviewed, non-destructive migration-history repair plan.

Do not manually insert/update `supabase_migrations.schema_migrations` rows, do not replay the branch's timestamp-renamed files against production, and do not run `db push` against the live project as a shortcut.

Last verified against the connected project and feature branch: 2026-12-07.


## Update — 8 December 2026

The historical mismatch described above remains unresolved. Two specifically scoped forward repairs have since been applied to the connected shared Supabase project and must be treated as explicit exceptions, not as evidence that the historical migration ledger has been reconciled:

1. `20261207118000_record_consultation_terms_acceptance.sql` was applied and recorded by Supabase as `20261208084137` / `record_consultation_terms_acceptance`. The eight-argument public consultation checkout RPC and terms-acceptance columns/grants were verified.
2. `20261208090607_fix_consultation_invoice_generated_total.sql` was applied to repair the checkout RPC's attempt to insert into the generated `reevizit_invoices.total` column. The updated RPC was exercised inside a transaction and rolled back; no persistent test consultation or payment was created.

The current feature branch also contains the source file for the second repair. CI previously applied only `20261207*.sql`; the workflow has now been updated to apply `20261208*.sql` after the December 7 sequence in isolated PostgreSQL. The first CI run exercising that new step is pending as of this update.

Do not infer that the remaining historical Stage 7/8/9 source gaps, the inquiry-rate-limit migration or the December 7 accounting migrations have been applied live. Do not run a blind migration push or manipulate Supabase migration history.


## Update — 8 December 2026, fresh read-only repair pass

**Inspected feature head:** `bf5307a4f07c42a932933dcc1ecd4cdbc79d19dd`  
**Supabase project:** `dddrsrplpvkncndpvxsn` (shared project; PostgreSQL 17.6)  
**Reevizit CI:** run #758 passed on the inspected feature head.

### Current live migration ledger

A fresh `list_migrations` and direct read-only query of `supabase_migrations.schema_migrations` agree:

- 47 total rows.
- 43 Reevizit rows.
- 4 rows owned by the other applications sharing this project.
- Latest Reevizit version: `20261208090607` — `fix_consultation_invoice_generated_total`.

The earlier 44-total/40-Reevizit snapshot is historical and is superseded by this observation. The three newer Reevizit entries are:

| Live version | Recorded name | Source relationship |
|---|---|---|
| `20261208084137` | `record_consultation_terms_acceptance` | Corresponds to tracked `20261207118000_record_consultation_terms_acceptance.sql`; recorded timestamp differs |
| `20261208090508` | `fix_generated_invoice_total_checkout` | No exact source file at this version/name is present in the current feature branch; relationship to the earlier missing `20261206165223` entry is unresolved |
| `20261208090607` | `fix_consultation_invoice_generated_total` | Tracked source exists at `supabase/migrations/20261208090607_fix_consultation_invoice_generated_total.sql` |

Do not infer that the 20261208090508 row is equivalent to either checkout repair merely because the names are similar. Preserve it as an unresolved provenance item pending evidence.

The 24 original missing historical source bodies listed above remain unrecovered. The new 20261208090508 observation is an additional source-mapping exception; it does not reduce or replace that historical list.

### Fresh live Reevizit object inventory

Read-only PostgreSQL catalog queries returned:

| Object | Current count |
|---|---:|
| Tables | 29 |
| Columns | 462 |
| Constraints | 209 (29 primary, 42 foreign, 17 unique, 121 check) |
| Indexes | 91 |
| Routines | 44 |
| Non-internal triggers | 11 |
| RLS policies | 0 |
| Extensions | 5 |

All 29 Reevizit tables report RLS enabled. The inspected table-grant inventory showed grants to `postgres` and `service_role`; no ordinary `anon` or `authenticated` table grants appeared. This supports the intended server/service-role access model, but does not complete the function execute-grant/default-privilege audit.

The five installed extensions are `pg_stat_statements`, `pgcrypto`, `plpgsql`, `supabase_vault`, and `uuid-ossp`. `pg_cron` is not installed and no `cron.job` relation is present. This matters because the pending daily-accounting migration installs pg_cron and schedules reconciliation, while the pending daily-quote-expiry migration expects `cron.job` and calls `cron.schedule`.

The existing schema-only fixture was previously compared with live state for 29/29 Reevizit table names and matching column-name sets; its recorded object counts also agree for tables, routines, sequences, triggers and absence of policy declarations. This is still not a complete definition-level equivalence proof. Current live counts do not substitute for comparing every constraint/index definition, function body/hash, overload, owner, security mode, search path, execute grant, trigger definition, default privilege, extension configuration and scheduled job.

### Confirmed missing live capabilities relevant to release

Fresh read-only checks confirmed:

- `public.reevizit_inquiry_rate_limits` is absent.
- `public.reevizit_consume_inquiry_rate_limit(text)` is absent.
- `public.reevizit_cleanup_inquiry_rate_limits()` is absent.
- `public.reevizit_paystack_invoice_verifications` is absent.
- `public.reevizit_admin_confirm_paystack_invoice_payment(uuid,uuid)` is absent.
- The current live refund-provider check still permits only `paystack` and `crypto_manual`; the pending manual-refund migration extends that constraint.
- `pg_cron` is absent; daily reconciliation and quote-expiry scheduling are not established.

The corresponding feature migrations are present and are applied by the isolated CI workflow, but they are not present in the live migration ledger. In particular, the feature's inquiry route is designed to fail closed until the rate-limit RPC exists, and the invoice Paystack webhook must not be treated as owner-confirmed settlement until the verification queue/RPC is installed and verified.

### Repair decision and execution boundary

The faithful repair remains **forward-only baseline reconciliation**, not historical SQL fabrication:

1. Keep all existing migration-ledger rows unchanged, including the four other-application rows.
2. Do not manufacture the 24 missing historical SQL bodies or pretend the unexplained 20261208090508 source has been recovered.
3. Use the captured schema-only fixture only as an isolated test starting point, with its provenance and known limitations explicit. It is not a full backup and is not a complete fresh-project baseline certification.
4. Finish the full live-vs-fixture manifest comparison before proposing live DDL.
5. Apply only new, reviewed forward migrations after preconditions, backup/PITR, staging and owner approval are established.
6. Restore migration discipline for all future schema changes; never manually edit `supabase_migrations.schema_migrations`.

No live database DDL, data, migration-history, settings, extension, secret or payment state was changed in this pass.

### Staging cost and availability

The connected project currently has no Supabase development branches. A fresh Supabase branch cost quote returned **US$0.01344/hour**. No branch was created and no recurring cost was incurred. A separate staging database remains unestablished until the owner explicitly accepts this cost or chooses another isolated target.

### Current payment-readiness implication

The database is **not ready for live Paystack settlement**. The owner-confirmation migration, accounting/reconciliation migrations, manual refund controls and related forward changes remain unapplied to the live database. A green isolated CI run is necessary evidence, not production schema equivalence or production authorization.


## Update — 8 December 2026, full definition-level baseline comparison

**Feature head at start of comparison:** `4133a8aa3cef3c940dcc54d3d7cc00f47871a72c`  
**Live project:** `dddrsrplpvkncndpvxsn`, PostgreSQL 17.6.1  
**Latest CI at that head:** run #764 passed.

The schema-only fixture `supabase/tests/fixtures/reevizit_schema_baseline.sql` was compared with the live PostgreSQL catalog at definition level for table columns, constraints, explicit indexes and triggers:

- 29/29 Reevizit table names match.
- All 331 baseline column definitions match. The live schema has exactly two additional columns on `reevizit_payment_attempts`: `commitment_terms_version` and `commitment_terms_accepted_at`.
- All 209 constraint names and definitions match.
- All 45 explicit non-constraint index names and definitions match. The live total of 91 indexes also includes 46 indexes backing primary-key/unique constraints.
- All 11 non-internal trigger names and definitions match.
- All 29 Reevizit tables have RLS enabled; there are zero Reevizit policies.
- There are 44 Reevizit routines live. The 43 routines whose signatures remain unchanged have bodies matching the fixture. The remaining routine is the expected replacement of the six-argument consultation checkout with the eight-argument terms-acceptance version.
- The live checkout routine no longer inserts into generated `reevizit_invoices.total`; the database computes the generated total.

The live routine inventory is owned by `postgres`, uses an empty search_path configuration, and inspected execute grants are limited to `postgres` and `service_role`. The three Reevizit reference sequences still grant USAGE to `anon` and `authenticated`; the pending `20261207125000_restrict_reevizit_reference_sequence_privileges.sql` migration is the intended scoped correction. Do not alter schema-wide default privileges.

### 20261208090508 disposition

The live ledger contains both `20261206165223` and `20261208090508` under the name `fix_generated_invoice_total_checkout`. Neither timestamped SQL source file is present on the current feature branch or `main`; the available GitHub path-history query returned no recoverable commit for the old timestamped path.

The current generated-total behavior is repaired and verified by the tracked, live-applied `20261208090607_fix_consultation_invoice_generated_total.sql`. Therefore classify `20261208090508` as **historical source unrecovered; runtime defect superseded by the verified 20261208090607 repair**. Preserve the ledger row, do not invent its source, do not replay it, and do not claim provenance has been recovered.

### Prepared forward-only batch

A new execution plan, `docs/LIVE-SUPABASE-FORWARD-REPAIR-BATCH-2026-12-08.md`, enumerates the 32 tracked December 7 migrations absent from the live ledger, in timestamp order. It explicitly excludes:

- `20261207118000`, already applied live as `20261208084137`;
- `20261208090607`, already applied live;
- `20261208090508`, whose source is unrecovered;
- historical migrations and timestamp-renamed counterparts.

The CI workflow restored the schema-only fixture into isolated PostgreSQL 17 with pg_cron, applied the December 7 and December 8 migration files in order, and ran accounting, scheduling, permission, concurrency, audit atomicity, inquiry-rate-limit and Paystack owner-confirmation tests. Run #764 passed on commit `4133a8a`. The subsequent narrowing of the cron schema grant is a code change after that run and requires a fresh CI pass.

### Live apply remains blocked

The Supabase organization is on the Free plan. Supabase's current backup guidance states that automatic daily backups are provided on Pro, Team and Enterprise plans; Free projects should maintain their own logical exports. No full shared-database logical backup or restore test was verified in this task. The schema-only fixture is not a backup. Do not apply the candidate batch to the shared live project until a full backup including other applications is created and its restore is verified.

The pg_cron extension is absent live. Installing it is a shared project-level infrastructure change required by the daily accounting and quote-expiry schedules. The broad grant on all tables in the shared `cron` schema was removed from the feature migration; only schema USAGE for `postgres` remains.

**No live DDL, data, migration-ledger, extension, settings, secrets or payment state was changed during this comparison.**


## Final verification update — 8 December 2026

The accounting schedule migration was narrowed to remove the broad `GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA cron TO postgres`; the Reevizit schedule retains only `USAGE` on the cron schema. GitHub Actions **run #770** passed on commit `ab48e4f93a751c8d3c0511a035c280ff77eed4bc` after that change. Both the application validation and isolated PostgreSQL database jobs passed, including the full December 7/8 migration chain and all configured SQL lifecycle, permission, scheduling, concurrency and audit tests.

The exact 32-migration candidate list is in `docs/LIVE-SUPABASE-FORWARD-REPAIR-BATCH-2026-12-08.md`. The document also records the pre-apply row-count snapshot for all 29 live Reevizit tables.

The full schema comparison and isolated test are complete. The live apply is **not** complete: the organization is on the Free plan and no full logical backup plus successful restore test has been verified. Supabase's backup guidance recommends maintaining logical exports for Free projects; automatic daily backups are provided for Pro, Team and Enterprise. The schema-only fixture is not a backup. Do not apply the 32-migration candidate batch until the shared database—including Known and AgentForge data—has a verified off-site backup/restore path.

The `20261208090508` source remains unrecovered. Its live runtime effect is superseded by the verified `20261208090607` checkout repair, but its historical provenance is not resolved. Preserve the ledger row and do not fabricate or replay it.

No live schema, data, migration history, extension, settings, secrets or payment state was changed by this final verification.
