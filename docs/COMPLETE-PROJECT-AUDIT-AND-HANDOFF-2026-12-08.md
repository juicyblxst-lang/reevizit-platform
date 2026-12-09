# Reevizit — Complete Project Audit and New-Chat Handoff

**Prepared:** 8 December 2026  
**Repository:** juicyblxst-lang/reevizit-platform  
**Working branch:** feature/branding-catalogue  
**Handoff snapshot before this file:** 8d7d61aa0622ddcb2f2102bb1bf92676618aa4b0  
**Production branch:** main  
**Pull request:** #1 — open, Draft, unmerged

This is the continuation source of truth for the next chat. Read it with the owner decision register, repository audit, infrastructure plan audit, V2 baseline, Stage 1–10 checklists and migration reconciliation report. Do not restart planning or ask the owner to repeat settled decisions.

## 1. Instructions for the next chat

1. Fetch the current feature/branding-catalogue head before editing; later commits may supersede the snapshot above.
2. Continue on this existing branch only. Do not create another branch.
3. Keep PR #1 Draft and unmerged. Do not merge, deploy production, change main, reset branches or trigger production releases.
4. Do not run live Supabase migrations, alter shared database objects, change provider billing, rotate secrets or activate real Paystack payments without explicit owner approval.
5. Preserve V2. Make additive improvements and targeted fixes only; do not redesign the accepted layout, palette, typography, hierarchy or checkout behavior.
6. Read the relevant stage checklist and owner decision register before implementation. Update existing checklists and audit records as evidence changes.
7. Implement only useful, grounded requirements. Do not create speculative infrastructure or product features from general architecture advice.
8. Report exact files, tests, commits and evidence. Distinguish source implementation, isolated CI verification, deployed integration and manual browser acceptance.
9. The user expects actual repository work, not plans presented as completed work. Inspect latest source, implement, test, commit and push to the existing branch when authorized. Never claim a browser check, provider verification or live database test that was not performed.

## 2. Product and business purpose

Reevizit is the user's creative and technology studio website and internal business operations platform. The public site is a presentation/catalogue hub. Prospective clients view services, select packages, make a consultation commitment and continue substantive consultation/work through WhatsApp. The site is not intended to force the entire client lifecycle into an automated online portal.

### Settled commercial/customer rules
- Consultation commitment is 10% of the service total, non-refundable under the agreed arrangement and credited toward the project if the client proceeds.
- Inquiries are reviewed manually by the owner; follow-up/consultation is via WhatsApp.
- No automated qualification, AI-led customer conversation, automatic quote approval, project creation, customer portal or automatic client communications.
- Catalogue content is admin-managed and editable. Provisional catalogue approval is not a freeze or permission to invent prices/services.
- The website is a pitch/service hub; the owner retains manual control of consultation, quoting, project setup and client follow-up.

## 3. Accepted product/design baseline

V2 was explicitly accepted on 8 December 2026. Baseline commit: ed4efaaa7058895481ec4d8889d71ca65d20fa4b, recorded in docs/ACCEPTED-BASELINE-V2.md.

Preserve:
- Current homepage, public route hierarchy, catalogue and consultation checkout patterns.
- Current charcoal/obsidian visual language, Manrope typography, spacing and component language.
- Existing checkout journey, 10% commitment explanation and consent step.
- Sticky shared navigation.
- Additive restrained motion and reduced-motion support.
- Consent dialog portal and explicit consent validation.
- Reevizit pill-button language and existing interaction patterns.

Brand assets integrated in source on 8 December:
- Owner-supplied wordmark and symbol integrated in shared site chrome.
- Symbol registered as SVG favicon.
- Official brand orange #FF912A normalized across the website accent system.
- Preview appearance/cache refresh and desktop/tablet/mobile acceptance remain outstanding.

Same-day experience work also included sticky navigation, checkout layering/overlap corrections, consent CTA pill styling/clickability and additive motion. Preserve these changes.

## 4. Architecture and infrastructure baseline

| Layer | Current design | Evidence/status |
|---|---|---|
| Source | GitHub monorepo | apps/web, apps/api, packages/shared, supabase, docs |
| Frontend | Next.js App Router on Vercel | Implemented in source |
| Backend | Node.js ESM API on Render | Implemented in source |
| Shared contracts | Workspace package | Implemented |
| Database | Supabase PostgreSQL | Reevizit-namespaced tables and SQL migrations |
| Identity | Supabase Auth | Server-side session verification and trusted app_metadata role |
| File storage | Supabase private Storage for finance exports | Expiring signed downloads; project files remain external |
| Payments | Paystack | Server-side initialization, webhook verification and payment lifecycle |
| CI | GitHub Actions | Feature workflow and general CI |

