# TEST environment record

**Role:** Verified engineering reference and reproduction environment.  
**Snapshot date:** 9 December 2026.  
**Repository:** `juicyblxst-lang/reevizit-platform`  
**Canonical branch:** `main` (the feature branch is reconciled to the same release history).  
**Latest application changes:** catalogue pricing commit `7424d2731f1c11bd970b4a46290c7904dfff4154`, CSS compatibility fixes `5b7981664bb375012eec3b8e51ac424fb696d976` / `eebd2bcad1bd293cf212b0d4dcc6ca90e2ed0ef5`, and catalogue note correction migration `20261209123051`.  
**PR:** #1 merged to `main` at `2229a70d36e9a58c32aa8bf3d81f77a8eb2a7fea`. The `main` and `feature/branding-catalogue` refs are reconciled through the two-parent merge recorded in the commit index.  
**TEST API:** Render preview service remains separate from the production API.  
**Database:** Shared Supabase project with explicit `test` / `live` financial environment tagging; this is not a physically isolated staging database.

## Verified payment evidence

The 9 December handoff records a fresh Paystack sandbox checkout for **₦20,800**:

- Paystack transaction ID: `6843678415`
- Event: `charge.success`
- Payment reference: `RVZPAY-845609eafb074e4cab3e8058ab3e5ae2`
- Payment attempt: `64a4d686-4e61-47f0-aaef-ed2deb1fc0d2`
- Environment metadata: `test`
- Paystack delivery response: HTTP 200
- Signature validation: passed
- Application response: payment confirmed; no exception
- Receipt: `RCT-2026-000044`

### Duplicate-event acceptance

The exact same event was replayed. The API returned `duplicate_event`. The post-replay database check found exactly one payment, one event, one receipt and one payment-applied journal for that provider transaction. The journal remained balanced at ₦20,800 debit and ₦20,800 credit. Live finance remained at ₦0.

### Retry/recovery acceptance

A controlled rollback-and-retry exercise passed: the processing transaction was rolled back and the same event was submitted again. The retry recovered with exactly one event, payment, receipt and balanced journal; temporary fixtures were rolled back. This verifies database rollback/retry recovery, **not** a real Paystack HTTP 503 followed by Paystack's automatic retry.

### Accounting and environment snapshot

The latest full handoff audit records:
- 17 test payments, 17 test payment events and 17 test receipts.
- 3 test journal entries and 6 journal lines.
- 0 live payments and 0 live journal entries.
- 0 unbalanced posted journals.
- Test finance summary: NGN 783,600 received at the earlier recorded snapshot.
- Live finance summary: NGN 0 received, expenses and outstanding.
- Sandbox payment reconciliation: reconciled with zero discrepancies.
- Sandbox accounting reconciliation: pending settlement matching because the NGN 41,600 Paystack clearing balance had no matching sandbox settlement in that snapshot.
- Live accounting reconciliation: no live activity / reconciled.

These are dated snapshots, not live counters. Recheck before using them for operational decisions.

## Migration and database history

- The forward-only migration-history alignment was recorded as completed: 54 source-version alignment entries added, 104 original ledger entries preserved, 0 existing entries deleted, and 56/56 retained source versions aligned at that point.
- Environment-separation migrations `20261209170000` and `20261209180000` were reported applied and verified.
- Catalogue pricing migration was applied to the shared Supabase project through the Supabase migration manager as version `20261209122150` (`update_catalogue_pricing_and_curated_combinations`). A follow-up fixed-price note correction was applied as version `20261209123051` (`correct_fixed_logo_price_notes`). The source files are named to match both applied ledger versions. The management API assigned this version at execution time; it was applied after `20261209180000` even though its timestamp sorts earlier. Preserve this recorded ordering and do not use a blind migration replay.
- Latest direct migration inventory after the two catalogue migrations: 165 records total (161 Reevizit, four other-app records), 63 source migration files in this feature branch, 19 named logical migration names repeated (23 extra rows), and 59 unnamed version records. Older snapshots of 103/163 rows are historical and superseded. The migration ledger is anomalous; preserve it and do not run blind migration sync.
- No migration reset, blind push, or deletion of original migration history is authorized by this record.
- The catalogue update changed shared public catalogue rows, not a separate TEST copy. The Supabase project is shared by preview and production reads; financial records are environment-tagged, catalogue rows are not.

## Business and accounting rules

- Consultation commitment is 10% of the selected service/package total.
- If the client proceeds, the commitment is credited toward the project budget.
- Reevizit has no website refund flow, refund endpoint, refund UI or refund policy. Any exceptional refund is handled manually outside Reevizit.
- Sandbox transactions must remain tagged `test`; LIVE reports and balances must exclude them.
- Posted journals are immutable and must balance.
- NGN, USD and USDT are separate accounting currencies. USDT customer payment activation remains deferred because precision/provider/network readiness was not established in the handoff.
- Admin settlement-sync work is deferred and outside this catalogue/UI task.

