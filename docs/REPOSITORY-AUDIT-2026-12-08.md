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
