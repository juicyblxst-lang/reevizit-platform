# LIVE production acceptance matrix

**Baseline:** 9 December 2026.  
**Status:** Production service deployments exist, but the feature application release and real-money acceptance have not been demonstrated.

| Component / scenario | LIVE status | Required evidence |
|---|---|---|
| Production API deployment | CURRENT MAIN DEPLOYMENT VERIFIED; FEATURE RELEASE NOT PROMOTED | Render deployment `dep-dcckfprtqb8s73bbc720`, docs-only commit `438b1082`; feature application code remains on prior main baseline |
| Production website deployment | CURRENT MAIN DEPLOYMENT VERIFIED; FEATURE UI NOT PROMOTED | Vercel deployment `dpl_JA5ewCwQEkruDSVtDxhmaxqp9A8k`, docs-only commit `438b1082` |
| Frontend-to-production-API routing | Previously reported configured; refresh required | Confirm production URL and successful API request |
| Production database schema | RELEASE COMPATIBILITY NOT VERIFIED | Exact migration inventory and schema comparison |
| Owner admin sign-in and protected API | NOT VERIFIED | Successful login, session and authorization tests |
| Live Paystack mode and key configuration | BLOCKED / NOT CONFIGURED | Production Render variable audit found `PAYSTACK_MODE`, `PAYSTACK_LIVE_ENABLED`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_CALLBACK_URL` and `PAYSTACK_WEBHOOK_SECRET` absent |
| Live webhook signing secret | BLOCKED / NOT CONFIGURED | `PAYSTACK_WEBHOOK_SECRET` absent in production Render |
| Live checkout initialization | NOT RUN | Paystack live initialization evidence |
| Real customer payment | NOT RUN | One small, legitimate owner-controlled NGN transaction |
| Callback verification | NOT RUN | Verified provider transaction |
| Signed webhook delivery | NOT RUN | Provider dashboard delivery and successful API response |
| Duplicate webhook idempotency | NOT RUN IN LIVE | Replayed same provider event creates no duplicate records |
| Receipt generation | NOT RUN IN LIVE | Production receipt number and download |
| Double-entry journal posting | NOT RUN IN LIVE | Exactly one balanced live journal |
| TEST/LIVE accounting separation | TEST side verified; production behavior not yet observed | Confirm live summary excludes all test records |
| New catalogue prices | DATABASE PASS; FRONTEND RELEASE PENDING | Shared Supabase migration `20261209122150` applied; direct SQL verified. Feature UI not yet promoted |
| Curated package totals | DATABASE PASS; FRONTEND RELEASE PENDING | Shared Supabase verified: E-commerce $1,574.10; Full Web $2,024.10–$2,475 |
| App & Product Launch Kit hidden | FEATURE PREVIEW ONLY | Hidden by feature frontend; database row remains published and production frontend has not been promoted |
| Service page back-button spacing | FEATURE PREVIEW BUILD READY; VISUAL ACCEPTANCE PENDING | Code in Vercel preview; desktop/tablet/mobile visual review not yet recorded |
| Payment confirmation layout | FEATURE PREVIEW BUILD READY; VISUAL ACCEPTANCE PENDING | CSS implementation included in preview; visual review not yet recorded |
| Orange Reevizit favicon | Source asset exists; production browser display not rechecked | Inspect production browser tab and deployed icon response |
| Settlement sync / bank matching | DEFERRED | Separate operational workstream; not part of this immediate launch gate |
| Independent backup and restore | NOT VERIFIED | Automated backup and isolated restore evidence |
| Critical alert delivery | NOT VERIFIED | Owner-directed alert test |

## Release decision

Do not mark a row passed because its TEST equivalent passed. Every LIVE row requires production-specific evidence. Record the production commit, schema/migration version, provider references and observation timestamp when each item is accepted.

## 9 December execution update

The catalogue data migration was applied to the shared Supabase project and its rows were directly verified. The Vercel feature preview build is READY, but the production frontend still runs the earlier application code. Production Paystack configuration remains absent. The first live payment must wait until the required production variables are configured and startup validation passes.
