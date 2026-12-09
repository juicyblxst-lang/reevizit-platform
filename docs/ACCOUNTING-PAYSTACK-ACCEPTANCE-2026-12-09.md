# Reevizit accounting and Paystack acceptance — 9 December 2026

## Final product boundary: no refunds

Reevizit has no refund workflow and no refund policy encoded in the product.

- No refund request, processing, approval, manual-refund recording, provider refund event, or refund reconciliation exists in Reevizit.
- The refund table, statement matching column, RPCs, triggers, finance reports, task types, API routes, webhook branch and admin UI controls have been removed.
- Any exceptional refund is handled manually outside the website and is not recorded in Reevizit.
- The consultation commitment credit and forfeiture accounting remains; it contains no refund policy or refund metadata.

Forward-only migrations:
- `20261209140000_disable_refund_workflows.sql`
- `20261209150000_remove_refund_schema.sql`
- `20261209160000_remove_refund_policy_metadata.sql`

All three source versions are recorded in the connected Supabase migration ledger. Existing ledger rows were not deleted or rewritten.

## Accounting acceptance

The live Reevizit database was inspected after the forward migrations.

| Check | Result |
|---|---:|
| Chart of accounts | 54 accounts (18 each NGN, USD, USDT) |
| Payments | 16 |
| Payment events | 16 |
| Receipts | 16 |
| Journal entries | 2 |
| Journal lines | 4 |
| Unbalanced journal entries | 0 |
| Open payment exceptions | 0 |
| Paystack settlement records | 0 |
| Refund table / refund columns / refund-related function references | 0 |

Both live journal entries balance independently: NGN 20,800 debit and NGN 20,800 credit, with two lines per entry. No historical payment backfill was performed.

The live payment reconciliation reports `reconciled`, with zero discrepancies. The double-entry reconciliation correctly reports `pending_reconciliation`: NGN 41,600 remains in Paystack clearing because no corresponding provider settlement and bank statement match has been recorded. This is an honest outstanding settlement balance, not a ledger imbalance. No settlement or bank deposit was fabricated.

## Acceptance tests executed

The following SQL integration scripts were run against the connected Reevizit database inside explicit transactions and rolled back:

- `supabase/tests/financial_lifecycle.sql`
- `supabase/tests/paystack_owner_confirmation.sql`

They passed after the final refund-schema removal and refund-free statement matching signature.

Coverage includes:
- Verified Paystack charge-event processing and exact duplicate-event idempotency.
- Successful invoice payment application, receipt issuance and invoice state changes.
- Underpayment, overpayment, wrong-currency, late/expired and unmatched payment exception handling.
- Held-funds and consultation commitment allocation.
- Paystack settlement gross/fee/net accounting, balanced settlement journal, and exact bank statement matching.
- Bank statement import deduplication, manual matching and audited ignore.
- Consultation commitment payment, credit and explicit forfeiture accounting.
- Receivables aging, journal-derived cash flow and scheduled reconciliation.
- Absence of refund table, refund columns and refund RPCs.

The tests' fixture writes were rolled back. Post-test live counts remain unchanged.

API unit tests cover:
- Legacy test-mode `x-paystack-signature` HMAC-SHA512 verification.
- Modern timestamped `paystack-signature` verification, secret rotation and timestamp tolerance.
- Invalid/missing signatures and malformed payload rejection.
- Charge event normalization, domain/currency/amount validation and pending/failed/reversed/unknown status classification.
- Refund provider events are not charge events.

Settlement unit tests cover exact transaction-to-payment matching, gross/fee/net arithmetic, unmatched provider transactions, amount/currency discrepancies and safe handling of empty history arrays.

## CI and deployment

GitHub Actions runs #929 (push) and #930 (pull request) both passed:
- API syntax and unit tests.
- Next.js production build and public-bundle secret scan.
- Isolated PostgreSQL 17 migration application, including all three forward no-refund migrations.
- Accounting invariants.
- Financial lifecycle integration.
- Paystack owner-confirmation lifecycle.
- Operational, rate-limit and scheduling checks.

The feature Render API is configured to deploy from `feature/branding-catalogue`. Production Render remains on `main`; production Paystack settings and credentials were not changed. No live payment was initiated. PR #1 remains Draft and unmerged.

## External-provider boundary still open

This acceptance pass proves the application logic, database transitions, accounting postings, idempotency, and reconciliation fixture path. It does not claim a new Paystack Dashboard-initiated sandbox webhook delivery or a real provider settlement was performed in this pass.

The feature Render service exposes the environment-variable names `PAYSTACK_MODE`, `PAYSTACK_SECRET_KEY` and `PAYSTACK_CALLBACK_URL`; values were not read. `PAYSTACK_WEBHOOK_SECRET` is not listed. Test mode supports Paystack's legacy signature header using the mode-matched test secret key; the modern timestamped signature path is covered by unit tests. A real provider settlement remains necessary to clear the live NGN 41,600 Paystack clearing balance.

Production activation remains out of scope. No production deployment, live key, live charge, or merge occurred.

## Production blocker: sandbox/live data separation

