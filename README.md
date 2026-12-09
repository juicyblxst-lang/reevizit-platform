# Reevizit Platform

Reevizit is a progressive-build monorepo for the public services website and the owner's internal business platform.

## Current architecture

- `apps/web` — Next.js App Router public website, service catalogue, consultation checkout and owner admin workspace.
- `apps/api` — Node.js HTTP API for catalogue, inquiries, admin operations, payment processing, finance and exports.
- `packages/shared` — shared contracts, catalogue rules and non-secret application constants.
- `supabase/migrations` — Reevizit database migrations. The connected Supabase project is shared with other applications; all database work must remain Reevizit-scoped.
- `supabase/tests` — isolated PostgreSQL migration, accounting-invariant, financial-lifecycle and inquiry-rate-limit tests.
- `docs` — stage checklists, owner decisions, migration reconciliation and execution handoff.

## Hosting and environments

- Vercel hosts the web application.
- Render hosts the API.
- Supabase provides Auth, PostgreSQL and private Storage.
- `main` is the production branch.
- `feature/branding-catalogue` is the working feature branch and must not be confused with production.
- Pull request #1 is the integration/review path. It remains Draft until explicitly approved.

Known service URLs:
- Production web: https://reevizit.vercel.app
- Production API: https://reevizit-api.onrender.com
- Feature API: https://reevizit-api-catalogue-preview.onrender.com

The current feature web preview may lag the feature branch when Vercel's deployment quota blocks a new deployment. Always verify the deployed commit before treating a preview as current.

## Requirements

- Node.js 22 or newer
- npm 10 or newer

## Local setup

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

The feature-branch GitHub Actions workflow also starts an isolated PostgreSQL 17 instance with pg_cron, restores the schema-only Reevizit baseline fixture, applies the December 7 migrations, and runs accounting, financial-lifecycle and inquiry-rate-limit SQL tests. This is incremental isolated validation, not a clean replay of the missing historical Stage 7/8 migration sources and not a managed Supabase production integration test.

## Financial and payment rules

- NGN, USD and USDT are separate accounting currencies. Never silently convert or combine them.
- USD is the commercial base currency.
- Consultation commitment is 10% and credited to the project if the client proceeds. Reevizit has no refund workflow; any exceptional refund is handled manually outside the website and is not recorded in Reevizit.
- Paystack is sandbox-first. Production payment activation is not authorized.
- USDT customer payment support remains in scope but is not activated until token precision, network, provider, custody/settlement and confirmation policy are resolved.
- Posted accounting entries are immutable; corrections use traceable reversals or adjustments.

## Critical safety boundaries

- Do not merge or deploy to production without explicit owner approval.
- Do not apply the December 7 feature migrations to the shared live Supabase project until the migration-history mismatch has a reviewed, non-destructive resolution.
- Do not fake migration-history entries, replay renamed historical migrations, reset the database or run a blind `supabase db push`.
- Never expose Supabase service-role or Paystack secrets in browser code, source files, commits, logs or chat.
- Do not change shared Known/AgentForge objects or policies without a scoped impact review and explicit authorization.
- Do not introduce paid infrastructure or billing changes without approval.

## Source-of-truth project documents

- `docs/ACCEPTED-BASELINE-V2.md` — owner-accepted V2 design and customer-journey baseline; preserve it when building forward.
- `docs/REPOSITORY-AUDIT-2026-12-08.md` — current repository audit, evidence boundaries, blockers and next execution order.
- `docs/INFRASTRUCTURE-PLAN-AND-AUDIT-2026-12-08.md` — owner-supplied infrastructure plan mapped to source evidence, existing decisions, gaps and safe next steps.
- `docs/COMPLETE-PROJECT-AUDIT-AND-HANDOFF-2026-12-08.md` — complete stage-by-stage project audit, settled decisions, evidence boundaries and new-chat continuation instructions.
- `docs/OWNER-DECISION-REGISTER.md` — settled owner decisions and genuine approval gates.
- `docs/EXECUTION-REGISTER-2026-12-07.md` — work performed and evidence observed.
- `docs/STAGE-1-CHECKLIST.md` through `docs/STAGE-10-CHECKLIST.md` — stage status and acceptance gates.
- `supabase/tests/MIGRATION_HISTORY_RECONCILIATION.md` — live migration-history mismatch and safe handling rules.

A passing build, green CI run, live API service or preview URL is not by itself production acceptance.
