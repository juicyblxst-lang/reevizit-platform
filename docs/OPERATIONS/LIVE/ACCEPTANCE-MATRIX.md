# LIVE production acceptance matrix

**Baseline:** 9 December 2026.  
**Status:** Production release and real-money acceptance have not been demonstrated in the supplied audit.

| Component / scenario | LIVE status | Required evidence |
|---|---|---|
| Production API deployment | NOT VERIFIED FOR RELEASE CANDIDATE | Render deployment ID, exact commit and health check |
| Production website deployment | NOT VERIFIED FOR RELEASE CANDIDATE | Vercel deployment ID, exact commit and smoke test |
| Frontend-to-production-API routing | Previously reported configured; refresh required | Confirm production URL and successful API request |
| Production database schema | RELEASE COMPATIBILITY NOT VERIFIED | Exact migration inventory and schema comparison |
| Owner admin sign-in and protected API | NOT VERIFIED | Successful login, session and authorization tests |
| Live Paystack mode and key configuration | NOT CONFIGURED IN LAST AUDIT | Variable presence/prefix validation in production secret manager |
| Live webhook signing secret | NOT CONFIGURED IN LAST AUDIT | Timestamped signature verification using live webhook |
| Live checkout initialization | NOT RUN | Paystack live initialization evidence |
| Real customer payment | NOT RUN | One small, legitimate owner-controlled NGN transaction |
| Callback verification | NOT RUN | Verified provider transaction |
| Signed webhook delivery | NOT RUN | Provider dashboard delivery and successful API response |
| Duplicate webhook idempotency | NOT RUN IN LIVE | Replayed same provider event creates no duplicate records |
| Receipt generation | NOT RUN IN LIVE | Production receipt number and download |
| Double-entry journal posting | NOT RUN IN LIVE | Exactly one balanced live journal |
| TEST/LIVE accounting separation | TEST side verified; production behavior not yet observed | Confirm live summary excludes all test records |
| New catalogue prices | PENDING RELEASE | Production database migration and website verification |
| Curated package totals | PENDING RELEASE | Verify both package totals after migration |
| App & Product Launch Kit hidden | PENDING RELEASE | Verify production public catalogue |
| Service page back-button spacing | PENDING RELEASE | Desktop/tablet/mobile visual acceptance |
| Payment confirmation layout | PENDING RELEASE | Receipt, back control and action buttons across breakpoints |
| Orange Reevizit favicon | Source asset exists; production browser display not rechecked | Inspect production browser tab and deployed icon response |
| Settlement sync / bank matching | DEFERRED | Separate operational workstream; not part of this immediate launch gate |
| Independent backup and restore | NOT VERIFIED | Automated backup and isolated restore evidence |
| Critical alert delivery | NOT VERIFIED | Owner-directed alert test |

## Release decision

Do not mark a row passed because its TEST equivalent passed. Every LIVE row requires production-specific evidence. Record the production commit, schema/migration version, provider references and observation timestamp when each item is accepted.
