# TEST environment record

**Role:** Verified engineering reference and reproduction environment.  
**Snapshot date:** 9 December 2026.  
**Repository:** `juicyblxst-lang/reevizit-platform`  
**Branch:** `feature/branding-catalogue`  
**Feature code head validated by CI run 48300022067:** `76b86f9696fc84ffec2d05ddc17ee7aa82bab085`  
**PR:** #1, Draft, open, unmerged.  
**Feature API:** Render preview service.  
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
- Subsequent environment-separation migrations `20261209170000` and `20261209180000` were reported applied and verified.
- A later production-readiness audit observed 163 live migration records and 20 repeated logical-name groups, while the older repair report still stated 158 records. The older report is stale; do not treat its count as current.
- No migration reset, blind push, or deletion of original migration history is authorized by this record.
- The current release must still verify schema compatibility against the exact release candidate.

## Business and accounting rules

- Consultation commitment is 10% of the selected service/package total.
- If the client proceeds, the commitment is credited toward the project budget.
- Reevizit has no website refund flow, refund endpoint, refund UI or refund policy. Any exceptional refund is handled manually outside Reevizit.
- Sandbox transactions must remain tagged `test`; LIVE reports and balances must exclude them.
- Posted journals are immutable and must balance.
- NGN, USD and USDT are separate accounting currencies. USDT customer payment activation remains deferred because precision/provider/network readiness was not established in the handoff.
- Admin settlement-sync work is deferred and outside this catalogue/UI task.

## CI and deployment evidence

GitHub Actions run 48300022067 passed on the current feature head: API syntax, API tests, Next.js production build, public-build secret scan, isolated PostgreSQL 17 migrations (including the new 9 December catalogue migration), accounting invariants, scheduling/access/concurrency checks, financial lifecycle, inquiry rate limits and Paystack owner-confirmation lifecycle. This is CI evidence; it does not prove the new catalogue migration has been applied to the shared Supabase project or deployed to Vercel.

## Outstanding TEST acceptance

- Real Paystack automatic retry after a deliberately induced HTTP failure: not verified.
- Actual Paystack sandbox settlement ingestion and matching: not verified in the handoff; admin sync intentionally deferred.
- Latest feature web preview on Vercel: prior audit reported deployment quota limitation; recheck exact current preview commit.
- Physically isolated staging database: not established; current TEST financial records share the Supabase project but are environment-tagged.
- Exact current schema/migration inventory: refresh for the release commit.

## Change log

### 2026-12-09 — baseline recorded
- Captured the sandbox checkout, signed webhook, duplicate replay, rollback/retry and accounting evidence above.
- Captured no-refund and test/live isolation decisions.
- Captured migration-history alignment and the later stale-count discrepancy.
- Added TEST/LIVE recordkeeping policy; no production data or credentials are stored here.


### 2026-12-09 — catalogue and UI implementation
- Implemented the approved service prices and recalculated curated combinations in a forward-only migration.
- Added “Starting from” display support, hid App & Product Launch Kit from public cards, refined back-button spacing/alignment, and made payment-confirmation receipt/actions responsive.
- Preserved the existing page layout and favicon. The proposed category dropdown remains planning-only.
- CI run 48300022067 passed. The migration has been exercised in isolated PostgreSQL CI but has not been applied to the shared Supabase project.
