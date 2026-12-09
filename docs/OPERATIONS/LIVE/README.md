# LIVE production record

**Role:** Authoritative record of actual customer-facing production behavior.  
**Baseline date:** 9 December 2026.  
**Important:** This is a baseline, not a declaration that production payments have been activated.

## Production state at the last supplied audit

The 9 December production-readiness audit recorded:

- Production branch/deployment: `main`; PR #1 was Draft, open and unmerged.
- Production Render API: still on the older `main` deployment (audit snapshot commit `8613b13a`).
- Production Vercel website: still on `main`.
- Production Paystack variables: `PAYSTACK_MODE`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_CALLBACK_URL` and `PAYSTACK_WEBHOOK_SECRET` were absent at the time of that audit.
- Live payment activity: zero.
- Live payment/journal records: zero at the inspected snapshot.
- The feature Render API and its TEST flow are not the production website/API.

These details must be refreshed against the provider dashboards and production services before enabling charges. Never assume the historical snapshot is still current.

## Production activation record

Record the following before accepting customer payments:

- [ ] Exact release commit and approved PR/merge record.
- [ ] Production Render API deployment commit and healthy status.
- [ ] Production Vercel deployment commit and healthy status.
- [ ] Frontend-to-production-API routing verified.
- [ ] Production Supabase migration/schema compatibility verified.
- [ ] Trusted owner administrator sign-in and protected API access verified.
- [ ] Live Paystack mode and live secret configured in production secret manager (record variable presence/reference only; never values).
- [ ] Live webhook signing secret configured and modern signature verification confirmed.
- [ ] Production callback URL verified.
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
