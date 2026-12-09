# LIVE production history

**Baseline date:** 9 December 2026  
**Production branch:** `main`  
**Production release:** PR #1 merged to `main` at `2229a70d36e9a58c32aa8bf3d81f77a8eb2a7fea` on 9 December 2026.

## Relationship to TEST engineering history

The complete shared product engineering history is maintained in [TEST/PROJECT-HISTORY.md](../TEST/PROJECT-HISTORY.md), with the 1,043-commit source index in [TEST/GIT-COMMIT-INDEX.csv](../TEST/GIT-COMMIT-INDEX.csv). That history describes what was implemented in source control; it does not mean every commit was deployed to production.

This LIVE history records only what actually reached production, the production-specific configuration and real customer-facing outcomes.

## Production baseline

The supplied 9 December release audit recorded:
- Production Render API still running the older `main` deployment.
- Production Vercel website still on `main`.
- PR #1 remained Draft, open and unmerged.
- No production Paystack mode, secret key, callback URL or webhook secret configured at that audit.
- No live payment activity.
- No new feature-branch code or catalogue migration promoted.

## Production history to date

The 9 December feature application release has been promoted. No live Paystack charge is recorded. Controlled live-payment acceptance remains blocked pending production credentials and provider setup.

## Change log

### 2026-12-09 — initial production baseline
- Captured the production state from the supplied full release audit.
- Confirmed that feature engineering history and production deployment history are separate records.
- No production settings, credentials, database rows or deployments were changed by creating this document.

### 2026-12-09 — documentation-only production updates
- `main` advanced to `438b108217619a3a58c784cc30ca471427d018d7` with TEST/LIVE operating documentation only.
- Render production deployment `dep-dcckfprtqb8s73bbc720` and Vercel production deployment `dpl_JA5ewCwQEkruDSVtDxhmaxqp9A8k` are READY/live on that docs-only commit.
- No feature application code, live Paystack credentials or live payment activity was promoted by these commits.

### 2026-12-09 — feature release promoted
- PR #1 merged to `main`; merge commit `2229a70d36e9a58c32aa8bf3d81f77a8eb2a7fea`.
- Render production deployment `dep-dcckl749v7es73as7670` went live on the merge commit. Build succeeded and API startup logs confirmed listening on port 10000.
- Vercel production deployment `dpl_8H1UjiuniHVYWAzG5TNb6p4cqN6A` reached READY on the same merge commit and attached the `reevizit.vercel.app` production alias.
- GitHub post-merge workflow run `48302830269` passed.
- Production Paystack configuration is held safely in test mode with live opt-in false; live secrets and a live payment are not yet recorded.
