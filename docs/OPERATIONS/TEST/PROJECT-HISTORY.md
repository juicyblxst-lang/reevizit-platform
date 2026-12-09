# Reevizit project history and engineering change audit

**Audit date:** 9 December 2026  
**Repository:** `juicyblxst-lang/reevizit-platform`  
**Audited ref:** `main` + `feature/branding-catalogue` (reconciled)  
**Audited head at reconciliation:** `9111a8e403235c498632c7d1970e319afd8a9dd1` (two-parent merge preserving both branch histories).  
**Git history inspected:** 1105 commits across the union of `main` and `feature/branding-catalogue` ancestry through `9111a8e403235c498632c7d1970e319afd8a9dd1`, from 2026-12-04T15:55:33Z through 2026-12-09T13:46:59Z UTC. PR #1 was merged at `2229a70d36e9a58c32aa8bf3d81f77a8eb2a7fea`.  
**Complete commit index:** [GIT-COMMIT-INDEX.csv](./GIT-COMMIT-INDEX.csv) contains the exact commit timestamp, SHA and subject for every commit in the inspected branch ancestry. The [bug-fix register](./BUG-FIX-REGISTER.md) indexes 265 corrective/hardening commit subjects.

This file is a chronological audit of the repository history, not a claim that every runtime behavior has been re-executed. For test outcomes and runtime evidence, use [TEST/README.md](./README.md) and the linked acceptance reports. The source-of-truth commit list is the CSV index.

## 0. 4 December — repository and product foundation

The first commits initialized the Reevizit platform, established the Node workspace structure, API and Next.js web application, shared package, environment examples, initial Stage 1 verification checklist, Stage 2 public-site structure, shared brand configuration and responsive visual foundation. These are the first recorded implementation artifacts in the inspected Git history.

## 1. 5 December — catalogue, inquiry and checkout foundations

On 5 December, work expanded into package-selection validation and persistence. The subsequent work established:

- Shared contracts and validation for service/package selections.
- Persistence of selected packages with public inquiries and package snapshots.
- Division-level packages and catalogue administration.
- 10% curated-package discount logic and calculated pricing.
- NFEM reference-rate ingestion for USD/NGN display.
- Public service selection routed into consultation checkout.
- Checkout selection and commitment-fee summary.
- Public consultation invoice and payment-attempt database RPC.
- Paystack checkout initialization, verification endpoints and callback URL.
- Payment confirmation screen and a rule that confirmation must rely on recorded/verified payment state.
- Email validation and protection against counting package-included services twice.

Catalogue schema history in this period also introduced Design/Technology services, public category metadata, exclusions, curated package records and archive behavior for superseded entries.

## 2. 6 December — receipt, payment confirmation and accounting foundation

The history records:

- Verified consultation receipt details and official receipt numbering.
- Selected services/packages included in payment details and customer handoff.
- Customer email passed into Paystack initialization.
- Consultation commitment credit shown in the receipt/confirmation flow.
- Payment and receipt linkage to the double-entry ledger.
- Manual payment and settlement reconciliation workflows.
- Duplicate/excess settlement allocation protections.
- Paystack settlement capture in finance administration.
- Currency-aware checkout, 10% commitment display and selected currency carried into checkout.
- Explicit consent required before commitment payment.
- Focused payment-confirmation layout and checkout simplification.

## 3. 7 December — accounting lifecycle, controls and payment acceptance

The history records substantial work across the finance and operational lifecycle:

- Receipt retry validation and reconciliation of verified receipts.
- Held-fund allocations and consultation commitment overpayment handling.
- Bank statement import restrictions and matching controls.
- Paystack underpayment top-up rules.
- Settlement ingestion, cash-flow accounting, settlement exceptions and review controls.
- Settlement date validation and persistence of provider/API failures.
- Paystack webhook lifecycle exercised in database integration tests.
- Checkout commitment consent and versioned acceptance evidence.
- Shared inquiry rate limiting implemented through PostgreSQL and tested.
- Paystack sandbox-mode enforcement.
- Owner-confirmation workflow for Paystack invoice payments.
- Pending webhook evidence separated from immutable posted financial history.
- Transactional RPC wrappers for catalogue CRUD and audit-event atomicity.
- Catalogue approval/editability and continued public catalogue refinements.

Some earlier commits implemented refund controls because the business rule had not yet been finalized. Those historical changes are superseded by the explicit owner decision recorded on 9 December: **Reevizit has no website refund functionality. Any exceptional refund is handled manually outside Reevizit.**

## 4. 8 December — release infrastructure, production signing and corrections

The history records:

- Checkout copy and mobile experience refinements.
- Checkout consent moved to a viewport-level modal and included in database CI.
- Explicit Reevizit favicon asset and browser metadata registration.
- Infrastructure gates added to release readiness.
- Pre-live-payment finance/checkout snapshot and Paystack live-mode safety gate.
- Strict Paystack test/live domain parsing.
- Modern timestamped Paystack signature verification required in live mode.
- Shared Supabase backup runbook.
- Duplicate Paystack settlement journal posting defect corrected.
- Paystack verification status classification and reversed-status manual-review handling.
- Admin authentication cookie handling correction.

