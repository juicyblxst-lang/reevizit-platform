# Reevizit Infrastructure Plan — Repository Mapping and Audit

**Date:** 8 December 2026  
**Source plan:** Owner-supplied “REEVIZIT — MASTER INFRASTRUCTURE PLAN & DECISION REPORT”  
**Repository audited:** `juicyblxst-lang/reevizit-platform`, branch `feature/branding-catalogue`  
**Audit rule:** preserve existing decisions and implementation. This document maps the supplied plan to the current repository and recorded provider evidence; it does not authorize provider upgrades, live migrations, payment activation, production deployment or redesign.

## 1. What the supplied plan adds

The report is useful as an infrastructure inventory and deployment/recovery reference. It does not require a new architecture. Its main contributions are to make explicit:
- the responsibility split between Vercel (web), Render (API), Supabase (PostgreSQL/Auth/Storage), Paystack (payment processing) and GitHub (source/CI);
- a target production/staging separation model;
- platform-managed secrets and a server-side payment verification path;
- independent backups, operational monitoring, recovery and release controls;
- the distinction between current low-cost development operation and later commercial production readiness.

Several items are already covered by owner decisions or existing stage checklists. They are linked and carried forward, not reopened.

## 2. Architecture mapped to the repository

| Area | Intended responsibility | Repository evidence | Status |
|---|---|---|---|
| Source control | GitHub is the application source of truth | Monorepo with `apps/web`, `apps/api`, `packages/shared`, migrations, tests and docs | Implemented and verified in source |
| Frontend | Vercel serves public site and owner admin | `apps/web` is Next.js App Router; README records Vercel web hosting | Implemented in source; deployed commit/runtime requires provider check |
| Backend | Render runs API/business logic | `apps/api` Node.js ESM API; `/api/v1/health`; finance export worker; README records production and feature Render URLs | Implemented in source; live service state/commit not reverified in this audit |
| API routing | Web forwards same-origin API calls to environment-specific API | `apps/web/next.config.ts` rewrites `/api/v1/:path*` to `REEVIZIT_API_BASE_URL` | Implemented in source; environment values require dashboard verification |
| Database | Supabase PostgreSQL stores Reevizit data | Namespaced `reevizit_*` schema, SQL migrations and tests; Stage 5 records shared project | Implemented; live schema/migration alignment remains blocked |
| Authentication | Supabase Auth identity; server API authorizes admin | Admin API verifies Supabase sessions and trusted `app_metadata`; HttpOnly access/refresh cookies | Implemented in source; owner live login/role verification outstanding |
| File storage | Supabase private Storage for generated finance exports; project files remain external | Stage 7 and finance export implementation/checklist | Partial by design; general customer uploads are not approved/implemented |
| Payments | Paystack processes; API verifies and records; ledger records accounting | Server webhook HMAC verification, event parsing, RPC processing, duplicate handling, refund/settlement logic, owner invoice confirmation | Substantial source implementation; deployed sandbox lifecycle not accepted |
| Accounting | Internal double-entry ledger persisted in Supabase | Chart of accounts, immutable journals/reversals, reports, reconciliation, tests | Substantial source implementation; live migration and operational acceptance outstanding |
| CI | GitHub Actions validates code and isolated database behavior | `.github/workflows/reevizit-checks.yml` runs Node 22, API checks/tests, Next build, public-secret scan and isolated PostgreSQL 17/pg_cron SQL tests | Implemented and CI verified on the audited code commit |
| Vercel Git deploy policy | Manual preview for feature branch; protect production | `vercel.json` disables Git deployment for `feature/branding-catalogue`; README/Stage 10 describe controlled release | Implemented in source; Preview freshness must be checked in Vercel |
| Monitoring | Begin with provider logs/health and add critical alerts | API health endpoint exists; CI and platform logs are available | Partial; no complete alert routing/uptime monitor evidenced |
| Backup/DR | Independent automated backup, retention and tested restore | No repository automation or tested independent restore is evidenced | Not implemented / provider-side status unknown |

## 3. Existing owner decisions preserved

These are not new decisions and must not be asked again:
- V2 is the accepted public experience. Continue additively; do not redesign.
- GitHub `main` is production; `feature/branding-catalogue` is the working branch; PR #1 remains Draft/unmerged until explicit release approval.
- GitHub Actions CI on feature pushes remains enabled. Vercel automatic Git deployment is separately disabled for the feature branch; Preview is manually triggered.
- Production and preview Render services are separate in the documented setup. Never mix their credentials.
- Supabase is shared with other applications; all Reevizit database work must remain namespaced and isolated.
- Paystack is sandbox-first; production charges remain disabled. Owner confirmation remains required for invoice settlement; provider success alone must not settle an invoice.
- NGN, USD and USDT remain separate accounting currencies. No silent conversion or cross-currency totals. USDT payment activation is deferred until token precision, provider, network, custody/settlement and confirmation policy are resolved.
- Financial records are immutable after posting; corrections use traceable reversals/adjustments; important actions require audit history and confirmation.
- Backup retention from the owner decision register is daily for 30 days and monthly for 12 months. Restore requires explicit owner approval and must never automatically overwrite current data.
- Project files remain externally managed; no customer portal or automatic customer workflow is implied.
- No new paid infrastructure, billing change, live migration, production deployment or production merge without explicit owner approval.

