# LIVE deployment log

| Date | Surface | Production version | Result | Evidence status |
|---|---|---|---|---|
| 9 Dec 2026 | Render production API | Service `reevizit-api`; deployment `dep-dcckl749v7es73as7670`; commit `2229a70d36e9a58c32aa8bf3d81f77a8eb2a7fea` | LIVE; build succeeded, server started and Render reported service live | Deployment event + startup logs verified |
| 9 Dec 2026 | Render safe-mode configuration | Deployment `dep-dcckm1u8bjmc73fu5g4g` on same commit | LIVE; explicit `PAYSTACK_MODE=test`, `PAYSTACK_LIVE_ENABLED=false` now active while live secrets are unavailable | Render deployment record and variable-name audit verified |
| 9 Dec 2026 | Vercel production website | Deployment `dpl_8H1UjiuniHVYWAzG5TNb6p4cqN6A`; commit `2229a70d36e9a58c32aa8bf3d81f77a8eb2a7fea` | READY; production aliases attached | Vercel deployment record verified |
| 9 Dec 2026 | Paystack production configuration | `PAYSTACK_MODE=test`, `PAYSTACK_LIVE_ENABLED=false`; live key, callback URL and webhook secret remain absent | Safely locked in test mode; live activation blocked | Render variable-name audit verified; no secret values read |
| 9 Dec 2026 | Live payment activity | 0 live payment rows at catalogue migration verification snapshot | No live charge recorded | Direct Supabase query verified |

## Production deployment procedure

For every production promotion, append:
- Release date/time and operator.
- Approved PR and merge commit.
- Render service, deployment ID, exact commit, health status.
- Vercel project, deployment ID, exact commit, readiness status.
- Production API base URL and frontend routing verification.
- Supabase migration versions applied and post-migration checks.
- Paystack mode and variable presence (never secret values).
- Webhook URL and signature verification result.
- Smoke-test and first-payment evidence.
- Rollback target and recovery outcome.

A successful TEST deployment or CI run must never be entered as a LIVE deployment. The catalogue migration `20261209122150_update_catalogue_pricing_and_curated_combinations.sql` was applied to the shared Supabase project as migration version `20261209122150`. This is a shared catalogue-data change, not a feature application deployment. The feature frontend has since been merged and deployed to production.

## 9 December 2026 — catalogue data update and feature preview

- Shared Supabase catalogue migrations `20261209122150` and `20261209123051` applied and verified. The second correction ensures Logo Design ($99) and Logo & Visual Identity ($250) are fixed-price offers, while Website and E-commerce retain 'Starting from' labels. E-commerce / Full Web curated package totals were also verified.
- The feature Vercel preview deployment `dpl_GBbCvPxwmRmvsjAmmyCEqvnvrxGm` was READY before promotion; the feature code was subsequently merged and deployed to production at `dpl_2hbHVR838kNECZjKLrj49URrVoW8`.
- The feature Render API preview service remains separate from the production API.
- Production Render and Vercel are live on the merged feature application release. The latest Vercel production deployment is `dpl_2hbHVR838kNECZjKLrj49URrVoW8`, READY on `2dcfab6b` (the merged app release plus later operating-record updates).
- Live Paystack is intentionally held in test mode. `PAYSTACK_MODE=test` and `PAYSTACK_LIVE_ENABLED=false`; the live secret, callback and webhook signing secret are not present in the direct service variable listing. No live payment was initiated.

## 9 December 2026 — feature release promoted to production

- PR #1 merged to `main` at `2229a70d36e9a58c32aa8bf3d81f77a8eb2a7fea`.
- Post-merge GitHub Actions run `48302830269` completed successfully.
- Render production API deployment `dep-dcckl749v7es73as7670` is live on the merge commit. Build succeeded; logs confirm `npm run start:api`, API listening on port 10000, and Render reported the service live.
- Vercel production deployment `dpl_8H1UjiuniHVYWAzG5TNb6p4cqN6A` is READY on the same merge commit and owns the production alias `reevizit.vercel.app`.
- The new catalogue UI, hidden App & Product Launch Kit filter, responsive receipt CSS and back-button refinements are now in the production release. Manual cross-device visual review is still not evidenced by these deployment records.
- Direct Supabase queries: 17 TEST payments/events/receipts, 3 TEST journals, zero LIVE payments/events/receipts/journals. All 3 posted TEST journals balance: debits $62,400.00 equal credits $62,400.00; zero unbalanced posted journals.
- Production Render variables explicitly set to `PAYSTACK_MODE=test` and `PAYSTACK_LIVE_ENABLED=false` while live credentials are unavailable. No live payment was initiated.