## CI and deployment evidence

GitHub Actions run 48300633480 passed both jobs on the feature source containing the catalogue/UI changes: API syntax, API tests, Next.js production build, public-build secret scan, isolated PostgreSQL 17 migrations, accounting invariants, scheduling/access/concurrency checks, financial lifecycle, inquiry rate limits and Paystack owner-confirmation lifecycle. Run 48300965365 also passed both jobs on the later documentation-only update. The catalogue migration was subsequently applied to the shared Supabase project and its values were directly queried. CI run `48302788318` passed both validation and database jobs on the feature head containing the catalogue migrations; runs `48302405720` and `48302405761` also passed on the migration correction commit.

## Outstanding TEST acceptance

- Real Paystack automatic retry after a deliberately induced HTTP failure: not verified.
- Actual Paystack sandbox settlement ingestion and matching: not verified in the handoff; admin sync intentionally deferred.
- Vercel preview build: READY at deployment `dpl_HQ8ctn9bzBR9nwq4BnTqakDz4oFA`, commit `eebd2bcad1bd293cf212b0d4dcc6ca90e2ed0ef5`. The build completed successfully; the only remaining Next.js warning is that the lockfile lacks optional SWC platform dependencies. Autoprefixer `align-items:end` warnings were corrected to `flex-end`. Preview SSO protection is enabled, so manual visual acceptance still requires the owner to open the preview.
- Physically isolated staging database: not established; current TEST financial records share the Supabase project but are environment-tagged.
- Physically isolated catalogue TEST data: not established; catalogue rows are shared with production.
- Manual visual acceptance of the Vercel preview across desktop/tablet/mobile: outstanding.
- Exact current schema/migration inventory: refresh for the release commit.

## Change log

### 2026-12-09 — baseline recorded
- Captured the sandbox checkout, signed webhook, duplicate replay, rollback/retry and accounting evidence above.
- Captured no-refund and test/live isolation decisions.
- Captured migration-history alignment and the later stale-count discrepancy.
- Added TEST/LIVE recordkeeping policy; no production credentials are stored here.


### 2026-12-09 — catalogue and UI implementation
- Implemented the approved service prices and recalculated curated combinations in a forward-only migration.
- Added “Starting from” display support, hid App & Product Launch Kit from public cards, refined back-button spacing/alignment, and made payment-confirmation receipt/actions responsive.
- Preserved the existing page layout and favicon. The proposed category dropdown remains planning-only.
- CI run 48300022067 passed. The migration has been exercised in isolated PostgreSQL CI but has not been applied to the shared Supabase project.

### 2026-12-09 — catalogue data applied to shared Supabase
- Applied migration versions `20261209122150` and `20261209123051`; direct SQL verified all four service prices, fixed-price notes for the two logo services, starting-price notes for Website and E-commerce, and both curated package totals.
- Observed zero live payment rows at the same verification snapshot; this did not create a live payment.
- Recorded that catalogue rows are shared, not separately TEST/LIVE isolated.
- Built a Vercel preview for the updated frontend; visual acceptance remains outstanding.

## Complete engineering history indexes

- [PROJECT-HISTORY.md](./PROJECT-HISTORY.md) — chronological project and implementation audit.
- [GIT-COMMIT-INDEX.csv](./GIT-COMMIT-INDEX.csv) — 1,092 commit ancestry entries with timestamp, full SHA and exact subject (snapshot through `d74a983b`).
- [BUG-FIX-REGISTER.md](./BUG-FIX-REGISTER.md) and [BUG-FIX-REGISTER.csv](./BUG-FIX-REGISTER.csv) — 265 corrective/hardening commit subjects indexed by area.


## Reconciled release checkpoint — 9 December 2026

- The 18 feature-only commits and 8 main-only commits are preserved in a two-parent merge; neither branch was force-reset and no commit history was discarded.
- Main's production callback correction is retained: public consultation checkout, admin consultation top-up and admin invoice payment all pass the configured Paystack callback URL.
- `vercel.json` retains `git.deploymentEnabled: false`; Git pushes must not trigger Vercel builds. One manual production deployment is reserved for the completed release.
- Receipt actions are now wired to the existing `payment-confirmation-actions` CSS class. The existing responsive grid rules apply below the receipt; service-page back spacing, payment-success back alignment and orange favicon metadata are retained.
- The published `Production Payment Verification` service is in the shared catalogue: `production-payment-verification`, Technology / Payment Verification, USD 3.60. At the current USD/NGN rate of 1,389.4583, its 10% commitment is ₦500.205 and the existing checkout rounding rule produces **₦500**. The checkout RPC independently validates that the service is published and calculates the amount server-side.
- Catalogue records are shared by TEST and LIVE; the service appears in both catalogue reads. Payment and accounting records remain environment-scoped.
- Database snapshot: TEST has 17 payments, 17 events, 17 receipts and 3 posted journals; LIVE has zero payment, event, receipt and journal rows. No live charge has been initiated by this work.
