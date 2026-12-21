# Production implementation and deployment status

**Source of truth:** `main`
**Implementation policy:** Approved owner decisions are part of the Reevizit product specification and must be implemented directly in the main codebase.
**Current production API:** Render service is suspended due to billing.
**Deployment state:** Changes committed to `main` are not assumed deployed to Render or applied to the live Supabase database.

## Why this document exists

This is not a separate implementation queue. It is the deployment-state record for the actual Reevizit codebase.

The owner has approved the A01–A16 audit decisions and the related commercial/payment policies. Those decisions are requirements of the system. They must be reflected in application code, database schema/functions/migrations, tests and operational behaviour—not left only in chat or a detached planning branch.

## Governing development model

1. Implement approved decisions directly on `main`.
2. Commit each coherent implementation and its tests to `main`.
3. Keep `main` as the sole source of truth for the accepted Reevizit codebase.
4. Do not hold approved implementations on a permanent release-only branch.
5. Do not claim a decision is implemented merely because it is documented. Implementation requires code/schema changes and relevant tests.
6. Database migrations belong in the repository and must be reviewed/tested in isolation. They are not considered applied to production until explicitly executed and verified against the intended live Supabase project.
7. Do not make Render deployment, live migration, Paystack live-mode or other production changes without the required owner authorization.
8. Continue ordinary development on `main`; new work must build on the accepted codebase rather than bypassing these decisions.

## Required status vocabulary

Track implementation and deployment separately:

| Status | Meaning |
|---|---|
| Decision approved | Owner policy is settled. |
| Implemented in main | Application/database code and relevant tests are committed to `main`. |
| CI verified | Relevant automated checks passed. This does not prove production operation. |
| Pending production deployment | The code is in `main`, but the production service has not received it. |
| Pending production migration | Migration is committed and isolated-tested, but not applied to live Supabase. |
| Pending production verification | Live behaviour has not been verified against the intended production environment. |
| Production verified | Dated evidence confirms the deployed commit, applied migrations and relevant live checks. |
| Blocked | A specific dependency prevents the next step. |

Never collapse these statuses into a single "done" label.

## Current production constraint

Render production API `reevizit-api` is suspended due to billing. This prevents API deployment/runtime verification until the owner restores the service. It does not prevent code changes, commits, GitHub CI, web builds or isolated PostgreSQL migration tests.

Vercel may deploy the web application independently according to its configured Git integration. Do not assume that a main-branch commit has or has not deployed there; inspect the actual deployment status and production alias before making claims.

## Database release safety

The Supabase project is shared with other applications and has known migration-history reconciliation concerns. Therefore:

- Commit migration files and test them against an isolated PostgreSQL baseline.
- Maintain a clear list of migrations pending production.
- Before applying any migration live, verify project identity, migration history, schema/data impact and rollback/recovery plan.
- Never fake migration history, reset the shared project, replay renamed historical migrations or run a blind `supabase db push`.
- Do not make Render startup automatically apply unreviewed database migrations.
- A Render redeploy alone does not apply Supabase migration files unless an explicit, reviewed migration procedure is run.

## Production reactivation checklist

When Render is restored and the owner is ready:

- [ ] Confirm current `main` commit and CI status.
- [ ] Inspect Vercel production deployment separately.
- [ ] Confirm Render service identity, environment variables and health.
- [ ] Review the pending Supabase migration list against the actual live project and reconcile migration history safely.
- [ ] Obtain explicit authorization for each required live migration.
- [ ] Apply approved migrations in a controlled sequence and verify schema/data invariants.
- [ ] Deploy the current accepted `main` commit to Render.
- [ ] Verify health, checkout, Paystack callback/webhook, payment verification, admin operations, accounting and reconciliation as applicable.
- [ ] Record deployed commit SHA, migration IDs, deployment IDs, timestamp, checks and evidence.
- [ ] Only then mark the relevant workstreams Production verified.

## Approved decision source

The controlling owner decisions are recorded in `docs/OWNER-DECISION-REGISTER.md`, including the A01–A16 audit decisions and the Version One commercial rules. The implementation status for each decision must be updated as actual code changes land.

## Superseded staging approach

The temporary Draft PR #25 and its separate release-queue branch were closed without merging after the owner clarified that approved decisions must be integrated directly into `main`. Do not resume that segregated branch as the implementation source of truth.
