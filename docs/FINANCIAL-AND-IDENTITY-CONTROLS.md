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

An invoice is a formal payment request and a customer/project financial record. It is not:
- proof that a payment was received;
- approval of a project or a business decision;
- automatic authorization to release project work or deliverables.

Only verified payments reduce an invoice balance. Payment-provider notifications or customer screenshots alone do not constitute internal verification.

An authorized administrator remains responsible for:
1. reviewing payment-provider and internal payment evidence;
2. resolving exceptions and confirming the payment record;
3. making and recording project, milestone and deliverable release decisions;
4. preserving the decision, actor, timestamp and supporting evidence in the audit history.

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
