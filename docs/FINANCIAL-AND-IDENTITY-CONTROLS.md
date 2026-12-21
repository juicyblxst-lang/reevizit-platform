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


## Authoritative negotiated-price and payment-allocation rule

- The accepted quotation is the sole authority for the final agreed project value.
- The original consultation price snapshot and the actual verified consultation payment remain immutable historical facts.
- When the client proceeds, credit the exact amount actually received and verified. Never recalculate that historical payment as a percentage of the negotiated final price, overwrite its amount, or create a fictitious adjustment.
- The consultation credit counts toward the initial 50% project payment. The additional commencement amount is the difference between 50% of the accepted project value and the verified credit already received. The completion amount is the remaining 50%.
- In all cases, the verified credit plus the additional commencement amount plus the completion amount must equal the accepted project value exactly, to kobo precision.
- If the verified credit already equals or exceeds the initial 50% tranche, or exceeds the accepted project value, do not fabricate a zero/negative instalment or silently reallocate it. Hold schedule creation for an explicit administrative review.
- Invoice balances, payment requests, receipts, double-entry postings and reconciliation must all agree with these same amounts. Only verified payments reduce outstanding balances. A posted financial record is never rewritten to make a negotiated price appear to have been the original price.
- This rule applies to every accepted quotation and verified consultation credit; examples in tests are regression fixtures, not fixed prices or special-case business logic.
