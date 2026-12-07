# Stage 6 — Admin Dashboard

## Status
**Admin implementation is present and CI-validated. Operational sign-off remains blocked on owner account creation and live end-to-end verification.**

## Implemented
- [x] Admin workspace and navigation.
- [x] Server-side Supabase Auth password sign-in, user verification, refresh and logout with HttpOnly session cookies.
- [x] Trusted `app_metadata` admin-role enforcement; editable user metadata is not trusted.
- [x] Protected inquiry list/detail, status filtering, pagination, approval/decline and internal notes.
- [x] Catalogue service creation and publication/status controls.
- [x] Package creation and publication/archive controls.
- [x] Protected activity feed.
- [x] Loading, empty and error states.
- [x] Current feature-branch API tests and Next.js production build passed in GitHub Actions run #47819932842.

## Infrastructure verified 7 December 2026
- [x] Dedicated Render production API service exists: `reevizit-api`, branch `main`.
- [x] Dedicated Render feature API service exists: `reevizit-api-catalogue-preview`, branch `feature/branding-catalogue`.
- [x] Production Render environment lists `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CORS_ALLOWED_ORIGINS` and `NODE_ENV`.
- [x] Preview Render environment lists the same Supabase/auth keys and also Paystack variable names.
- [ ] Secret values and exact origins have not been inspected or verified; only environment variable names were read.
- [ ] Vercel web-to-API configuration has not been verified during the current Vercel rate limit.

## Still outstanding
- [ ] Owner creates the first real administrator account and assigns trusted `app_metadata.role=admin`.
- [ ] Verify login, refresh, logout, unauthorized-user rejection and protected API operations against deployed services.
- [ ] Verify public inquiry submission and catalogue reads persist/resolve against the intended live database.
- [ ] Complete service editing and package editing if required by the approved admin scope; current UI covers creation and publication/archive controls.
- [ ] Full responsive, keyboard and accessibility review.
- [ ] Verify rate limiting and session security in the deployed environment.

## Security model
Reevizit operational tables use RLS and a service-role-only API access model. Do not add broad public policies merely to silence RLS advisor notices. Shared Supabase advisor findings must be assessed by ownership and impact before changes.

## Completion gate
The admin workspace is implemented, but Stage 6 is not operationally signed off until a real owner admin account, deployed auth/API tests and the customer inquiry/catalogue persistence flow are verified.
