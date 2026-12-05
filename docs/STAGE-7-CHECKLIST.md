# Stage 7 — Quotations, Invoices and Project Operations

## Approved operating rules
- Quotes are created on demand from approved inquiries; no automatic quote creation.
- Sequential quote IDs: `QT-YYYY-####`; immutable numbered versions with scope, assumptions, exclusions, duration, terms, line items and totals.
- Expiry is set per quote; expired records remain in history.
- WhatsApp acceptance/decline is recorded by an administrator, including channel and note.
- Invoices are manually created with sequential `INV-YYYY-####` numbering, line items and due dates.
- Project lifecycle: Awaiting Payment → In Progress → Awaiting Client Review → Final Payment → Deliverables Released → Completed. Cancellation pauses for admin review.
- Optional milestones, recorded revision rounds, explicit client acceptance, support start on acceptance, and external deliverable links.
- No client portal, contractor module, calendar, automatic reminders, or payment processing in Stage 7.

## Implemented in repository / database
- [x] Stage 7 schema for quotes, immutable quote versions/items, projects, milestones, invoices/items, and activity.
- [x] RLS enabled on Stage 7 tables; anonymous/authenticated table grants denied; service-role-only access.
- [x] Atomic sequential document counters for quotes, invoices and projects.
- [x] Database RPCs for quote creation and versioning with full quote snapshot fields.
- [x] Database RPCs for issuing quotes and recording acceptance/decline/expiry.
- [x] Database RPCs for project creation from accepted quote, controlled status transitions, milestones, client acceptance, revisions and deliverable links.
- [x] Database RPCs for manual invoice creation, draft editing and issuing.
- [x] Append-only protection for quote versions and operational activity.
- [x] Authenticated API routes for quote, project and invoice list/detail/create/update actions.
- [x] Admin operations workspace for quote register, quote drafts/revisions/issue/decision, projects/milestones/revisions/acceptance/deliverables, and invoice drafts/edit/issue.
- [x] Admin navigation link to commercial operations.
- [x] Invoice-item service-role delete grant required for transactional draft replacement.
- [x] Quote creation validates that the client identity matches the approved inquiry; invoice creation validates project/accepted quote/currency consistency.
- [x] GitHub CI passed API syntax checks, API tests and Next.js production build after fixing the operations stylesheet import.

## Asterisked — not safely verifiable or not yet implemented
- [x] Dedicated Reevizit Render API service and Vercel project are created and linked to `main`; Vercel has a server-side `REEVIZIT_API_BASE_URL` and Render has the Supabase project URL, anon key and CORS allowlist. [*] Render still needs `SUPABASE_SERVICE_ROLE_KEY`; real admin identity and full production end-to-end workflow remain pending.
- [*] A real administrator account with trusted `app_metadata.role=admin` has not been created/verified, so admin workflows have not been exercised with a real session.
- [x] Admin quote, invoice and receipt PDF endpoints are implemented; [*] PDF rendering and document contents still need visual review against real records.
- [*] Quote issue/acceptance, project lifecycle, and invoice flows have not been end-to-end exercised against a live admin session and populated business records.
- [*] No concurrency/load tests have yet exercised document numbering or simultaneous quote revisions.
- [*] Expiry RPC exists, but no scheduled job is configured to run it; expired quotes are also checked when a decision is recorded.
- [*] The operations UI still needs a full responsive/keyboard/accessibility review and further UX polish.
- [*] The API's audit writes for some commercial actions occur as a second request after the transactional RPC; database document/project activity is written transactionally, but a separate audit-log write can fail after the main action commits. Review/standardize this before production.
- [x] Stage 8 now owns payment settlement, invoice balance reconciliation, receipt generation and payment reconciliation; these are implemented in part and tracked in `docs/STAGE-8-CHECKLIST.md`.

## Stage 8 boundary
Stage 7 does not create payment links, provider transactions, webhook handlers, refunds, FX locks or receipts. Stage 8 owns the payment ledger and financial truth. Invoice `amount_paid` must not be treated as authoritative until Stage 8 reconciliation is implemented.

## Stage 7 status
**Core implementation is present and CI-checked, but Stage 7 is not production-complete.** The asterisked items remain explicit release blockers. Do not remove these markers until their work is actually completed and verified.
