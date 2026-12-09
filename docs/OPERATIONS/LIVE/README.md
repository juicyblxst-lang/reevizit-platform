# LIVE production record

**Role:** Authoritative record of actual customer-facing production behavior.  
**Baseline date:** 9 December 2026.  
**Important:** This is a baseline, not a declaration that production payments have been activated.

## Production state at the last supplied audit

The 9 December production-readiness audit recorded:

- Production branch: `main`, currently at documentation-only commit `438b108217619a3a58c784cc30ca471427d018d7`. PR #1 remains Draft, open and unmerged; the feature application code has not been promoted.
- Production Render API: service `reevizit-api`, latest confirmed deployment `dep-dcckfprtqb8s73bbc720` is live on `438b108217619a3a58c784cc30ca471427d018d7` (documentation-only changes; application code remains the earlier `8613b13a` baseline).
- Production Vercel website: deployment `dpl_JA5ewCwQEkruDSVtDxhmaxqp9A8k` is READY on `main` commit `438b108217619a3a58c784cc30ca471427d018d7` (documentation-only changes; feature UI not promoted).
- Production Render environment currently has none of these Paystack variables: `PAYSTACK_MODE`, `PAYSTACK_LIVE_ENABLED`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_CALLBACK_URL`, `PAYSTACK_WEBHOOK_SECRET`. `CORS_ALLOWED_ORIGINS` exists directly on the service, but its value was not readable through the safe variable-name audit and must be checked in Render Dashboard. The direct service variable listing does not include linked environment groups.
- Live payment activity: zero.
- Live payment/journal records: zero at the inspected snapshot.
- The feature Render API is separate (`reevizit-api-catalogue-preview`). Vercel preview deployment `dpl_HQ8ctn9bzBR9nwq4BnTqakDz4oFA` is READY on feature commit `eebd2bc`; it is not production. Preview SSO is enabled.

The catalogue pricing migrations `20261209122150` and `20261209123051` were applied to the shared Supabase project and directly verified. Current migration inventory is 165 rows total (161 Reevizit and four other-app rows), with 19 named repeated logical names (23 extra rows) and 59 unnamed version records; do not normalize or replay this history. This changed the catalogue data consumed by production and preview; it did not deploy the new frontend. The production UI therefore still needs the feature release to hide App & Product Launch Kit and include the layout corrections. Never assume a database change is the same as a frontend deployment.

## Production activation record

Record the following before accepting customer payments:

- [ ] Exact release commit and approved PR/merge record.
- [ ] Production Render API deployment commit and healthy status.
- [ ] Production Vercel deployment commit and healthy status.
- [ ] Frontend-to-production-API routing verified.
- [ ] Production Supabase migration/schema compatibility verified.
- [ ] Trusted owner administrator sign-in and protected API access verified.
- [ ] `PAYSTACK_MODE=live` and `PAYSTACK_LIVE_ENABLED=true` set in production Render environment.
- [ ] Production-only `PAYSTACK_SECRET_KEY` (`sk_live_...`) configured in Render secret manager (record presence/prefix only; never value).
- [ ] `PAYSTACK_WEBHOOK_SECRET` configured and modern signature verification confirmed.
- [ ] `PAYSTACK_CALLBACK_URL` set to the exact production HTTPS confirmation URL and its origin is included in `CORS_ALLOWED_ORIGINS`.
- [ ] Paystack live webhook destination verified.
- [ ] First controlled, legitimate NGN payment completed with owner present.
- [ ] Callback, webhook, receipt, exactly-once posting, balanced journal and duplicate-event behavior verified.
- [ ] Live finance summary reflects the transaction; TEST finance remains separate.
- [ ] Deployment, provider transaction reference, receipt reference and evidence recorded.

## LIVE payment lifecycle

The production lifecycle must mirror the accepted TEST business logic:

1. Customer selects published services/packages.
2. Checkout calculates the 10% consultation commitment and records consent to the current terms.
3. Backend initializes Paystack in **live** mode using production-only credentials.
4. Customer completes payment on Paystack.
5. Callback verification checks the provider transaction.
6. Signed live webhook is validated and processed idempotently.
7. Exactly one live payment/event/receipt and balanced journal are created.
8. Duplicate delivery creates no duplicate financial records.
9. Customer sees confirmation, receipt download and WhatsApp handoff.
10. Finance reporting includes the live payment only; TEST data is excluded.

No real payment is to be manufactured for testing. The first live transaction must be a small, legitimate transaction controlled by the owner.

## Incident handling

For each LIVE incident, create an entry containing:
- Incident ID and timestamp (Africa/Lagos and UTC where useful).
- Exact environment, deployment commit and migration version.
- Exact error text, provider reference and correlation/request ID (redact personal/payment data).
- Customer impact and whether money was charged.
- TEST comparison and evidence.
- Root cause and affected code/schema/configuration.
- Source-controlled fix commit and TEST verification.
- LIVE deployment and post-deploy verification.
- Recovery/rollback action and final status.

Never paste secret keys, webhook secrets, customer card data or full sensitive provider payloads into this record.

## Initial known limitations / deferred work

- Paystack settlement-sync admin workflow was explicitly deferred from the immediate launch work.
- USDT customer payment activation remains deferred; initial launch is NGN only unless a later owner decision and precision/provider acceptance closes that gate.
- Additional admin improvements are separate, but existing production authentication and authorization must be proven before exposing protected operations.
- Automated independent backup/restore and critical alert delivery were listed as operational readiness items in the supplied audit and need their own evidence/status.
- No website refund functionality exists. Any exceptional refund is handled manually outside the website.

## Change log

### 2026-12-09 — pre-activation baseline
- Recorded that production was still on `main`, with no verified live Paystack configuration or live payment activity in the supplied audit.
- Recorded the release and activation checklist.
- No production setting, credential, database record or deployment was changed by creating this document.

## 9 December execution update

- Shared Supabase catalogue migrations `20261209122150` and `20261209123051` applied and verified by direct SQL. Logo prices are fixed ($99 / $250); website and e-commerce services are starting-price offers; curated package totals match the owner-approved values.
- Production Render and Vercel are deployed on `main` commit `438b1082` for documentation-only changes; the feature application code is not yet promoted.
- Vercel feature preview is READY on code commit `eebd2bc`; no production frontend promotion has occurred. Preview SSO is enabled.
- Live Paystack remains blocked: production Render direct service-variable audit found all five required Paystack variables absent. The safe listing does not include linked environment-group variables, so check any attached Render environment group before concluding the values are absent everywhere. Do not enable `PAYSTACK_MODE=live` until the live secret, webhook signing secret, callback URL, explicit live opt-in and CORS origin are configured together.
- No live payment was initiated; live payment count remained zero at the catalogue verification snapshot.