All 16 existing Paystack payment records in this shared project are sandbox/test transactions. The current schema does not persist Paystack environment on payment attempts, payments, events or receipts. Consequently, the current finance summary includes NGN 783,600 from those sandbox records in its received total. The two live journal entries (NGN 20,800 each) are also test transactions; their combined NGN 41,600 Paystack-clearing balance is not real bank cash.

Do not treat these totals as business revenue or as evidence of a real Paystack settlement. Before enabling live payments, add explicit test/live environment tagging and accounting/reporting isolation, and define how existing test invoices, receipts and immutable journal entries are to be excluded or reversed. This pass did not rewrite immutable financial history.

A new Paystack Dashboard-delivered sandbox webhook and a real provider settlement were not executed during this pass. The HMAC verifier, charge-event parser, database processing, idempotency and settlement accounting fixtures passed, but external-provider delivery/settlement remains to be observed end to end.


## 9 December 2026 — sandbox/live separation completed

Forward-only migrations `20261209170000` and `20261209180000` are applied and recorded in the shared Reevizit Supabase migration ledger. No other application's schema or data was changed.

### Environment tagging and enforcement

- Payment attempts, payments, payment events, receipts, invoices, projects, consultations, payment exceptions, payment links, payment allocations, consultation commitment allocations, journal entries, Paystack settlements, settlement ingestions, bank statement imports/lines, owner-confirmation verifications, finance export jobs, expenses and accounting reconciliation runs now carry an explicit `test` or `live` environment.
- Existing Reevizit sandbox records were classified as `test` using column defaults. No payment, invoice, receipt, webhook, journal amount, journal line or other financial value was rewritten.
- The two existing posted payment journals were initially given the wrong default environment. Forward migration `20261209180000` corrected only their environment metadata to `test`, under a table lock, temporarily removing and then restoring the journal immutability and environment-immutability triggers. Debit/credit lines, amounts, source IDs and posting status were not changed.
- Environment labels are immutable after record creation. Insert triggers derive child-record environment from the source payment, invoice, consultation, settlement, bank statement import or expense.
- Payment attempt idempotency keys, provider event IDs and settlement references are environment-namespaced. Provider references, transaction IDs, events, settlements and settlement ingestions have environment-aware uniqueness.
- Manual payment, expense, statement import, exception allocation/resolution, consultation commitment allocation/forfeiture, invoice-with-consultation, owner-confirmation, Paystack attempt, checkout, webhook and settlement RPC entry points enforce the active environment. Legacy unscoped service-role RPC signatures are revoked.
- Finance summaries, trial balance, profit and loss, cash flow, balance sheet, receivables aging, payment reconciliation, accounting reconciliation, export jobs, owner-confirmation queues, allocation lists and reconciliation-run history are environment-filtered.
- The admin finance dashboard identifies whether it is showing sandbox or live data.

### Live database verification

| Record | Test | Live |
|---|---:|---:|
| Payments | 16 | 0 |
| Payment events | 16 | 0 |
| Receipts | 16 | 0 |
| Journal entries | 2 | 0 |
| Paystack settlements | 0 | 0 |
| Open payment exceptions | 0 | 0 |

- Test finance summary: NGN 783,600 recorded from sandbox transactions.
- Live finance summary: NGN 0 received, NGN 0 expenses and NGN 0 outstanding.
- Test payment reconciliation: `reconciled`, zero discrepancies.
- Live payment reconciliation: `no_activity`.
- Test accounting reconciliation: `pending_reconciliation` solely because NGN 41,600 remains in the sandbox Paystack clearing account without a sandbox settlement. No journal is missing; the two test journals balance.
- Live accounting reconciliation: `reconciled`, with no live journal or clearing activity.
- Test cash-flow statement shows NGN 41,600 sandbox inflow; live cash flow is zero. Live balance sheet and live trial balance remain separate from the sandbox entries.

### Acceptance evidence

After both migrations were applied, these rollback-only integration suites were executed again against the connected Supabase project and passed:

- `supabase/tests/accounting_invariants.sql`
- `supabase/tests/financial_lifecycle.sql`
- `supabase/tests/paystack_owner_confirmation.sql`

The Paystack owner-confirmation suite additionally proves that the same provider reference, transaction ID and event ID can be accepted independently in test and live environments, creating separate payments, events, journals and finance summaries.

GitHub Actions push run #1079, pull-request run #1080 and CI run #603 all passed. The feature Render API is deployed from commit `7ba25a6c85463bd4f74ca7b0d5404a7e5c8515f7`. The finance UI environment notice is in the feature branch and passed the web production build; no Vercel deployment was initiated.

### Remaining production activation boundary

The production Render service `reevizit-api` on `main` currently has no `PAYSTACK_MODE`, `PAYSTACK_SECRET_KEY` or `PAYSTACK_CALLBACK_URL` variables configured. I did not add credentials, change production settings, enable live payments or initiate a charge. The feature preview has its own Paystack configuration and remains separate.

A Paystack Dashboard-delivered sandbox webhook and a real provider settlement were not executed in this separation pass. Application/database lifecycle, signature tests, idempotency, settlement fixture matching and environment isolation are covered; external provider delivery and settlement still require their own observed end-to-end verification.
