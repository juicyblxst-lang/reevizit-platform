# Stage 1 — Foundation and Project Setup

## Scope and current status
- [x] Establish a single monorepo for the public web app, API and shared package.
- [x] Set Node.js 22 as the project runtime baseline.
- [x] Add a Next.js App Router application shell and starter page.
- [x] Add a dependency-light Node.js API shell and health endpoint.
- [x] Centralize the Reevizit working identity and replaceable company details.
- [x] Add environment examples without real secrets.
- [x] Add setup and architecture documentation.
- [x] Publish the 22-file foundation to the remote GitHub repository on `main`.
- [x] Run API syntax checks and unit tests (3 passing).
- [x] Start the API and verify its health endpoint responds successfully.
- [ ] *Install frontend dependencies and run the Next.js production build. This verification is deferred because package-registry access repeatedly timed out in this environment; the frontend build is NOT yet verified.*

## Verification completed
- `npm run check:api` — passed.
- `npm run test:api` — passed, 3 tests.
- `GET /api/v1/health` — verified against a running local API process; returned `status: ok`.
- GitHub remote tree — verified all 22 expected files on `main`.

## Verification pending
- `npm install` in a network-enabled environment.
- `npm run dev:web` and `npm run build:web` after dependencies are installed.
- Review the rendered foundation page in a browser after the frontend build succeeds.

## Asterisked carry-forward item
The frontend production build remains an open verification item. It is explicitly carried forward and must be completed in a network-enabled environment; it is not treated as a passing check or a reason to block approved Stage 2 visual work.

## Explicitly deferred
No Supabase project, schema, migrations, payment provider, Vercel project, Render service, production domain or production credentials are created in Stage 1.
