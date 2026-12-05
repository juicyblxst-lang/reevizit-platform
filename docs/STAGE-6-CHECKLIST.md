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
- [ ] Implement server-side session verification and protected admin route/API middleware.
- [ ] Implement real inquiry list/detail endpoints with filtering and pagination.
- [ ] Implement inquiry review, approval/decline and internal-note mutations with audit history.
- [ ] Implement catalogue and package administration with publication controls.
- [ ] Connect dashboard UI to real API responses and empty/loading/error states.
- [ ] Verify authorization boundaries, RLS, audit immutability and responsive/accessibility behavior.

## Handoff and completion gate
Stage 5 database foundation is applied and verified, but its public API/runtime integration remains open by owner direction. Stage 6 may proceed with the visual shell and non-sensitive UI groundwork. Do not display private data or enable admin actions until Stage 5 server-side database connection and Stage 6 authentication/authorization are implemented and tested.
