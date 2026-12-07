# Stage 7 — Quotations, Invoices and Project Operations

## Approved operating rules
- Quotes are created on demand from approved inquiries; no automatic quote creation.
- Sequential quote IDs: `QT-YYYY-####`; immutable numbered versions with scope, assumptions, exclusions, duration, terms, line items and totals.
- Expiry is set per quote; expired records remain in history.
- WhatsApp acceptance/decline is recorded by an administrator, including channel and note.
- Invoices are manually created with sequential `INV-YYYY-####` numbering, line items and due dates.
- Project lifecycle is controlled and audited; cancellation pauses for admin review.
- Milestones, recorded revision rounds, explicit client acceptance, support start on acceptance and external deliverable links are supported.
- No client portal, contractor module, calendar or automatic reminders.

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
- [x] Current feature-branch API tests and Next.js production build passed in GitHub Actions run #47819932842.

## Infrastructure verified 7 December 2026
- [x] Dedicated Render production API service exists on `main`.
- [x] Dedicated Render feature API service exists on `feature/branding-catalogue`.
- [ ] First real administrator account and trusted role have not been created/verified.
- [ ] Live authenticated quote/project/invoice workflows have not been end-to-end exercised.
- [ ] PDF output has not been visually reviewed against real business records.
- [ ] Concurrency tests for document numbering and simultaneous quote revisions remain outstanding.
- [ ] Quote expiry scheduling must be verified against the actual deployed schedule/worker.
- [ ] Responsive, keyboard and accessibility review remains.
- [ ] Some commercial audit-log writes may occur separately from the transactional business RPC; inspect and standardize before production if the audit event can fail after the business operation commits.

## Stage 8 boundary
Payment links, provider transactions, webhook handlers, refunds, FX locks, receipts and financial truth belong to Stage 8. Invoice balances must be reconciled against the payment ledger.

## Status
**Core implementation is present and CI-checked; operational acceptance remains open.** Do not mark Stage 7 production-complete until the outstanding live-session, document, concurrency, scheduling and audit guarantees are verified.
