# Stage 5 — Database and Backend Foundation

## Current infrastructure
- Reevizit uses the existing shared Supabase project `dddrsrplpvkncndpvxsn`, region `eu-west-1`, PostgreSQL 17.6; the last recorded status was `ACTIVE_HEALTHY`.
- Reevizit tables are namespaced with `reevizit_`; other applications share this database and must remain isolated.
- Initial Stage 5 foundation migration is recorded in Supabase.
- The last documented live migration-history snapshot contained 44 records total: 4 for other applications and 40 Reevizit records through `20261206180944`. A later, narrowly scoped checkout repair migration (`20261208090607_fix_consultation_invoice_generated_total.sql`) and the consultation-terms migration were applied as explicitly recorded exceptions; this does not resolve the broader history mismatch.
- Production Render API and feature-preview Render API services both exist.
- Do not treat historical infrastructure observations as proof that current secrets, deployment commits or runtime behavior are valid; re-verify before release.

## Infrastructure architecture and operations

The detailed mapping of the owner-supplied infrastructure plan to repository evidence is maintained in [Infrastructure Plan and Audit — 8 December 2026](INFRASTRUCTURE-PLAN-AND-AUDIT-2026-12-08.md). This section records the checklist-level decisions and gates; it does not create a new architecture or override the owner decision register.

### Architecture baseline
- [x] Vercel is the web-hosting target; Render runs the Node.js API; Supabase provides PostgreSQL, Auth and private Storage; Paystack is the payment provider; GitHub is source control and CI.
- [x] The web app routes same-origin `/api/v1/*` requests through `REEVIZIT_API_BASE_URL` (`apps/web/next.config.ts`).
- [x] API-side Supabase service-role and Paystack credentials are read by server config only (`apps/api/src/config.js`); Paystack mode/key prefix is checked and defaults to test.
- [x] GitHub Actions feature CI validates API syntax/tests, Next.js build, public build-secret scan and isolated PostgreSQL 17/pg_cron migrations/tests.
- [x] Feature branch Vercel Git auto-deployment is disabled in `vercel.json`; feature Preview is manually triggered while GitHub Actions CI remains enabled.
- [ ] Verify exact deployed Vercel/Render commit and API rewrite target for Production and Preview before release.
- [ ] Verify Preview and Production use separate Supabase databases and environment-specific credentials. Two Render services are documented, but a separate staging database is not established by repository evidence.
- [ ] Verify live Vercel, Render and Supabase plan/billing states in provider dashboards. The supplied plan's $20/$7/$25 amounts are estimates, not verified invoices or authorization to upgrade.
- [ ] Verify ownership, DNS, HTTPS, renewal and registrar control for preferred `reevizit.co`; the documented production URL remains `reevizit.vercel.app` until verified.

### Operations and recovery
- [ ] Implement independent encrypted database backups using owner-approved retention: daily 30 days and monthly 12 months. The 30-day-only target in the supplied plan does not supersede the longer owner decision.
- [ ] Test restoration into an isolated target and obtain explicit owner approval before any restore that could overwrite live data.
- [ ] Define free-platform health checks and owner-only critical alerts for web/API/database/payment/webhook/reconciliation/backup/resource failures.
- [ ] Document and verify Vercel/Render rollback and database forward-repair procedures.
- [ ] Add a committed npm workspace lockfile and use `npm ci` in CI after a separate dependency-reproducibility change is reviewed.
- [ ] Select an email provider only if a specific approved transactional/admin email use case requires it; do not introduce automatic inquiry emails or replace the manual WhatsApp operating model.
- [ ] Keep Cloudflare R2 as an unevaluated backup-storage candidate, not a selected provider; no paid service is authorized by this plan.

## Implemented in feature branch
- [x] Namespaced Reevizit data model for catalogue, packages, inquiries, selected-service snapshots, activity and audit records.
- [x] API server uses server-only Supabase service-role credentials for database access.
- [x] Public catalogue list/detail API reads only published records and applies an explicit public projection.
- [x] Inquiry API validates and normalizes fields, checks selected IDs and calls the transactional inquiry persistence RPC.
- [x] Inquiry submission returns a success response only after the database confirms persistence.
- [x] Request body size limit and safe persistence error responses.
- [x] Public website components call the same-origin API routes.
- [x] Admin API uses server-side Auth verification and trusted app metadata; browser code does not receive the service-role key.
- [x] PostgreSQL-backed atomic inquiry rate limiting uses keyed email digests, bounded attempt storage and scheduled cleanup.
- [x] Feature CI restores a schema-only Reevizit fixture into isolated PostgreSQL 17, applies the December 7 migration set and runs database invariants/lifecycle/rate-limit tests.

