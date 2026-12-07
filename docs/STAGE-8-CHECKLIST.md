# Stage 8 — Payments and Financial Systems

## Approved commercial and accounting rules
- NGN and USD are separate accounting currencies.
- USDT is a separate third accounting currency; it must not silently convert into USD or NGN.
- Paystack is the intended NGN provider; merchant readiness and sandbox/production credentials must be verified before activation.
- Consultation commitment is non-refundable under the approved arrangement and is credited to the project if it proceeds; forfeiture is explicit and audited.
- Payment confirmation comes from verified provider events and reconciliation, never a browser redirect.
- Duplicate, late, partial, overpaid, underpaid, wrong-currency and unmatched receipts remain visible and are not silently allocated.
- Held client funds remain liabilities until explicitly allocated or otherwise resolved under approved policy.
- Corrections use compensating entries; posted ledger records are immutable.

## Implemented in feature branch
- [x] Double-entry chart of accounts and currency-specific account namespaces.
- [x] Immutable posted journals and explicit reversals.
- [x] Trial balance, profit and loss, balance sheet and accounts-receivable ageing.
- [x] Verified cash receipts, unapplied/excess client-funds liabilities and controlled allocations.
- [x] Consultation credit allocation, underpayment top-ups, non-refundable commitment controls and explicit forfeiture accounting.
- [x] Versioned consultation commitment acceptance is now required by the API and checkout RPC; the accepted terms version and timestamp are persisted on the payment attempt.
- [x] Manual invoice payment capture with idempotency.
- [x] Manual/offline invoice refund capture with amount limits, actor/reason/reference audit and balanced posting.
- [x] Consultation commitment refunds blocked through the supported refund paths.
- [x] Paystack payment initialization and HMAC-SHA512 webhook signature verification.
- [x] Duplicate webhook idempotency, distinct duplicate transaction handling and late/expired payment exceptions.
- [x] Paystack refund event handling and refund ledger adjustments.
- [x] CSV bank statement import with duplicate protection, exact auto-match, manual matching and audited ignore.
- [x] Paystack settlement ingestion, matching and review register.
- [x] Balanced settlement journal posting: net to bank, fee to processing expense and gross out of Paystack clearing.
- [x] Daily reconciliation schedule at 02:00 Africa/Lagos.
- [x] Journal-derived cash-flow reporting with ledger-derived opening/closing balances clearly distinguished from verified bank balances.
- [x] Finance export jobs persisted in Supabase, worker processing, retry/backoff, stale-worker recovery, private Storage artifacts and expiring signed downloads.
- [x] Admin finance and operations interfaces for the implemented workflows.
- [x] Separate NGN, USD and USDT accounting currency treatment; no silent FX conversion.

## Automated verification
- [x] GitHub Actions run #47830976870 (run #351) passed API syntax checks, API unit tests and the Next.js production build on feature head `a80b28456ed677aca50846fd18b5abde76a1383c`.
- [x] The same run passed isolated PostgreSQL 17 with pg_cron startup.
- [x] Schema-only Reevizit baseline fixture restored in disposable CI database.
- [x] All December 7 accounting migrations applied in order in that isolated database.
- [x] Accounting invariant SQL passed.
- [x] Financial lifecycle integration SQL passed.
- [ ] This is not a clean replay of the missing original Stage 7/8 migration history and is not a managed Supabase production integration test.

## Still outstanding
- [ ] Paystack merchant readiness, sandbox credentials, webhook secret, fee schedule, allowed payment methods and Nigeria account capability require owner/provider verification.
- [ ] Full provider sandbox lifecycle testing against the deployed API.
- [ ] Verify the persisted consultation commitment acceptance evidence through a real sandbox checkout and admin/payment record review.
- [ ] Production API secret values and webhook URL verification.
- [ ] First real admin account and authenticated end-to-end finance workflow verification.
- [ ] Verify quote expiry/payment expiry scheduling on deployed infrastructure.
- [ ] Automatic NFEM FX source ingestion is not configured; manual observations/overrides and issue-time snapshots exist.
- [ ] USDT provider, network, token contract, destination and confirmation policy remain undecided.
- [ ] **USDT precision limitation (live schema verified read-only 7 December 2026):** the live Reevizit payment, receipt, refund, invoice, expense, payment-attempt and consultation monetary columns inspected use numeric scale 2; FX-rate fields use higher precision. Token-level sub-cent USDT amounts cannot be represented faithfully. Do not enable production USDT payments until the selected token/network precision is confirmed and amount validation, allocation, journal posting, reports and exports are upgraded consistently.
- [ ] Production migration-history reconciliation and a separately approved live migration plan remain required.

## Live database boundary
The connected Supabase project currently records 44 migrations total: four belonging to other applications and 40 Reevizit migrations through `20261206180944`. The December 7 accounting migrations are not applied to live Supabase. The isolated CI run is evidence for incremental SQL compatibility against the captured schema-only baseline, not permission or proof to mutate production. A separate read-only `information_schema.columns` query confirmed the current live schema's inspected payment-related monetary columns use scale 2.

## Completion gate
**Stage 8 implementation and isolated SQL verification have passed; production payment readiness has not.** Sign-off requires provider readiness, deployed API configuration, admin-authenticated end-to-end testing, USDT precision/provider decisions if crypto remains in scope, and an approved safe production migration plan.
