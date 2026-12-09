# LIVE production record

**Role:** Authoritative record of actual customer-facing production behavior.  
**Baseline date:** 9 December 2026.  
**Important:** The production website and API are deployed. The owner confirms LIVE Paystack mode, the live API key, the separate `whsec_` signing secret and LIVE webhook registration. No live payment has yet been verified.

## Production state — 9 December 2026, post-promotion

Current production state:

- Production branch: `main`, reconciled merge commit `9111a8e403235c498632c7d1970e319afd8a9dd1`. PR #1 merged at `2229a70d36e9a58c32aa8bf3d81f77a8eb2a7fea`; feature and main refs are aligned.
- Production Render API: service `reevizit-api`; automatic deployment from reconciled commit `9111a8e403235c498632c7d1970e319afd8a9dd1` must be verified before the first live charge.
- Production Vercel website: current deployment `dpl_2hbHVR838kNECZjKLrj49URrVoW8` is READY on `2dcfab6b7b1ca048df6b47bccae144467bb50af8`; one manual deployment from `9111a8e403235c498632c7d1970e319afd8a9dd1` is required after CI.
- Production Render variable names include `PAYSTACK_MODE`, `PAYSTACK_LIVE_ENABLED`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `PAYSTACK_CALLBACK_URL` and `CORS_ALLOWED_ORIGINS`. The owner confirms `PAYSTACK_MODE=live`, `PAYSTACK_LIVE_ENABLED=true`, an `sk_live_` key and the separate `whsec_` signing secret. Secret values are not readable through connected tools. The owner also confirms the LIVE Paystack webhook URL is registered.
- Live payment activity: zero.
- Live payment/journal records: zero at the inspected snapshot.
- The feature Render API remains a separate preview service; production is now on the merged application release.

The catalogue pricing migration was applied to the shared Supabase project and directly verified. The feature application code has since been merged and deployed to both production surfaces. The public App & Product Launch Kit filter and responsive layout updates are in the production frontend. Never assume a database change is the same as a frontend deployment.

## Production activation record

Record the following before accepting customer payments:

- [x] Exact release commit and approved PR/merge record — PR #1 merged at `2229a70d`.
- [x] Production Render API deployment commit and healthy status — `dep-dcckl749v7es73as7670`, API startup log confirms listening.
- [x] Production Vercel deployment commit and healthy status — `dpl_8H1UjiuniHVYWAzG5TNb6p4cqN6A`, READY.
- [ ] Frontend-to-production-API routing verified.
- [ ] Production Supabase migration/schema compatibility verified.
- [ ] Trusted owner administrator sign-in and protected API access verified.
- [ ] Switch `PAYSTACK_MODE=live` and `PAYSTACK_LIVE_ENABLED=true` only after both live secrets are configured and validated.
- [ ] Production-only `PAYSTACK_SECRET_KEY` (`sk_live_...`) configured in Render secret manager (record presence/prefix only; never value).
- [ ] `PAYSTACK_WEBHOOK_SECRET` configured and modern signature verification confirmed.
- [ ] `PAYSTACK_CALLBACK_URL=https://reevizit.vercel.app/checkout/confirmation` and origin `https://reevizit.vercel.app` included in `CORS_ALLOWED_ORIGINS`.
- [ ] Paystack live webhook destination `https://reevizit-api.onrender.com/api/v1/webhooks/paystack` configured and verified.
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
- Vercel feature preview is READY on code commit `ffb8a6a1`; no production frontend promotion has occurred.
- Live Paystack remains intentionally disabled. Production has `PAYSTACK_MODE=test` and `PAYSTACK_LIVE_ENABLED=false`; the direct Render service-variable listing does not show `PAYSTACK_SECRET_KEY`, `PAYSTACK_CALLBACK_URL` or `PAYSTACK_WEBHOOK_SECRET`. Linked environment-group values are not included in that listing. Do not switch to live until all required live values are securely configured and verified.
- No live payment was initiated; live payment count remained zero at the catalogue verification snapshot.

### Post-promotion deployment and ledger checks

- PR #1 merged to `main` at `2229a70d36e9a58c32aa8bf3d81f77a8eb2a7fea`.
- Render production API deployment `dep-dcckl749v7es73as7670` is live. Build completed successfully; logs show API listening on port 10000.
- Vercel production deployment `dpl_8H1UjiuniHVYWAzG5TNb6p4cqN6A` is READY and owns `reevizit.vercel.app`.
- Post-merge CI run `48302830269` passed.
- Direct Supabase counts: TEST = 17 payments, 17 events, 17 receipts, 3 journal entries; LIVE = zero in all four tables. All posted TEST journals balance; zero unbalanced posted journals.
- Production Render was explicitly set to `PAYSTACK_MODE=test` and `PAYSTACK_LIVE_ENABLED=false` as a safe hold because live credentials were not available. A second Render deploy is picking up this explicit safe-mode configuration.
- Manual visual review across desktop/tablet/mobile, authenticated admin smoke test, production CORS/callback check, live Paystack configuration and real-money payment acceptance remain open.

