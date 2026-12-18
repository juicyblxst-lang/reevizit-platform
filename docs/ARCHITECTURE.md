# Reevizit System Architecture

**Status:** Approved architecture; domain route extraction is implemented on `main`, with inquiry and webhook route extraction implemented; full validation and final bootstrap reduction remain in progress.
**Source of truth:** `main`
**Deployment rule:** One Reevizit API application and one production API deployment.

## 1. Architectural decision

Reevizit is one business platform implemented as a monorepo. The public website and internal admin workspace are separate user experiences in one web application. Both communicate with one API. The API owns business orchestration and server-side integration with Supabase and Paystack.

The four business domains are logical modules within that single API. They are not four microservices, four Render services or four independently deployed backends.

## 2. System context

```text
Customers / Reevizit staff
          |
          v
Next.js web application (Vercel)
  |-- Public website and catalogue
  |-- Consultation checkout and confirmation
  |-- Internal admin workspace
          |
          | /api/v1/*
          v
One Reevizit API (Render)
  |-- Catalogue
  |-- Financial Operations
  |-- Project Finance
  |-- Professional Management
  |-- Shared infrastructure
          |
          +------ Supabase PostgreSQL / Auth / Storage
          |
          +------ Paystack APIs and signed webhooks
```

## 3. Four business domains

### 3.1 Catalogue

Owns the customer acquisition and service-definition domain:
- Service catalogue and divisions.
- Packages and package components.
- Pricing data and publication rules.
- Public catalogue projection.
- Prospect inquiries and intake validation.
- Selection passed into consultation checkout.

### 3.2 Financial Operations

Owns company-level money movement and accounting:
- Payment provider integration and payment event verification.
- Payment attempts and confirmed receipts.
- Double-entry accounting and immutable journal history.
- Expenses, bills and payment records.
- Paystack settlement ingestion.
- Bank statement matching and reconciliation.
- Financial reporting and exports.

Project-specific client billing and professional compensation remain in their respective domains; Financial Operations supplies shared payment, ledger, settlement and reconciliation capabilities.

### 3.3 Project Finance

Owns the financial position of each client project:
- Project budgets and approved commercial totals.
- Quotes-to-project financial handoff.
- Invoices and invoice balances.
- Client commitment credit and instalment schedules.
- Payment allocation to project obligations.
- Project-level financial status and outstanding balances.

### 3.4 Professional Management

Owns the professional network and its engagement lifecycle:
- Professional records and service categories.
- Availability and engagement.
- Project assignments and accepted scope snapshots.
- Agreed compensation.
- Professional payable milestones.
- Completion evidence and payout requests.
- Professional payment status and history.

## 4. Shared backend infrastructure

Shared capabilities are implemented once and consumed by the four domains:
- Authentication, session management and authorization.
- Supabase client/access layer and environment scoping.
- Paystack transport, signature verification and provider references.
- Idempotency and duplicate-event protection.
- Database transaction and RPC boundary.
- Audit history and actor attribution.
- Background jobs, scheduled work and exports.
- Configuration, request validation, error mapping and logging.

A domain must not create its own competing authentication, payment-provider, audit or idempotency implementation.

## 5. Target source layout

The following is the target organisation. It must be introduced incrementally while preserving public API contracts and business behaviour.

```text
apps/api/src/
  server.js
  routes/
    public.js
    admin.js
  modules/
    catalogue/
      routes.js
      service.js
      repository.js
      validation.js
    financial-operations/
      routes.js
      service.js
      repository.js
      accounting.js
      settlements.js
    project-finance/
      routes.js
      service.js
      repository.js
      policy.js
    professional-management/
      routes.js
      service.js
      repository.js
      policy.js
  infrastructure/
    auth/
    database/
    payments/
    audit/
    idempotency/
    jobs/
    config/
    http/
```

The exact file split may evolve after dependency inspection. Domain modules own business decisions; infrastructure owns technical mechanisms. Database migrations remain under `supabase/migrations`, and SQL integration tests remain under `supabase/tests`.

## 6. Current implementation versus target

The current main branch already contains the four domains' substantial business functionality, but not all four clean code boundaries.

- Catalogue public/admin catalogue handlers and inquiry intake/admin inquiry/activity handlers are in Catalogue modules; the server retains shared request/authentication orchestration and inquiry rate-limit policy wiring.
- Financial Operations owns consultation checkout and Paystack initialization, public payment verification and receipt endpoints, admin reconciliation and Paystack verification, settlement ingestion, accounting, bank reconciliation, exports, expenses, invoice lifecycle and invoice/receipt PDF endpoints. Paystack webhook orchestration is in its own Financial Operations route module. Supporting payment-security, settlement and export implementations remain in their domain modules.
- Project Finance owns quote creation, revision, issuance and decision routes; quotation PDFs; consultation administration and commitment forfeiture; project administration routes; invoices-to-project financial handoff; and NGN/project payment policies.
- Professional Management owns professional records, project assignments, payable and payout routes, and compensation/payout policies.
- Shared infrastructure functions such as authentication, configuration and Supabase REST access/audit writes are exposed through the infrastructure entrypoint and Supabase gateway, then passed into domain route factories. HTTP response handling and a few orchestration helpers remain in the API bootstrap.

Therefore, this document records the approved target, not a false claim that the modular refactor is complete.

## 7. Refactoring rules

1. Keep one API process and one production Render service.
2. Preserve existing `/api/v1` endpoint paths and response contracts unless an explicit product decision approves a change.
3. Move code without changing business rules in the same change. Separate structural refactors from behaviour changes.
4. Each domain owns its validation, business orchestration and repository interface.
5. Shared infrastructure is the only owner of cross-cutting provider, auth, audit and idempotency mechanisms.
6. Keep Supabase service-role credentials server-side.
7. Do not run live Supabase migrations as part of code modularisation.
8. Do not change catalogue pricing or the technology starting-prices work as part of this architecture refactor.
9. Add or preserve tests at each extraction boundary; run API tests, web build and isolated database tests before accepting each phase.
10. Merge completed work into `main`; no parallel permanent branch is a source of truth.

## 8. Recommended extraction order

1. Establish module contracts and shared infrastructure boundaries.
2. Extract Catalogue routes/services.
3. Extract Project Finance policy and service logic.
4. Extract Professional Management services and routes.
5. Extract Financial Operations services and routes.
6. Reduce `server.js` to HTTP bootstrap, middleware composition and route mounting.
7. Add API-level integration tests for each domain and verify the full customer-to-project-to-finance lifecycle.

The extraction order minimises cross-domain coupling and preserves the existing checkout and accounting lifecycle while boundaries are introduced. Catalogue, Financial Operations, Project Finance and Professional Management route handlers have now been moved into domain modules. The remaining work is to validate the route factories and shared infrastructure, add any missing integration coverage, and reduce `server.js` further toward HTTP bootstrap and route mounting.

## 9. Acceptance criteria

The target architecture is complete only when:
- Four domain modules have real route/service/repository ownership.
- `server.js` is an application bootstrap rather than a domain-logic container.
- Shared auth, database, payment, audit and idempotency mechanisms have one implementation.
- Existing endpoint contracts and business rules remain intact.
- API tests, web build, security scan and isolated SQL lifecycle tests pass.
- Production remains one API service connected to the approved Supabase project.
- No unapproved live database migration or production deployment was required to complete the refactor.
