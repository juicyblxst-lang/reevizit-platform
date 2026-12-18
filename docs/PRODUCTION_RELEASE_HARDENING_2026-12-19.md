# Production release hardening and verification

Date: 19 December 2026
Repository: `juicyblxst-lang/reevizit-platform`
Production API: `reevizit-api` on Render
Shared Supabase project: `dddrsrplpvkncndpvxsn`

## Scope and safety

This pass verifies the deployed API, shared database security, migration provenance, Paystack processing and customer/admin regressions. No customer charge, refund, payout, production checkout, or payment initialization was initiated during this pass.

The Supabase project is shared by Reevizit, Known and AgentForge. Changes to shared Auth functions were limited to function execution privileges and a fixed function search path. No customer/payment rows or historical migration records were rewritten.

## Production deployment and endpoint verification

- Render reports the deployment of commit `386ab03e580f48016760a7d8f90e9bf9215283f2` succeeded and the API process started listening on port 10000.
- The Render service has no configured health-check path.
- The production health endpoint is implemented at `GET /api/v1/health`.
- A direct HTTP smoke request could not be completed from the verification environment because outbound DNS resolution to the Render host was unavailable. Render request logs also contained no matching health requests. Therefore live HTTP response status/body is **not independently verified** in this pass.
- The API process start is not treated as proof that all external routes or integrations respond correctly.

## Shared database security remediation

Applied forward-only migration `20261218230608_harden_shared_trigger_function_privileges` (source file: `supabase/migrations/20261219090000_harden_shared_trigger_function_privileges.sql`).

Changes:
- Pinned `public.handle_new_user()` search_path to `pg_catalog, public`.
- Revoked direct `EXECUTE` from `PUBLIC`, `anon` and `authenticated` on `handle_new_user()`.
- Pinned `public.set_updated_at()` search_path to `pg_catalog, public`.
- Revoked direct `EXECUTE` from `PUBLIC`, `anon` and `authenticated` on `set_updated_at()`.
- Retained `EXECUTE` for `service_role`.

Post-change read-only verification:
- Both functions now have the fixed search path.
- Neither function's ACL grants execution to `PUBLIC`, `anon` or `authenticated`.
- The Auth `users.on_auth_user_created` trigger remains attached to `public.handle_new_user()`.

The migration does not alter the trigger body, Auth users, profile rows, or trigger definition. Auth sign-up must still be exercised in a controlled test before release sign-off.

Remaining shared-project finding:
- Supabase Auth leaked-password protection remains disabled. It is an Auth project setting, not a SQL object; enable it in the Supabase Dashboard Auth password/security settings after reviewing the shared applications' password policy. This pass did not change the shared Auth configuration.
- RLS-enabled Reevizit tables with no policies remain inaccessible through ordinary client roles by default; the service-role API accesses them server-side. Do not add broad client policies to silence the linter. Review the 17 Auth RLS initialization-plan performance notices separately; they are not evidence of public data exposure.

## Migration-history reconciliation (no historical rewrites)

A fresh Supabase migration inventory reports 173 migration records after this pass's forward-only security migration. A direct query found:
- No duplicate migration versions.
- 19 repeated-name groups, reflecting multiple timestamped migrations with the same logical name.
- Some records have no migration name.
- The migration history is shared across three applications.

Repeated names are not duplicate version keys and must not be "fixed" by deleting, renaming or updating historical rows. Each version remains the immutable applied-history identifier. The live inventory includes later Reevizit changes through `20261218222156`, plus the new security migration `20261218230608`.

The historical source gaps and timestamp/name provenance mismatches documented in `supabase/tests/MIGRATION_HISTORY_RECONCILIATION.md` remain a source-recovery task. This pass did not invent source files for unknown migrations, mark files as applied, reset the database, or rewrite the ledger. Future migrations must remain forward-only and be applied through the managed migration mechanism.

## Paystack webhook and settlement verification

Code-path review confirms:
- Webhooks require a valid signature over the raw request body.
- Live mode requires the modern timestamped Paystack signature format.
- Malformed events, unsupported currencies, and test/live environment mismatches are rejected.
- Only supported charge success/failure events are processed; unrelated events are acknowledged as ignored.
- Event processing passes a stable event identifier and payload hash to the database RPC for idempotent handling.
- Failed database processing returns a retryable 503 response.
- Settlement sync retrieves settlement/transaction information from Paystack and matches exact gross, fees and net totals; unmatched, duplicate, already-allocated, failed, or non-NGN items are held for review rather than silently posted.

Existing automated coverage includes signature validation/rotation/staleness, environment parsing, malformed events, duplicate handling, settlement amount reconciliation, unmatched payments, duplicate references, already-allocated payments, fees/net consistency and test-environment settlement journal posting.

Live database currently has no settlement records, so real provider settlement ingestion and bank reconciliation are not yet demonstrated against a real settlement. This pass did not initiate a charge or fabricate a settlement record. A no-charge verification of provider settlement retrieval still requires a credentialed, authenticated admin invocation or a controlled read-only provider query.

## Customer and admin regression coverage

The existing CI suite includes:
- Public catalogue and inquiry route tests.
- API syntax and unit tests.
- Admin authentication and project-finance HTTP tests using mocked Supabase/Paystack dependencies.
- Professional assignment, payable and payout validation/authorization tests.
- Financial lifecycle database tests covering journal invariants, payment event idempotency, bank statement matching, settlement posting and commitment protections.
- Web production build and isolated PostgreSQL migration/schema checks.

These automated tests are not a substitute for the live HTTP smoke test or a real provider settlement import. Latest CI on the commit containing this report must be green before final release sign-off.

## Release decision

**Status: production deployment is live; release verification is partially complete.**

Completed:
- Shared trigger-function privilege hardening applied and verified.
- Historical migration records preserved; version uniqueness checked.
- Webhook signature and settlement reconciliation logic reviewed with existing automated coverage.
- Existing automated customer/admin and financial regression suites available.

Outstanding:
1. Direct production HTTP smoke checks for health, public catalogue, and unauthenticated admin denial.
2. Controlled Auth sign-up regression to verify the profile-creation trigger after privilege hardening.
3. Enable shared Auth leaked-password protection after cross-application policy review.
4. Run an authenticated, no-charge Paystack settlement retrieval/import for a known settlement and reconcile it to bank evidence.
5. Confirm latest CI is green on the final release commit.

Do not initiate a customer charge, alter historical migration rows, or run unrelated production migrations as part of this release checklist.
