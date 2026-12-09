# Historical Paystack payment classification and ledger cutover decision — 8 December 2026

## Owner confirmation

The owner explicitly confirmed on 8 December 2026 that **all 14 existing confirmed Paystack payment records are sandbox/test transactions**.

The current live operational dataset contains:
- 14 confirmed Paystack payment records, all NGN, aggregate ₦742,000.
- 11 invoice payments, aggregate ₦679,600.
- 3 consultation commitment payments, aggregate ₦62,400.
- 14 processed Paystack `charge.success` event records.
- 14 associated receipts.

This classification is an owner-provided confirmation. The historical database rows themselves do not persist Paystack's `domain` field and cannot independently prove test/live origin.

## Accounting treatment

1. Preserve all existing payment, event, attempt, invoice, consultation, and receipt records unchanged as legacy sandbox/test operational history.
2. Do not delete, rewrite, relabel, or backfill these 14 payments into the new double-entry ledger.
3. Do not create journal entries for the ₦742,000 aggregate or for its component payments.
4. The accounting cutover must be explicit and prospective for real-money activity.
5. A zero opening balance applies only to these legacy sandbox transactions. It does **not** assert that the business's real bank, cash, Paystack settlement, receivable, payable, or client-funds balances are zero. Any actual opening balances must be established separately from real bank/provider statements and approved records.
6. Keep NGN as the first live Paystack payment currency. USD remains a separate accounting currency. USDT remains a separate accounting currency but customer payment activation is deferred until precision, network, token, custody and settlement controls are resolved.

## Live migration gate

The 32-migration forward-only repair batch remains prepared and has passed isolated PostgreSQL CI. It has **not** been applied to the shared live Supabase project.

The connected Supabase organization is on the Free plan. No paid branch, paid backup product, or paid upgrade is approved or required for this plan. However, the shared database contains Reevizit, Known and AgentForge data. Before applying the batch, obtain a full logical export of the shared database and verify that it can be restored to an isolated PostgreSQL instance. The schema-only Reevizit fixture and row-count manifest are not a full backup and do not provide data recovery.

Do not bypass this gate by applying DDL without a recoverable backup. Do not reset the project, run a blind `db push`, alter migration history manually, replay unrecovered historical migrations, or modify non-Reevizit objects.

## Current verified boundary

- Supabase project: `dddrsrplpvkncndpvxsn`, PostgreSQL 17.6, organization Free plan.
- The project is shared with Known and AgentForge.
- The live Reevizit operational schema and existing rows remain unchanged by this transition work.
- The 32 forward migrations remain unapplied.
- The live double-entry tables and Paystack settlement/owner-confirmation objects remain absent until the approved migration batch is applied.
- Paystack live mode remains disabled; production Render and Paystack dashboard settings remain untouched.
- Feature branch: `feature/branding-catalogue`; PR #1 remains Draft and unmerged.
- Source rollback anchor: `78fdb9f3ceadc282c6268a40ac50160a892fb69c`.

## Next execution sequence

1. Obtain and restore-verify the shared-database logical backup without using a paid Supabase branch or add-on.
2. Re-run the exact live migration ledger and object preflight.
3. Review and harden journal idempotency so a repeated source/event key with a different payload cannot silently reuse the first journal.
4. Apply the 32 reviewed forward migrations one at a time, stopping on the first failure.
5. Verify schema, privileges, journal invariants, schedules, payment/settlement controls and unchanged legacy payment rows.
6. Only after the live database passes verification, plan the production API/Paystack live configuration and a low-value owner-controlled real transaction. Production deployment and live charges remain separate explicit gates.