### Environment routing and URLs
- Production web: https://reevizit.vercel.app
- Production API: https://reevizit-api.onrender.com
- Feature API: https://reevizit-api-catalogue-preview.onrender.com
- apps/web/next.config.ts rewrites same-origin /api/v1/* requests to REEVIZIT_API_BASE_URL.
- Prior execution evidence recorded production Vercel routing to production Render and branch-scoped Preview routing to feature Render. Reverify if provider configuration changes.
- Current feature Preview commit must be checked in Vercel. Vercel automatic Git deployments for the feature branch are disabled in vercel.json; Preview is manually triggered.
- GitHub Actions feature CI remains enabled on pushes to feature/branding-catalogue.

### Infrastructure decisions and gaps
- Vercel hosts web; Render hosts API; Supabase provides database/Auth/private Storage; GitHub is source/CI; Paystack is intended NGN provider.
- Production and feature Render services are separate in recorded setup.
- No new paid service/provider upgrade without explicit approval.
- Supplied report's Vercel Pro $20, Render Starter $7 and Supabase Pro $25 are planning estimates, not verified current invoices or approvals. Prior provider evidence indicated Vercel Hobby and free-tier assumptions; verify dashboards before decisions.
- reevizit.co is preferred but registration, ownership, DNS, HTTPS and renewal are not verified. Documented production URL remains reevizit.vercel.app.
- Two Render services do not prove a separate staging database. A truly isolated staging Supabase database is not established by repository evidence and remains a release blocker.
- No independent encrypted backup/restore automation or full owner alert delivery is evidenced.
- Owner-approved backup retention: daily 30 days and monthly 12 months. Restore requires explicit owner approval; never automatically overwrite live data.
- Cloudflare R2 is only an unevaluated candidate, not selected.
- Do not introduce an email vendor/customer email workflow without an approved use case. Preserve no automatic inquiry confirmation email and manual WhatsApp model.
- No generic customer upload system is newly approved. Project files remain external.

See docs/INFRASTRUCTURE-PLAN-AND-AUDIT-2026-12-08.md for detailed mapping of the owner-supplied infrastructure report to source, decisions and gaps.

## 5. Owner decisions — preserve, do not reopen

The full register is docs/OWNER-DECISION-REGISTER.md. Critical rules:

### Currency, payments and accounting
- USD is commercial base currency.
- NGN, USD and USDT are separate accounting currencies. Never silently convert or combine cross-currency totals.
- Paystack sandbox first; production charges disabled.
- Owner manually verifies payment and manually confirms/updates invoice settlement. Provider webhook success alone must not mark an invoice paid.
- USDT remains in scope as a separate accounting currency but customer payment activation is deferred. Current amount model uses two decimals and cannot represent token-level sub-cent precision. Provider, network, token contract, custody/settlement and confirmation policy remain unresolved.
- Consultation commitment is 10%, non-refundable, credited to project if proceeding; forfeiture is explicit and audited.
- Duplicate, late, partial, overpaid, underpaid, wrong-currency and unmatched receipts remain visible and are not silently allocated.
- Held client funds remain liabilities until explicitly allocated/resolved.
- Posted financial entries are immutable; corrections use traceable reversals/adjustments.
- Refunds, external payment capture, follow-up and payout operations remain owner-controlled/manual.
- Double-entry accounting is the highest-priority business-system foundation.
- Cash/bank transactions and expenses may be entered manually into the same ledger with method and currency preserved.
- Expenses are manually entered; category suggestion may be changed/uncategorized; receipt optional; payment method required; vendor/payee optional; record/post in one step.
- Reconciliation: exact matches may auto-match; uncertain matches suggested for owner selection; detect duplicates; retain unmatched exceptions; daily plus on-demand; explicit finalization; manual correction; preserve full history.
- FX: fetch live rate, owner reviews/overrides, preserve source/timestamp/override; later revaluation suggested and owner-approved; never silently rewrite history.
- Financial periods owner-controlled close/reopen; cannot close with unresolved reconciliation exceptions; corrections via traceable adjustments/reversals.
- Financial exports are not the current priority; in-app accounting accuracy first.
- Dashboard should show revenue, expenses, invoices, active projects, cash position and performance; balances remain currency-separated.

### Project operations
- One owner operator and one business/location for now; no staff accounts.
- Quotes manually created/approved after WhatsApp consultation; validity selected per quote.
- Quote acceptance/decline confirmed via WhatsApp and manually recorded.
- Projects manually created after acceptance.
- Project deposit/start-payment requirement configurable per project.
- Deadlines, milestones, deliverables and revision allowance set manually per project.
- Extra revisions and cancellation amounts determined case by case by owner.
- Completion manually marked by owner; client delivery confirmation not mandatory.
- Project files external; project details/status tracked internally; private notes owner-only; chronological activity.
- No customer portal, automated customer notifications, revision workflow, automatic reminders or contractor accounts.

### Security/privacy decisions known
- Existing authentication is sufficient; do not add MFA or a new identity vendor by assumption.
- Owner-only security settings; future admins out of scope for now.
- Important security-setting changes require password re-entry plus email verification code; keep history one year.
- Notifications owner-only.
- Do not track viewing activity or add separate unauthorized-attempt tracking based on recorded choices.
- Certain security questionnaire decisions are missing; do not guess.

### Questionnaire incompleteness
Owner reports answering 199 questions, but exact question/answer content for decisions 64–104, 110–148, 155–162 topic mapping, 167–168 and 174–199 was not recoverable in the available record. Decision 64 backup verification, 162 comparison access, 174 security notification method and 200 are unresolved/unrecoverable. Do not invent defaults or infer answers from option letters. Recover original conversation transcript before implementing features depending on those questions.

## 6. Stage-by-stage project audit

### Stage 1 — Foundation and setup
Source foundation complete; browser/owner acceptance remains.
- Monorepo, Node 22 baseline, Next.js app shell, Node API shell and health endpoint, shared identity/configuration, environment examples and setup docs.
- API syntax/tests and web production build covered by CI.
- Remaining: browser review and owner acceptance.

### Stage 2 — Visual foundation and website structure
V2 accepted; brand assets integrated in source; browser/accessibility checks remain.
- Homepage, header/navigation/mobile disclosure, hero artwork, Design/Technology divisions, approach/contact/footer, shared design tokens, metadata, skip navigation/focus/reduced motion.
- Owner wordmark/symbol favicon and official orange #FF912A integrated.
- Remaining: Preview visual check, desktop/tablet/mobile, keyboard/accessibility review.

### Stage 3 — Public website
Public routes implemented and build-validated; browser review remains.
- /, /design, /technology, /contact, /inquiry, /services/[slug].
- No fabricated testimonials, portfolio work, packages, prices, contact numbers or office address.
- Remaining: route-by-route browser checks, responsive/link tests, owner copy/navigation review.

### Stage 4 — Catalogue and inquiries
Source implementation and isolated tests present; live migration/runtime acceptance remains.
- Published-only public catalogue projection; stable slugs; server-side inquiry validation and normalization; multi-selection; required name/email/brief, optional phone; no attachments.
- Inquiry creates pending record only; no quote/project/invoice/payment.
- PostgreSQL atomic rolling-window rate limiting: five accepted attempts per keyed email digest per rolling 15 minutes; raw email not stored in limiter table; bounded attempts and scheduled cleanup; fails closed if RPC unavailable.
- Catalogue CRUD writes use transactional audit RPCs.
- Live rate-limit migration 20261207119000_inquiry_rate_limits.sql remains unapplied to shared Supabase; inquiry route will fail closed until intended database has the RPC.
- Remaining: live inquiry/catalogue verification after safe migration, browser/accessibility review, real catalogue content approval.

### Stage 5 — Database/backend/infrastructure
Substantial implementation; operational sign-off blocked.
- Namespaced reevizit data model; API service-role server-side; public catalogue API; transactional inquiry persistence; request-size limit; admin Auth; atomic rate limiting; isolated PostgreSQL CI.
- Vercel/Render/Supabase architecture and environment rewrite mapping are in source.
- Remaining: historical migration reconciliation, production/preview environment verification, separate staging DB, deployed API/database checks, owner admin verification, backup/restore, monitoring/alerts, lockfile/CI reproducibility.
- Shared Supabase project ID dddrsrplpvkncndpvxsn, region eu-west-1, PostgreSQL 17.6 and last recorded ACTIVE_HEALTHY are historical observations, not fresh checks.

### Stage 6 — Admin dashboard
Admin implementation and CI validation present; owner operational verification remains.
- Admin workspace, Supabase sign-in/session refresh/logout, HttpOnly cookies, trusted app_metadata role, inquiry and catalogue operations, activity, finance/operations/task workspaces, loading/empty/error states.
- Malformed percent-encoded cookie parsing hardened with regression test.
- Owner Auth account exists and was previously email-confirmed; owner later reported role-setting action. Fresh login, token refresh, logout and protected API test are not independently verified.
- Never use user_metadata for authorization; never mutate auth.users directly with SQL.
- Owner-only security settings workspace is not implemented; when built, apply known password + email-code confirmation and one-year history decisions.

### Stage 7 — Quotes, invoices and project operations
Core implementation and isolated tests substantial; live owner workflow and browser acceptance remain.
- Quotes, immutable versions/items, projects, milestones, invoices/items, activity, sequential counters, lifecycle APIs, PDF endpoints, private project notes.
- Manual owner operating model must be respected even where schema/API supports additional capabilities.
- Transactional audit wrappers added for quote/version/issue/decision, project create, milestone create/update, invoice create/issue; project status and client acceptance rely on existing transactional audit events.
- Isolated tests cover RLS/private note access, immutable activity, concurrent document numbering and quote revision, audit rollback, expiry schedule.
- Remaining: live authenticated workflow, PDF visual review, responsive/accessibility and live private-note verification.

### Stage 8 — Payments and financial systems
Substantial implementation and isolated PostgreSQL validation; deployed sandbox/live schema acceptance remains.
- Double-entry chart of accounts, immutable posted journals/reversals, trial balance, P&L, balance sheet, A/R ageing, cash-flow reporting.
- Receipts, unapplied/excess client-fund liabilities, controlled allocations, consultation credit, top-ups, commitment forfeiture.
- Manual invoice payment/refund capture with idempotency and audit; consultation commitment refund restrictions.
- Paystack initialization, HMAC-SHA512 raw-body signature verification, duplicate webhook idempotency, late/expired exceptions, refund events.
- Bank statement CSV import/matching, Paystack settlement ingestion, settlement journals, daily reconciliation schedule, finance export jobs and private expiring signed downloads.
- Critical owner rule implemented: successful invoice webhook creates pending verification; does not post payment/receipt/journal or change invoice status. Owner explicitly confirms through authenticated queue/RPC; isolated tests cover repeat events and partial/over/late exceptions.
- Remaining: deployed sandbox initialization/redirect/webhook/failure/success/refund/duplicates/exceptions/receipt/WhatsApp tests; owner confirmation; provider env/webhook secret verification; live FX workflow; live migration authorization; USDT precision/provider choices.

### Stage 9 — Scope
Not scoped or approved.
- Do not invent the missing stage based on adjacent infrastructure/security work.
- Recover original owner-approved requirements and acceptance criteria before implementation.

### Stage 10 — Release readiness
Gate defined; not approved or complete.
- Requires product acceptance, source/database integrity, environment isolation, owner auth, customer/payment journey, finance reconciliation, security/privacy/quality, backups/recovery, CI on exact release commit and explicit owner release authorization.
- V2 design acceptance is not production-release approval.

## 7. Critical database/migration warning

Supabase project is shared with Known and AgentForge. Migration reconciliation records:
- 44 live migration-history rows at last inspection: four from other applications, 40 Reevizit rows through 20261206180944.
- Feature branch had 47 SQL migration files at recorded reconciliation.
- One exact version/file match, 15 likely counterparts under different timestamps/names, 24 Reevizit history rows without original source or clear counterpart.
- Missing original Stage 7 quote/project/invoice, Stage 8 payment/refund/FX and Stage 9 security/integrity migration sources are enumerated in supabase/tests/MIGRATION_HISTORY_RECONCILIATION.md.
- Two narrowly scoped live exceptions documented: consultation terms migration 20261207118000 (Supabase recorded 20261208084137) and generated invoice total repair 20261208090607. These do not resolve the historical mismatch.
- December 7 accounting and inquiry rate-limit migrations remain isolated-CI-only, not applied live.

Never fake migration-history rows; replay timestamp-renamed historical migrations; reset shared database; run blind supabase db push; change Known/AgentForge objects; or apply migrations without exact schema comparison, reviewed forward plan and explicit owner authorization.

## 8. CI and evidence boundary

Feature workflow .github/workflows/reevizit-checks.yml:
- Node.js 22 install.
- API syntax check and API tests.
- Next.js production build.
- Public build scan for recognizable Paystack/Supabase secret patterns.
- Isolated PostgreSQL 17 + pg_cron.
- Restore schema-only Reevizit baseline fixture.
- Apply December 7 migrations and December 8 forward repairs in isolated DB.
- Accounting invariants, scheduling, private-note access, sequence permissions, concurrent document numbering, concurrent quote revisions, quote expiry, commercial audit atomicity, financial lifecycle, inquiry rate limits and Paystack owner-confirmation tests.

Verified run: Reevizit checks run #735 (GitHub Actions run ID 48081274772) completed successfully on code commit 1e0ab46f9cbe81f6b57fa87858eb26c5ab2ce244; both validate and database jobs passed. Later commits through this handoff are documentation/checklist changes, but exact latest handoff SHA has not been shown to have a new CI run.

A green isolated CI run is not proof of clean replay of missing historical migrations, managed Supabase production equivalence, live API/database connectivity, live Paystack acceptance, current Vercel/Render deployed commit or owner browser/admin acceptance.

## 9. Today's source history — 8 December 2026

- Sticky navigation override: 3558cac40ec5a06b37061e34e1423452492afa12.
- Owner wordmark and symbol integration: 3973c4b268, 686308716a, ab14ae1ba6.
- Explicit favicon registration and SVG asset: c0bf991752, 825b0045f6.
- Official orange normalization: 1e0ab46f9cbe81f6b57fa87858eb26c5ab2ce244.
- Infrastructure plan mapping: 0d5f9825fb.
- Stage 5/2/10 and README alignment; audit report update.
- This handoff document added last.

No Vercel deployment, production merge, live Supabase migration, provider billing change, live Paystack payment or secret rotation was performed by this work.

## 10. Exact continuation priorities

1. Resolve historical Supabase migration-source reconciliation and exact live schema mapping. Recover original sources or design reviewed forward-only migration baseline; no live mutation yet.
2. Establish/verify isolated staging database. Prove Preview web → preview Render API → staging DB and Production web → production API → production DB.
3. Verify owner admin login, refresh/logout, protected operation and non-admin rejection.
4. Complete deployed Paystack sandbox acceptance, including callback, webhook signature, success/failure, duplicates, partial/over/late, owner confirmation, receipts, refunds/settlement and WhatsApp handoff. Keep live mode disabled.
5. Implement independent encrypted backups with daily 30-day/monthly 12-month retention; test isolated restore and require owner approval before live restore.
6. Define free-platform health checks and owner-only critical alerts.
7. Verify domain ownership/DNS/HTTPS/renewal, deployed commits, environment routing and rollback.
8. Add npm workspace lockfile and use npm ci in CI/build in a separate reviewed change.
9. Reassess hosting upgrades only when commercial production readiness requires them and after explicit cost approval.
10. Recover actual Stage 9 scope; do not guess.

Do not jump to later steps if earlier blockers affect safety.

## 11. New-chat opening message

Paste this into the new conversation:

> Continue Reevizit from the repository handoff. First read docs/COMPLETE-PROJECT-AUDIT-AND-HANDOFF-2026-12-08.md, docs/OWNER-DECISION-REGISTER.md, docs/REPOSITORY-AUDIT-2026-12-08.md, docs/INFRASTRUCTURE-PLAN-AND-AUDIT-2026-12-08.md, docs/ACCEPTED-BASELINE-V2.md, the Stage 1–10 checklists and supabase/tests/MIGRATION_HISTORY_RECONCILIATION.md. Fetch the current feature/branding-catalogue head before acting. Do not ask me to repeat settled decisions. Continue on the same branch only, keep PR #1 Draft/unmerged, preserve V2, and do not deploy production, mutate live Supabase, change billing/secrets or activate live payments without explicit approval. Immediate priority is safe Supabase migration reconciliation and staging database isolation. Distinguish audit evidence from unverified live/browser behavior. Do the actual repository work, update checklists/audit records, test, commit and report exact evidence.

**Final status:** Reevizit has substantial implementation across public website, catalogue/inquiries, owner admin, quote/project/invoice operations, double-entry accounting, payments, reconciliation and finance exports. V2 is accepted. The project is not production-ready. Continue from the existing feature branch and this handoff; do not restart or redesign.
