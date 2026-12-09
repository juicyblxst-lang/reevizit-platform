# TEST / LIVE environment mapping

Never store actual API keys, webhook secrets, database passwords or service-role keys in Git, issues, or chat. Record only variable names, safe endpoint values, secret-manager locations and presence/verification status.

| Variable / setting | TEST | LIVE |
|---|---|---|
| `PAYSTACK_MODE` | `test` | `live`; currently absent in production Render |
| `PAYSTACK_SECRET_KEY` | Feature Render secret; expected prefix `sk_test_` | Production Render secret; expected prefix `sk_live_`; currently absent in production Render |
| `PAYSTACK_WEBHOOK_SECRET` | Not listed in the feature Render variable-name audit; sandbox event was accepted through the supported test-mode verification path | Required for modern timestamped live webhook verification; currently absent in production Render |
| `PAYSTACK_CALLBACK_URL` | Must point to the feature/preview confirmation route; verify exact active value in Render | `https://reevizit.vercel.app/checkout/confirmation`; currently absent in production Render |
| Paystack webhook URL | `https://reevizit-api-catalogue-preview.onrender.com/api/v1/webhooks/paystack` | `https://reevizit-api.onrender.com/api/v1/webhooks/paystack` |
| `REEVIZIT_API_BASE_URL` | Feature Vercel preview points to `https://reevizit-api-catalogue-preview.onrender.com` | Production Vercel points to `https://reevizit-api.onrender.com` |
| Provider transaction domain | `test` | `live` |
| Financial record environment | `test` | `live` |

## Validation rules

- API mode must be exactly `test` or `live`.
- The selected mode must match the key prefix: `sk_test_` for TEST and `sk_live_` for LIVE.
- Live webhook verification uses the modern timestamped signing mechanism and production webhook signing secret.
- Never reuse a TEST key in production or a LIVE key in preview.
- Frontend and API must belong to the same environment.
- Payment, event, receipt, journal, settlement and reconciliation records must preserve immutable environment provenance.
- Never relabel an existing financial record to move it between environments.

## Database isolation caveat

The supplied release audit identifies one Supabase project shared by multiple applications/environments. Financial records are separated by immutable environment provenance and environment-scoped queries, but that is not physical database isolation. Catalogue rows are not proven to have separate TEST/LIVE copies. Do not claim complete database isolation.

## Additional production-only live opt-in

The API config requires both `PAYSTACK_MODE=live` and `PAYSTACK_LIVE_ENABLED=true`. It also requires a non-empty `sk_live_` key, a webhook signing secret, an absolute HTTPS callback URL, and the callback origin included in `CORS_ALLOWED_ORIGINS`. Do not enable live mode until all conditions are met together. Production variable-name audit found the five Paystack variables absent; the current CORS origin value is not available through the safe key-name audit and must be checked in the Render Dashboard.

## Activation checklist

### TEST
- [ ] Verify feature Render service and deployed commit.
- [ ] Verify test mode and test key prefix without revealing the key.
- [ ] Verify active preview callback URL.
- [ ] Verify Paystack test webhook destination.
- [ ] Verify preview frontend API base URL.
- [ ] Verify TEST-only financial data and reports.
- [ ] Record smoke-test evidence.

### LIVE
- [ ] Verify production Render service and release commit.
- [ ] Set `PAYSTACK_MODE=live` and `PAYSTACK_LIVE_ENABLED=true` together, only after the other live values are ready.
- [ ] Add production-only live secret key.
- [ ] Add live webhook signing secret.
- [ ] Set production callback URL.
- [ ] Configure production webhook URL in Paystack live dashboard.
- [ ] Verify production frontend API base URL.
- [ ] Verify database schema/migration compatibility.
- [ ] Verify LIVE reports exclude TEST records.
- [ ] Complete one controlled legitimate NGN payment and record evidence.

## Change history

### 9 December 2026
- Recorded environment variable and endpoint mapping from the supplied release audit.
- No LIVE credentials or production settings were changed.

### 9 December execution update
- Production Render environment currently lacks `PAYSTACK_MODE`, `PAYSTACK_LIVE_ENABLED`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_CALLBACK_URL` and `PAYSTACK_WEBHOOK_SECRET`.
- The preview Vercel API origin is branch-scoped to `https://reevizit-api-catalogue-preview.onrender.com`; production Vercel API origin is configured separately.
- The catalogue data migration is shared across TEST and LIVE because catalogue rows have no environment column.
