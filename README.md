# Reevizit Platform

Reevizit is a monorepo for the public customer website and the internal business operating platform.

## Source of truth

- `main` is the sole permanent source-of-truth branch and production code line.
- Production consists of one public web application and one Reevizit API service.
- Short-lived branches may be used for isolated work, but approved work is integrated into `main`; they are not parallel permanent development lines.
- The technology starting-prices work is intentionally left unchanged until it is explicitly resumed.

## Current system architecture

- `apps/web` — Next.js App Router public website, service catalogue, consultation checkout and internal admin workspace.
- `apps/api` — one Node.js HTTP API for catalogue, inquiries, admin operations, payments, finance, project finance, professional management and exports.
- `packages/shared` — shared contracts, catalogue validation and non-secret application constants.
- `supabase/migrations` — Reevizit database schema, constraints and business procedures. The connected Supabase project is shared with other applications; all database work must remain Reevizit-scoped.
- `supabase/tests` — isolated PostgreSQL migration, accounting-invariant, financial-lifecycle and business-process tests.
- `docs` — architecture, owner decisions, operational records, migration reconciliation and execution handoffs.

### Target API domain boundaries

The API remains one deployable service. Its business logic is organised into four domains:

1. **Catalogue** — services, packages, pricing, inquiries and client acquisition.
2. **Financial Operations** — payments, Paystack, receipts, accounting ledger, expenses, bills, settlements and reconciliation.
3. **Project Finance** — project budgets, invoices, client instalments, payment schedules and balances.
4. **Professional Management** — professional records, engagement, project assignments, compensation, payables and payouts.

Shared infrastructure supports all four domains: authentication and authorization, Supabase access, payment-provider integration, audit history, idempotency and transaction controls, background jobs, exports, configuration and observability.

These are logical modules inside one API, not separate backend services. The current implementation is being modularised incrementally; do not describe the target boundaries as fully completed until route ownership, service ownership and tests confirm the separation.

## Hosting and environments

- Vercel hosts the web application.
- Render hosts the single production API service.
- Supabase provides PostgreSQL, Auth and private Storage.
- Production web: https://reevizit.vercel.app
- Production API: https://reevizit-api.onrender.com

Do not route production traffic to suspended preview APIs.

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

GitHub Actions validates API syntax and tests, builds the web application, scans public build assets for server credentials, and runs the database suite against an isolated PostgreSQL instance with a schema-only Reevizit baseline. This is isolated validation, not proof that historical migration provenance has been fully reconciled or that migrations have been applied to the live Supabase project.

## Financial and payment rules

- Version One catalogue prices, checkout, payment requests and financial records are NGN-authoritative. USD is display-only marketing currency; it is never payable.
- USD display conversion uses the current public FX reference and rounds upward to the next $50. FX unavailability must not block NGN checkout. USD display values must never mutate NGN prices, invoices or ledger entries.
- NGN, USD and USDT remain distinct accounting currencies where legacy or separately authorized records require them; never silently convert or combine them.
- Consultation commitment is 10% and is credited to the project if the client proceeds. The approved commitment is non-refundable.
- Client project instalment and professional compensation rules are enforced by the relevant finance policy and database controls; do not duplicate or override them in the frontend.
- Posted accounting entries are immutable; corrections use traceable reversals or adjustments.

## Critical safety boundaries

- Do not apply migrations to the shared live Supabase project without a reviewed, non-destructive migration-history resolution and explicit owner approval.
- Do not fake migration-history entries, replay renamed historical migrations, reset the database or run a blind `supabase db push`.
- Never expose Supabase service-role or Paystack secrets in browser code, source files, commits, logs or chat.
- Do not change shared Known/AgentForge objects or policies without a scoped impact review and explicit authorization.
- Do not introduce paid infrastructure or billing changes without approval.
- Do not create additional permanent Reevizit backend services; the target is one API deployment.

## Source-of-truth project documents

- `docs/ARCHITECTURE.md` — current architecture, target module boundaries and implementation status.
- `docs/OWNER-DECISION-REGISTER.md` — settled owner decisions and genuine approval gates.
- `docs/PRODUCTION-IMPLEMENTATION-STATUS.md` — mainline implementation policy and separate production deployment/migration verification status.
- `docs/FINANCIAL-AND-IDENTITY-CONTROLS.md` — A04, A09 and A12 operating constraints.
- `docs/DISASTER-RECOVERY-RUNBOOK.md` — A13 backup and recovery procedure; targets remain provisional pending approval and provider verification.
- `docs/SECURITY-LEAKED-PASSWORD-PROTECTION.md` — A11 Supabase Auth configuration procedure.
- `supabase/tests/MIGRATION_HISTORY_RECONCILIATION.md` — migration-history mismatch and safe handling rules.

A passing build, green CI run or live API service is not by itself production acceptance.
