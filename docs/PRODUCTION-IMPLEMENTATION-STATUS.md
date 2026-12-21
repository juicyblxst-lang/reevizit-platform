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

## Implementation progress — 21 December 2026

The following work is now integrated into `main` and must be treated as part of the actual system codebase, not a detached release queue:

| Decision | Mainline implementation state | Production state |
|---|---|---|
| A01 — Published package availability | Already implemented by `20261220120000_authoritative_ngn_consultation_pricing.sql`: fixed-price published packages can retain archived delivery components; archived components remain unavailable as standalone selections. | Existing migration is in repository; live schema previously inspected. CI verification is being expanded. |
| A06 — Standalone inquiry retirement | Implemented in `4448d7b135a21263ba70d068ff0413317bc0f548`; public page redirects and public API route removed; internal inquiry records and admin routes retained. | Production deployment not verified. |
| A10 — Trigger function least privilege | New migration `20261221000100_harden_project_instalment_triggers_and_scope_milestones.sql` revokes direct PUBLIC/anon/authenticated execution from the three named trigger functions and retains service_role. | Migration committed, not applied to live Supabase. Live inspection confirmed the previous grants were too broad. |
| A16 — Milestone project/environment ownership | API now sends project ID and payment environment to the audited RPC. Migration replaces unscoped RPC overloads with project- and environment-scoped functions, validates milestone ownership and writes audit activity. | API and migration committed; API CI and isolated database workflow passed on 21 December 2026; live migration and runtime verification not performed. |

| A15 — Finance export environment separation | Legacy direct CSV export now includes the server-selected `config.paystackMode` filter and an Environment column; asynchronous export path already filters and labels environment. | Code committed in `4e8d27dad190021b54b2cb8a1e28379b164effb4`; finance export regression test and CI passed on 21 December 2026. |

Latest implementation commits:
- `39a3629cbac7a6606d5c90070e65004bce61cd37` — API milestone RPC now passes project/environment scope.
- `89eef02cc42e8319d9970ec7e8046f3895e328fa` — A10/A16 database migration.
- `3446959bd3f26efeed50a7029b29e5e15b34bf8b` — mock for scoped milestone RPC.
- `8bead755e8467acecb0f5f85763620826d3739eec` — milestone HTTP test.
- `804a363a5e1708f630cf4ac3c97673c654aac4e0` — SQL security/scope regression test.
- `f4c41b5fc8e2ffff8c71edd642afba1f5d37c2b5` — CI applies and runs the new A10/A16 SQL regression test.

GitHub Actions run for `f4c41b5fc8e2ffff8c71edd642afba1f5d37c2b5` is running. A10/A16 API and database jobs completed successfully in CI run `50720243555`.

### Important deployment ordering for A16

The API route now calls the six-argument scoped RPC. The new migration creates that signature and removes the unscoped overloads. Production must not receive the new API code before the corresponding database migration is safely applied. Since the live migration is not applied, this change is **not production-deployable yet**.

### Remaining decisions

A02, A03, A05, A07, A08, A09, A11, A13 and A15 still require implementation and/or external configuration/recovery work. A04 and A12 are settled policy constraints, not new feature builds. A14 is an infrastructure billing suspension, not an application-code task. Do not label these remaining decisions implemented.

## Further mainline implementation progress — 21 December 2026

The A02/A03/A05 implementation is now committed to `main`:

| Decision | Mainline implementation | Verification / production state |
|---|---|---|
| A02 — Payment expiry | Added `payment-expiry.js` worker. It polls expired Paystack attempts in the configured environment, verifies each reference with Paystack, processes confirmed successes through the guarded payment event RPC, expires only definitive failed/not-found attempts, and moves ambiguous outcomes to manual review. | Migration and SQL contract tests passed in Reevizit checks run `50719849082` at commit `a0bc41fd67773461237ff1311b16540c4b6b88cd`. Worker runs only when the API process is running and credentials are configured. Render production runtime remains suspended/unverified. |
| A03 — Expired Paystack URL reuse | Hardened the database initialization-claim RPC so it returns a checkout URL only while the attempt is pending and unexpired. Existing API logic already avoids returning an expired URL. | Included in the same passing isolated database workflow. Production migration pending. |
| A05 — Retry after expiry | Added a restricted RPC that creates a fresh Paystack attempt for the same consultation only after definitive failure/expiry, preserves NGN amount, customer identity, brief, selection, terms and environment, rejects successful/ambiguous payments, and writes an audit event. API checkout now uses the new attempt and provider reference. | SQL migration contract test passed in run `50719849082`; API syntax/validation and HTTP retry regression test passed in CI run `50720192197`; end-to-end provider retry runtime test awaits a running API and Paystack test environment. |

Migration: `supabase/migrations/20261221000200_expired_paystack_reconciliation_and_consultation_retries.sql`

