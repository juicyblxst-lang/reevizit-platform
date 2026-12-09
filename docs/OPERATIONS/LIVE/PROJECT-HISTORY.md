# LIVE production history

**Baseline date:** 9 December 2026  
**Production branch:** `main`  
**Last supplied production snapshot:** Render/Vercel production on abbreviated commit `8613b13a`.  
**Release candidate:** `feature/branding-catalogue`; PR #1 Draft and unmerged.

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

No verified promotion of the 9 December feature application release candidate is recorded here. Documentation-only commits have reached `main`; the application feature branch remains unmerged. No live Paystack charge is recorded. The first production release and controlled live-payment acceptance must be appended with exact deployment commit IDs, migration versions, provider transaction/receipt references and post-deployment checks.

## Change log

### 2026-12-09 — initial production baseline
- Captured the production state from the supplied full release audit.
- Confirmed that feature engineering history and production deployment history are separate records.
- No production settings, credentials, database rows or deployments were changed by creating this document.

### 2026-12-09 — documentation-only production updates
- `main` advanced to `438b108217619a3a58c784cc30ca471427d018d7` with TEST/LIVE operating documentation only.
- Render production deployment `dep-dcckfprtqb8s73bbc720` and Vercel production deployment `dpl_JA5ewCwQEkruDSVtDxhmaxqp9A8k` are READY/live on that docs-only commit.
- No feature application code, live Paystack credentials or live payment activity was promoted by these commits.
