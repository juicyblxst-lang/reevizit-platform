# Reevizit Platform

A progressive-build monorepo for Reevizit's public website and internal business platform.

## Architecture

- `apps/web` — Next.js App Router application for the public website and, in a later stage, the admin interface.
- `apps/api` — Node.js HTTP API, intended for deployment to Render.
- `packages/shared` — shared application identity, types and non-secret constants.
- `docs` — implementation checkpoints and project decisions.

The intended hosting split is Vercel for `apps/web` and Render for `apps/api`. Supabase will be introduced in a later approved stage. No hosting or database resources are provisioned by this starter.

## Requirements

- Node.js 22 or newer
- npm 10 or newer

## Setup

```bash
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Start the API and web app in separate terminals:

```bash
npm run dev:api
npm run dev:web
```

The API health endpoint is `http://localhost:4000/api/v1/health`.

## Checks

```bash
npm run check:api
npm run test:api
npm run build:web
```

## Configuration placeholders

The Reevizit working identity is centralized in `packages/shared/src/index.js`. Values in square brackets are deliberate replacement markers for information that must come from the company owner. Never put secrets in shared packages or `NEXT_PUBLIC_` variables. Provider credentials will be added to server-only environment configuration when those integrations are built.

## Build discipline

Work proceeds through the ten approved stages. Do not implement later-stage business workflows during the foundation stage. Update `docs/STAGE-1-CHECKLIST.md` as each checkpoint is verified.
