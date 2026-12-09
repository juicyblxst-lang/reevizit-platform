# Reevizit independent execution register

**Updated:** 7 December 2026  
**Working branch:** `feature/branding-catalogue`  
**Production branch:** `main`  
**Rule:** This register records only work actually performed and evidence actually observed. Code present is not the same as live operational acceptance.

## Completed in this execution pass

- [x] Re-read current repository metadata, default branch and draft PR #1.
- [x] Confirmed `main` remains the production branch and the feature branch remains separate.
- [x] Confirmed Render production API service exists on `main` and feature API service exists on `feature/branding-catalogue`.
- [x] Read Render environment-variable names for both services without retrieving or exposing secret values.
- [x] Confirmed production API environment lists Supabase URL, anon key, service-role key, CORS allowlist and NODE_ENV variable names.
- [x] Confirmed feature preview API environment additionally lists Paystack callback, mode and secret variable names. Values and validity were not inspected.
- [x] Confirmed live Supabase project is `ACTIVE_HEALTHY`, PostgreSQL 17.6, and read its migration history without changing the database.
- [x] Rechecked Supabase security and performance advisor findings. No shared policies, functions, settings or indexes were changed.
- [x] Verified current feature-head CI run #47830976870 (run #351) passed API syntax, API tests, Next.js production build, isolated PostgreSQL 17/pg_cron setup, December 7 accounting migrations, accounting invariants and financial lifecycle tests.
- [x] Audited Paystack settlement sync and found a concrete runtime defect: the history loader returned plain arrays while the sync handler treated three arrays as PostgREST `{ data }` envelopes.
- [x] Fixed settlement history indexing by introducing a tested pure helper and using it in the sync handler.
- [x] Added regression tests for populated and empty settlement history collections; CI run #47830976870 passed on the commit containing the fix and tests.
- [x] Re-read live Supabase monetary column precision with read-only `information_schema` queries; inspected payment-related monetary fields use numeric scale 2, confirming the USDT sub-cent precision blocker.
- [x] Created a proposed Stage 10 release-readiness checklist without inventing Stage 9 scope.
- [x] Created an owner decision register that separates genuine approval gates from settled decisions.
- [x] Verified GitHub Actions run #47831401442 (run #357) passed on the documentation/decision-register head `478dc135563582bb390f9515cf1174ef89fe3b41`.
- [x] Fixed the consultation checkout consent gap: the API now rejects checkout without explicit acceptance of the current versioned terms; the database records the accepted terms version and timestamp on the payment attempt.
- [x] Added a forward-only migration to add the acceptance evidence columns and replace the old checkout RPC signature; added a database invariant to verify the new schema/signature and removal of the legacy signature.
- [x] Added a shared terms-version constant and validator, web/API integration and unit tests.
- [x] The first build caught missing TypeScript declarations for the shared exports; corrected the declarations. Final GitHub Actions run #47832321544 (run #384) passed API syntax, API tests, web build, isolated PostgreSQL migration, accounting invariants and financial lifecycle tests.
- [x] Confirmed Render feature API deployment for code-fix commit `a80b28456ed677aca50846fd18b5abde76a1383c` reached `live`; later documentation-only commits are queued for deployment.
- [x] Checked Vercel preview for the current feature head. Existing READY preview is for older commit `e2c23bf`; no deployment exists for current head.
- [x] Verified the Vercel preview environment variable is branch-scoped to `feature/branding-catalogue` and exactly targets `https://reevizit-api-catalogue-preview.onrender.com`, the Render feature API URL.
- [x] Verified the production Vercel API base URL targets `https://reevizit-api.onrender.com`, the Render production API URL.
- [x] Decrypted the server-side production `REEVIZIT_API_BASE_URL` for verification only (did not expose or change it): it targets `https://reevizit-api.onrender.com`, the Render production API service.
- [x] Attempted a feature-preview-only Vercel deployment. Vercel rejected deployment creation with HTTP 402 `api-deployments-free-per-day` rate limit and a 24-hour retry window. No plan, billing or project setting was changed.
- [x] Corrected Stage 1, 2 and 3 checklists to reflect current CI build evidence and retain browser/owner acceptance as outstanding.
- [x] Corrected Stage 6 checklist to record the two existing Render API services and the real admin/live-verification blockers.
- [x] Corrected Stage 7 checklist to remove stale claims that Render services do not exist and preserve genuine operational blockers.
- [x] Rewrote Stage 8 checklist to include December 7 accounting implementation and isolated PostgreSQL verification, while retaining production/provider blockers and the USDT precision limitation.
- [x] Updated the admin access handoff with the actual Render service split and observed environment-variable names, without exposing secret values.
- [x] Preserved production branch and live Supabase project: no merge, deployment, live migration, data mutation, account creation or billing change was performed.

## Verified current blockers

### Migration source recovery
- Live Supabase has 44 migration records total: 4 for other applications and 40 Reevizit records through `20261206180944`.
- The feature branch contains 47 migration files, but the migration-history report records only one exact version/file match, 15 likely logical counterparts under different timestamps/names, and 24 Reevizit history entries without original source files or clear counterparts.
- A schema-only baseline fixture was captured for CI. The December 7 incremental migrations passed against that fixture.
- The CI test is not a clean replay of missing Stage 7/8 historical migrations and is not a full managed Supabase integration test.
- No fake migration history entries, replayed renamed historical migrations or production schema changes are authorized.

