# Stage 5 — Database and Backend Foundation

## Current infrastructure
- Reevizit uses the existing shared Supabase project `dddrsrplpvkncndpvxsn`, region `eu-west-1`, PostgreSQL 17.6; current status `ACTIVE_HEALTHY`.
- Reevizit tables are namespaced with `reevizit_`; other applications share this database and must remain isolated.
- Initial Stage 5 foundation migration is recorded in Supabase.
- The current live migration history contains 44 records total: 4 for other applications and 40 Reevizit records through `20261206180944`.
- Production Render API and feature-preview Render API services both exist. Their environment-variable names have been inspected; secret values have not been read or exposed.

## Implemented in feature branch
- [x] Namespaced Reevizit data model for catalogue, packages, inquiries, selected-service snapshots, activity and audit records.
- [x] API server uses server-only Supabase service-role credentials for database access.
- [x] Public catalogue list/detail API reads only published records and applies an explicit public projection.
- [x] Inquiry API validates and normalizes fields, checks selected IDs, applies basic per-email rate limiting, and calls the transactional inquiry persistence RPC.
- [x] Inquiry submission returns a success response only after the database confirms persistence.
- [x] Request body size limit and safe persistence error responses.
- [x] Public website components call the same-origin API routes.
- [x] Admin API uses server-side Auth verification and trusted app metadata; browser code does not receive the service-role key.
- [x] API syntax, API tests and web production build passed in GitHub Actions run #47828713841.

## Still outstanding
- [ ] Verify live production and preview environment values without disclosing secrets.
- [ ] Verify the production API can reach Supabase and complete public catalogue reads and inquiry persistence end to end.
- [ ] Verify rate limiting under concurrency and across multiple instances; current application limiter is process-local and should not be treated as a distributed abuse-control system.
- [ ] Verify duplicate-submit behavior and add durable idempotency if required by acceptance criteria.
- [ ] Complete admin-authenticated end-to-end tests with a real owner admin account.
- [ ] Confirm no secret key is exposed in frontend build artifacts or public environment variables.
- [ ] Complete the historical migration-source recovery and reconciliation described in `supabase/tests/MIGRATION_HISTORY_RECONCILIATION.md`.

## Security model
- Service-role credentials remain server-side only.
- No public direct database writes from the browser.
- Public catalogue responses use an explicit field allowlist.
- Admin authorization trusts `app_metadata`, never editable `user_metadata`.
- Do not create broad public RLS policies to silence advisor notices; verify the actual service-role-only access model.
- Do not alter shared Known/AgentForge objects without a scoped impact review and owner approval.

## Live database and migration boundary
The December 7 accounting migrations were applied only in isolated PostgreSQL CI. They have not been applied to the live Supabase project. Historical Stage 7/8 source migration gaps and timestamp/name mismatches remain. Do not fake migration history, replay renamed files or run a blind `db push`.

## Completion gate
The database foundation and API integration are implemented and CI-checked. Stage 5 is not operationally signed off until deployed API connectivity, real inquiry persistence, admin session operations and production configuration are verified.