Regression test: `supabase/tests/audit_decision_payment_expiry_and_retry.sql`

Worker: `apps/api/src/modules/financial-operations/payment-expiry.js`

### Other decision states

- **A08 — Currency and FX:** The authoritative database pricing function returns NGN only; checkout requires NGN and does not depend on FX. USD catalogue display is separate, uses the live public FX feed and the shared upward $50 display-price rounding helper. Display-only amounts are not used for payment or ledger mutation. This is already implemented; continue release verification.
- **A04, A09 and A12:** Policy constraints are codified in `docs/FINANCIAL-AND-IDENTITY-CONTROLS.md`. No identity-edit or refund workflow is being introduced. Invoice status does not authorize project/deliverable release; administrators remain responsible for verification and authorization.
- **A13 — Backup and DR:** Added `docs/DISASTER-RECOVERY-RUNBOOK.md`. RPO/RTO and retention values are proposed only; provider backup configuration and isolated restore remain unverified.
- **A11 — Leaked-password protection:** Added `docs/SECURITY-LEAKED-PASSWORD-PROTECTION.md`. This is a Supabase Auth dashboard setting, not a SQL migration. Previous audit found it disabled; current state remains not enabled/verified. Supabase documentation says the control requires Pro Plan or above.
- **A07 — Abandoned payment state:** Still unresolved. No behaviour change has been made pending explicit owner decision.
- **A14 — Render billing suspension:** Still an external infrastructure blocker. Code can be committed and CI-tested, but no production API worker or route can run until the service is restored.

### Release safety

The new migration is committed but has not been applied to the live Supabase project. The new API route and worker must not be deployed against a database missing the migration. Once Render is restored, apply the reviewed migrations in order through the approved migration process, verify the migration history first, deploy the API, and then run controlled Paystack test-environment reconciliation/retry tests before considering live operation.

## Latest verification checkpoint — 21 December 2026

<badge color="success">CI passed</badge> Mainline commit `1469b214e31472a3efa9b65f7d9f2cc97312e42f` passed the GitHub CI workflow and the Reevizit checks workflow. The Reevizit workflow's `validate` and `database` jobs both completed successfully.

This checkpoint includes:
- A10/A16 migration and regression test.
- A02/A03/A05 expiry/retry migration and SQL contract test.
- HTTP integration test for creating a fresh attempt after an expired Paystack URL.
- A15 legacy finance CSV environment-isolation regression test.
- API syntax checks, unit/integration tests and web validation.

This is repository/isolated-environment verification only. It does not apply pending migrations to the live Supabase project, start the suspended Render API, verify live Paystack transactions, or establish production readiness.

## Hosting state checked — 21 December 2026

- Render service `reevizit-api` (`srv-dc9sbk7lk1mc738almdg`) is confirmed `suspended` with suspender `billing`. It is on the Free plan, tracks `main`, and has **autoDeploy enabled** (`autoDeploy: yes`). Do not restore billing without first coordinating the migration/deployment order: when the service resumes, automatic deployment may deploy the latest `main` before pending Supabase migrations have been applied. Before reactivation, disable automatic deployment or otherwise prevent the service from starting until the reviewed database migrations are applied.
- The latest Vercel production deployment returned by the Reevizit project is commit `c5925c9f05340d1fb05484277082d3e64121730a` (READY). It predates the current backend/audit implementation commits. No Vercel deployment of the current `main` commit was present in the recent deployment list.
- No production Supabase migration has been applied by this work.

## Confirmed plan-dependent blockers — 21 December 2026

- **A11:** Supabase organization plan is confirmed `free`. Supabase's current documentation says leaked-password protection is available on Pro Plan and above. A11 cannot be enabled on the current plan; no upgrade or billing action was taken.
- **A13:** Supabase organization plan is confirmed `free`. Supabase documentation says Free projects do not receive automatic daily database backups or downloadable provider backups; it recommends regular CLI logical exports and off-site retention. Storage objects are not included in database backups. The runbook is now updated to reflect this. A13 cannot be marked complete until a secure off-site destination, backup automation, retention and isolated restore are configured and verified.

## Current operational blockers and verification — 21 December 2026

### A01 — Published packages with archived components

This is implemented and has direct regression coverage:
- `supabase/migrations/20261220120000_authoritative_ngn_consultation_pricing.sql` validates explicit package pricing independently from archived internal components.
- `supabase/tests/consultation_project_lifecycle.sql` creates an archived component and a published fixed-price package, verifies the package remains priceable, and separately verifies an unpriced package with an archived component is rejected.
- `apps/api/test/catalogue-package-identity.test.js` verifies explicitly priced packages retain archived component identity without republishing the component.
- The same tests verify the archived service cannot be sold independently via the package/service projection.
A01 is implemented; latest full workflow result must still be checked against the final head before claiming final CI verification.

### A11 — Leaked-password protection