### Deployment cadence — manual Vercel release

- Vercel Git auto-deployment is disabled for all branches in the repository `vercel.json` (`git.deploymentEnabled: false`). Git pushes must not create Vercel deployments.
- Production Vercel releases are to be triggered manually only after the final code changes are complete and CI passes. This avoids a build for every documentation or incremental commit.
- Current production deployment `dpl_2hbHVR838kNECZjKLrj49URrVoW8` is READY on commit `2dcfab6b7b1ca048df6b47bccae144467bb50af8` and has the `reevizit.vercel.app` alias. It includes the merged application release at `2229a70d`.


### Production Paystack configuration prepared — 9 December 2026

The non-secret production settings have been saved on the Render `reevizit-api` service without triggering a deployment. They will apply on its next deployment:

- `PAYSTACK_MODE=test` (safe hold)
- `PAYSTACK_LIVE_ENABLED=false` (safe hold)
- `PAYSTACK_CALLBACK_URL=https://reevizit.vercel.app/checkout/confirmation`
- `CORS_ALLOWED_ORIGINS=https://reevizit.vercel.app`

The owner confirms `PAYSTACK_MODE=live`, `PAYSTACK_LIVE_ENABLED=true`, the live `sk_live_` API key and the separate `whsec_` signing secret are configured in Render. Variable names are present; secret values remain unreadable to connected tools. Do not paste secrets into chat or repository files.

The production webhook endpoint implemented by the API is `https://reevizit-api.onrender.com/api/v1/webhooks/paystack`. Paystack Dashboard webhook configuration is external to Render and was not verifiable through the connected tools; confirm the LIVE-mode webhook points to this endpoint before accepting live payments.

All Paystack transaction initialization paths (public consultation checkout, admin consultation top-up and admin invoice payment) now pass the configured callback URL. The callback route accepts Paystack's `reference` and `trxref` query parameters and verifies the transaction server-side before showing a receipt.


## Owner-confirmed LIVE activation update — 9 December 2026

- LIVE mode switches and credentials have been entered by the owner in Render; the connected service audit confirms the variable names are present but does not expose secret values.
- Paystack LIVE webhook registration has been completed by the owner at `https://reevizit-api.onrender.com/api/v1/webhooks/paystack`.
- Callback URL: `https://reevizit.vercel.app/checkout/confirmation`; production CORS origin: `https://reevizit.vercel.app`.
- The modern timestamped webhook verifier is implemented. Actual live signature acceptance and Paystack API authentication remain unverified until a real LIVE event/checkout occurs.
- The public `Production Payment Verification` service is published at USD 3.60. At the current USD/NGN reference rate 1,389.4583, the server-side 10% calculation yields ₦500.205 and rounds to ₦500. The service is in the shared catalogue, so it is visible to TEST and LIVE reads.
- No live payment, event, receipt or journal exists at the latest database snapshot. The first controlled, legitimate ₦500 payment is the next owner action after deployment and health verification.


## First successful LIVE payment — 9 December 2026

The first real production payment has completed end-to-end. This supersedes earlier notes that no LIVE payment/event/receipt/journal existed or that live webhook acceptance remained unverified.

- Amount: NGN 500.00; currency: NGN.
- Reevizit payment reference: `RVZPAY-f4066c9745d547608ee327702dcd07df`.
- Paystack transaction ID: `6844362808`.
- Payment row: `c28dddf5-8e2e-4eb0-b053-335e861da5ea`; status `confirmed`; amount received and applied both NGN 500.00.
- Webhook event: `live:charge.success:6844362808`; event type `charge.success`; `signature_valid=true`; processing status `processed`.
- Exactly one matching LIVE payment, one valid processed event, one receipt and one posted journal were found.
- Receipt: `RCT-2026-000047`, amount NGN 500.00. The owner also confirms the receipt email arrived.
- Journal entry: `3205265b-2d6e-467f-b2c3-99b01c6c69d3`, status `posted`; two lines balance NGN 500.00 debit against NGN 500.00 credit. Memos: “Full verified funds received” and “Invoice receivable settled”.
- Paystack Dashboard showed the transaction successful. The bank payout is a separate Paystack settlement process and is not represented by the Reevizit payment ledger.
- Nigerian automatic payout schedule is T+1 working day. Check Paystack Dashboard → Payments → Payouts for the payout batch, net amount after fees, destination account and status. For a payment on Wednesday 9 December 2026, expected payout is Thursday 10 December 2026, subject to working-day and payout-account status.
- The exact Paystack processing fee and net payout should be read from the transaction/payout details; do not assume the gross NGN 500 is the bank credit.
- No refund, chargeback or manual payout action was initiated as part of this verification.
