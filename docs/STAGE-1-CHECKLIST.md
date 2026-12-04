# Stage 1 — Foundation and Project Setup

## Scope and current status
- [x] Establish a single monorepo for the public web app, API and shared package.
- [x] Set Node.js 22 as the project runtime baseline.
- [x] Add a Next.js App Router application shell and starter page.
- [x] Add a dependency-light Node.js API shell and health endpoint.
- [x] Centralize the Reevizit working identity and replaceable company details.
- [x] Add environment examples without real secrets.
- [x] Add setup and architecture documentation.
- [x] Run API syntax checks and unit tests (3 passing) in the initial local workspace.
- [x] Start the API and verify its health endpoint in the initial local workspace.
- [x] Create the GitHub repository and publish the initial project files.
- [ ] Install frontend dependencies and run the Next.js production build. Package registry access timed out in the initial environment; rerun in a network-enabled environment.
- [ ] Verify the cloned repository with a clean install and repeat all checks from the remote source.

## Verification completed in the initial workspace
- `npm run check:api` — passed.
- `npm run test:api` — passed, 3 tests.
- `GET http://localhost:4000/api/v1/health` — verified with a temporary test port and returned `status: ok`.

## Verification pending
- `npm install` in a network-enabled environment.
- `npm run dev:web` and `npm run build:web` after dependencies are installed.
- Clean clone and full Stage 1 verification against the GitHub repository.

## Explicitly deferred
No Supabase project, schema, migrations, payment provider, Vercel project, Render service, production domain or credentials are created in Stage 1.
