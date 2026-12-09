# TEST / LIVE environment mapping

**Purpose:** Map the same application settings to their environment-specific values without copying credentials or mixing provider environments.

Never place actual API keys, webhook secrets, database passwords or service-role keys in this file, GitHub issues, commits or chat. Record only variable names, safe URL values, secret-manager location and presence/verification status.

## Shared application configuration

| Variable / setting | TEST | LIVE |
|---|---|---|
| `PAYSTACK_MODE` | `test` | `live` |
| `PAYSTACK_SECRET_KEY` | Test secret stored in feature Render secret settings; expected prefix `sk_test_` | Live secret stored in production Render secret settings; expected prefix `sk_live_` |
| `PAYSTACK_WEBHOOK_SECRET` | Not listed in the feature Render audit snapshot; test signature path accepted the sandbox event using the supported test-mode verification path | Required for modern timestamped live webhook verification; expected secret format is the provider's live webhook signing secret |
| `PAYSTACK_CALLBACK_URL` | Must point to the feature/preview confirmation route; exact active value must be checked in Render | `https://reevizit.vercel.app/checkout/confirmation` (target production value from release audit) |
| Paystack webhook destination | `https://reevizit-api-catalogue-preview.onrender.com/api/v1/webhooks/paystack` | `https://reevizit-api.onrender.com/api/v1/webhooks/paystack` |
| `REEVIZIT_API_BASE_URL` | Branch-scoped Vercel preview points to `https://reevizit-api-catalogue-preview.onrender.com` | Production Vercel points to `https://reevizit-api.onrender.com` |
| Paystack transaction domain | `test` | `live` |
| Financial record environment | `test` | `live` |

## Configuration validation rules

- The API accepts only `PAYSTACK_MODE=test` or `PAYSTACK_MODE=live`.
- The selected mode must match the secret-key prefix: test mode with `sk_test_`; live mode with `sk_live_`.
- Live webhook verification uses the modern timestamped signing mechanism and the live webhook signing secret.
- Do not reuse the test secret key or test webhook configuration in production.
- Do not use the live secret key in preview or local development.
- The frontend must call the API belonging to the same environment.
- Payment records, events, receipts, journal entries, settlement records, and reconciliation/report queries must retain and enforce their environment tag.
- Never change the environment tag on an existing financial record to move it between TEST and LIVE.

## Database isolation caveat

The supplied release audit identifies a shared Supabase project used by multiple applications/environments. Financial data is separated by immutable environment provenance and environment-scoped queries, but this does not establish physically separate TEST and LIVE databases. Catalogue rows are not yet proven to be environment-scoped. Do not claim full database isolation.

## Activation checklist

### TEST
- [ ] Verify feature Render service name and deployed commit.
- [ ] Verify `PAYSTACK_MODE=test` and test key prefix without revealing the value.
- [ ] Verify active preview callback URL.
- [ ] Verify preview webhook destination in Paystack test dashboard.
- [ ] Verify frontend preview API base URL.
- [ ] Verify database environment filters and test-only records.
- [ ] Record exact smoke-test evidence.

### LIVE
- [ ] Verify production Render service and release commit.
- [ ] Set `PAYSTACK_MODE=live`.
- [ ] Add production-only `sk_live_` secret.
- [ ] Add production live webhook signing secret.
- [ ] Set production callback URL.
- [ ] Configure production webhook destination in Paystack live dashboard.
- [ ] Verify production frontend API base URL.
- [ ] Verify production database migration/schema compatibility.
- [ ] Verify live finance reads exclude TEST records.
- [ ] Perform one controlled legitimate NGN payment and record evidence.

## Change history

### 2026-12-09
- Recorded the TEST/LIVE variable mapping and the production values proposed by the release audit.
- The LIVE settings were not configured by creating this document. The last supplied audit reported the production Paystack variables absent.
