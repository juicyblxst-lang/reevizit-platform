# Reevizit migration-history reconciliation

Status: source-history mismatch identified; production migration history deliberately unchanged.

## Scope and safety

- Connected Supabase project was inspected read-only. No migrations, rows, settings, or branches were changed.
- The project is shared with other applications. Its four `202608`/`202609` migrations for Known and AgentForge are not Reevizit migrations and are excluded from the mismatch assessment.
- The current Supabase migration history contains 44 entries. The feature branch contains 47 SQL migration files.
- The branch has no `supabase/config.toml`; its migrations are not currently a clean-reset-ready Supabase CLI project.

## Database-recorded Reevizit migrations missing from the feature branch

These versions exist in `supabase_migrations.schema_migrations` but no same-version SQL file exists in `feature/branding-catalogue`:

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
- `20261205080930` — `stage_9_financial_reconciliation_report`
- `20261205120405` — `branding_catalogue`
- `20261206174331` — `standalone_consultation_commitments`
- `20261206174620` — `consultation_payment_links_and_credit`
- `20261206175044` — `connect_consultation_credit_to_project_creation`
- `20261206175147` — `apply_consultation_credit_to_project_balance`
- `20261206175421` — `currency_safe_consultation_credit_application`
- `20261206175919` — `reconcile_consultation_commitments`
- `20261206180421` — `block_refunds_for_consultation_commitments`
- `20261206180501` — `include_consultations_in_finance_summary`
- `20261206180819` — `route_consultation_refund_requests_to_manual_review`

## Feature-branch migration files absent from database migration history

These files are present in GitHub but their version is not recorded in the connected database. This is not evidence that they should be applied to production; some may duplicate schema already introduced by other recorded migrations or out-of-band changes:

- `20261205080900_stage_9_financial_reconciliation_report.sql`
- `20261205120000_branding_catalogue.sql`
- `20261205130000_public_consultation_checkout.sql`
- `20261205150000_professional_services_catalogue.sql`
- `20261205160000_catalogue_categories_and_exclusions.sql`
- `20261205170000_catalogue_price_note_cleanup.sql`
- `20261206000100_standalone_consultation_commitments.sql`
- `20261206000200_consultation_payment_links_and_credit.sql`
- `20261206000300_keep_commitment_pending_on_failed_charge.sql`
- `20261206000400_connect_consultation_credit_to_project_creation.sql`
- `20261206000500_apply_consultation_credit_to_project_balance.sql`
- `20261206000600_apply_commitment_credit_to_project_invoice.sql`
- `20261206000700_currency_safe_consultation_credit_application.sql`
- `20261206000800_reconcile_consultation_commitments.sql`
- `20261206000900_enforce_nonrefundable_consultation_commitments.sql`
- `20261206001100_block_refunds_for_consultation_commitments.sql`
- `20261206001200_include_consultations_in_finance_summary.sql`
- `20261206001300_restore_existing_refund_policy_for_commitments.sql`
- `20261206001400_route_consultation_refund_requests_to_manual_review.sql`
- `20261206001500_use_currency_aware_credit_in_invoice_creation.sql`
- `20261207090000_double_entry_accounting_foundation.sql`
- `20261207091000_manual_payments_and_reconciliation.sql`
- `20261207092000_internal_operations_task_queue.sql`
- `20261207093000_invoice_and_consultation_accounting_posting.sql`
- `20261207094000_statement_auto_matching.sql`
- `20261207095000_accounting_reconciliation_controls.sql`
- `20261207096000_cash_summary_paid_expenses_only.sql`
- `20261207097000_accounting_receipts_and_commitment_forfeiture.sql`
- `20261207100000_daily_accounting_reconciliation_schedule.sql`
- `20261207101000_idempotent_manual_payment_capture.sql`
- `20261207102000_statement_line_ignore_control.sql`
- `20261207103000_statement_import_deduplication.sql`
- `20261207104000_verify_statement_match_targets.sql`
- `20261207105000_invoice_exception_fund_allocation.sql`
- `20261207106000_require_full_settlement_payment_allocation.sql`
- `20261207106100_payment_allocation_receipts_and_commitment_credit.sql`
- `20261207107000_balance_sheet_and_ar_aging_reports.sql`
- `20261207108000_reconcile_paystack_clearing_balances.sql`
- `20261207109000_statement_opening_closing_balances.sql`
- `20261207110000_reconcile_bank_statement_balances.sql`
- `20261207111000_consultation_underpayment_topups.sql`
- `20261207112000_add_usdt_as_third_accounting_currency.sql`
- `20261207113000_async_finance_export_jobs.sql`
- `20261207114000_manual_refunds_and_duplicate_payment_controls.sql`
- `20261207115000_paystack_settlement_ingestion_and_cash_flow.sql`
- `20261207116000_post_paystack_settlement_journals.sql`

