# Reevizit — current production release snapshot

**Snapshot date:** 9 December 2026  
**Repository:** `juicyblxst-lang/reevizit-platform`  
**Production branch:** `main`  
**Preview branch:** `feature/branding-catalogue`

> This is the latest operational snapshot. It supersedes older statements elsewhere in the operating history that say there has been no LIVE payment, that production Paystack is in TEST mode, or that the favicon follow-up is still awaiting deployment. Historical entries are retained as historical evidence.

## Customer-facing website

**Official production URL:** https://reevizit.vercel.app

This is the verified Vercel production domain for the Reevizit project. Share this URL with prospective customers. Do not share a Vercel preview deployment URL or the preview API hostname.

## Production and preview routing

- Vercel project: `reevizit`.
- Production domain: `reevizit.vercel.app`, verified and attached to the production deployment.
- Last independently checked production deployment before this snapshot: `dpl_fdckiqPj5LjxHsXueZDMFYzjD12h`, state `READY`, branch `main`, source commit `beb069834738addd0b039d29f6a6021ec6a9bc9e`.
- Production Vercel environment variable `REEVIZIT_API_BASE_URL` was read back as `https://reevizit-api.onrender.com`.
- The branch-scoped Vercel Preview variable for `feature/branding-catalogue` points to `https://reevizit-api-catalogue-preview.onrender.com`.
- Render production API: service `reevizit-api`, URL `https://reevizit-api.onrender.com`, branch `main`.
- Render preview API: service `reevizit-api-catalogue-preview`, URL `https://reevizit-api-catalogue-preview.onrender.com`, branch `feature/branding-catalogue`.

A recent pending NGN 500 payment attempt was recorded at 2026-12-09 14:06:49 UTC with `environment=test`. It coincided with the preview API deployment and is consistent with a preview checkout. The available evidence does not conclusively identify the browser URL that created that attempt. It is not evidence that the production Vercel alias is configured to use the preview API: the production Vercel API origin was independently read back as the production Render API. Do not use the preview URL for customer testing.

The production Render service exposes the expected Paystack variable names, including `PAYSTACK_MODE`, `PAYSTACK_LIVE_ENABLED`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, and the callback/CORS settings. Secret values are not recorded here. The successful LIVE transaction below is runtime evidence that the production payment path authenticated and processed a LIVE charge.

## First successful LIVE payment

The owner completed a genuine NGN 500 payment on 9 December 2026:

- Reevizit reference: `RVZPAY-f4066c9745d547608ee327702dcd07df`.
- Paystack transaction ID: `6844362808`.
- Payment status: `confirmed`; NGN 500 received and applied.
- Signed webhook: `live:charge.success:6844362808`; `charge.success`; signature valid; event processed.
- Receipt: `RCT-2026-000047`; owner confirmed the receipt email arrived.
- Journal: `3205265b-2d6e-467f-b2c3-99b01c6c69d3`; posted and balanced, NGN 500 debit = NGN 500 credit.
- Exactly one matching LIVE payment, processed event, receipt and posted journal were present in the audit.

This confirms the core production checkout, provider verification, signed webhook, receipt and balanced journal path. A deliberate duplicate-webhook replay in LIVE remains untested.

## Favicon and frontend

- The orange Reevizit mark is the SVG favicon asset and has a transparent background.
- The metadata now prefers the SVG first, with the ICO retained as a compatibility fallback. This is intended to avoid browsers selecting a raster icon that may display a visible matte/edge.
- The metadata uses a new cache-busting version. The deployed browser appearance still needs the owner's visual confirmation after a hard refresh.
- The existing responsive CSS covers catalogue, selection bar, checkout, consent dialog, payment confirmation and receipt actions. Manual iOS/Android device acceptance remains outstanding; source review is not a substitute for device QA.
- The owner reports the desktop UI is acceptable.

## Remaining operational checks

