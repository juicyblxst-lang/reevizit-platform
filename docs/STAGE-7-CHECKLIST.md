# Stage 7 — Quotations, Invoices and Project Operations

## Purpose
Turn approved inquiries into controlled project work and commercial documents. Stage 7 does not process payments, reconcile providers, or generate payment receipts; those belong to Stage 8.

## Approved operating rules
- Quotes are created on demand by an administrator, not automatically when an inquiry is approved.
- Quote numbering is sequential: `QT-YYYY-####`; revisions are immutable versions attached to the same quote, with a visible version number.
- Every quote version snapshots its line items, scope, assumptions, exclusions, currency, total, duration and terms.
- Quote expiry is configurable per quote. Expired quotes remain in history.
- Client acceptance communicated through WhatsApp is recorded by an administrator, including the channel and note; there is no client portal acceptance flow.
- An invoice is created manually by an administrator. It has sequential `INV-YYYY-####` numbering, line items, currency and a configurable due date.
- Project records are operational records, not a client-facing tracking portal.
- Core project stages: Awaiting Payment → In Progress → Awaiting Client Review → Final Payment → Deliverables Released → Completed. Cancellation pauses work in a review-pending state.
- Milestones are optional. Administrators set deadlines and record revision rounds/activity.
- Deliverable locations are external links recorded by an administrator; the app does not host client deliverables in this stage.
- Client acceptance is explicitly recorded. Support-period start is tied to acceptance.
- Cancellation is paused pending administrator review; no automatic cancellation, refund or financial decision is inferred.
- No contractor module, calendar, client portal, auto reminders or automatic invoice generation.

## Data model added
- `reevizit_document_counters`: atomic year/document counters.
- `reevizit_quotes` and `reevizit_quote_versions`: quote identity and immutable versions.
- `reevizit_quote_version_items`: version-specific priced lines.
- `reevizit_projects`: project lifecycle and client snapshots.
- `reevizit_project_milestones`: optional project milestones.
- `reevizit_invoices` and `reevizit_invoice_items`: manually issued invoice records and lines.
- `reevizit_project_activity` and `reevizit_document_activity`: append-only operational history.

## Checkpoints
- [x] Add additive Stage 7 schema to the confirmed Reevizit Supabase project.
- [x] Enable RLS on all new Stage 7 tables and deny anon/authenticated table access.
- [x] Add atomic sequential quote and invoice number allocator.
- [x] Protect quote versions and project/document activity from update/delete.
- [ ] Implement authenticated quote create, version, issue, accept/decline and expiry endpoints.
- [ ] Implement quote and version admin UI with immutable revision history.
- [ ] Implement project creation from approved quote/inquiry and controlled project-stage transitions.
- [ ] Implement optional milestone management, revision/activity notes, client acceptance and deliverable-link recording.
- [ ] Implement manual invoice create/edit-draft/issue and invoice line management.
- [ ] Add server-side validation, audit events, pagination and state-transition tests.
- [ ] Connect operational UI to live API and verify persistence.
- [ ] Verify document numbering concurrency and financial calculations with tests.
- [ ] Confirm CI passes and review all new authorization paths.

## Explicit boundary with Stage 8
- No payment provider integration, payment links, payment webhooks, reconciliation, payment records, refunds, receipts, FX-rate locking or revenue dashboard in Stage 7.
- Invoice balances may be stored for future payment integration, but payment confirmation must not be inferred or fabricated. The Stage 8 payment ledger will become the source of truth for amount paid and settlement state.

## Completion gate
Stage 7 is not complete until the quote/project/invoice workflows are implemented, authorized, tested against the real Reevizit database, and verified end-to-end. Schema creation alone is groundwork, not completion.