## Timestamp and content collisions

- Database history records Stage 9 financial reconciliation as `20261205080930`; the branch file is `20261205080900_stage_9_financial_reconciliation_report.sql`.
- Database history records Branding Catalogue as `20261205120405`; the branch file is `20261205120000_branding_catalogue.sql`.
- Main added `20261206001300_restore_existing_refund_policy_for_commitments.sql` independently. The feature-branch copy has now been aligned byte-for-byte with the main copy, removing the same-path content conflict. The feature branch must retain the later `20261206001400_route_consultation_refund_requests_to_manual_review.sql` and the December 7 manual-refund guard, which keep consultation commitment refunds outside all supported refund workflows. Do not drop those later protections during any future merge/rebase.

## Test strategy established

- `supabase/tests/fixtures/reevizit_schema_baseline.sql` is a schema-only fixture captured from the connected database after its recorded Reevizit migration version `20261206180944`. It contains no production rows, credentials, API keys, or customer records.
- The new CI database job restores that fixture into an isolated disposable PostgreSQL 17 instance with pg_cron and minimal Supabase auth/storage stubs, then applies every `20261207*.sql` migration in lexical timestamp order and runs `supabase/tests/accounting_invariants.sql` plus `supabase/tests/financial_lifecycle.sql`.
- The lifecycle suite exercises manual payment idempotency, receipt/invoice allocation, offline partial refunds, bank statement duplicate protection and matching, same-client held-funds allocation, Paystack settlement journal posting and bank matching, settlement exception closure, payment-field immutability with refund-backed one-way status transitions, commitment-refund blocking and explicit commitment forfeiture, and the scheduled reconciliation entry point. The API unit suite separately covers Paystack settlement reconciliation/matching rules.
- This validates the incremental December 7 accounting migrations against the observed pre-accounting Reevizit schema on PostgreSQL 17. It exercises the real pg_cron extension, but the auth/storage objects are minimal test stubs; this is not a full Supabase managed-service integration test.
- It does **not** prove a clean replay of the missing Stage 7/8 historical migrations.

## Known accounting precision limitation

- NGN and USD use two-decimal precision as expected.
- USDT is separated into its own chart-of-accounts namespace and trial-balance currency, but the current payment, receipt, journal-line and allocation amount columns/functions still enforce two decimal places. Sub-cent USDT amounts cannot be represented faithfully.
- Do not treat USDT processing as production-ready for token-level precision until the monetary schema and all amount validation/aggregation functions are upgraded consistently (six decimal places at minimum for the intended networks, with the network/token decimals explicitly defined).

## Required reconciliation before any production migration

1. Recover the original SQL for the missing database-recorded migrations from their original authoring source or a verified schema/migration archive.
2. Reconcile the two timestamp mismatches and the duplicate `20261206001300` path/version without changing already-applied history.
3. Compare the recovered historical SQL with the current live schema and the schema-only fixture; document any out-of-band schema changes.
4. Only after that evidence exists, prepare a non-destructive migration-history repair plan. Do not insert or update `schema_migrations` rows manually and do not run `db push` against production as a shortcut.

Last inspected: 2026-12-07. This document records findings, not authorization to apply migrations.