| Item | Current status |
|---|---|
| Production customer URL | Verified: https://reevizit.vercel.app |
| Production Vercel API origin | Verified: production Render API |
| First LIVE payment / signed webhook / receipt / balanced journal | PASS |
| Duplicate webhook replay in LIVE | Outstanding |
| Paystack automatic retry after an actual HTTP 503 | Not verified |
| Paystack settlement and bank payout for the first payment | Pending owner confirmation in Paystack Payouts and bank statement; check net amount after fees |
| Mobile visual QA on real devices | Outstanding |
| Favicon appearance after the SVG-first update | Awaiting owner visual confirmation |
| Settlement-sync/admin bank matching workflow | Deferred |
| Independent backup/restore proof and critical alert delivery | Outstanding |
| Admin sign-in and protected-access smoke test | Outstanding |

## Customer-sharing guidance

Share only the official production URL above. Customers should choose an actual service/package from the public catalogue and complete the normal consultation commitment checkout. The commitment fee is 10% of the selected service/package total, is non-refundable, and the remaining service discussion/payment is handled through the established WhatsApp consultation flow.

**Catalogue cleanup note:** The temporary `Production Payment Verification` entry remains published in the shared catalogue. It was created solely for the controlled NGN 500 production payment test, and its description identifies it as temporary. It has not been unpublished or deleted in this snapshot. Review its publication status before directing a genuine prospect to browse the catalogue.


## Milestone: First Working Version — Client-Facing Launch Baseline

**Accepted by the owner: 9 December 2026**

This is the first working version of Reevizit: the first point at which the owner considers the public-facing business website and customer acquisition/payment journey to be working as intended. This milestone is a product and operating milestone, not a claim that every future engineering, security, finance or administration task is complete.

The intended customer-facing outcome is achieved: a prospective client can visit the official website, understand and select Reevizit's published services/packages, make the consultation commitment through the LIVE Paystack checkout, receive payment confirmation/receipt, and continue the consultation through the established WhatsApp handoff. The owner has explicitly accepted this as the working version and intends to use it to receive real prospective-client enquiries.

### Evidence captured at this milestone

- Official customer website: https://reevizit.vercel.app
- First genuine LIVE payment: NGN 500; Paystack transaction ID `6844362808`; Reevizit reference `RVZPAY-f4066c9745d547608ee327702dcd07df`.
- LIVE payment record confirmed; signed `charge.success` webhook validated and processed.
- Receipt `RCT-2026-000047` issued; owner confirmed receipt email delivery.
- One posted, balanced double-entry journal recorded for the payment.
- Production website and API are separate from preview deployments; production Vercel API origin was verified as the production Render API.
- Owner accepts the current desktop experience and the overall customer-facing flow as the first working version.

### What this milestone means

- Reevizit is open for real prospective customers to discover the business and initiate the established client journey through the official production website.
- The current product is the baseline to preserve and improve. Future enhancements should build on this working version rather than treating the project as an unlaunched prototype or restarting settled product decisions.
- The customer-facing milestone is achieved even though the wider company operating system and internal administration are not yet complete.

### Explicitly deferred; not blockers to declaring this first working version

1. A dedicated security review and hardening pass, including access-control, secrets, abuse/rate limits, dependency and operational-security checks.
2. Admin experience, admin authentication/authorization, and internal operational controls.
3. Remaining finance/operations assurance: deliberate duplicate-webhook replay and retry-failure verification, settlement-to-bank reconciliation, refund/chargeback lifecycle, independent backup/restore proof and alert-delivery checks.
4. Final manual iOS/Android device QA and owner confirmation of the SVG-first favicon appearance.
5. Cleanup decision for the temporary `Production Payment Verification` catalogue entry before wider customer promotion.

These items remain tracked as follow-up work. Their existence does not reverse the owner's acceptance of the first working client-facing version. Do not label them passed until independently verified.

### Change-control rule

Preserve this milestone as a historical baseline. Do not silently rewrite it when later releases improve the product. Record subsequent milestones as new dated entries, distinguish production from preview, and retain the evidence and known limitations of this accepted version.
