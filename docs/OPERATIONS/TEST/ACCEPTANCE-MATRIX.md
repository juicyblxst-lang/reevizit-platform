# TEST acceptance matrix

**As of:** 9 December 2026
**Application code change:** catalogue/UI release plus production callback correction `61763e19`; receipt-action selector correction is included in the reconciliation merge.
**GitHub Actions:** [run 48300633480](https://github.com/juicyblxst-lang/reevizit-platform/actions/runs/48300633480) and [run 48300965365](https://github.com/juicyblxst-lang/reevizit-platform/actions/runs/48300965365) passed; post-merge [run 48302830269](https://github.com/juicyblxst-lang/reevizit-platform/actions/runs/48302830269) also passed.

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
| Feature Vercel preview build | PASS | Preview was READY; feature code subsequently merged and deployed to production |
| Production Render API deployment | PASS | `dep-dcckl749v7es73as7670` live on merge commit `2229a70d`; build and startup logs verified |
| Production Vercel website deployment | PASS | `dpl_8H1UjiuniHVYWAzG5TNb6p4cqN6A` READY on merge commit `2229a70d` |
| Production post-merge CI | PASS | GitHub Actions run `48302830269` completed successfully |
| Production checkout / live webhook | BLOCKED | Production Render is missing `PAYSTACK_MODE`, `PAYSTACK_LIVE_ENABLED`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_CALLBACK_URL` and `PAYSTACK_WEBHOOK_SECRET` |
| Production admin login and protected access | NOT VERIFIED | Release gate from the supplied production audit |
| Independent backup and isolated restore | NOT VERIFIED | Backup runbook exists; automated independent restore evidence remains outstanding |
| Critical alert delivery | NOT VERIFIED | Operational readiness item remains open |

## Important environment boundary

The feature Render service and production Render service are separate, and Vercel has preview/production environments. However, the supplied audit identifies one Supabase project shared by multiple applications/environments. Payment and accounting rows have explicit `test` / `live` provenance and are filtered accordingly; catalogue records are not yet proven to have separate TEST/LIVE copies.

Therefore:
- Do not claim the whole project is physically isolated.
- Do not apply the catalogue migration to the shared Supabase project until its impact on production catalogue reads is understood and the release sequence is approved.
- The catalogue migration has now been applied to the shared Supabase project. Catalogue data is not independently isolated between TEST and LIVE; only financial records have explicit environment separation. The feature release has been promoted to production. Production Paystack remains in explicit test mode until live credentials and callback/webhook configuration are supplied.

## Post-merge production evidence — 9 December 2026

- Production Render API and Vercel frontend are deployed on merge commit `2229a70d36e9a58c32aa8bf3d81f77a8eb2a7fea`.
- Post-merge GitHub Actions run `48302830269` passed.
- Production DB query returned TEST: 17 payments, 17 events, 17 receipts, 3 journals; LIVE: zero in all four tables.
- All 3 posted TEST journals balance: debit 62,400.00 = credit 62,400.00; no unbalanced posted journals.


## Reconciled release checks — 9 December 2026

- Main CI run [48305470602](https://github.com/juicyblxst-lang/reevizit-platform/actions/runs/48305470602) passed on commit `61763e19` before the final receipt-action class correction; the reconciliation merge requires its own CI result.
- The receipt PDF and WhatsApp actions are rendered after the receipt. The JSX class now matches the responsive CSS selector; automated verification is pending the reconciliation CI run, and visual acceptance remains separate.
- The published payment-verification service is accepted by the checkout RPC only when published. Its current 10% commitment calculates to ₦500 using the recorded FX rate and existing NGN rounding rule.
- Catalogue rows are shared between TEST and LIVE. Financial/payment rows are environment-scoped. TEST snapshot: 17 payments, 17 events, 17 receipts, 3 posted journals; LIVE: zero across those tables.
- Future category dropdown remains unimplemented by approval boundary.


## Reconciled code and data evidence — 9 December 2026

- Receipt-action JSX now matches the responsive stylesheet selector `payment-confirmation-actions`; CI result for merge `9111a8e403235c498632c7d1970e319afd8a9dd1` is recorded after its run completes.
- Published service `production-payment-verification` is eligible for checkout. Current 10% NGN commitment rounds to ₦500 from the recorded FX rate.
- Shared catalogue data is visible to TEST and LIVE. Payment/accounting data remains environment-scoped: TEST 17 payments/events/receipts and 3 posted journals; LIVE zero.


## LIVE transaction evidence and mobile review — 9 December 2026

- Production LIVE payment/event/receipt/journal counts are no longer zero. The first NGN 500 transaction has one confirmed payment, one signed/processed webhook event, one receipt and one posted balanced journal; see `docs/OPERATIONS/LIVE/ACCEPTANCE-MATRIX.md`.
- TEST records remain environment-scoped and unchanged by the LIVE transaction.
- Source review confirms existing mobile breakpoints for catalogue single-column cards, sticky selection bar safe-area spacing, stacked checkout, consent dialog, payment confirmation and narrow-screen receipt actions. Device-level visual acceptance remains outstanding.
- A conventional ICO favicon fallback and cache-busted metadata are added in the follow-up release.