## Still outstanding
- [ ] Verify live production and preview environment values without disclosing secrets.
- [ ] Verify the production API can reach Supabase and complete public catalogue reads and inquiry persistence end to end.
- [ ] The inquiry rate-limit migration `20261207119000_inquiry_rate_limits.sql` remains unapplied to live Supabase; the feature inquiry route fails closed until the intended database has the RPC.
- [ ] Complete admin-authenticated end-to-end tests with the verified owner account and trusted admin claim.
- [x] Targeted public-build scan checks `.next/static` for recognizable Paystack secret keys, Supabase secret keys and service-role JWTs; CI run #533 passed. Source review confirmed web config uses a server-side rewrite origin and API secrets remain in server config. [ ] Full Git-history and deployed-environment secret audit remains open.
- [ ] Complete historical migration-source recovery/reconciliation described in `supabase/tests/MIGRATION_HISTORY_RECONCILIATION.md`.
- [x] Stage 7 quote/project/milestone/invoice mutation routes and Stage 4 catalogue CRUD routes now use transaction-wrapped audit RPCs; duplicate project status and acceptance audit requests removed. [ ] Read/operational and finance-ingestion audit events remain separate by design or require their own scoped review.

## Security model
- Service-role credentials remain server-side only.
- No public direct database writes from the browser.
- Public catalogue responses use an explicit field allowlist.
- Admin authorization trusts `app_metadata`, never editable `user_metadata`.
- Do not create broad public RLS policies to silence advisor notices; verify the actual service-role-only access model.
- Do not alter shared Known/AgentForge objects without a scoped impact review and owner approval.

## Live database and migration boundary
The December 7 accounting and inquiry-rate-limit migrations were applied only in isolated PostgreSQL CI. The consultation-terms migration (`20261207118000`) and generated-invoice-total repair (`20261208090607`) are specifically documented live exceptions. They do not authorize applying the remaining feature migrations. Historical Stage 7/8 source migration gaps and timestamp/name mismatches remain. Do not fake migration history, replay renamed files or run a blind `db push`.

## Completion gate
The database foundation and API integration are implemented and CI-checked. Stage 5 is not operationally signed off until the migration-history issue is safely resolved, deployed API connectivity and inquiry persistence are verified, and admin session operations are tested with the owner account.


## Migration provenance repair — fresh execution update (8 December 2026)

- [x] Re-read the live migration ledger and confirmed 47 total rows: 43 Reevizit and 4 other-application rows, latest Reevizit version `20261208090607`.
- [x] Re-read the live Reevizit object inventory: 29 tables, 462 columns, 209 constraints, 91 indexes, 44 routines and 11 non-internal triggers.
- [x] Confirmed all 29 Reevizit tables have RLS enabled; the live Reevizit policy count is zero and inspected table grants are limited to `postgres` and `service_role`.
- [x] Confirmed live absence of the inquiry rate-limit table/RPC, Paystack invoice owner-confirmation table/RPC and pg_cron extension.
- [x] Confirmed feature CI run #758 passed on feature head `bf5307a4f07c42a932933dcc1ecd4cdbc79d19dd`.
- [ ] Recover or explicitly retain as unresolved the original 24 historical SQL source gaps; do not fabricate source files.
- [ ] Resolve the unexplained live migration record `20261208090508` / `fix_generated_invoice_total_checkout`; no exact source file exists in the feature branch.
- [ ] Complete full definition-level manifest comparison: constraints, indexes, routine definitions/overloads/owners/security/search paths/execute grants, triggers, table/default grants, extensions, scheduled jobs, storage objects and relevant types.
- [ ] Establish an isolated staging database. A Supabase branch quote is US$0.01344/hour; no branch was created and no recurring cost was incurred.
- [ ] Confirm a restorable backup/PITR recovery point and test restore before live DDL.
- [ ] Prepare and review the exact forward-only payment/accounting migration batch, including pg_cron prerequisites and pre/postconditions.
- [ ] Apply approved forward migrations only after isolated staging and explicit owner authorization; never rewrite the historical migration ledger.

The selected repair method is **preserve historical rows + establish a verified current-state baseline + apply reviewed forward-only migrations**. It is not a reconstruction of missing historical SQL. No live DDL or data was changed in this execution pass.
