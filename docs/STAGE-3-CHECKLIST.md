# Stage 3 — Public Website Development

## Purpose
Turn the Stage 2 homepage structure into a coherent, navigable public company website for Reevizit's two approved divisions: Design and Technology.

## Approved public information architecture
- Homepage: company introduction, both divisions, approach, value proposition, featured services when published catalogue data exists, and a final call to action.
- `/design`: Design division overview.
- `/technology`: Technology division overview.
- `/contact`: contact and next-step information.
- `/inquiry`: public inquiry entry point; the actual workflow and form are implemented in the later inquiry-system stage.
- `/services/[slug]`: service detail route, populated only from published catalogue records when the catalogue is available.

## Implementation checkpoints
- [x] Establish this stage's route and content scope without inventing company facts, contact details, service names, packages or prices.
- [x] Build reusable public-site navigation and footer across routes.
- [x] Develop the Design and Technology division pages.
- [x] Develop contact and inquiry entry pages without fake contact data or a nonfunctional form.
- [x] Add service-detail routing that does not expose unpublished or fabricated service records.
- [x] Improve homepage company introduction, value proposition and final call to action.
- [ ] Connect featured services and packages only when the approved published catalogue/API is available.
- [ ] Verify all public routes, responsive states, accessibility and production build.
- [ ] Owner review of the navigable public website.

## Verification notes
- The six public route files and shared navigation/content components are present in the GitHub source.
- CSS brace-balance and source-level route/landmark checks passed. These are static checks, not a substitute for browser rendering.
- `npm run check:api` passed and `npm run test:api` passed (3/3).
- `npm run build:web` is currently blocked because `next` is not installed; the prior dependency installation attempt timed out. Do not mark the frontend build or browser review as passed.

## Data and workflow boundaries
- The catalogue is intended to be admin-managed. Only published divisions, services and packages may appear publicly.
- Do not seed fake services, testimonials, portfolio projects, prices, contact information or package data.
- The inquiry form and submission workflow are deferred to the inquiry-system stage.
- Do not implement database, admin, payments, authentication or production deployment in this stage.

## Completion gate
Stage 3 is complete when the public routes are navigable, content is reviewed, published catalogue integration is correctly bounded, and responsive/browser/build checks have been performed. Unavailable data or environment-dependent checks must remain explicitly open.
