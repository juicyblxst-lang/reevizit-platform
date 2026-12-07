# Stage 7 — Quotations, Invoices and Project Operations

## Owner-approved operating model
- Quotes are manually created and approved by the owner after WhatsApp consultation.
- Quote validity is selected individually for each quote.
- Client acceptance/decline is confirmed on WhatsApp; the owner manually records the outcome in Reevizit.
- Projects are manually created by the owner after quote acceptance.
- Project start payment/deposit requirement is configurable per project.
- Deadlines, milestones and deliverables are set manually by the owner per project.
- Revision allowance is set manually per project. Additional revisions carry an extra fee determined manually.
- Cancellation terms and any amount owed are decided case by case by the owner.
- Project completion is manually marked by the owner; formal client delivery confirmation is not mandatory.
- Project files are managed externally. Reevizit stores project information/status and owner-only private notes.
- Project activity is retained as a chronological history.
- Do not introduce a client portal, automated customer notifications, website revision workflow, automated reminders or contractor accounts.

## Implemented in repository / database
- [x] Quotes, immutable quote versions/items, projects, milestones, invoices/items and activity schema.
- [x] RLS and service-role-only access model for operational tables.
- [x] Atomic sequential document counters.
- [x] Quote creation, versioning, issuance, acceptance, decline and expiry operations.
- [x] Project creation from accepted quotes, controlled lifecycle transitions, milestones, revisions, client acceptance and deliverable links.
- [x] Manual invoice creation, draft editing and issuing.
- [x] Authenticated API routes and admin operations workspace.
- [x] Quote/client identity and invoice/project/currency consistency validation.
- [x] Quote, invoice and receipt PDF endpoints.

**Important distinction:** Some capabilities exist in the schema/API beyond the owner's current operating model. They must remain owner-operated/manual; their presence is not permission to automate client workflows or expose a customer portal.

## Outstanding verification and alignment
- [ ] Verify live authenticated quote/project/invoice workflows after owner admin access is verified.
- [x] Source review confirms quote decisions, project creation/status, milestones, deliverables and revisions are explicit authenticated admin API actions; no customer portal or automatic customer workflow was added. Live authenticated workflow acceptance remains owner-dependent.
- [x] Source-level check: project list/detail (including admin_notes) is served only after the shared requireAdmin guard; public inquiry/checkout handlers do not return project records.
- [x] Isolated SQL test confirms RLS is enabled on projects/activity, `admin_notes` exists, and anon/authenticated roles have no direct SELECT privilege (CI run #612). [ ] Live owner-session verification remains open.
- [x] Immutable project-activity trigger is asserted in the isolated SQL access test; passed CI run #618.
- [x] Project activity is returned ordered by created_at descending; schema fixture has a before-update/delete immutable trigger. Live DB schema equivalence remains part of migration-history recovery.
- [ ] PDF output has not been visually reviewed against real business records.
- [x] Concurrent document-number allocation regression test: 32 parallel PostgreSQL sessions assert unique, correctly formatted quote numbers (CI-backed).
- [x] Simultaneous quote-revision concurrency test: two concurrent sessions produce distinct versions 2 and 3, with the final quote version and version-row count verified (isolated PostgreSQL CI run #527).
- [x] Added a forward-only migration to schedule issued-quote expiry daily at 02:10 Africa/Lagos, plus an isolated SQL test for the cron job and expiry transition. Live schedule remains unverified until an approved migration is applied.
- [ ] Responsive, keyboard and accessibility review remains.
- [x] Transaction-wrapped audit RPCs added for quote create/version/issue/decision, project create, milestone create/update and invoice create/issue; API routes now use them. Existing project status audit remains in its original transaction and its duplicate API write was removed.
- [x] Audit rollback regression: forcing the general audit insert to fail rolls back the quote revision and document activity (isolated PostgreSQL CI run #527).
- [x] Transactional audit wrappers passed isolated PostgreSQL CI for quote, project, milestone and invoice mutations. Client-acceptance relies on its existing transactional `project.client_acceptance_recorded` audit event; the duplicate API-level event was removed.
- [ ] Live private-note role verification and remaining operational acceptance are still open.

## Stage 8 boundary
Payment links, provider transactions, webhook handlers, refunds, FX locks, receipts and financial truth belong to Stage 8. Invoice balances must follow the owner's manual payment-confirmation rule.

## Status
**Core implementation is present and CI-checked; operational acceptance and owner-model alignment remain open.**
