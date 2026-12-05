# Stage 6 — Admin Dashboard

## Purpose
Build the private operational workspace for Reevizit. Stage 6 follows the approved business rules and uses real persisted records only. It does not add quoting, invoicing or payment processing.

## Admin workspace requirements
- Admin landing page opens on Inquiries.
- Inquiry list supports status filters, pagination and a useful detail view.
- Admin can review the original brief, contact information and selected-service snapshots.
- Admin actions are authenticated and authorized server-side; the browser is never the authority.
- Admin may approve or decline inquiries, add internal notes and record status changes; every mutation appends activity and audit records.
- Admin catalogue management covers services and packages, draft/published/archived/disabled states, and indicative price ranges.
- Public catalogue only reflects records intentionally published.
- No contractor module, global search, client portal, calendar or invented data.
- Responsive layout, keyboard navigation, accessible labels and clear empty/error/loading states.

## Security requirements
- No admin data or actions exposed to anonymous visitors.
- Server-side session verification on every admin API operation.
- Role must come from trusted Supabase app_metadata, never user-editable user_metadata.
- Least-privilege access; service-role key stays on the API server only.
- Mutations validate allowed state transitions and write immutable activity/audit records.
- Never expose internal notes, contact details or inquiry data in public catalogue responses.

## Stage checkpoints
- [x] Create Stage 6 scope and security checklist.
- [x] Add an admin workspace visual shell with explicit setup/connection state and no fabricated dashboard metrics.
- [ ] Configure and verify Supabase Auth admin identity and trusted role assignment.
- [x] Implement server-side Supabase Auth password sign-in, user verification, refresh and logout with HttpOnly session cookies.
- [x] Enforce trusted app_metadata admin role; reject user_metadata-only admin claims.
- [x] Implement protected inquiry list/detail endpoints with status filtering and pagination.
- [x] Implement approved inquiry status transitions and internal notes through transactional, audited database functions.
- [x] Implement authenticated catalogue service list/create/status update endpoints and a live admin catalogue page.
- [x] Implement package create and publication/archive endpoints with audit records and connect the package form to real records.
- [x] Implement a protected, paginated audit activity feed and connect the Activity page.
- [x] Connect inquiry inbox and catalogue UI to real API responses with loading, empty and error states.
- [ ] Implement full service editing and package editing (current admin UI supports create and publish/archive).
- [ ] Verify authorization boundaries, RLS, audit immutability and responsive/accessibility behavior against deployed services.
- [x] Confirm CI passed after the package-management changes (API syntax, API tests and web production build).

## Current implementation state
- API authentication, inquiry actions, service catalogue management and package create/publication routes are implemented in the repository, but no dedicated Reevizit Render API service exists yet.
- The first admin account has not been created or assigned the trusted app_metadata role. Follow `docs/ADMIN-ACCESS-SETUP.md` when deployment is ready.
- No secrets have been added to source control or unrelated Render services.
- CI has passed API syntax checks and API tests on the latest verified run; the web production build is still running at the time of this update.
- Supabase advisors report RLS enabled/no policy for the Reevizit tables. This is intentional while service-role-only API access is used; no anon/authenticated grants or policies are present. Other advisor findings belong to pre-existing tables/functions and were not modified.

## Handoff and completion gate
Stage 5 database foundation is applied and verified, but its public catalogue/inquiry API integration remains open. Stage 6 backend and UI groundwork is committed, but the dashboard is not yet operational. Do not claim Stage 6 complete until a dedicated API service is configured, a real admin account is assigned the trusted app_metadata role, secrets are configured server-side, and end-to-end auth/inquiry/catalogue tests pass.