## Vercel deployment control

- Repository config now sets `git.deploymentEnabled` to `false` for all branches. Git pushes no longer trigger Vercel Git deployments; production release is manual after CI and acceptance.
- Current Vercel production deployment: `dpl_2hbHVR838kNECZjKLrj49URrVoW8`, READY on `2dcfab6b7b1ca048df6b47bccae144467bb50af8`, alias `reevizit.vercel.app`.


## Reconciled LIVE release — 9 December 2026

| Surface | Target | Release status | Evidence boundary |
|---|---|---|---|
| Render production API | `reevizit-api`, reconciled main commit | Automatic deployment follows the main branch update; verify health and deployment ID before charge | No live transaction initiated |
| Vercel production website | `reevizit.vercel.app`, reconciled main commit | One manual production deployment after CI; automatic Git deployments disabled | Current READY deployment `dpl_2hbHVR838kNECZjKLrj49URrVoW8` on `2dcfab6b` |
| Paystack LIVE configuration | Live mode, `sk_live_`, separate `whsec_`, webhook endpoint | Owner-confirmed configured | Key authentication and signed live delivery not independently tested |
| First live transaction | Production Payment Verification service | Awaiting owner-controlled checkout | Expected NGN commitment ₦500 at current reference rate |


## Reconciled branch release — 9 December 2026

- Release merge: `9111a8e403235c498632c7d1970e319afd8a9dd1` (two parents: prior main and feature heads); both branch refs are advanced to the same descendant after the operating-record update.
- Render production service `reevizit-api` is expected to auto-deploy from main; verify the exact deployment ID, commit and health before the first charge.
- Vercel automatic Git deployments remain disabled. The only planned production build is a manual deployment from `9111a8e403235c498632c7d1970e319afd8a9dd1` after CI passes.
- Paystack LIVE configuration and webhook registration are owner-confirmed; API authentication and actual signed delivery remain unverified until a live event.


## First LIVE transaction and responsive follow-up — 9 December 2026

| Surface | Current result | Evidence |
|---|---|---|
| Render production API | LIVE on reconciled release | Production deployment `dep-dcclo3ks728c73eeq6og` |
| Vercel production | READY | Manual deployment `dpl_H4JMMe1FTAEc5n9NiLQTwrcjckKs`, alias `reevizit.vercel.app`, source commit `6938e1fa` |
| Paystack LIVE checkout | PASS | Real NGN 500 transaction, Paystack ID `6844362808` |
| LIVE webhook | PASS | Signed `charge.success` accepted and processed |
| Receipt + accounting | PASS | `RCT-2026-000047`, one posted balanced journal |
| Payout to bank | PENDING | Expected T+1 working day; inspect Paystack Payouts and bank credit |
| Favicon fallback | In progress | Conventional ICO + cache-busted metadata committed in follow-up release |
| Mobile visual QA | Pending | Responsive styles audited; no physical-device sign-off yet |


## First Working Version milestone — 9 December 2026

- Owner formally accepted Reevizit as its first working client-facing version.
- This marks the transition from build/launch preparation to an operating customer-facing business website.
- Official production customer URL: https://reevizit.vercel.app.
- First genuine LIVE transaction evidence is recorded in `docs/OPERATIONS/LIVE/ACCEPTANCE-MATRIX.md` and `docs/OPERATIONS/LIVE/PROJECT-HISTORY.md`.
- This milestone is an owner product acceptance, not a security sign-off or assertion that the entire internal operating system is complete.
- Security review/hardening is the next dedicated phase. Admin and internal operational tooling are deliberately deferred to a later phase.
- Keep remaining assurance items visible: duplicate webhook replay, retry-failure behavior, settlement/bank reconciliation, refund/chargeback lifecycle, backup/restore and alerts, real-device mobile QA, favicon visual confirmation, and decision on the temporary verification catalogue entry.
- Subsequent changes should preserve this accepted working baseline and be recorded as new dated milestones rather than overwriting this milestone.
