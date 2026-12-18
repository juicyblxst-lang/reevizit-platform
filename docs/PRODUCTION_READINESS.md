# Reevizit Backend Production Readiness Gate

**Status:** Preparation only — not approved for production execution.
**Source branch:** `main`
**Production rule:** One Reevizit API service on Render, connected to the approved production Supabase project.
**Hard boundary:** This document does not authorize a live migration, production deployment, Paystack credential change, or data mutation.

## 1. Completed code-structure work

- Financial Operations, Project Finance, Professional Management and Catalogue route handlers are owned by domain modules.
- Public and admin inquiry/activity route handlers are in the Catalogue inquiry route module.
- Paystack signed webhook orchestration is in the Financial Operations webhook route module.
- Shared Supabase REST access, writes, upserts and audit writes are centralized in the infrastructure gateway.
- Existing `/api/v1` paths and business rules are intended to remain unchanged.
- Technology starting-prices work is outside this change.

## 2. Required automated gates

All gates must pass on the exact candidate commit:

- API syntax checks, including all extracted route and infrastructure modules.
- Full API test suite, including public/admin route tests.
- Web production build.
- Public build-asset scan for server credentials.
- Isolated PostgreSQL 17 schema restore and ordered migration application.
- Consultation-to-project lifecycle integration tests.
- Project-finance schema and authorization/control tests.
- Accounting invariants and reconciliation schedule tests.
- Inquiry rate-limit integration tests.
- Paystack owner-confirmation lifecycle tests.
- Professional assignment, payable and payout authorization/idempotency tests.

A green database job does not substitute for API tests, and passing unit tests do not substitute for the isolated database lifecycle suite.

## 3. Production database preparation — no execution

Before requesting approval:

1. Identify and confirm the exact production Supabase project reference.
2. Capture a fresh schema-only baseline and current migration history.
3. Reconcile migration history with the repository migration files; investigate any unexplained migration records.
4. Compare the production schema with the expected schema from the ordered migration set.
5. Prepare a forward-only migration batch; do not rewrite or delete applied migration history.
6. Apply the complete migration batch to an isolated database restored from the production schema baseline.
7. Run all SQL lifecycle, accounting, authorization, idempotency and concurrency checks against that isolated database.
8. Produce a reviewed migration plan with preconditions, expected changes, rollback/forward-repair strategy and post-migration verification queries.

No live SQL DDL or data changes are part of this preparation.

## 4. Production API deployment preparation — no execution

Before requesting approval:

1. Confirm the single production Render API service and its configured repository, branch, root directory, build command and start command.
2. Confirm the Vercel web application points to that same API service.
3. Verify production environment variables are present without exposing secret values.
4. Confirm Paystack live webhook URL, signature requirements, environment mode and idempotent event handling.
5. Confirm health endpoint, logging, alerting, backup and recovery arrangements.
6. Build the exact candidate commit and record its artifact/deployment reference.
7. Prepare a deployment sequence, smoke tests and a rollback procedure.

Do not change service configuration, environment variables, credentials, or trigger a production deploy as part of this preparation.

## 5. Lifecycle acceptance

### Customer and project finance
- Inquiry and catalogue selection persist correctly.
- Consultation commitment is exactly 10% and cannot be credited more than once.
- Successful provider payment is verified and recorded idempotently.
- Project creation and quote issuance/decision preserve approved commercial terms.
- Invoice balances and payment allocations reconcile to project obligations.
- Receipt generation reflects confirmed transactions only.
- Ledger entries balance and preserve immutable audit history.
- Provider settlement and bank statement reconciliation identify unmatched, duplicate and amount-mismatched items without silently allocating them.

### Professional operations
- Assignment requires an authorized admin and a valid professional/availability state.
- Compensation is captured from the accepted assignment terms.
- Payables are created only for eligible milestones.
- Payout requests require idempotency and the required authorization.
- Payout cannot be duplicated or made prematurely; client-settlement/approved-working-capital rules are enforced.
- A completed payout requires the required payment evidence/reference and is auditable.

## 6. Approval record

Production execution requires separate explicit approval after the exact candidate commit, migration plan, isolated test results, deployment plan and rollback plan have been reviewed.

- Live Supabase migration: **Not performed**
- Production Render deployment: **Not performed**
- Production Paystack credential/webhook changes: **Not performed**
- Production data mutation: **Not performed**
