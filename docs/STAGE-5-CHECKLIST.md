# Stage 5 — Database and Backend Foundation

## Purpose
Introduce Reevizit's dedicated durable data layer and connect the public catalogue and inquiry workflow to real persistence. This stage builds on the Stage 4 domain/UI contract; it does not implement the admin dashboard, quoting, invoicing or payments.

## Current infrastructure discovery
- GitHub source of truth: `juicyblxst-lang/reevizit-platform`, default branch `main`.
- Owner explicitly confirmed that the existing `juicyblxst-lang's Project` is the intended Reevizit database and authorized restoring/using it.
- Project ref: `dddrsrplpvkncndpvxsn`; organization: `gvqmapgctpnojtfwsnmv`; region: `eu-west-1` (Ireland); Postgres 17.6.1.155.
- Restore completed; project is now `ACTIVE_HEALTHY`.
- Existing database inspection found unrelated app tables and four existing migrations. Reevizit objects are isolated with the `reevizit_` prefix; no existing objects were renamed or dropped.
- Applied migration `20261205061913_create_reevizit_stage5_foundation`; verified all six Reevizit tables exist and have RLS enabled.
- The separate Known project remains untouched.

## Data model scope
### Stage 5 persistence
- `catalogue_services`: stable UUID, division check (`design` / `technology`), name, unique slug, summary, optional description, deliverables/process JSON, publication status, optional indicative price range, backend publication timestamp and audit timestamps.
- `catalogue_packages`: service foreign key, public content, optional indicative range, display order and independent publication status/timestamp.
- `inquiries`: backend-generated ID/reference, name, normalized email, optional phone, brief, pending-review status, server-controlled source and submitted timestamp.
- `inquiry_services`: selected service references plus name/slug snapshots so later catalogue edits do not rewrite the original request context.
- `inquiry_activity`: append-only inquiry status and operational event history. No client-controlled status updates.
- `audit_log`: append-only record of sensitive administrative mutations once authenticated admin operations are introduced.
- Add the minimum indexes and constraints for unique slugs, foreign keys, status/division validation, date ordering and inquiry lookup.

### Explicitly later
- Admin catalogue authoring and publication controls: Stage 6.
- Quotes, invoices and project financial operations: Stage 7.
- Payment providers, webhooks, exchange rates, reconciliation, refunds and payment ledger: Stage 8.
- Do not seed fabricated service or package content.

## Security model
- Reevizit data must live in a dedicated project, separate from Known.
- Keep operational tables in a non-public schema if the selected access method supports it cleanly; otherwise keep tables in `public` with RLS enabled and explicit least-privilege grants.
- Supabase changed Data API defaults: new public tables are not automatically exposed. Do not rely on implicit grants. Prefer the API server as the only database writer/reader for operational data.
- No anonymous or authenticated browser role may read inquiries, inquiry activity, audit events or internal fields.
- Any Supabase secret/service-role key remains server-only (Render API environment); never use a `NEXT_PUBLIC_` variable for it.
- Authorization roles, when introduced, must come from trusted `app_metadata`, never user-editable `user_metadata`.
- Do not create public `SECURITY DEFINER` functions. Prefer ordinary server-side API operations and append-only activity records.
- Public catalogue responses use the Stage 4 explicit allowlist. Never serialize raw database rows.
- Inquiry endpoint must revalidate service IDs against currently published services inside the server transaction, ignore client-supplied status/source/timestamps, limit body size and rate, and return success only after durable commit.
- Store no raw IP address for rate limiting if a keyed hash is sufficient; do not log full briefs or contact details.

## API contract to implement
- `GET /api/v1/catalogue` → `{ services: [...] }`; only published, currently public services and packages.
- `GET /api/v1/catalogue/:slug` → `{ service: {...} }`; 404 for unknown/unpublished slugs.
- `POST /api/v1/inquiries` → validate with the shared Stage 4 helper, verify selected services, persist inquiry and service snapshots, append initial activity, then return 201 with a public reference.
- 422 for field validation errors; 429 for rate limit; 503/500 for unavailable or failed persistence. Never return a success-shaped response when the database write fails.
- The API remains the only trusted database boundary. No browser-side direct writes.

## Stage checkpoints
- [x] Inspect existing repository and Supabase project inventory.
- [x] Record data model, API, security and migration boundaries.
- [x] Owner confirms the existing Supabase project is Reevizit's and authorizes restore/use.
- [x] Wait for project status `ACTIVE_HEALTHY`, inspect existing schema/migrations and preserve current data.
- [x] Add reviewed migration file to the repository and apply it to the confirmed Reevizit project.
- [x] Verify all six namespaced tables exist and have RLS enabled; verify migration history.
- [ ] Implement server-only database connection/configuration without committing secrets.
- [ ] Implement published catalogue list/detail API and test unpublished-record exclusion.
- [x] Implement database-side inquiry transaction, published-service revalidation, service snapshots and initial activity event.
- [ ] Add API request size limits, rate limiting, safe errors and duplicate-submit behavior.
- [ ] Run API integration tests and verify a real inquiry persisted end-to-end.
- [ ] Connect the Stage 4 public catalogue and inquiry form to the live API.
- [ ] Confirm no secret key is exposed in frontend build output or public environment variables.

## Verification and release gate
- Do not claim Stage 5 complete until a real Reevizit database has been confirmed, migrations applied, schema/security reviewed, API integration tested against that database and a submitted inquiry is verified in storage.
- Keep Stage 4 UI's unavailable state honest until the API/database is configured.
- No deployment or production launch is part of this stage.


## Current handoff
The owner requested moving to Stage 6 before completing the remaining Stage 5 API/runtime integration. The database foundation is applied and verified, but public catalogue reads and inquiry submissions are not yet connected to the running API. Keep the Stage 4 UI unavailable state honest until those tasks are completed.
