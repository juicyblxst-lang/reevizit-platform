# Stage 4 — Service Catalogue and Inquiry System

## Purpose
Define and implement the public service catalogue and the customer inquiry experience. The catalogue is admin-managed; the public site must display only records explicitly published for public viewing.

## Approved business rules
### Catalogue
- The business has two distinct divisions: Design and Technology.
- Services and packages are managed by an administrator, not hard-coded into public pages.
- Only published/active catalogue records may appear on public pages.
- Draft, archived, disabled and otherwise unpublished records must not leak through list, detail, search, metadata or API responses.
- Public service pages must resolve by stable slug and return not-found for unknown or unpublished slugs.
- Price ranges, where configured, are indicative only. They are not a binding quote; the final price requires admin review/approval.
- Do not invent actual service names, deliverables, package names, prices or case studies. Seed data only after the owner supplies or confirms it.

### Inquiry
- Required fields: name, email and project brief.
- Phone number is optional.
- A customer may select multiple services.
- No file attachments.
- Validate and normalize input on the server; client-side validation is supplementary only.
- Submission creates a pending inquiry for admin review; it does not create a project, quote, invoice or payment obligation.
- Do not auto-approve, auto-quote, auto-invoice or auto-schedule a consultation.
- Consultation coordination is WhatsApp-only after review; no calendar booking flow.
- Commitment-fee instructions are sent only after approval, in the later approved operational/payment stages.
- Preserve an auditable submission timestamp and source/status history when persistence is introduced.

## Stage checkpoints
- [x] Record approved catalogue and inquiry rules.
- [x] Define shared catalogue and inquiry domain contracts (documentation and TypeScript declarations).
- [x] Implement reusable server-side-ready inquiry validation, publication filtering and public-field projection helpers in the shared domain package.
- [ ] Build catalogue list and division filtering using published records only.
- [ ] Connect service detail pages to published catalogue records; unknown/unpublished slugs return not-found.
- [ ] Build the inquiry form with required name/email/brief, optional phone, multi-service selection and no attachment control.
- [ ] Define clear success, validation-error and service-unavailable states.
- [ ] Protect the submission path against spam and abusive request volume.
- [x] Add automated tests for validation, publication filtering, slug resolution, private-field exclusion and inquiry input rules.
- [ ] Verify accessibility, responsive behavior and successful production build.
- [ ] Owner review of catalogue content and the end-to-end inquiry experience.

## Progress and verification
- The shared domain package now defines the two approved divisions, catalogue status values, the initial pending-review inquiry state, inquiry input validation and publication-gated public catalogue projection.
- Public service projection uses an explicit field allowlist; internal notes/cost fields are excluded, and package records are included only when published.
- Inquiry validation normalizes name/email/phone/brief and service IDs; name, email and brief are required, phone is optional, and duplicate/invalid service IDs are rejected. This helper is not yet wired to an HTTP endpoint.
- `npm run test:api` passed: 11 tests. `npm run check:api` passed. These checks were run in the local working copy after mirroring the current shared module and equivalent Stage 4 test cases from the repository; the GitHub-hosted files are present, but a remote CI run has not been observed.
- The frontend build/browser checks remain open from Stage 3. No database persistence or live inquiry submission is claimed.

## Dependency boundaries
- Stage 5 introduces the database and backend persistence. Do not pretend an inquiry is stored until a real persistence path exists.
- Until Stage 5 is connected, use a clearly identified local/demo-only state for interface work, or defer submission activation; never show a false “successfully submitted” result.
- Admin catalogue management is implemented in the admin stage. Until then, do not create an unapproved hard-coded catalogue as if it were authoritative.
- Quotes, invoices, commitment fees and payment processing belong to later operational and payment stages.
- No deployment or production service provisioning in this stage.

## Completion gate
Stage 4 is complete when the catalogue contract and inquiry form are implemented, server-side validation and publication filtering are tested, submissions have a real approved persistence path, and the full public journey passes browser/accessibility/build checks. Any unavailable backend dependency must remain explicitly open.