## 4. Infrastructure choices and current-state gaps

### Hosting, domain and cost
- **Vercel:** intended web host. The supplied plan selects Pro at an estimated $20/month, but the last retrievable provider evidence says the connected project/team was on Hobby. Treat Pro as a target choice, not an activated subscription. Upgrade only after owner approval and confirmation of the actual need/price.
- **Render:** existing documented services are `reevizit-api` (production, `main`) and `reevizit-api-catalogue-preview` (feature branch). The supplied plan says keep Free during development and consider Starter at an estimated $7/month before commercial production. Current billing/instance state was not re-read from Render in this audit; do not claim the service plan is verified. Upgrade only the relevant API service with approval.
- **Supabase:** existing shared project is documented as Free; Stage 5 records project ID `dddrsrplpvkncndpvxsn`, region `eu-west-1`, PostgreSQL 17.6, with last recorded health `ACTIVE_HEALTHY`. These are historical observations, not a fresh provider check. Pro at an estimated $25/month is a future option, not approved or required solely to accept Paystack transactions.
- **Domain:** `reevizit.vercel.app` is the documented production web URL; `reevizit.co` is a preferred domain, not verified as registered/owned/configured. The promotional free-first-year claim, eligibility, renewal cost, registrar control, DNS and auto-renewal require direct confirmation before relying on them.
- **Budget:** the supplied $27/month and $52/month scenarios are planning estimates based on the stated Vercel/Render/Supabase assumptions, not current invoices or verified quotations. Paystack fees, taxes, exchange differences, usage and domain renewal are excluded.

### Production and staging isolation
- Separate Render production and feature-preview services are documented.
- `vercel.json` disables automatic Git deployment for the feature branch; GitHub Actions CI still runs on feature pushes. This separation is intentional.
- The app supports environment-specific API origins through `REEVIZIT_API_BASE_URL`; API secrets are server-side environment variables.
- A genuinely separate staging database and independently verified production/preview environment variables are not established by repository source alone. The shared Supabase project and historical migration mismatch make this a release blocker to resolve before staging can be treated as safely isolated.
- Required verification: prove Preview web → preview API → intended non-production database, and Production web → production API → production database. Confirm test Paystack credentials only in preview and live credentials only after separate production approval.

### Secrets and access
- API config reads `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PAYSTACK_MODE`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `PAYSTACK_CALLBACK_URL` and `CORS_ALLOWED_ORIGINS`.
- `PAYSTACK_MODE` defaults to `test` and key prefix is checked against the selected mode.
- Browser build has a CI scan for recognizable provider/database secrets; this is useful but not a full Git-history, runtime-log or provider-environment audit.
- The service-role key belongs only on Render/server-side execution. Vercel may contain public configuration and environment-specific API routing, never private provider credentials.
- Verify actual environment-variable names/presence and environment scope in dashboards without displaying secret values. Rotate only if evidence indicates exposure; no rotation is authorized by this audit.

### Payments and accounting
- The backend verifies Paystack signatures using raw request bodies and processes events through Supabase RPCs; duplicate event handling and refund/settlement flows are represented in source/tests.
- Invoice payment webhook success is held for owner verification/confirmation before payment, receipt and ledger posting. This preserves the owner-approved manual control.
- The browser redirect is not the authoritative payment record.
- CI proves isolated PostgreSQL behavior, not a full deployed Paystack sandbox lifecycle.
- USDT stays accounting-only until the two-decimal amount limitation and all provider/network/custody/confirmation decisions are resolved.

### Backups and disaster recovery
- Independent backups remain required. The supplied plan's 30-day retention is incomplete relative to the already-approved owner policy of daily 30 days plus monthly 12 months; preserve the longer owner policy.
- No automated independent backup job, encrypted off-provider archive, tested restore or documented RTO/RPO was found in the inspected repository tree/workflows.
- Cloudflare R2 is only a candidate mentioned in the supplied plan. It is not selected. Compare actual storage/API/egress costs and access controls before choosing.
- Do not mark backup readiness complete until an encrypted backup has been restored into an isolated target and verified, with owner approval.

### Monitoring and alerting
- Start with free platform tools; no new paid monitoring subscription is approved.
- API health endpoint and provider logs provide a starting point. The code has no demonstrated complete alert delivery to the owner for web/API/database/payment/webhook/reconciliation/backup/resource failures.
- Define the critical event list and route notifications to the owner's approved email after confirming the address/provider. Avoid introducing a paid monitoring vendor without approval.

