# Repository Audit — 8 December 2026

**Audit basis:** repository source on `feature/branding-catalogue` at `6be5f151d3c9d07858a02feb45130d8972307cc6`.  
**Accepted experience:** V2 baseline commit `ed4efaaa7058895481ec4d8889d71ca65d20fa4b`, recorded in `docs/ACCEPTED-BASELINE-V2.md`.  
**Production:** `main` remains unchanged. PR #1 remains Draft and unmerged.

This is a source-of-truth review of the repository, checklists, migrations, tests, CI workflow and the deployment/database evidence already recorded in the project documents. It is not a fresh penetration test, live provider transaction, full managed-Supabase replay or manual browser test.

## Executive status

The feature branch contains a substantial working platform: public site and catalogue, consultation checkout, inquiry intake, owner admin workspace, quotes/projects/invoices, double-entry accounting, payment and reconciliation workflows, finance exports and internal task operations. The latest feature commit before this audit documentation had successful Reevizit CI and general CI runs (#697/#698).

The project is **not production-ready**. The main blockers are historical Supabase migration-source reconciliation, live environment and owner-admin verification, Paystack sandbox completion, USDT precision/provider decisions, missing Stage 9 scope, and end-to-end browser/operational acceptance.

## Branch and release integrity

- `main` is the production branch.
- `feature/branding-catalogue` is the working branch.
- At audit time the feature branch was 585 commits ahead of `main` and 0 commits behind it; the merge base was the current `main` head. No branch reset or production merge was performed.
- PR #1 is open, Draft and unmerged.
- `vercel.json` disables automatic Git deployments for the feature branch. Preview deployments must be manually triggered and their commit verified.
- No production deployment, live payment, secret change or production merge was performed by this audit.

## V2 acceptance

The owner explicitly accepted the current public visual experience and checkout journey as V2. The accepted baseline is recorded at `ed4efaaa7058895481ec4d8889d71ca65d20fa4b`.

Future implementation must preserve the current layout, hierarchy, palette, typography, catalogue and checkout patterns. Prefer additive work and targeted fixes. A redesign requires explicit approval. V2 acceptance is not production release, live-migration, Paystack-live or PR-merge approval.

## Architecture and implementation inventory

- `apps/web`: Next.js App Router public website, service catalogue, consultation checkout, confirmation, inquiry and admin workspaces.
- `apps/api`: Node.js API for catalogue/inquiries, authentication, commercial operations, payments, finance, settlement processing and exports.
- `packages/shared`: shared catalogue contracts and rules.
- `supabase/migrations`: Reevizit database changes.
- `supabase/tests`: isolated PostgreSQL migration, accounting, financial lifecycle, audit atomicity, concurrency, scheduling and access-control tests.
- `docs`: stage checklists, owner decisions, deployment handoff and database/migration evidence.

## Verified implementation and CI coverage

The repository includes:
- Public catalogue and service detail routes, server-side public field projection, inquiry persistence and request-size/rate-limit controls.
- Owner admin sign-in/session handling based on trusted Supabase `app_metadata`, with protected admin API operations.
- Quotes, immutable quote versions, projects, milestones, invoices, PDF endpoints and operational activity.
- Double-entry chart of accounts, immutable posted journals, reversals, trial balance, P&L, balance sheet, A/R ageing and cash-flow reporting.
- Manual payment capture, refund controls, consultation-credit handling, Paystack event handling and owner confirmation for invoice payments.
- Bank statement import/matching, Paystack settlement ingestion, reconciliation history and finance export jobs.
- Isolated PostgreSQL tests for accounting invariants, financial lifecycle, audit atomicity, private project-note access, reference-sequence permissions, concurrent document numbering and quote revisions, expiry schedules, inquiry rate limits and Paystack owner-confirmation behavior.
- A public-build scan for recognizable provider/database secrets in generated browser assets.

Reevizit CI and general CI passed on the accepted V2 code head before the documentation-only audit updates (runs #697/#698). The CI workflow was extended to apply the December 8 forward-repair migration in isolated PostgreSQL. Reevizit run #707 and PR run #708 both completed successfully; general PR CI run #434 also passed on workflow commit `924fae9c08c5374020d28d9f1c90907dd21e6b09`. Both API/web validation and the database job passed, including the new December 8 forward-repair step. A subsequent documentation-only head (`c9f8ad647e54f10823d8998ca4796f381da20c3c`) has Reevizit run #717 and general CI run #439 in progress at the time of this update.

## Findings and remaining work

### Critical — Supabase migration history and live schema

The connected Supabase project is shared with other applications. The repository's migration reconciliation document records 40 Reevizit migration-history rows through `20261206180944`, but the feature branch does not contain all original Stage 7/8/9 migration sources. The recorded reconciliation found one exact file/version match, 15 likely counterparts under different timestamps/names, and 24 history rows without original source files or clear counterparts.

Two narrowly scoped live exceptions are documented:
1. Consultation-terms migration `20261207118000`, recorded by Supabase as `20261208084137`; the eight-argument checkout RPC and terms-acceptance fields/grants were verified.
2. Generated-invoice-total repair `20261208090607`; the checkout RPC was updated to omit the generated `reevizit_invoices.total` column, and a transaction-scoped test was rolled back.

These exceptions do not reconcile the remaining migration history. The December 7 accounting migrations and inquiry rate-limit migration remain unapplied to live Supabase. The feature inquiry route fails closed until its rate-limit RPC exists in the intended database.

**Rule:** do not fake migration history, replay renamed historical migrations, reset the database or run a blind `supabase db push`. Recover original sources or prepare a reviewed forward-only repair plan with exact schema comparison and explicit owner authorization.

### High — Paystack is not sandbox-accepted end to end

- Sandbox-first is the owner's settled decision; production charges remain disabled.
- Preview environment evidence recorded `PAYSTACK_SECRET_KEY`, `PAYSTACK_MODE` and `PAYSTACK_CALLBACK_URL`; `PAYSTACK_WEBHOOK_SECRET` was not listed in the last recorded environment audit. Secret values were not inspected.
- No complete deployed sandbox matrix is evidenced for initialization, redirect, webhook signature, success/failure, duplicate delivery, late/partial/overpayment exceptions, owner confirmation, receipt and WhatsApp handoff.
- Do not enable live payments or claim merchant readiness.

### High — owner admin access is not operationally evidenced

The owner Auth account exists and was email-confirmed in prior read-only verification. The trusted `app_metadata` admin claim was previously missing; a later owner-reported role-setting action is recorded, but fresh login, token refresh, logout, unauthorized-user rejection and protected API operations have not been independently verified.

### High — USDT amount precision and provider are unresolved

USDT is kept separate from USD and NGN as requested, with no silent FX conversion. The inspected payment, receipt, journal-line and allocation model uses two decimal places. This cannot represent token-level sub-cent amounts reliably. Provider, network, token contract, custody/settlement destination and confirmation policy are also undecided. Keep USDT payment activation disabled until the amount model and all related flows are upgraded and tested.

### High — Stage 9 is unscoped

`docs/STAGE-9-CHECKLIST.md` correctly states that Stage 9 has no approved scope. Do not infer or implement speculative workflows. Recover the owner's actual Stage 9 requirements before starting that stage.

### Medium — browser and operational acceptance

Manual browser acceptance is still required for all public routes, catalogue selection, checkout consent, Paystack sandbox flow, confirmation/receipt/WhatsApp handoff, admin workspaces, responsive layouts, keyboard accessibility and reduced-motion behavior. A successful Next.js build is not browser acceptance.

### Medium — CI coverage gap corrected; pending run

The previous database CI applied `20261207*.sql` only, excluding the live checkout repair migration `20261208090607*.sql`. The workflow now applies `20261208*.sql` after the December 7 migrations. This change passed in Reevizit run #707 and PR run #708, with general CI #434 also successful on the same workflow commit.

### Medium — dependency reproducibility

The repository tree has no npm lockfile, while the workflows use `npm install` and package manifests contain semver ranges. Builds can resolve different dependency versions over time. Add and commit a workspace lockfile, then use `npm ci` in CI and deployment build instructions.

### Low/maintenance — documentation drift

This audit found stale stage notes about the previous palette, V2 acceptance, live migration exceptions, admin onboarding and environment verification. The V2 baseline, Stage 2, Stage 5, Stage 10 and migration reconciliation records have been updated in this pass. Continue treating deployment observations as dated evidence, not timeless facts.

## Actions completed in this audit

- Recorded the owner-accepted V2 baseline and linked it from the README.
- Updated Stage 2 to mark V2 visual/customer-journey acceptance while preserving remaining asset/browser gates.
- Updated Stage 5 and Stage 10 to reflect the known live migration exceptions and the current owner-admin evidence boundary.
- Added the December 8 migration exceptions to the migration-history reconciliation record.
- Updated Reevizit database CI to apply December 8 forward repairs after the December 7 migration sequence in isolated PostgreSQL.
- No live Supabase changes, secret changes, payment operations, deployments, merges or branch resets were performed.

## Next execution order

1. Wait for and verify CI run #707, especially the December 8 repair migration step.
2. Add an explicit regression assertion for the generated-total checkout RPC after the December 8 migration if the existing lifecycle suite does not cover it.
3. Resolve migration-history recovery/forward-repair planning before further live schema changes.
4. Complete preview Paystack sandbox setup and end-to-end evidence.
5. Verify owner admin access and protected operations.
6. Resolve USDT precision/provider decisions before activation.
7. Complete browser, responsive, accessibility and operational acceptance.
8. Recover and approve Stage 9 scope.
9. Add the npm lockfile and switch CI to deterministic `npm ci`.
10. Keep PR #1 Draft and production untouched until the owner explicitly approves release.

## Audit conclusion

V2 is accepted as the product/design baseline. The feature branch contains substantial implementation and CI coverage, but several live integration, migration, provider, identity and release gates remain. Continue building on V2 in the feature branch; do not treat this audit or V2 acceptance as production approval.


---

## 8 December 2026 — infrastructure plan mapping and V2 brand update

### Audit scope and source snapshot
- Reviewed the owner-supplied **REEVIZIT — MASTER INFRASTRUCTURE PLAN & DECISION REPORT** against the current repository source, stage checklists, owner decision register, README, V2 baseline, migration reconciliation notes and CI workflow.
- Code/source snapshot for this pass: `1e0ab46f9cbe81f6b57fa87858eb26c5ab2ce244` on `feature/branding-catalogue`.
- Added `docs/INFRASTRUCTURE-PLAN-AND-AUDIT-2026-12-08.md` as the detailed source-to-plan mapping. The existing checklist structure is preserved; Stage 5 holds infrastructure architecture/operations, Stage 10 holds release gates, and Stage 8 remains the payments/financial systems stage.
- Updated README links, Stage 5 infrastructure gates, Stage 10 release gates and Stage 2 branding status. No new stage or alternative architecture was introduced.

### Infrastructure findings
- **Architecture is already represented in source:** Next.js web app on Vercel, Node.js API on Render, Supabase PostgreSQL/Auth/private Storage, Paystack integration and GitHub source/CI. Web-to-API routing is environment-configured through `REEVIZIT_API_BASE_URL`; API secrets are server-side configuration.
- **CI is substantial:** feature workflow runs Node 22 API syntax/tests, Next.js production build, public-build secret scan, isolated PostgreSQL 17/pg_cron migrations, accounting invariants, lifecycle, concurrency, scheduling, audit atomicity and inquiry/payment tests. Run #735 passed on the orange-token code commit.
- **Vercel deployment separation is source-configured:** automatic Git deployments are disabled for `feature/branding-catalogue`; GitHub Actions CI remains enabled. Feature Preview is manually triggered. The deployed Preview commit still must be checked in Vercel.
- **Render production/preview services are documented as separate**, but their current plan, environment values and deployed commits were not freshly read from the Render dashboard in this pass.
- **Staging database isolation is not evidenced.** Two Render services do not prove separate databases. The connected Supabase project is shared with other applications, and the feature branch's live migration history is not reconciled. This remains a release blocker.
- **Subscription and domain claims are not current verified facts.** The supplied report proposes Vercel Pro ($20), Render Starter ($7) and later Supabase Pro ($25), but prior provider evidence says Vercel Hobby and Render/Supabase free tiers. Treat plan prices as estimates/targets until dashboard and billing confirmation. `reevizit.co` is preferred but ownership/DNS/renewal/promo eligibility are not verified; the documented production URL is `reevizit.vercel.app`.
- **Independent backups and tested restore are not implemented/evidenced in repository automation.** Preserve the prior owner-approved daily 30-day plus monthly 12-month retention and explicit restore approval; do not reduce this to the new report's 30-day target.
- **Monitoring is partial:** API health endpoint and platform logs exist, but complete owner alert delivery for critical failures is not evidenced.
- **Email provider is not selected** and no new customer-email automation is implied; existing manual WhatsApp/no automatic inquiry confirmation rules remain authoritative.
- **Private finance export Storage exists by design**, while project files remain external. Generic customer upload infrastructure is not a newly approved requirement.
- **Dependency reproducibility gap remains:** no npm lockfile was found and CI uses `npm install`; a lockfile plus `npm ci` should be a separate reviewed task.

### V2 branding and customer-facing work completed today
- Owner-supplied Reevizit symbol and wordmark were integrated into shared navigation/footer; the symbol is registered explicitly as the public SVG favicon.
- Exact logo orange was sampled as **`#FF912A`** and replaced the previous copper/peach orange family across `globals.css`, including associated RGBA treatments. A source scan found no remaining legacy orange tokens in the main stylesheet, motion stylesheet, admin stylesheet, favicon assets or wordmark asset.
- Existing V2 structure, typography, dark surfaces and interaction language were preserved. Stage 2 now records the brand assets and official orange as implemented in source; browser Preview appearance is still a separate acceptance gate.
- Earlier same-day customer-experience work also addressed the checkout page layering/overlap, consent modal pill CTA/clickability, shared sticky navigation and additive motion behavior. The accepted V2 baseline remains unchanged; subsequent work is corrective/additive.

### Commit snapshots and CI evidence
- `3558cac40ec5a06b37061e34e1423452492afa12` — shared sticky navigation override.
- `ab14ae1ba6a9459e480d8f1ff0ae74d89f0c8ccc` — supplied navigation/footer wordmark integration.
- `825b0045f6f0b751aba56abb91756e988600adee` — explicit public Reevizit SVG favicon asset.
- `1e0ab46f9cbe81f6b57fa87858eb26c5ab2ce244` — official orange colour normalization.
- GitHub Actions Reevizit checks run **#735** passed on `1e0ab46`, including validation and isolated database job. Documentation-only follow-up commits are recorded separately; rerun/confirm CI on the final documentation head before considering this audit snapshot fully CI-verified.

### Work deliberately not performed
- No Vercel, Render or Supabase subscription upgrades or billing changes.
- No secret reads, edits, rotations or copies.
- No live Paystack transaction, webhook, refund or payment activation.
- No live database migration, migration-history rewrite, reset or blind `db push`.
- No production deployment, merge, PR approval or branch reset.
- No speculative email, customer upload, monitoring vendor, R2, or other paid infrastructure implementation.

### Updated next execution order
1. Resolve historical Supabase migration-source reconciliation and exact live schema mapping before further live schema work.
2. Verify owner admin login and protected API access.
3. Establish/verify isolated staging database and prove Preview-to-staging routing.
4. Complete deployed Paystack sandbox lifecycle and manual invoice confirmation tests; keep live payments disabled.
5. Implement independent encrypted backups with daily 30-day/monthly 12-month retention; test restore in isolation with explicit owner approval.
6. Define free-platform monitoring and owner-only critical alert delivery.
7. Verify domain ownership/DNS/HTTPS, deployed commits and rollback procedures.
8. Add npm lockfile and deterministic `npm ci` workflow in a separate change.
9. Reassess hosting upgrades only at the commercial production gate and with explicit cost approval.
10. Recover Stage 9's actual approved scope; do not infer it from infrastructure material.

**Audit conclusion:** the supplied report largely formalizes an architecture already present in the project. Its useful new contribution is the explicit operational gap list, especially staging database isolation, independent backup/restore, alert delivery, domain/provider verification and deterministic dependency installation. Existing owner decisions remain authoritative where the report differs. Reevizit is still not production-ready; V2 remains the accepted product baseline.
