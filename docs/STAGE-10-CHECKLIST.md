# Stage 10 — Release Readiness, Operational Acceptance and Handoff

## Status
**Release gate defined; not approved and not complete.** This is a proposed cross-cutting release-readiness stage because the repository plan references ten stages but previously had no Stage 10 checklist. It does not invent or replace the missing Stage 9 product scope.

## Purpose
Establish evidence that the approved Reevizit product can be operated safely by its owner and team. A passing build, a deployed URL or implemented code alone does not satisfy this stage.

## Infrastructure reference

The approved infrastructure direction and source-to-plan status mapping are maintained in [Infrastructure Plan and Audit — 8 December 2026](INFRASTRUCTURE-PLAN-AND-AUDIT-2026-12-08.md). Do not treat planning cost estimates as current invoices or upgrade approval. Preserve the owner-approved backup retention (daily 30 days, monthly 12 months), manual Vercel Preview workflow, separate production/preview Render services and sandbox-first Paystack policy.

## Release gates

### 1. Scope and product acceptance
- [ ] Stage 9 requirements and exclusions recovered and approved.
- [ ] Stage 1–8 scope and acceptance criteria reviewed by the owner.
- [x] V2 public visual direction and customer journey accepted by the owner; see `docs/ACCEPTED-BASELINE-V2.md`.
- [x] Owner-supplied wordmark and symbol favicon are integrated in source; official orange `#FF912A` is applied across the website accent system.
- [ ] Verify final brand rendering in the deployed Preview across desktop/mobile; approve service copy, catalogue/package definitions and commercial terms.
- [ ] No unresolved high-severity customer journey defects.

### 2. Source and database integrity
- [ ] Recover missing historical Stage 7/8 migration source files or agree a safe forward-only migration baseline.
- [ ] Produce an exact source-to-live migration mapping with checksums and dependencies.
- [ ] Independently review every production migration and its rollback/forward-repair strategy.
- [ ] Confirm Reevizit-only object ownership and isolate shared Known/AgentForge resources.
- [ ] Apply approved migrations only after explicit owner authorization.
- [ ] Verify live schema, constraints, functions, RLS, grants, indexes and scheduled jobs after migration.

### 3. Environments and deployment
- [ ] Verify Vercel production and preview build configuration and API rewrite destinations.
- [ ] Verify a separate staging Supabase database and prove preview web → preview API → staging DB isolation; separate Render services alone do not prove database isolation.
- [ ] Verify independent encrypted backups (daily 30 days and monthly 12 months), isolated restore and owner-approved recovery procedure.
- [ ] Verify free-platform health monitoring and owner-only critical alert delivery.
- [ ] Verify domain ownership/DNS/HTTPS/renewal and rollback paths.
- [ ] Verify Render production and preview API configuration without exposing secrets.
- [ ] Verify service health checks, restart behavior, logs and monitoring.
- [ ] Confirm production web targets production API and preview web targets preview API.
- [ ] Confirm no test credentials or localhost origins in production.
- [ ] Confirm production branch and domain remain stable through release.

### 4. Identity and administration
- [x] Owner Auth account exists and email-confirmation was previously read-only verified.
- [ ] Confirm the active Auth project and trusted `app_metadata` admin claim; a successful login and protected API test are still required.
- [ ] Sign-in, refresh, logout, unauthorized-user rejection and session expiry tested.
- [ ] Owner can operate inquiries, catalogue, quotes, projects, invoices, tasks and finance.
- [ ] Owner recovery and administrator offboarding procedures documented.

### 5. Customer journey and payment
- [ ] Public routes and catalogue verified in real browsers at desktop and mobile sizes.
- [ ] Inquiry submission persisted and visible in admin.
- [ ] Inquiry review, quote issue, client acceptance, project creation and invoice issue tested.
- [ ] Paystack sandbox initialization, successful/failed events, webhook signature, duplicate events, refund events, receipts and WhatsApp handoff tested.
- [ ] Payment exceptions and reconciliation behavior tested with provider and bank statement samples.
- [ ] Consultation commitment terms and explicit consent evidence verified.
- [ ] USDT is either excluded from launch or its provider, network, token precision, custody, confirmation and refund policies are approved and fully tested.

### 6. Finance and operational controls
- [ ] Opening balances and chart of accounts reviewed by the owner/accounting operator.
- [ ] Trial balance, P&L, balance sheet, A/R ageing and cash-flow exports reconciled to test records.
- [ ] Paystack clearing and settlement journals reconciled to provider statements.
- [ ] Expenses, offline receipts, refunds, client funds and commitment forfeiture controls tested.
- [ ] Finance export permissions, private storage and expiry tested.
- [ ] Daily reconciliation schedule and timezone verified in deployed environment.
- [ ] Backup, restore and incident-response process documented and rehearsed.

### 7. Security, privacy and quality
- [ ] RLS and service-role-only access model independently verified.
- [ ] Shared Supabase advisor findings triaged by Reevizit ownership and impact.
- [ ] Leaked-password protection and MFA posture reviewed.
- [ ] Secrets never appear in browser bundles, logs, PRs or exports.
- [ ] Origin/CSRF, rate limits, request size, authentication and authorization tested.
- [ ] Accessibility, keyboard navigation, responsive behavior and reduced motion reviewed.
- [ ] CI, database invariants and lifecycle integration tests pass on the exact release commit.

### 8. Owner release authorization
- [ ] All blocking decisions recorded in the owner decision register.
- [ ] All required business content and credentials supplied through secure provider consoles.
- [ ] Production migration plan approved.
- [ ] Production merge/deployment explicitly approved.
- [ ] Final smoke test completed on production.
- [ ] Owner accepts operational handoff and known limitations.

## Current known blockers
- Stage 9 product scope is not recovered/approved.
- Historical migration source reconciliation remains incomplete.
- Owner Auth account exists; trusted admin authorization and live sign-in/protected API verification are not yet independently evidenced.
- Paystack sandbox/provider lifecycle and production merchant readiness are not verified.
- USDT token-level precision is unsupported by the current two-decimal amount model.
- Vercel preview for the current feature head is not verified; an earlier preview exists.
- Deployed end-to-end customer and admin workflows are not verified.
- Owner-supplied wordmark, symbol favicon and official orange `#FF912A` are integrated in source; deployed Preview appearance still needs browser acceptance. Final service/package content and commercial approval remain outstanding. The V2 visual baseline itself is accepted.

## Completion rule
Every gate must be backed by a test result, deployment observation, reviewed artifact or explicit owner approval. Mark each sub-item only when evidence exists. A release must never be inferred from a green CI run.
