# Milestone: Reevizit First Working Version

**Milestone date:** 9 December 2026  
**Status:** OWNER ACCEPTED  
**Classification:** First working client-facing version / operating baseline

## The moment

This milestone records the point at which Reevizit moved from a project being built and prepared for launch to a working customer-facing business website.

The owner explicitly accepts this as the first working version. The public-facing experience is now considered good enough for prospective clients to discover Reevizit, reach the business, select services/packages, make the consultation commitment through the live payment journey, receive confirmation, and continue the consultation through WhatsApp.

This is the baseline to preserve. Future work improves and extends it; it does not erase the fact that this first working version was achieved.

## Official customer entry point

**https://reevizit.vercel.app**

This is the production website to share with prospective customers. Preview deployment URLs and preview API endpoints are not customer links.

## What has been achieved

- Public Reevizit website and service catalogue are live on the official production domain.
- Customer-facing service/package discovery and selection flow is in place.
- Consultation commitment rule is implemented: 10% of the selected service/package total, non-refundable; remaining service discussion/payment continues through the established WhatsApp consultation process.
- Paystack LIVE checkout has processed a genuine NGN 500 transaction.
- Production payment confirmation and signed webhook processing succeeded.
- Receipt was issued and the owner confirmed receipt email delivery.
- A posted double-entry journal was created and independently checked to balance.
- Production and preview website/API environments are distinct; the production Vercel API origin was verified against the production Render service.
- The owner accepts the desktop presentation and the overall client-facing journey as the first working version.

## First LIVE transaction evidence

- Amount: NGN 500.00.
- Reevizit payment reference: `RVZPAY-f4066c9745d547608ee327702dcd07df`.
- Paystack transaction ID: `6844362808`.
- Payment row: `c28dddf5-8e2e-4eb0-b053-335e861da5ea`, status `confirmed`.
- Webhook: `live:charge.success:6844362808`, `charge.success`, signature valid, processed.
- Receipt: `RCT-2026-000047`; owner confirmed email delivery.
- Journal: `3205265b-2d6e-467f-b2c3-99b01c6c69d3`, posted; NGN 500 debit equals NGN 500 credit.

Detailed payment evidence and boundaries are maintained in `docs/OPERATIONS/LIVE/ACCEPTANCE-MATRIX.md` and `docs/OPERATIONS/LIVE/PROJECT-HISTORY.md`.

## What this milestone does not claim

This is a product/operating acceptance of the customer-facing journey. It is **not** a complete security certification, full financial-controls sign-off, or completion of the company's internal administration system.

The following work remains intentionally separate:

### Next phase: security review and hardening

- Review authentication, authorization and access boundaries.
- Review secrets, environment separation and deployment permissions.
- Review input validation, abuse controls, rate limits and payment edge cases.
- Review dependencies, logging, monitoring, alerting and incident response.
- Verify backup and restore procedures and production data protection.

### Later phase: admin and internal operations

- Admin experience and protected admin access.
- Internal operational controls and workflows.
- Settlement ingestion and bank reconciliation interface.
- Additional reporting and oversight capabilities.

### Other follow-up assurance

- Deliberate duplicate-webhook replay and provider retry-failure testing.
- Refund and chargeback lifecycle verification.
- Confirm Paystack payout and net bank settlement for the first live transaction.
- Manual iOS/Android device QA.
- Owner confirmation of the SVG-first favicon appearance.
- Decide whether to unpublish/remove the temporary `Production Payment Verification` catalogue entry before broader promotion.

These are tracked follow-ups, not reasons to downgrade the accepted first working version. Do not mark any of them complete until evidence exists.

## Preservation rule

Keep this milestone as a permanent historical record. Do not silently rewrite or replace it when later versions ship. Add a new dated milestone for later releases, retain the scope and evidence of this first working version, and distinguish owner acceptance from independently verified technical controls.