### Payment/accounting
- Paystack configuration variable names exist on the preview service, but their values, merchant readiness and sandbox lifecycle are not verified.
- Production API service currently does not list Paystack environment-variable names.
- USDT remains a separate accounting currency. Current amount columns/functions use two decimal places, so token-level sub-cent amounts are not faithfully supported. Do not activate USDT payments before precision is resolved.

### Admin and deployment
- First real owner administrator is not created/verified.
- Vercel has a READY preview deployment for earlier feature commit `e2c23bf` (not current head). No deployment for the current feature head exists. Manual preview deployment is blocked by Vercel's API deployment free-per-day quota (HTTP 402; retry after 24 hours). Do not change billing or plan settings automatically.
- Render environment variable names are visible; secret values and exact runtime configuration have not been verified.
- Browser-based visual and end-to-end acceptance remains outstanding.

## Not done / intentionally awaiting authorization
- No merge or production release.
- No live Supabase migration or migration-history repair.
- No shared Supabase security changes.
- No provider credentials, USDT provider/network or token invented.
- No owner admin account or password created.
- No production service environment variables changed.
- No new paid infrastructure created.

## Execution policy
Continue independent repository audits, documentation, code corrections and automated tests on the feature branch. Stop and request a decision before live database mutation, production configuration changes, payment activation, shared-resource security changes, merging or production deployment.

## Latest independent execution — shared inquiry rate limiting

- [x] Replaced the API process-local inquiry rate-limit `Map` with a PostgreSQL-backed atomic sliding-window limiter.
- [x] Store only a keyed HMAC-SHA256 digest of the normalized email; raw email is not copied into the rate-limit table.
- [x] Enforced five accepted attempts per rolling 15-minute window, with denied attempts capped at six stored timestamps.
- [x] Enabled RLS and revoked direct table access from client and service roles; only the service-role RPC can consume a limit.
- [x] Added a daily `pg_cron` cleanup for stale rate-limit digests.
- [x] Made inquiry submission fail closed with HTTP 503 if the rate-limit RPC is unavailable; rejected excess attempts return HTTP 429.
- [x] Added isolated PostgreSQL tests for allowed attempts, the sixth-attempt rejection, bounded storage, rolling-window expiry, malformed digests and role permissions.
- [x] Added the rate-limit integration test to the database CI workflow.
- [x] Verified GitHub Actions run **#47836559577 (run #399)** passed on feature commit `41b8d00840290d4b021cd95fcefba70318553749`: API syntax, API tests, Next.js production build, isolated PostgreSQL migrations, accounting invariants, financial lifecycle tests and inquiry rate-limit tests.

## Additional findings that remain open

### Inquiry rate-limit deployment dependency
- The new RPC and table exist only in the feature migration; they have **not** been applied to the connected Supabase project.
- The feature API now fails closed for inquiry submission until migration `20261207119000_inquiry_rate_limits.sql` is applied to the intended database.
- Do not deploy this API/database combination as a usable inquiry preview until the migration is authorized and applied. Production API remains on `main` and is unaffected by the feature-branch code change.

### Commercial audit-event atomicity
- The API performs a number of commercial/admin mutations through database RPCs or direct REST writes and then calls `writeAudit()` as a separate PostgREST request.
- These are separate database transactions. If the audit insert fails after the business mutation succeeds, the endpoint can report an error even though the mutation committed; a retry may then create a duplicate or confusing outcome.
- Some database RPCs already write audit records inside their own transaction, while the API also emits supplemental audit events. The current implementation is therefore mixed and requires a function-by-function event-ownership map.
- This has **not** been changed. Safely correcting it requires preserving the exact behavior of historical Stage 7/8 RPCs whose original migration source files are missing. Do not mass-replace those functions from an incomplete snapshot.

### Historical migration recovery result
- Queried GitHub commit history for representative missing original Stage 7, Stage 8 and Stage 9 migration paths; all returned no commits.
- Only `main` and `feature/branding-catalogue` are present as repository branches.
- The missing source migrations cannot currently be recovered from the repository's visible branch/path history. A verified external archive or original authoring environment is required.
- The repository's `STAGE-9-CHECKLIST.md` explicitly says Stage 9 is not scoped or approved. The existing file named `stage_9_financial_reconciliation_report` is a financial report migration, not proof that the separate Stage 9 product/security scope has been approved.

## Current feature-head state
- Feature head after this execution: `41b8d00840290d4b021cd95fcefba70318553749`.
- Feature branch remains 409 commits ahead of `main`, zero behind at the last comparison before this execution's new commits; re-check the count before release.
- PR #1 remains Draft and unmerged.
- GitHub Actions run #399 passed; the Vercel check remains failed with the free deployment/build-rate-limit response.
- No live Supabase migration, production merge, production deployment, credential change, owner-account creation or billing change was performed.

## Owner decision 1 — Paystack merchant activation

