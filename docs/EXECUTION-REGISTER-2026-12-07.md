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
