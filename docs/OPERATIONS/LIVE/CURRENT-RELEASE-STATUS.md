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