### Email, documents and identity
- Transactional email provider, sender domain/DNS, delivery/bounce monitoring and limits are not selected/evidenced. Do not introduce customer emails that conflict with the existing no-automatic-inquiry-email/manual-WhatsApp operating rules.
- Finance export PDFs use private Supabase Storage and expiring signed downloads; project files are externally managed. Generic customer file uploads and a separate document store are not approved requirements.
- Supabase Auth and the existing admin session model are in place in source. Existing owner decision says current authentication is sufficient; do not add MFA or another identity vendor by assumption. Verify account recovery and admin access operationally.
- Owner-only security settings workspace and its password re-entry/email-code confirmation plus one-year history remain a separate implementation gap already recorded in Stage 6.

## 5. Status of the supplied plan

| Plan item | Status | Next action |
|---|---|---|
| Vercel web / Render API / Supabase data / Paystack payments / GitHub source | Implemented in architecture and source | Verify deployed targets and environment mapping |
| Vercel Pro | Decision/plan target only; last provider evidence was Hobby | Owner approves upgrade only if needed; verify billing |
| Render Starter | Intentionally deferred | Reassess before commercial production |
| Supabase Free initially | Existing setup documented; current subscription not freshly verified | Confirm dashboard state and usage |
| Preferred domain `reevizit.co` | Decision required / not verified | Check registration, ownership, DNS, renewal and HTTPS |
| Independent encrypted backups | Not implemented/evidenced | Design and test backup/restore; follow owner retention |
| Separate production/staging | Partially implemented | Verify separate DBs and credentials; no shared-prod writes from preview |
| Platform-managed secrets | Implemented by design in API config; runtime scope unverified | Dashboard audit without revealing values |
| Paystack verification/idempotency | Implemented in source and isolated tests; provider sandbox incomplete | Run approved sandbox lifecycle matrix |
| Double-entry ledger and reconciliation | Substantial implementation and isolated CI tests | Finish live schema reconciliation and owner acceptance |
| Free platform monitoring | Partially implemented | Define health checks and owner alert delivery |
| Email provider | Decision required | Keep existing manual communication rules until approved |
| File/document storage | Partial by design | Retain private finance export behavior; no speculative uploads |
| Domain security/DNS ownership | Decision required | Verify domain and registrar/DNS control |
| Rollback/release process | Partially implemented/documented | Verify Vercel/Render rollback and DB forward-repair playbook |
| Independent recovery tests | Not implemented/evidenced | Approve and rehearse isolated restore |

## 6. Additional gaps discovered while mapping

1. **No committed npm lockfile:** root and workspace manifests use semver ranges; feature CI uses `npm install`. Add a workspace lockfile and switch CI/deployment builds to `npm ci` in a separate, reviewed reproducibility task. Do not combine it with provider changes.
2. **Shared database is not a true staging boundary:** feature and production API services exist, but the same shared Supabase project is documented. Resolve an isolated staging database strategy before treating Preview as production-like staging.
3. **Provider deployment state is stale-sensitive:** source contains the intended rewrites and branch deployment policy, but the exact deployed commit, current Render plan, current Vercel plan, environment values and custom domain status must be rechecked at release.
4. **Monitoring/backup alert delivery is absent from code:** define an owner-approved notification destination and recovery procedure before operational handoff.
5. **Migration source gap remains critical:** CI restores a schema-only fixture and applies selected forward migrations. It does not reconstruct missing historical Stage 7/8 migration sources or prove full live Supabase equivalence. Do not run a blind migration push.

## 7. Safe next execution order

1. Recover/resolve historical Supabase migration sources and exact live schema mapping; no live mutation until reviewed and authorized.
2. Verify owner admin login and protected API operations against the intended project.
3. Establish a genuinely isolated staging database and verify environment routing.
4. Complete deployed Paystack sandbox lifecycle and manual owner-confirmation tests; keep live charges disabled.
5. Add an independent encrypted backup process matching daily-30-day/monthly-12-month retention, then test isolated restore with owner approval.
6. Verify monitoring/health checks and owner-only critical alerts using free platform tools first.
7. Verify domain ownership/DNS/HTTPS and the production/preview deployment/rollback path.
8. Add lockfile and deterministic CI install.
9. Reassess Render Starter and Vercel Pro only at the production-readiness gate; Supabase Pro is a later operational choice, not an assumed payment prerequisite.
10. Keep Stage 9 scope unresolved until its actual owner-approved requirements are recovered. Do not invent product features from infrastructure topics.

## 8. Audit limitations

This is a repository and recorded-evidence audit. It did not read secret values, alter provider billing/settings, run live payment transactions, deploy, merge, mutate the shared Supabase schema, test a live backup/restore, or perform a fresh browser session. Provider dashboard facts are explicitly marked historical/unverified where not re-read. Status claims are limited to source, tests and dated project records.