## 5. 9 December — migration repair, no-refund boundary and environment separation

The history and supplied execution handoff record:

- Forward-only migration-history alignment: 54 source-version entries added, 104 original ledger entries preserved, no original entries deleted, and 56/56 retained source versions aligned at the time of that repair.
- A migration-history strategy and execution evidence saved in the repository.
- Obsolete refund-policy rollback migration removed from the active forward path.
- Website refund workflows removed: schema, RPCs, triggers, task types, API routes, webhook processing, reporting, exports and UI controls.
- Accounting acceptance checks and Paystack lifecycle tests.
- Paystack sandbox/live environment separation across payments, events, receipts, journals, settlements, expenses, allocations, statement matching, finance reports, exports, reconciliation and owner-confirmation queues.
- Environment provenance made immutable and scoped provider identifiers made environment-specific.
- Existing sandbox records classified as TEST without rewriting posted journal lines or financial amounts.
- Live finance reports verified to exclude sandbox activity.
- Database and SQL test corrections for environment-specific functions, constraints, fixtures, transaction wrappers and migration quoting.
- Final feature-line Stage 8 status reconciled.

The handoff reports 17 test payments, 17 events, 17 receipts, 3 test journal entries and 6 journal lines at its latest full audit snapshot, with zero live payment/journal activity and zero unbalanced posted journals. It also records a successful ₦20,800 sandbox checkout, signed Paystack webhook, duplicate-event rejection and controlled rollback/retry recovery.

### Migration-history discrepancy retained

The latest direct migration inventory after the catalogue migrations records 165 rows total (161 Reevizit and four other-app rows), 19 named repeated logical names (23 extra rows), and 59 unnamed version records. Earlier counts of 103/163 are historical snapshots. Preserve provenance; do not delete rows or make the count look tidy. See the migration repair strategy and current release audit.

## 6. 9 December — owner-requested catalogue/UI changes in this commit

The latest changes in the audited head implement:

- Starting-price display support for catalogue service cards and service detail pages.
- Public UI filtering for App & Product Launch Kit without deleting its underlying record.
- Better spacing for the service-list back control.
- Payment-confirmation back control aligned with the receipt card.
- Responsive receipt details and Download receipt / Continue to WhatsApp actions.
- New TEST/LIVE operating records and this commit-history index.
- Forward-only catalogue migrations for the approved prices and curated-combination totals were applied to the shared Supabase project as versions `20261209122150` and `20261209123051` and verified with direct SQL.
- The migration manager assigned ledger version `20261209122150` at execution; the source migration file was renamed to match this version. It was executed after `20261209180000` even though the generated version sorts earlier. The corrective note migration is recorded as `20261209123051`. Retain the explicit execution record rather than replaying history.
- A Vercel preview build completed READY on feature code commit `ffb8a6a1`; the production frontend remains on the earlier application code.

## 7. Defects and corrections identifiable in repository history

The commit history explicitly identifies and records corrections including:

| Area | Defect / risk | Recorded correction |
|---|---|---|
| Catalogue | Package inclusions could be counted again as separate selected services | Exclude included service IDs from duplicate selection totals |
| Catalogue pricing | Package discounts and included service prices could drift | Calculate package savings from current service prices and persist calculated package price |
| Checkout | Payment action could appear usable without provider configuration | Keep payment action disabled until credentials are configured |
| Checkout | Invalid customer email could reach initialization | Add checkout email validation |
| Payment confirmation | Confirmation must not be inferred from redirect alone | Confirm from verified/reconciled payment state and return receipt details |
| Payment retry | Retry must not duplicate or lose receipt/payment state | Validate original payment/receipt and test idempotency |
| Settlement sync | Loaded settlement history was an array but index construction expected a different shape | Build indexes from loaded arrays and add regression coverage |
| Settlement accounting | Trigger and RPC could both post the same settlement journal | Keep one canonical journal writer |
| Generated invoice | Generated invoice total migration/function path needed correction | Fix generated invoice total and add lifecycle coverage |
| Inquiry abuse | Process-local rate limiting would not coordinate across API instances | Replace with atomic PostgreSQL sliding-window rate limiting |
| Admin auth | Malformed cookies could break authentication parsing | Tolerate malformed cookies safely |
| SQL/migrations | Several DO blocks, quoting and function patches had syntax/fixture issues | Correct delimiters/terminators and retain database CI checks |
| Environment isolation | Shared TEST/LIVE records or provider IDs could cross-contaminate | Environment-tag records, enforce immutable provenance and scope queries/identifiers |
| Refund scope | Earlier refund functionality conflicted with final owner decision | Remove active website refund functionality; manual handling remains outside website |