- [x] Owner selected **B — sandbox first** on 7 December 2026.
- [x] Production payments remain disabled; no live merchant credential or production payment activation is authorized.
- [x] Confirmed feature API already declares the environment keys `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `PAYSTACK_CALLBACK_URL` and `PAYSTACK_MODE`; values were not inspected.
- [x] Audited payment checkout, verification, webhook and settlement paths. Existing code sends Paystack requests through the provider API and validates webhook signatures; full end-to-end provider acceptance still requires owner-supplied sandbox credentials and a verified test callback.
- [x] Added startup validation: Paystack mode must be exactly `test` or `live`; a configured secret key must have the matching `sk_test_` or `sk_live_` prefix. The default remains `test`.
- [x] Added unit tests for default test mode, matching test/live keys, mismatched key rejection and invalid mode rejection.
- [ ] Sandbox credentials and a test webhook secret still need to be supplied through the Render Dashboard or another approved secret-entry channel. Do not paste secrets into GitHub, source files, chat or execution registers.
- [ ] After credentials are configured, deploy the feature API only, run the Paystack sandbox checkout/verify/webhook/duplicate/retry test matrix, and capture non-secret evidence.
- [ ] Production Render service remains on `main`; do not add Paystack live keys or enable live payment mode.

## Paystack sandbox decision — implementation and deployment verification

- [x] Owner selected sandbox-first testing; production payment activation remains disabled.
- [x] Added strict startup mode validation: `PAYSTACK_MODE` accepts only `test` or `live`; a configured secret key must match the selected mode's `sk_test_` or `sk_live_` prefix. Default mode is `test`.
- [x] Added config unit tests for test/live matching, mismatched key rejection and unsupported mode rejection.
- [x] GitHub Actions run **#47837492664 (run #408)** passed both validation and database jobs on the feature head, including API tests, web production build, isolated migrations, accounting invariants, financial lifecycle tests and inquiry rate-limit tests.
- [x] Render feature API deployment for code commit `7c8dceb1cf3b4674b68b88d219878addd3a5d9a7` reached `live`.
- [x] Render feature API deployment for the subsequent documentation head is being tracked separately; no production service was changed.
- [x] Read the feature service's environment-variable names only: `PAYSTACK_SECRET_KEY`, `PAYSTACK_MODE` and `PAYSTACK_CALLBACK_URL` exist; `PAYSTACK_WEBHOOK_SECRET` is not currently listed. Secret values were not retrieved or displayed.
- [ ] Confirm a valid sandbox secret is configured in the preview service. Render does not expose secret values through the read-only environment-variable listing.
- [ ] Add `PAYSTACK_WEBHOOK_SECRET` only if the selected Paystack sandbox webhook signing flow requires a separate signing secret; otherwise the current signature verifier supports the legacy HMAC signature using the Paystack secret key.
- [ ] Confirm callback URL routes to the feature preview website and configure the Paystack dashboard webhook URL to the feature API webhook endpoint.
- [ ] Run end-to-end sandbox checkout, verify, webhook, duplicate/retry and failure cases. No real charges or production activation.

## Owner decision 2 — USDT customer-payment scope (7 December 2026)

- [x] Owner selected **B — keep USDT customer payment support in scope, defer activation**.
- [x] USDT remains a separate accounting currency; no silent conversion to USD or NGN.
- [x] Customer-facing USDT payment support remains a planned product capability, not an activated payment method.
- [x] Activation is blocked until token/network identity and precision, provider integration, custody/settlement destination and confirmation policy are explicitly resolved and implemented.
- [x] Existing live-schema inspection found inspected payment-related monetary columns use numeric scale 2; this does not faithfully support token-level sub-cent amounts. Do not activate USDT against the current amount model.
- [ ] Design and test a precision-safe amount representation and all affected payment, receipt, journal, allocation and reconciliation paths before activation.
- [ ] Obtain owner approval for a specific provider, network, token contract/asset identifier and custody/settlement arrangement before provider implementation or activation.
- [ ] No USDT provider, network, token contract, custody model or credentials are selected by this decision.


## Owner decision 3 — First owner administrator (7 December 2026)

- [x] Owner selected **A — owner supplies the email address to invite**.
- [x] Recorded the future caveat: owner intends to switch to **B** later, where the owner creates the account directly in Supabase Auth and the implementation verifies/assigns the trusted administrator role.
- [x] The future switch is not automatic and is not current authorization to change the onboarding flow. Obtain explicit owner confirmation when the owner is ready.
- [x] No administrator account, invitation, credentials or role assignment has been created or changed.
- [ ] Await the exact owner-approved email address before initiating the invitation.


## Owner administrator invitation — contact supplied, invitation pending (7 December 2026)

- [x] Owner supplied the exact invitation email address in chat.
- [x] Identified the active Supabase project associated with the Reevizit work context: project ref `dddrsrplpvkncndpvxsn`, status `ACTIVE_HEALTHY`.
- [x] Kept the email address out of repository files and commit history.
- [ ] Send the Supabase Auth invitation and verify delivery/creation. The connected Supabase integration exposes project/database operations but no Auth admin invite action; do not claim an invitation was sent.
- [ ] After the invite is accepted, verify the authenticated user identity and assign only the intended trusted administrator role using the repository's approved authorization mechanism. Do not grant admin privileges based only on an email string or user-editable metadata.


## Account already exists — verified; trusted admin claim pending (7 December 2026)

- [x] Owner supplied Supabase Auth details for the selected email; the account already exists and the dashboard shows it as confirmed.
- [x] Read-only database verification confirmed the provided user ID/email pair and a confirmed email timestamp.
- [x] Inspected the feature branch's `apps/api/src/admin-auth.js`: Reevizit accepts only trusted `app_metadata.role === "admin"` or `app_metadata.roles` containing `"admin"`.
- [x] Read-only Auth metadata inspection confirmed the current account does not have either admin claim.
- [x] No invitation sent (not needed), no Auth metadata changed, and no role granted.
- [ ] Set the trusted admin claim through Supabase Auth Admin API / dashboard only after verifying the exact project and using a supported Auth Admin operation. The connected Supabase toolset does not expose an Auth Admin update-user action; direct SQL edits to `auth.users` are not used as a workaround.
- [ ] Verify login at `/admin` and confirm protected API access after the claim is set.

**Scope caution:** The Supabase project is shared with other application data. Confirm this is the intended Reevizit Auth project before any privilege mutation.


## Repository audit and owner-decision application — 7 December 2026

- [x] Re-read repository metadata, branch list, pull request #1, branch comparison, recent commits and full recursive feature-branch tree (157 entries; GitHub did not mark the tree truncated).
- [x] Confirmed PR #1 remains open, Draft and unmerged; working branch is `feature/branding-catalogue`, production branch is `main`.
- [x] Re-read package manifests, feature and production CI workflows, Stage 1–10 checklists, admin handoff, owner decision register, migration reconciliation report, core API/auth/payment/finance modules, related tests and key payment/accounting SQL migrations.
- [x] Applied recoverable owner requirements to the project documentation; explicitly recorded missing questionnaire transcript segments instead of guessing.
- [x] Corrected README architecture: existing web/API/Supabase/admin implementation and production/feature environment boundaries.
- [x] Corrected Stage 4 and Stage 5 stale statements: inquiry limiting is now PostgreSQL-backed, atomic and tested in feature CI; the live RPC migration remains unapplied.
- [x] Corrected Stage 6 admin status: owner Auth account exists/was confirmed in prior read-only check, but trusted admin role and deployed login still require fresh verification.
- [x] Corrected Stage 7 to reflect owner-operated manual quote/project workflows; implementation capabilities do not authorize automated client workflows.
- [x] Corrected Stage 8 to capture the owner's explicit manual invoice payment-confirmation rule.
- [x] Identified a direct Stage 8 mismatch: current `reevizit_process_paystack_event` SQL can update invoice `amount_paid` and mark an invoice paid from a successful webhook before owner confirmation. This is now a P0 implementation blocker in `docs/STAGE-8-CHECKLIST.md` and `docs/PROJECT-AUDIT-HANDOFF-2026-12-07.md`.
- [x] Hardened admin cookie parsing to ignore malformed percent-encoded values rather than throw; added a regression test in `apps/api/test/admin-auth.test.js`.
- [x] Added `docs/PROJECT-AUDIT-HANDOFF-2026-12-07.md` with repository identity, architecture, stage snapshot, findings, next work order and release boundaries.
- [x] GitHub Actions run #47873316733 for the cookie hardening commit completed successfully.
- [ ] Continue deeper function-by-function reconciliation of owner decisions against API routes, SQL RPCs and admin UI.
- [ ] Do not change production, live Supabase, migration history, Auth metadata, credentials, billing or deployment settings without explicit authorization.


## Full Stage 1–10 unchecked-box review — 7 December 2026

- [x] Re-read all ten stage checklists on the feature branch and classified every unchecked item by independent engineering work, owner decision, external-provider access, live-environment verification or browser acceptance.
- [x] Added `docs/INDEPENDENT-CHECKLIST-AUDIT-2026-12-07.md` with the stage-by-stage disposition, current blockers, safe boundaries and next independent execution order.
- [x] Verified GitHub Actions Reevizit checks run **#47873675022 (run #447)** completed successfully on feature head `a071ecb3c1b5dbbb95123828c08d2bac82002313`.
- [x] Confirmed PR #1 remains Draft, open and unmerged; no production or live Supabase changes were made.
- [ ] Immediate next engineering task remains the Stage 8 Paystack invoice webhook/manual-confirmation mismatch. The current webhook still settles invoices before owner confirmation; do not mark Stage 8 complete until the forward-only correction, owner confirmation action and isolated lifecycle tests pass.
- [ ] Continue independent Stage 5/7 audit atomicity, Stage 7 authorization/concurrency tests, Stage 5 secret-exposure audit and schedule verification.
- [ ] All browser, owner, credential, shared-database, migration-recovery and production-release gates remain open as recorded in the independent checklist audit.


## Stage 8 — Paystack invoice manual-confirmation correction

- [x] Added forward-only migration `20261207120000_paystack_invoice_owner_confirmation.sql`; successful invoice webhooks now create pending verification records without inserting posted payments/receipts/journals or changing invoice balances/status.
- [x] Added owner confirmation RPC `reevizit_admin_confirm_paystack_invoice_payment`, locking the pending record and invoking the existing payment processor transactionally only after confirmation.
- [x] Pending webhook evidence is kept outside the immutable posted event ledger; retries reuse the same pending record. After confirmation, the existing event ledger handles subsequent duplicate notifications.
- [x] Added admin API list/confirm routes protected by the existing trusted admin session.
- [x] Added finance UI queue and explicit confirmation prompt.
- [x] Added `supabase/tests/paystack_owner_confirmation.sql` and wired it into feature database CI.
- [x] Test covers no webhook-only invoice settlement, no payment/receipt before owner confirmation, repeated pending notification idempotency, owner confirmation exactly once, and audit evidence.
- [x] Existing financial lifecycle suite passed, including consultation commitment handling. The new interception applies only to invoice attempts; consultation commitments retain the approved flow.
- [x] GitHub Actions Reevizit checks **#47876992869 (run #475)** passed on commit `ab5a906a3e2ddabe0403bf001fed30235b80b434`: API syntax, API tests, Next.js build, isolated PostgreSQL migrations, accounting invariants, financial lifecycle tests, inquiry rate-limit tests and the new owner-confirmation test.
- [ ] Deployed feature environment acceptance remains pending the authorized migration, verified owner admin login and Paystack sandbox credentials/callback setup.
- [ ] Live Supabase remains untouched; no production deployment, merge, credential changes or live payment activation performed.

- [x] Final clean migration version verified on feature head `a1eceded034921ae8e1f9fcfb336eeb6a0ddc1ed`; GitHub Actions **#47877322110 (run #482)** completed successfully across validation and database jobs.


## Latest independent execution — Stage 7 document-number concurrency

- [x] Re-read the current Stage 7 checklist and schema baseline before making changes.
- [x] Confirmed the document-number allocator uses a single atomic counter upsert keyed by document type and year; no implementation rewrite was needed.
- [x] Added `supabase/tests/document_numbering_concurrency.sh`: launches 32 independent PostgreSQL sessions against the same quote/year counter and asserts every returned quote number is correctly formatted and unique.
- [x] Added the concurrency regression to the feature PostgreSQL CI workflow.
- [x] Updated Stage 7 checklist to distinguish completed document-number concurrency coverage from the still-open simultaneous quote-revision test.
- [ ] CI run **#493** is in progress on commit `556eda120e9aaf80415e08ac68a3d209138f71bc`; do not mark the test verified until the database job completes successfully.
- [ ] Quote-revision concurrency test, private project-note authorization review, audit atomicity, quote-expiry schedule verification and source/build-output secret exposure audit remain open.
- [ ] Source inspection of the schema-only fixture found `reevizit_projects.admin_notes` but no distinct private-notes table/column. The fixture enables RLS on projects and project activity; this alone does not prove owner-only access because API uses a privileged server-side database role. Do not claim private-note authorization verified.
- [ ] The fixture contains quote-expiry functions but no quote-expiry cron schedule definition. Deployed schedule/worker verification remains outstanding.
- No production branch, live Supabase, credentials, provider settings, billing or deployments were changed.


## Follow-on Stage 7 work

- [x] Added a concurrent quote-revision regression: creates one quote, launches two independent sessions against the same quote row, and asserts committed versions are exactly 2 and 3 with `current_version=3` and three version rows.
- [x] Wired the quote-revision concurrency test into isolated PostgreSQL CI.
- [x] Added forward-only migration `20261207121000_daily_quote_expiry_schedule.sql`, scheduling the existing owner-approved expiry function at 02:10 Africa/Lagos daily.
- [x] Added SQL integration coverage for the named cron job, exact schedule/command, expired issued-quote transition and immutable document-activity evidence.
- [x] Removed the API's duplicate `project.status_changed` audit insert; the existing project status RPC already writes that exact audit action in the same database transaction as the status update.
- [x] Reviewed API admin boundary: project list/detail routes execute only after `requireAdmin`; the public inquiry and checkout handlers do not select or return project records. Project private-note visibility is therefore behind the admin API boundary, but full live-role/browser verification remains owner-dependent.
- [x] Reviewed `.gitignore`, API config, API and web environment examples, Next.js config and server credential use. Actual credential values are not present in the inspected files; service-role and Paystack secrets are read only by API server code, and the web rewrite origin is server-side Next config. This is a scoped source review, not a full Git-history or deployed-build secret scan.
- [ ] The first quote-revision concurrency CI attempt exposed a test harness issue (psql variable interpolation with `-c`); the script was corrected to use psql stdin. Latest corrected run and quote-expiry test are awaiting CI confirmation.
- [ ] Remaining audit-atomicity work is not complete: quote, invoice, milestone and project-creation routes still issue separate API audit writes after their database RPCs. Historical function source gaps prevent safe replacement of those functions from the captured schema fixture alone; use transaction-wrapped forward-only RPCs only after validating every affected signature/behavior.
- [ ] No live cron schedule has been installed; the new schedule exists only in the feature-branch migration pending owner-approved live migration.


## Public-build credential guard

- [x] Added `scripts/check-public-build-secrets.mjs`, which recursively scans generated `.next/static` assets for recognizable Paystack secret-key material, Supabase secret-key material and JWTs whose decoded role is `service_role`.
- [x] Wired the check immediately after the web production build in GitHub Actions.
- [ ] Latest CI run must pass before this guard is marked verified. This is a targeted client-build guard, not a substitute for a full repository/history secret scanner or deployed-environment audit.


## Transactional commercial audit implementation

- [x] Added forward-only migration `20261207122000_transactional_commercial_audit_wrappers.sql`. It delegates business rules to the existing quote, project, milestone and invoice RPCs, then inserts the corresponding general audit row inside the same PostgreSQL transaction.
- [x] Covered quote create/version/issue/decision (including expired-quote decision branch), project create, milestone create/update, invoice create (with and without consultation credit), and invoice issue.
- [x] Kept the existing project status RPC unchanged because it already writes `project.status_changed` atomically; removed the duplicate post-RPC API audit insert.
- [x] Updated API mutation routes to call the transactional wrappers and removed their now-redundant second-request audit writes.
- [x] Added an isolated rollback test: an intentional audit insert failure during quote revision must roll back the version row, quote current_version and document activity together.
- [ ] New CI run must pass before the wrappers are considered verified. Historical migration source gaps remain; wrappers deliberately delegate to the currently captured RPC contracts rather than replacing the historical function bodies.


## CI verification results

- [x] GitHub Actions run **#527** database job passed: schema restore, all December 7 migrations, accounting invariants, 32-way document numbering, concurrent quote revisions, daily quote expiry schedule, transactional commercial audit rollback, financial lifecycle, inquiry rate limits and Paystack owner-confirmation tests.
- [x] Run **#527** API syntax, API tests and Next.js build passed. Its only failure was the newly added public-build scan pointing at the wrong workspace directory; the scanner path was corrected to `apps/web/.next/static`.
- [ ] Final full CI run after the scanner path correction is pending; do not call the security guard complete until it passes.

- [x] Corrected public-build scan to inspect `apps/web/.next/static`; full CI run **#533** passed, including the public build credential scan and all isolated database tests.
- [x] Expanded `commercial_audit_atomicity.sql` to exercise every new quote/project/milestone/invoice wrapper, including consultation-aware invoice creation, and assert exactly one expected audit event per mutation.
- [ ] Expanded wrapper coverage is being verified in CI run **#541**.

- [x] Corrected the rollback test's PL/pgSQL dollar-quote terminator and dynamic trigger setup. Full GitHub Actions run **#551** passed end-to-end: API syntax/tests, Next.js build, public-build secret scan, PostgreSQL migrations, accounting invariants, document numbering concurrency, quote revision concurrency, quote expiry schedule, full commercial audit wrapper/rollback tests, financial lifecycle, inquiry rate limits and Paystack owner-confirmation lifecycle.

- [x] Full CI run **#551** passed after the commercial wrapper test harness fix; all current wrapper routes were exercised with exactly one audit event and the forced audit failure rolled back the quote revision.
- [x] Extended the Paystack owner-confirmation test to cover partial payment, overpayment and late payment. Each provider webhook must remain pending with no invoice/payment mutation before owner confirmation; confirmation must then route to the correct open exception, applying only the invoice due amount for overpayment.
- [ ] The expanded partial/overpayment/late-payment test is awaiting full CI run **#557**.

- [x] The first expanded Paystack test attempt exposed the same single-dollar DO-block terminator issue; corrected the test file. No product code change was needed for that test-harness failure.
- [ ] Re-run the expanded Paystack partial/overpayment/late-payment cases in CI run **#561**.

- [x] Expanded Paystack owner-confirmation cases for partial, overpayment and late payments passed in full CI run **#561**. Webhook-only state remains untouched until owner confirmation; after confirmation each case follows the expected exception behavior.
- [x] Full GitHub Actions run **#561** completed successfully: API syntax/tests, Next.js production build, public-build credential scan, schema restore, all December 7 migrations, accounting invariants, document-number and quote-revision concurrency, quote-expiry schedule, commercial audit rollback/wrapper tests, financial lifecycle, inquiry rate limits, and Paystack owner-confirmation including partial/overpayment/late exceptions.

- [x] Added `supabase/tests/scheduling_controls.sql` to verify the daily accounting reconciliation cron job is present with the approved Lagos-local schedule, and that repeated same-day execution reuses one reconciliation-history row.
- [ ] Reconciliation schedule regression is pending the next full CI run.

- [x] Full CI run **#579** passed after removing the duplicate API-level project-acceptance audit: project status and client acceptance audit events were both exercised and asserted exactly once in the database; API syntax/tests, web build and public-build credential scan also passed.
- [ ] The new daily accounting reconciliation schedule/history idempotency test is pending full CI run **#583**.

- [x] Added and passed `supabase/tests/scheduling_controls.sql`: confirms the daily accounting reconciliation cron job's schedule/command and verifies repeated same-day execution reuses one history row.
- [x] Full GitHub Actions run **#583** passed: API syntax/tests, Next.js production build, public-build credential scan, PostgreSQL schema restore and all December 7 migrations, accounting invariants, reconciliation schedule/idempotency, document-number concurrency, quote-revision concurrency, quote expiry, commercial audit wrapper/rollback coverage, financial lifecycle, inquiry rate limits and Paystack owner-confirmation exception cases.
- [x] Project status and acceptance mutations now rely on their existing database-transactional audit records; duplicate API audit writes have been removed and the SQL test asserts exactly one event for each.


## Catalogue mutation audit atomicity

- [x] Added forward-only migration `20261207124000_transactional_catalogue_audit_wrappers.sql` for catalogue service/package create and update operations.
- [x] Updated the four admin catalogue API mutation routes to call the wrappers; removed separate post-write audit requests.
- [x] Expanded `commercial_audit_atomicity.sql` to exercise catalogue service/package create/update and assert exactly one general audit event for each.
- [x] Full GitHub Actions run **#601** passed: API syntax/tests, web build, public-build credential scan, isolated migrations, reconciliation schedule, document/quote concurrency, quote expiry, commercial and catalogue audit tests, financial lifecycle, inquiry rate limits and Paystack owner-confirmation cases.
- [ ] Separate operational/read audit events for finance export and settlement ingestion remain outside business mutation transactions; treat them as operational events and review individually before release.

- [x] Added transactional catalogue service/package create/update wrappers and routed the admin API through them; migration and expanded audit integration test passed in CI run #601.
- [x] Added `supabase/tests/project_private_note_access.sql` to assert RLS is enabled on projects/activity, `admin_notes` exists, and anon/authenticated roles have no direct SELECT privilege. The shared admin API guard was separately verified in source.
- [ ] Private-note SQL regression is awaiting the next full CI run.

- [x] Private project-note SQL access test passed in CI run **#612**: project/activity RLS enabled, admin_notes column present, and anon/authenticated direct SELECT denied.
- [ ] Additional assertion that the immutable project-activity trigger exists is awaiting CI run **#618**.

- [x] Expanded private-note access test now also asserts the project-activity immutable trigger exists; full CI run **#618** passed, including the access test, all commercial/catalogue audit tests and all prior regression suites.


## Owner decisions recorded — 7 December 2026
- Catalogue: owner approved the current catalogue as a provisional baseline. It must remain editable; this is not a permanent freeze or final approval of every commercial detail.
- Admin verification: explicitly left with the owner. No account, role, credential or authentication mutation was performed; live admin verification remains open.
- Migration archive: searched the ChatGPT Library and available prior project context for Reevizit SQL migrations, schema dumps, database exports and source archives. The only Reevizit archive found was `reevizit-platform-stage-1.zip` (14,022 bytes, uploaded 4 Dec 2026); inspection shows 34 early-stage source/document files and no `supabase/migrations`, SQL dump, backup or migration history. The available project handoff files document the migration mismatch but are not original migration sources. No verified personal archive containing the missing Stage 7/8/9 SQL was found. No historical migration was reconstructed or marked recovered.
- Stages 6–9 review: Stage 6 implementation is present; trusted owner login/protected API verification remains owner-held and is intentionally not performed. Stage 7 implementation and transactional audit/concurrency/access tests are present; live authenticated workflow and PDF visual acceptance remain open. Stage 8 payment/accounting implementation and isolated PostgreSQL lifecycle tests are present; sandbox credentials/provider acceptance, live migration, live reconciliation, and USDT precision/provider decisions remain open. Stage 9 remains unscoped/unapproved; no speculative workflow was created.


## Continued accounting and CI review — 7 December 2026

- [x] Rechecked the current feature-branch migration inventory, accounting foundation, USDT extension, manual refund posting, Paystack settlement posting, owner-confirmation gate and isolated accounting/lifecycle regression tests.
- [x] Corrected the isolated PostgreSQL 17 CI bootstrap in commit `baec91ae72c52e25f85c7c6960f5dec98ffbcd7c`: the workflow now removes any runner-created PostgreSQL 17 default cluster, recreates the isolated cluster explicitly on port 5433, and then applies the pg_cron preload configuration before restart. This resolves the prior mismatch between the cluster's implicit port and the workflow's 5433 connection string.
- [ ] The corrected workflow has not yet returned a GitHub Actions run for commit `baec91ae72c52e25f85c7c6960f5dec98ffbcd7c`; do not claim this CI setup or the current migration set has passed on this commit. The Vercel check is pending and no deployment acceptance is inferred.
- [x] Confirmed the USDT migration creates a separate chart-of-accounts namespace and does not create FX conversion or opening balances. Its amount columns and journal validation still use two-decimal precision; this is not sufficient for token-level USDT transfers on many networks.
- [ ] USDT precision, supported network/token contract, custody/settlement destination and confirmation policy remain owner decisions. No precision migration or payment activation is being guessed or enabled.
- [ ] Manual offline payment capture currently exposes bank transfer, cash, POS and other methods. The supported USDT-specific capture method/provider and verification workflow should be made explicit once the owner selects the USDT settlement method and network.
- [x] No live Supabase migration, DML, payment, refund, production deployment or merge was performed during this review.


## Shared-schema isolation correction — 7 December 2026

- [x] Code review found that the USDT currency-extension migration used `pg_get_functiondef` to scan every function in the shared `public` schema. Its text replacements could therefore alter unrelated Known or AgentForge routines if their function bodies happened to contain matching currency expressions.
- [x] Restricted that function-rewrite loop to routine names prefixed `reevizit_` in commit `8d68895d22d4c5668597c0f77355ce5217701243`. The migration's table/constraint operations were already limited to an explicit Reevizit table list.
- [x] This is a source-level safety repair only. The migration has not been run against live Supabase, and no shared application routine was changed in the live project.
- [ ] A complete clean isolated CI run on the corrected migration is still required. The current Vercel status is rate-limited; no preview deployment is being treated as verified.


## Owner-requested website refinement and checkout repair — 8 December 2026

**Working branch:** `feature/branding-catalogue`  
**Latest implementation commit:** `8253858e2d7611af99961e27a824d7517a0f7223`

### Public website changes committed
- [x] Removed the `01 / DESIGN` and `02 / TECHNOLOGY` numbering from the homepage division cards.
- [x] Added matching, correctly positioned plus navigation indicators to both division cards.
- [x] Replaced the homepage prompt with “What’re you looking for?” and the services catalogue heading with the same friendlier prompt.
- [x] Replaced the public typography system and monospaced micro-labels with Manrope and changed the public accent system from lime/orange to muted copper.
- [x] Added back navigation on the services catalogue and shared content/service pages.
- [x] Removed customer-facing CBN rate-source text and the “Display currency” caption while preserving the currency control position.
- [x] Removed Coming soon / Waitlist open status badges from waitlist services and launch kits. Waitlist actions remain visible but are disabled and muted, not clickable.
- [x] Removed the Paystack-specific charge explanation from the checkout order summary while retaining the actual “Due today” amount and 10% commitment.
- [x] Improved mobile footer alignment and responsive currency-control placement.

### Checkout schema-cache repair
- [x] Confirmed the shared Supabase project had only the six-argument checkout function while the API calls the eight-argument version with terms acceptance evidence.
- [x] Applied the existing forward migration `20261207118000_record_consultation_terms_acceptance.sql` to the connected Supabase project on 8 December 2026. Supabase recorded it as version `20261208084137` / `record_consultation_terms_acceptance`.
- [x] Verified the live function signature is now `reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text)`, with the expected eight argument names.
- [x] Verified `commitment_terms_version` and `commitment_terms_accepted_at` now exist on `reevizit_payment_attempts`.
- [x] Verified service_role can execute the function and anon/authenticated cannot.
- [x] Migration includes `NOTIFY pgrst, 'reload schema'`.
- [ ] A real Paystack sandbox checkout still needs a browser test against the deployed preview API. The migration application and function metadata verification are not a successful payment test.

### CBN exchange-rate refresh
- [x] Added a parser for the CBN `GetAllExchangeRates?format=json` feed, using the published USD central rate and rejecting malformed, inverted or conflicting same-day rows.
- [x] Added a six-hour refresh throttle, a 36-hour maximum freshness window, and protection for owner FX overrides.
- [x] Catalogue and service-detail API responses now obtain the current rate through the refresh helper. Rate-source metadata remains server-side and is not displayed in the public catalogue.
- [x] Added parser regression tests for latest-date selection, invalid rows and conflicting duplicates.
- [ ] The live Render preview API has deployed this commit, but the first successful CBN feed fetch and updated database rate have not yet been independently observed. Do not describe the runtime refresh as end-to-end verified until the API is requested and the resulting rate row is checked.

### CI and deployment evidence
- [x] Commit `c0fa9b2e0735c005623d3188037ede22bda6d953` passed Reevizit checks #655/#656 and general CI #409.
- [x] Latest commit `8253858e2d7611af99961e27a824d7517a0f7223` passed Reevizit checks #657/#658 and general CI #410.
- [x] Render preview service `reevizit-api-catalogue-preview` auto-deployed commit `8253858e2d7611af99961e27a824d7517a0f7223` and reached `live`.
- [ ] Vercel preview still points to the older `ee3a4f4` commit. The repository's `vercel.json` explicitly disables Git-triggered deployments for `feature/branding-catalogue`; the owner will manually trigger the Vercel preview deployment after this commit.
- [ ] Visual browser acceptance, particularly on mobile, remains outstanding until the new Vercel preview is READY.

### Release boundary
- PR #1 remains Draft and unmerged; `main` and production Vercel/Render remain untouched.
- The single consultation-terms migration above was applied to the shared Supabase project. This does not authorize applying the remaining feature migrations or repairing the historical Stage 7/8 migration gaps.
- No production Paystack activation, USDT payment activation, credential changes or production deployment was performed.


### Typography follow-up — 8 December 2026
- [x] Final public-shell audit found one remaining `--font-display: Inter` override after the body font was switched. Replaced it with Manrope as well so both public body and display typography use the same approved family.
- [x] Follow-up code commit: `68e6538885a941bc6655c8e7b1ad28d2544a8c37`.


### Generated invoice total checkout repair — 8 December 2026
- [x] Root cause: `reevizit_invoices.total` is a PostgreSQL generated-always column with expression `subtotal - discount - consultation_credit_applied`; the public consultation checkout RPC incorrectly included it in the INSERT.
- [x] Applied migration `20261208090607_fix_consultation_invoice_generated_total` to the connected Supabase project.
- [x] Updated the existing eight-argument checkout RPC by removing the generated `total` column and its supplied value. Existing terms acceptance checks and function grants are preserved.
- [x] Ran the RPC inside a transaction with a published USD-priced service and a fresh FX rate, confirmed it returned a pending NGN payment attempt and correct calculated amount, then rolled back the test transaction. No test payment or persistent test consultation was created.
- [ ] End-to-end Paystack sandbox redirection and post-payment handling still require a browser test after deployment.

### Service catalogue and checkout design refinement — 8 December 2026
- [x] Reworked the service catalogue into a three-column desktop / two-column tablet / single-column mobile glass-card layout with warm textured copper/charcoal background treatment.
- [x] Updated service page heading and intro, plus division filters and service selection presentation.
- [x] Changed back navigation to a compact icon treatment and passed the selected division into checkout so the customer returns to the same service filter.
- [x] Applied the same glass surface treatment to checkout cards and the order summary.
- [x] Removed the duplicate checkout back control and made the contextual navigation a single page-level control.
- [x] Added the source migration file `20261208090607_fix_consultation_invoice_generated_total.sql`.


## Owner-accepted V2 baseline and repository audit — 8 December 2026

- [x] Owner explicitly accepted the current public design and customer journey as V2. Baseline code commit: `ed4efaaa7058895481ec4d8889d71ca65d20fa4b`.
- [x] Added `docs/ACCEPTED-BASELINE-V2.md` and linked it from the README. Future changes must preserve the accepted layout, visual identity, catalogue and checkout behavior; prefer additive refinements.
- [x] Updated Stage 2 to record V2 acceptance, Stage 5 to record the two specifically verified live migration exceptions, Stage 10 to correct the owner-admin status, and the admin access handoff to reflect current evidence.
- [x] Added `docs/REPOSITORY-AUDIT-2026-12-08.md` with the source-of-truth architecture inventory, branch/release boundary, verification evidence, outstanding risks and next execution order.
- [x] Added the December 8 generated-invoice-total repair migration to the isolated database CI sequence after the December 7 migration set. Reevizit run #707 and PR run #708 passed on workflow commit `924fae9c08c5374020d28d9f1c90907dd21e6b09`; both API/web validation and the isolated PostgreSQL database job passed, including application of the December 8 migration and all database regression suites. General PR CI #434 also passed.
- [x] No production merge/deployment, live database change, credential mutation, payment operation or branch reset was performed as part of the audit.