Fresh Supabase organization inspection shows the organization is on the **Free plan**. Supabase's leaked-password protection is a Pro-plan-and-above feature. The current Auth issue report still reports `auth_leaked_password_protection` as disabled. No plan upgrade was made and no paid change is authorized. A11 is therefore **blocked by plan capability**, not implemented or enabled. Revisit only if the organization moves to an eligible plan; then enable the Auth setting and test signup, password change and reset.

### A10 — Live database remains unchanged

Fresh Supabase security issue inspection still reports all three trigger functions as executable by anon/authenticated:
- `reevizit_capture_project_instalment_payment()`
- `reevizit_on_project_invoice_issued()`
- `reevizit_sync_project_instalment_attempt_status()`

This is consistent with the A10 migration being committed but not applied to the shared live database. The isolated SQL regression test passed; live permissions remain unchanged until the safe migration-history path is resolved and migration is authorized.

### A13 — Backup and restore

Supabase project is currently ACTIVE_HEALTHY, but that is not backup evidence. The organization is Free; no provider-level backup/PITR retention configuration or isolated restore evidence was obtained. The DR runbook's 24-hour RPO/RTO and daily/monthly retention figures remain proposals only. A13 is **documented, not operationally verified**. Do not claim a verified backup or restore.

### A14 — Render

Fresh Render inspection confirms:
- `reevizit-api` remains suspended by billing.
- Service tracks `main`, and `autoDeploy=yes`.
- The required environment-variable names are present; values were not read.
- Because auto-deploy is enabled, restoring the service could automatically deploy the latest mainline code. The pending database migrations must be safely reconciled/applied before API code requiring them is allowed to start.
- Render's resume action cannot override a billing suspension. The workspace billing must be addressed by the account owner. No billing change was made.

### Migration history

Fresh Supabase migration inventory still shows the live ledger only through `20261220104403` for the latest Reevizit workstream. The new A10/A16 migration `20261221000100` and A02/A03/A05 migration `20261221000200` are not applied live. The historical source/provenance mismatch remains unresolved. Do not run these migrations against production until the non-destructive history reconciliation and backup gates are satisfied.

### A07 — Abandoned payment outcome

No behaviour change has been made. The payment expiry worker deliberately sends any provider result other than an explicit final success/failure into manual review. The exact product-state mapping for Paystack's `abandoned` outcome remains awaiting owner decision. This does not block the worker from safely reconciling other definitive outcomes.


### A07 — Verified Paystack abandoned outcome (owner approved)

Owner decision: a Paystack `abandoned` result is retryable only after the server independently verifies the original transaction reference with Paystack and validates the exact reference, configured test/live environment, NGN currency and expected amount. The existing expiry resolver then checks internal confirmed-payment records, expires the old attempt and its active payment link, and records the reconciliation audit event. The existing A05 retry path may then create a new reference for the same consultation.

The worker does not trust a browser status or unverified webhook label for this decision. A provider verification failure, mismatch, non-final status, or internal successful/ambiguous payment keeps the attempt in manual review. Added `classifyPaystackExpiryOutcome` and regression tests for abandoned, failed and non-final outcomes.

Implementation commits:
- `56c4cdca23bc4481fc87f4e809ecbe35fa19a42a` — verified abandoned status maps to definitive expiry.
- `eaebdad42038c9dd474fc8f6f488af6616277563` — regression tests.
- `4c0e4994749c0e513ee5ff46be8a9cd8e16b0d52` — owner decision register updated.

**State:** implemented on `main`; CI result for the latest commits must be checked. Production migration/deployment/runtime verification remains pending under the existing Supabase migration-history and Render billing gates.


## Owner decision update — manual invoice issuance

**Decision:** The administrator prepares and issues all invoices manually. The platform must not automatically generate or email invoices, including after successful verification of the 10% consultation commitment. This supersedes the earlier automatic invoice-generation proposal.

**Unaffected system responsibilities:**
- 10% consultation commitment calculation, checkout and payment verification.
- Automatic payment receipt generation after confirmed payment.
- Double-entry ledger posting, payment tracking, outstanding-balance tracking and reconciliation.
- Existing project billing/instalment accounting controls.

**Important implementation boundary:** This is a reduction in automated document generation, not authorization to delete the `reevizit_invoices` table, project invoice records, instalment relationships, invoice-related triggers or payment-accounting functions. Those structures may still be needed to record manually issued project invoices and reconcile instalment payments. Their dependencies must be inspected before any code/schema change. Invoice status is never proof of payment or project/deliverable release authorization.

**Documentation state:** The owner decision is recorded in `docs/OWNER-DECISION-REGISTER.md` and `docs/FINANCIAL-AND-IDENTITY-CONTROLS.md`. This documentation update does not claim that a separate invoice-generation feature has been removed from application code; no such code/schema removal is authorized or required until the existing invoice lifecycle is inspected. No live database migration or production deployment was performed for this policy update.
