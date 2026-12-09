# TEST acceptance matrix

**As of:** 9 December 2026
**Application code change:** `7424d2731f1c11bd970b4a46290c7904dfff4154` (catalogue prices); documentation/migration filename changes follow.
**GitHub Actions:** [run 48300633480](https://github.com/juicyblxst-lang/reevizit-platform/actions/runs/48300633480) — both jobs passed; [run 48300965365](https://github.com/juicyblxst-lang/reevizit-platform/actions/runs/48300965365) — both jobs passed on the subsequent documentation update.

| Component / scenario | Result | Evidence / boundary |
|---|---|---|
| API syntax | PASS | CI run 48300022067 |
| API automated tests | PASS | CI run 48300022067 |
| Web production build | PASS | CI run 48300022067 |
| Public build secret scan | PASS | CI run 48300022067 |
| PostgreSQL 17 isolated database startup | PASS | CI run 48300022067 |
| Schema-only Reevizit baseline restore | PASS | CI run 48300022067 |
| Ordered December 7–9 migrations | PASS | CI run 48300022067; includes catalogue price migration |
| Accounting invariants | PASS | CI run 48300022067 |
| Financial lifecycle SQL | PASS | CI run 48300022067 |
| Paystack owner-confirmation lifecycle SQL | PASS | CI run 48300022067 |
| Inquiry rate-limit integration | PASS | CI run 48300022067 |
| Commercial audit atomicity | PASS | CI run 48300022067 |
| Document numbering concurrency | PASS | CI run 48300022067 |
| Quote revision concurrency | PASS | CI run 48300022067 |
| Private project note access | PASS | CI run 48300022067 |
| Reevizit reference sequence privileges | PASS | CI run 48300022067 |
| Daily reconciliation / quote-expiry scheduling checks | PASS | CI run 48300022067 |
| Real Paystack sandbox checkout | PASS | Owner-supplied dashboard and API evidence; ₦20,800 transaction |
| Real Paystack signed webhook delivery | PASS | Paystack dashboard delivery HTTP 200; signature valid; payment confirmed |
| Duplicate webhook replay | PASS | Exact event replay returned `duplicate_event`; no duplicate payment/event/receipt/journal |
| Controlled rollback-and-retry | PASS | Same event recovered after rollback; exactly-once financial records |
| Paystack automatic retry after actual HTTP 503 | NOT VERIFIED | Controlled rollback test is not the same as provider automatic retry |
| Actual Paystack sandbox settlement ingestion | NOT VERIFIED / DEFERRED | Admin settlement-sync task was explicitly left out of scope |
| Actual bank statement settlement match | NOT VERIFIED | No real provider settlement evidence in the supplied audit |
| New catalogue migration on shared Supabase | PASS | Applied as version `20261209122150`; direct SQL verified service prices and package totals |
| Feature Vercel preview build | PASS | Deployment `dpl_GBbCvPxwmRmvsjAmmyCEqvnvrxGm` READY on commit `ffb8a6a1`; manual visual acceptance still outstanding because preview is SSO-protected |
| Production checkout / live webhook | BLOCKED | Production Render is missing `PAYSTACK_MODE`, `PAYSTACK_LIVE_ENABLED`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_CALLBACK_URL` and `PAYSTACK_WEBHOOK_SECRET` |
| Production admin login and protected access | NOT VERIFIED | Release gate from the supplied production audit |
| Independent backup and isolated restore | NOT VERIFIED | Backup runbook exists; automated independent restore evidence remains outstanding |
| Critical alert delivery | NOT VERIFIED | Operational readiness item remains open |

## Important environment boundary

The feature Render service and production Render service are separate, and Vercel has preview/production environments. However, the supplied audit identifies one Supabase project shared by multiple applications/environments. Payment and accounting rows have explicit `test` / `live` provenance and are filtered accordingly; catalogue records are not yet proven to have separate TEST/LIVE copies.

Therefore:
- Do not claim the whole project is physically isolated.
- Do not apply the catalogue migration to the shared Supabase project until its impact on production catalogue reads is understood and the release sequence is approved.
- The catalogue migration has now been applied to the shared Supabase project. Catalogue data is not independently isolated between TEST and LIVE; only financial records have explicit environment separation.
