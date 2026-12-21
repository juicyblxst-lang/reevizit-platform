# Reevizit Financial and Identity Control Rules

Status: governing constraints from owner decisions A04, A09 and A12.
Last reviewed: 21 December 2026.

## A04 — Customer identity correction

- Preserve the existing identity-immutability policy.
- Do not create a customer-facing identity edit/correction workflow in Version One.
- Never silently overwrite a consultation's customer identity or an associated payment attempt.
- Any exceptional correction is handled manually outside the public checkout workflow, with the original identity and payment history retained.
- Reconsider a controlled correction workflow only when real cases justify the additional identity-verification and audit complexity.

## A09 — Invoice, payment verification and project authorization

**Owner decision: invoices are prepared and issued manually by the administrator. The platform does not generate or send invoices automatically.** This supersedes the earlier proposed automatic invoice generation after the 10% consultation commitment.

An invoice remains a formal payment request and a customer/project financial document. It is not:
- proof that a payment was received;
- approval of a project or a business decision;
- automatic authorization to release project work or deliverables.

The manual invoice decision does not change the automated payment and accounting lifecycle:
- consultation commitment calculation, checkout and payment verification remain automated;
- payment receipts remain automatically generated after successful payment confirmation;
- double-entry ledger posting, payment tracking and reconciliation remain in scope;
- only verified payments reduce recorded balances.

Invoice preparation and delivery are operational tasks performed by the administrator outside automated invoice-generation functionality. Do not introduce an automatic invoice-generation or invoice-email step after consultation payment. Do not remove or casually alter existing project invoice records, instalment relationships, payment triggers or accounting controls: inspect their dependencies before any future schema or code change. Existing project-billing records may still be required to track manually issued project invoices and verified instalment payments.

An authorized administrator remains responsible for:
1. preparing and issuing the invoice manually;
2. reviewing payment-provider and internal payment evidence;
3. resolving exceptions and confirming the payment record;
4. making and recording project, milestone and deliverable release decisions;
5. preserving the decision, actor, timestamp and supporting evidence in the audit history.

The platform must not infer project approval or deliverable release solely from invoice status or payment completion. This does not establish a two-admin approval requirement; dual control remains a separate policy decision.

## A12 — Refund handling

- There is no customer-facing refund workflow in Version One.
- The platform must not accept refund requests, initiate provider refunds, approve refunds or represent that a refund occurred because it was discussed or agreed.
- Any exceptional customer conversation is handled manually outside the platform.
- If a refund is actually executed manually, its financial effect must be recorded through controlled accounting operations with evidence and audit history.
- Ordinary payment records are not deleted or rewritten to disguise a refund.

## Verification notes

- The live database function inventory returned no public functions with refund-related names at the time of inspection.
- Historical migrations explicitly removed refund workflows and refund policy metadata.
- This is not a complete proof that no frontend text, route alias or external operational process mentions refunds; repository-wide route/UI review remains part of release verification.
- Existing database commercial-snapshot immutability protects the customer brief and pricing snapshot. Identity fields must remain unchanged by any new retry or correction implementation.