The table is intentionally limited to defects identifiable from commit subjects and the supplied handoff. For exact source lines, stack traces, reproduction steps and test output, consult the referenced PR diffs, tests and dated acceptance reports. Do not invent a root cause where the source record does not state one.

## 8. Current branch and release boundary

At the audited head:

- Branch: `feature/branding-catalogue`.
- PR #1: Draft, open, unmerged, targeting `main`.
- The catalogue/UI changes and new documentation are feature-branch changes only.
- No production merge, production deployment, live credential update or live charge was performed by this work.
- The catalogue migrations are source-controlled and have been applied to the shared Supabase project. Catalogue rows are shared by TEST and LIVE reads; they are not separately environment-tagged.
- CI was queued after the latest feature commit at the time of this record; the final result must be appended when GitHub reports completion.

## 9. Evidence hierarchy

When records disagree, use this order:

1. Current direct environment observation with timestamp and exact commit/schema version.
2. Provider delivery/transaction evidence and database query results.
3. CI run artifacts and automated test output tied to an exact commit.
4. Source-controlled migration, code and test definitions.
5. Dated execution reports.
6. Older PR descriptions, handoff notes and conversational summaries.

Never silently overwrite an older snapshot. Add a newer dated observation and explain what changed.


## 10. Final catalogue/UI implementation and CI result — 9 December 2026

- Updated service price display to support explicit “Starting from” labels on the catalogue and service-detail pages.
- Hid App & Product Launch Kit from public package cards without deleting its underlying record.
- Added migration `20261209122150_update_catalogue_pricing_and_curated_combinations.sql` and corrective migration `20261209123051_correct_fixed_logo_price_notes.sql` for Logo Design fixed at $99, Logo & Visual Identity fixed at $250, Website Design & Development from $1,499 (existing $2,000 upper estimate retained), and E-commerce Store Design from $999.
- Recalculated E-commerce Launch Kit to $1,574.10 and Full Web Launch Kit to $2,024.10–$2,475 using the existing 10% package discount.
- Improved service-page back-control spacing, aligned the payment-confirmation back control with the receipt card, and made receipt details/actions adapt to narrow screens.
- Confirmed `apps/web/public/favicon.svg` and `apps/web/src/app/icon.svg` both contain the orange Reevizit mark; root metadata already references the favicon. No duplicate favicon change was necessary.
- GitHub Actions runs 48300633480, 48300965365 and 48301883417 completed successfully. Latest validation for the fixed-price-note correction is in progress.
- Shared Supabase catalogue migrations `20261209122150` and `20261209123051` were applied and direct SQL verified the fixed logo prices, starting-price offers and curated-package totals.
- Vercel preview build `dpl_HQ8ctn9bzBR9nwq4BnTqakDz4oFA` completed READY on code commit `eebd2bc`; production UI promotion remains pending.
- PR #1 was merged at `2229a70d36e9a58c32aa8bf3d81f77a8eb2a7fea`; production API and website deployments exist. Live Paystack configuration has since been owner-confirmed, but no live transaction has yet been completed.


## Reconciled release checkpoint — 9 December 2026

- The 18 feature-only commits and 8 main-only commits are preserved in a two-parent merge; neither branch was force-reset and no commit history was discarded.
- Main's production callback correction is retained: public consultation checkout, admin consultation top-up and admin invoice payment all pass the configured Paystack callback URL.
- `vercel.json` retains `git.deploymentEnabled: false`; Git pushes must not trigger Vercel builds. One manual production deployment is reserved for the completed release.
- Receipt actions are now wired to the existing `payment-confirmation-actions` CSS class. The existing responsive grid rules apply below the receipt; service-page back spacing, payment-success back alignment and orange favicon metadata are retained.
- The published `Production Payment Verification` service is in the shared catalogue: `production-payment-verification`, Technology / Payment Verification, USD 3.60. At the current USD/NGN rate of 1,389.4583, its 10% commitment is ₦500.205 and the existing checkout rounding rule produces **₦500**. The checkout RPC independently validates that the service is published and calculates the amount server-side.
- Catalogue records are shared by TEST and LIVE; the service appears in both catalogue reads. Payment and accounting records remain environment-scoped.
- Database snapshot: TEST has 17 payments, 17 events, 17 receipts and 3 posted journals; LIVE has zero payment, event, receipt and journal rows. No live charge has been initiated by this work.


## First real LIVE payment and final UI follow-up — 9 December 2026

- The first genuine NGN 500 Paystack LIVE transaction completed. The LIVE database contains exactly one confirmed payment, one valid signed/processed `charge.success` event, one receipt and one posted balanced journal. Full identifiers and evidence are recorded in the LIVE operating record.
- TEST financial records remain separate and unchanged.
- Mobile source audit confirms responsive catalogue, checkout, consent, selection bar and receipt layouts. Physical-device visual review is still required.
- Added a conventional favicon ICO fallback and cache-busted metadata to address the owner's report that the favicon does not display reliably.
