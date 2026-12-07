# Stage 4 — Service Catalogue and Inquiry System

## Approved business rules

### Catalogue
- Design and Technology are separate divisions.
- Services/packages are admin-managed; no invented service data.
- Only published records may appear publicly.
- Draft, archived, disabled and unpublished records must not leak through public routes or API responses.
- Public service pages resolve by stable slug and return not-found for unknown/unpublished slugs.
- Indicative prices are not binding quotes; final price requires admin review.

### Inquiry
- Required: name, email and project brief. Phone optional.
- Multiple services/packages may be selected; no file attachments.
- Server validates and normalizes input; client validation is supplementary.
- Submission creates a pending inquiry; it does not create a quote, project, invoice or payment obligation.
- No automatic approval, quote, invoice or calendar booking.
- Consultation coordination remains WhatsApp-only after review.

## Implemented
- [x] Shared catalogue and inquiry domain contracts.
- [x] Server-side inquiry validation, publication filtering and public-field projection.
- [x] Inquiry form with required/optional fields, multiple service/package selection and loading/error/success states.
- [x] Public catalogue list/detail API backed by published database records.
- [x] Public inquiry submission API backed by the database RPC; returns success only after persistence succeeds.
- [x] Server-side request body size limit and basic per-email rate limiting.
- [x] Public catalogue and inquiry UI call same-origin `/api/v1/*` routes.
- [x] API tests and Next.js production build passed in GitHub Actions run #47828713841.

## Remaining
- [ ] Verify public catalogue and inquiry submission against the deployed API and intended live database.
- [ ] Test duplicate submissions and abuse/rate-limit behavior under concurrent requests and multiple API instances.
- [ ] Browser-test accessibility, responsive behavior and full customer journey.
- [ ] Owner review of catalogue content and inquiry experience.
- [ ] Supply/approve real service and package records; none should be fabricated.

## Completion gate
The source-level catalogue/inquiry workflow is implemented and CI-checked. Live runtime, concurrency/abuse behavior and owner acceptance remain open.
