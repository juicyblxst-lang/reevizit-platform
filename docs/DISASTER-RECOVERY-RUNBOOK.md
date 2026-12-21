# Reevizit Disaster Recovery and Backup Runbook

Status: operational runbook draft; provider configuration and restore evidence still require verification.
Owner decision: A13 — full disaster-recovery programme.
Last reviewed: 21 December 2026.

## 1. Scope and recovery principles

This runbook covers the Reevizit API, customer-facing application, Supabase/Postgres data, storage objects, payment-provider integrations, financial records, and deployment configuration.

Recovery must preserve:
- customer identity, project briefs and immutable commercial snapshots;
- consultations, payment attempts, provider references and confirmed payments;
- invoices, receipts, ledger journals, allocations and reconciliation evidence;
- project, milestone, acceptance, deliverable and audit history;
- finance export records and their environment boundaries.

A backup is not considered a recovery capability until a restore has been completed and its integrity checked in an isolated environment.

Never run restore tests against the production database or overwrite production data during a recovery exercise.

## 2. Recovery objectives

The following are proposed initial operating targets, not yet owner-approved or provider-verified:

| Measure | Proposed initial target | Evidence required |
|---|---:|---|
| Recovery Point Objective (RPO) | 24 hours maximum data loss | Supabase backup/PITR configuration and a timestamped restore test |
| Recovery Time Objective (RTO) | 24 hours to restore critical API and financial read capability | Timed isolated recovery exercise |
| Backup retention | Daily 30 days; monthly 12 months | Provider configuration export and retained backup inventory |

These targets must be reviewed against actual Supabase plan capabilities, cost, business requirements and the criticality of financial records. Do not claim compliance until configuration and restore evidence exist.

## 3. Backup inventory to verify

Record the provider, project, schedule, retention, encryption, access owner, last successful backup and restore point for:
1. Supabase database backups and point-in-time recovery.
2. Supabase Storage objects, including finance export files and any customer/project assets.
3. Repository source, migrations and workflow configuration.
4. Render service configuration and encrypted environment variables (values must never be copied into this document).
5. Vercel project configuration and deployment history.
6. Paystack webhook configuration and settlement/reconciliation evidence.

Database backup coverage does not automatically prove Storage object coverage or recoverability of Render/Vercel configuration.

## 4. Recovery sequence

1. Declare the incident, record UTC start time, incident owner and affected services.
2. Freeze risky financial mutations and deployments. Do not disable webhook receipt without an explicit incident decision.
3. Identify the latest known-good backup and recovery point. Record the selected point and its age.
4. Restore the database to a separate isolated Supabase project or approved isolated recovery environment.
5. Restore required Storage objects separately and verify object counts, paths and checksums where available.
6. Apply only the migration sequence appropriate to the restored database version. Reconcile migration history before running any migration command; never fabricate missing migration history.
7. Restore API and frontend configuration from controlled sources. Rotate credentials if exposure is suspected.
8. Run schema, RLS, function-grant, accounting and lifecycle integrity checks.
9. Reconcile payment attempts against Paystack by environment. Do not mark a payment confirmed from a local record alone.
10. Reconcile ledger balances, payment allocations, invoices, receipts, settlement imports and unresolved exceptions.
11. Verify project and milestone ownership, audit history and storage links.
12. Record elapsed recovery time, data-loss window, exceptions, sign-offs and corrective actions.
13. Only then seek explicit authorization for production cutover.

## 5. Minimum recovery verification

- Migration inventory reconciles with the restored schema.
- All expected tables, indexes, constraints, triggers and scheduled jobs exist.
- RLS remains enabled and function execution grants remain least-privilege.
- Trial balance balances; posted journals remain immutable; reversal and idempotency checks pass.
- Payment references, provider transaction IDs, environments and amounts reconcile.
- No confirmed payment is expired or replaced by a retry.
- Invoice balances equal verified allocations only.
- Consultation credits and project instalment schedules remain consistent.
- Project, milestone and acceptance relationships remain intact.
- Audit history is present and append-only controls remain effective.
- Storage objects and export files are accessible only through authorized paths.

## 6. Exercise schedule and evidence

Until a formal schedule is approved, conduct a restore exercise at least quarterly as a proposed baseline. Each exercise must use an isolated target and produce:
- backup identifier and recovery timestamp;
- restored project/environment identifier;
- start/end timestamps and measured RPO/RTO;
- migration and test results;
- financial reconciliation results;
- missing-object and missing-record report;
- corrective actions, owner and due date.

Do not call a backup verified if only its existence or dashboard status has been checked.

## 7. Current verification state

As of this document's review:
- The connected Supabase organization is confirmed on the **Free** plan.
- Supabase documents automatic daily database backups for Pro, Team and Enterprise projects; Free projects should regularly export data using the Supabase CLI `db dump` command and maintain off-site backups.
- Supabase states that downloadable database backups are not available for Free Plan projects.
- Database backups do not include Supabase Storage objects. Storage recovery therefore needs a separate export/backup process.
- Backup/PITR configuration could not be verified through the available database inspection.
- No isolated restore exercise has been evidenced.
- Render API production service is suspended due to billing; restore of the API is a separate infrastructure dependency.
- No production database migration from the current pending mainline migrations has been applied.

Therefore there is currently no verified provider-managed backup schedule or tested restore path for this Free-plan project. The proposed daily 30-day/monthly 12-month retention targets cannot be claimed as met. A secure off-site backup destination, credential arrangement, retention policy and restore exercise must be approved and configured before A13 can be marked complete.

Reference: [Supabase Database Backups](https://supabase.com/docs/guides/platform/backups).

## 8. Open operational actions

- Verify Supabase plan, backup schedule, PITR window and retention.
- Verify Storage backup/export coverage.
- Approve RPO/RTO and retention targets.
- Assign incident commander, database recovery owner and payment reconciliation owner.
- Schedule and execute an isolated restore exercise.
- Store evidence in the incident/recovery log without exposing secrets.
