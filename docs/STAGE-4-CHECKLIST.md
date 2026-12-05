# Stage 4 — Service Catalogue and Inquiry System

## Purpose
Deliver the public catalogue experience and inquiry interface on top of the approved shared domain contract. Stage 5 supplies durable database persistence and the production-backed API.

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
- [x] Implement reusable inquiry validation, publication filtering and public-field projection helpers.
- [x] Build the inquiry form UI with required name/email/brief, optional phone, multi-service selection and no attachment control.
- [x] Build clear loading, unavailable, validation-error and success UI states; success is shown only after a successful API response.
- [x] Keep the public catalogue interface data-driven and prohibit invented service records.
- [x] Add automated tests for validation, publication filtering, slug resolution, private-field exclusion and inquiry input rules.
- [ ] Connect the public catalogue and inquiry form to the durable API/database (Stage 5 dependency).
- [ ] Verify accessibility, responsive behavior and successful production build.
- [ ] Owner review of catalogue content and the end-to-end inquiry experience.

## Progress and verification
- Shared domain helpers define the two approved divisions, catalogue status values, initial pending-review state, inquiry normalization/validation and publication-gated public projection.
- Public service projection uses an explicit field allowlist; internal notes/cost fields are excluded, and packages are included only when published.
- The inquiry form now contains name, email, optional phone, brief and multiple published-service selections. It has loading/unavailable/error states, does not offer attachments, and does not claim submission succeeded unless the API returns success.
- The frontend expects `GET /api/v1/catalogue` to return `{ services: [...] }` and `POST /api/v1/inquiries` to return a persisted inquiry reference. The durable implementation is Stage 5; until configured, the UI reports that submission is unavailable and does not claim success.
- No service records have been invented or seeded. Catalogue UI must show only records supplied by the published API.
- Prior API tests (11) and `npm run check:api` passed in a local working copy after mirroring current shared files; remote CI and frontend production build have not been observed.
- Stage 3 browser review and production build remain carry-forward items. No deployment is claimed.

## Dependency boundaries
- Stage 5 introduces the database, durable API persistence, request abuse controls and database-backed public catalogue reads. Stage 4's form interface is ready for that integration but is not live until Stage 5 is complete.
- Do not claim an inquiry is received or stored before the database confirms persistence.
- Admin catalogue authoring/publication controls are implemented in Stage 6.
- Quotes, invoices, commitment fees and payment processing belong to later operational and payment stages.
- No deployment or production service provisioning in this stage.

## Completion gate
The Stage 4 interface and domain contract are implemented. The end-to-end workflow is not production-functional until Stage 5 supplies durable persistence and connects the API. Owner review and frontend build/browser verification remain open.
