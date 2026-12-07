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
- The owner handles inquiry review and consultation manually; do not introduce automated customer qualification or conversation handling.

## Implemented
- [x] Shared catalogue and inquiry domain contracts.
- [x] Server-side inquiry validation, publication filtering and public-field projection.
- [x] Inquiry form with required/optional fields, multiple service/package selection and loading/error/success states.
- [x] Public catalogue list/detail API backed by published database records.
- [x] Public inquiry submission API backed by the database RPC; returns success only after persistence succeeds.
- [x] Server-side request body size limit.
- [x] PostgreSQL-backed atomic sliding-window inquiry rate limiting: five accepted attempts per keyed email digest per rolling 15-minute window; raw email is not stored in the limiter table.
- [x] Rate-limit table access is restricted, attempts are bounded, stale digests are cleaned up on a schedule, and the API fails closed if the RPC is unavailable.
- [x] SQL integration tests cover threshold, rolling-window expiry, storage cap, malformed digest and permissions.
- [x] Feature-branch CI includes the inquiry rate-limit SQL integration test.
- [x] Public catalogue and inquiry UI call same-origin `/api/v1/*` routes.
- [x] Admin catalogue create/update API routes now use transaction-wrapped database RPCs that persist catalogue changes and general audit events atomically.

## Remaining
- [ ] Apply the rate-limit migration only after the shared Supabase migration-history issue is resolved and the owner authorizes the live database change.
- [ ] Verify public catalogue and inquiry submission against the intended deployed API/database after the migration is safely applied.
- [ ] Browser-test accessibility, responsive behavior and the full customer journey.
- [ ] Owner review of catalogue content and inquiry experience.
- [ ] Supply/approve real service and package records; none should be fabricated.

## Completion gate
The source-level catalogue/inquiry workflow and distributed rate-limit implementation are present and CI-checked. Live database migration, deployed runtime and owner acceptance remain open.


## Owner review — 7 December 2026
- [x] Owner approved the current catalogue as a provisional working baseline.
- [x] Catalogue remains open for future owner edits; approval does not lock service/package records or freeze descriptions and pricing.
- [ ] Owner's later catalogue revisions remain possible and should be made through the existing admin editing workflow.
