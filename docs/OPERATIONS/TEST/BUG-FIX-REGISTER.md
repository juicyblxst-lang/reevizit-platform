# Reevizit bug, correction and hardening register

**Branch:** `main` + `feature/branding-catalogue` (reconciled)  
**Audited head:** `9111a8e403235c498632c7d1970e319afd8a9dd1`  
**History coverage:** 1105 commits across the complete branch ancestry, 2026-12-04T15:55:33Z through 2026-12-09T12:35:27Z UTC.  
**Commit-subject matches:** 267 corrective/hardening commits indexed in `BUG-FIX-REGISTER.csv`.

This is a searchable index of commits whose subjects indicate a fix, correction, repair, prevention, hardening, restriction, recovery, or similar corrective change. It preserves the exact commit SHA, date and subject. It is **not** a claim that every commit subject contains a complete root-cause analysis. Detailed cause, affected code, reproduction, resolution and verification are recorded in the corresponding tests, migrations, acceptance reports and commit diffs where available. Where those records do not state a cause, this register does not invent one.

## Commit-derived categories

- **Operations / Other:** 73 commits
- **Payments / Paystack:** 59 commits
- **Accounting / Finance:** 36 commits
- **Catalogue / Commercial:** 34 commits
- **Database / Migrations:** 27 commits
- **CI / Deployment:** 13 commits
- **Inquiry / Quote / Checkout:** 9 commits
- **Frontend / UI:** 7 commits
- **Authentication / Security:** 7 commits

## Known high-impact defect and correction summaries

| Area | Identified defect / risk | Recorded correction |
|---|---|---|
| Catalogue selection | Package-included services could be counted twice in selected totals | Exclude included service IDs from duplicate selection totals |
| Catalogue pricing | Curated package totals could drift from included service prices | Calculate separate totals and savings from included service prices; update package totals after price changes |
| Checkout | Payment could be initiated without valid provider configuration or current consent | Keep provider action gated by configuration; validate email and current versioned commitment acceptance |
| Payment confirmation | Redirect alone must not be treated as proof of payment | Confirm only from verified/reconciled provider and ledger state |
| Payment retry | Reprocessing could create duplicate payment, receipt or journal records | Validate original payment/receipt and enforce idempotent source/event processing |
| Settlement accounting | Trigger and RPC could both post the same settlement journal | Keep a single canonical journal writer and assert exactly one enabled posting trigger |
| Settlement sync | History index assumed a different shape than the API returned | Build indexes from the returned arrays and add regression tests |
| Generated invoice | Generated invoice total was not preserved correctly in a checkout path | Add forward-only invoice-total correction and lifecycle coverage |
| Inquiry abuse | Process-local rate limiting did not coordinate across API instances | Use atomic PostgreSQL sliding-window rate limiting and fail closed |
| SQL/migrations | Several migration blocks, quoting and fixture updates had syntax/ordering defects | Correct delimiters/terminators, use isolated PostgreSQL CI and retain forward-only migration history |
| Environment isolation | TEST and LIVE records or provider identifiers could be mixed | Add immutable environment provenance and scope records, queries, reports, exports, events and idempotency keys |
| Refund scope | Earlier refund functionality conflicted with the final owner decision | Remove website refund routes, schema, UI, reports and processing; exceptional refunds remain manual outside Reevizit |
| Frontend CSS | Autoprefixer warned that `align-items: end` had mixed support | Replace with `align-items: flex-end`; the latest Vercel preview build completed without those warnings |

## Evidence boundaries

- CI pass confirms the tested code/migration paths in that run, not every live provider behavior.
- The sandbox signed webhook, duplicate event and controlled rollback/retry evidence is recorded in `docs/OPERATIONS/TEST/README.md`.
- A controlled database rollback/retry is not proof of Paystack automatic HTTP retry.
- The catalogue price migrations are applied to the shared Supabase project; catalogue rows are not separately TEST/LIVE isolated.
- Production Paystack configuration and release promotion are owner-confirmed; live API authentication, signed webhook delivery and the first owner-controlled live NGN transaction remain pending.


## Additional verified correction — 9 December 2026

| Area | Identified defect / risk | Recorded correction |
|---|---|---|
| Payment confirmation UI | JSX used `checkout-confirmation-actions`, while the responsive stylesheet targets `payment-confirmation-actions`; the intended grid and breakpoints therefore did not apply to the receipt/WhatsApp controls. | Aligned the JSX class to the existing CSS selector. The existing two-column layout and narrow-screen single-column breakpoint are preserved; no page redesign. |

The main callback correction `61763e19` also ensures admin consultation top-up and invoice payment initialization pass the configured callback URL, matching public checkout.
