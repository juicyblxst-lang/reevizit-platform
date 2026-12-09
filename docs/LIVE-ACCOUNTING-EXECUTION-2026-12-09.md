# Live accounting migration execution — 9 December 2026

## Scope and safety
- Target: Reevizit Supabase project `dddrsrplpvkncndpvxsn`.
- Logical backup: created by the owner on 8 December; PostgreSQL 17.12 custom archive from PostgreSQL 17.6; 668 KB; archive list readable.
- Restore verification: restored to a local PostgreSQL 17 database with Supabase Vault entries excluded from the local test list. 94 tables restored; 14 payments, 14 payment events and 14 receipts verified. This is an application-data restore test, not a complete Supabase platform/Vault recovery test.
- No existing payment, event or receipt rows were modified or backfilled.
- Existing 14 payment records remain sandbox/test records and are preserved.
- Production Paystack remains disabled; production Render environment has no Paystack variables. No live keys, dashboard webhook settings, production deployment, or live charge were changed.

## Live schema work applied
The following forward accounting and operational migrations were applied to the live project from branch `feature/branding-catalogue`:
- Double-entry accounting foundation
- Manual payments and reconciliation
- Internal operations task queue
- Invoice and consultation accounting posting
- Statement auto-matching
- Accounting reconciliation controls
- Cash summary paid-expenses-only correction
- Accounting receipts and commitment forfeiture
- Daily accounting reconciliation schedule
- Idempotent manual payment capture
- Statement line ignore control
- Statement import deduplication
- Statement match target validation
- Invoice exception fund allocation
- Full settlement payment allocation
- Payment allocation receipts and commitment credit
- Balance sheet and A/R ageing reports
- Paystack clearing reconciliation
- Statement opening/closing balances
- Bank statement balance reconciliation
- Consultation underpayment top-ups
- USDT as a separate third accounting currency
- Asynchronous finance export jobs
- Manual refunds and duplicate-payment controls
- Paystack settlement ingestion and cash flow
- Paystack settlement journal posting
- Inquiry rate limiting
- Paystack invoice owner confirmation
- Daily quote expiry schedule
- Transactional commercial audit wrappers
- Transactional catalogue audit wrappers
- Restricted Reevizit reference-sequence privileges
- Journal idempotency hardening

The live ledger already contained consultation terms acceptance and the two generated-invoice-total repair entries. The missing original source for historical version `20261208090508` was not fabricated or removed. Its existing ledger row remains preserved; the later source-controlled repair `20261208090607` remains present.

## Verification observed after application
- 54 chart-of-account rows: 18 NGN, 18 USD and 18 USDT.
- 0 journal entries and 0 journal lines immediately after migration. This is intentional: no historical payment backfill or opening balance was fabricated.
- Existing payment records: 14 payments, 14 payment events and 14 receipts.
- Paystack settlements table exists; currently 0 settlement records.
- Invoice owner-confirmation queue exists; currently 0 queued verifications.
- Accounting, inquiry cleanup and quote-expiry cron jobs are active (one each).
- Key accounting and payment tables have RLS enabled.
- Journal balance check returned no unbalanced entries (no posted entries existed at check time).
- Trigger function execution was explicitly revoked from PUBLIC, anon and authenticated for the accounting posting/receipt trigger functions. Follow-up privilege query confirmed anon=false, authenticated=false, service_role=true.
- Supabase security advisors now show only the pre-existing shared-project warnings for `public.handle_new_user()`, `public.set_updated_at` mutable search_path, leaked-password protection disabled, and informational RLS-enabled/no-policy findings. The Reevizit RLS/no-policy pattern remains intentional for server/service-role-only access. Shared project warnings were not broadly changed.

## Migration ledger caution
The Supabase migration-apply tool generated timestamp versions and several migration names appear more than once in `schema_migrations` because some apply calls were retried after ambiguous tool responses. The duplicate rows were not deleted or rewritten. A read-only check found repeated names for several migrations (including accounting receipt/forfeiture, accounting controls, USDT account seeding, cash summary, settlement posting and audit wrappers). The SQL files use idempotent DDL patterns in the affected areas, and the resulting chart-of-accounts count, cron-job count and schema state were checked. Nevertheless, the duplicate ledger history is an execution anomaly and must be reconciled/documented before future automated migration tooling is run. Do not blindly replay these migrations or edit the ledger by hand.

## Paystack state and remaining work
- Feature-preview Render API has `PAYSTACK_MODE`, `PAYSTACK_SECRET_KEY`, and `PAYSTACK_CALLBACK_URL` variable names; it does not have `PAYSTACK_WEBHOOK_SECRET` or `PAYSTACK_LIVE_ENABLED`. Values were not read.
- Production Render API still has no Paystack environment-variable keys.
- Production webhook endpoint: `https://reevizit-api.onrender.com/api/v1/webhooks/paystack`.
- Production checkout callback: `https://reevizit.vercel.app/checkout/confirmation`.
- Production CORS allowlist must include `https://reevizit.vercel.app`.
- Application-side Paystack hardening passed isolated CI run #840: modern timestamped signature, raw-body HMAC, domain checks, pending/reversed/unknown status handling and owner-confirmation tests.
- Sandbox end-to-end webhook testing remains pending the preview webhook signing secret and Paystack dashboard configuration.
- Live Paystack activation remains gated on live merchant credentials, webhook configuration, CORS confirmation, live cutover/opening balances, production release approval and an owner-approved first real transaction.
- Do not merge the Draft PR or deploy production without separate explicit authorization.
