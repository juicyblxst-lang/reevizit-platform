# Reevizit production release queue

**Queue branch:** `release-queue/audit-decisions-pending-production`
**Base branch:** `main`
**Queue status:** Open — implementation in progress; not released to production.
**Production API:** Render service is currently suspended due to billing.

## Purpose

Hold approved audit-decision implementations until the owner is ready to restore Render and authorize a production release. Work on this branch is not production deployment approval.

## Release rules

1. Implement approved decisions in small, reviewable workstreams.
2. Add targeted API, web and isolated PostgreSQL tests with each change.
3. Commit completed workstreams to this branch.
4. Keep this branch separate from `main`; do not merge it automatically.
5. Do not run production migrations, enable live payments, or deploy to production from this queue.
6. CI passing means CI verified only. It does not mean production verified.
7. Record the exact code commit, migration identifiers, CI runs, unresolved risks and production checks for each workstream below.
8. When Render is restored and the owner authorizes release, reconcile this queue with the then-current `main`, review migration safety, merge deliberately, deploy, and verify production.

## Status definitions

- **Approved** — owner decision is settled.
- **In progress** — implementation is underway.
- **Implemented / CI pending** — code is committed; automated checks have not completed.
- **CI verified / production pending** — isolated checks passed; live verification remains.
- **Blocked** — an identified dependency prevents implementation or verification.
- **Production verified** — only after dated evidence from the intended production environment is recorded.

## Approved audit workstreams

- [ ] A01 — Preserve purchasability of published fixed-price packages when component services are archived.
- [ ] A02 — Scheduled payment expiry with provider reconciliation before expiry.
- [ ] A03 — Atomic expiry and replacement protection for Paystack checkout sessions.
- [x] A04 — No customer-facing identity correction workflow; preserve immutable history (policy decision; no feature required).
- [ ] A05 — Retry an expired/failed payment using the same consultation and a fresh payment attempt.
- [x] A06 — Retire standalone public inquiry form/API; preserve internal inquiry lifecycle. Implemented on main in `4448d7b135a21263ba70d068ff0413317bc0f548`; production deployment not verified. Reconcile this already-landed change when releasing the queue.
- [ ] A07 — Abandoned payment status mapping: policy is unresolved; do not change without recovering/confirming owner decision.
- [ ] A08 — Decouple NGN checkout from USD display FX; USD display-only, live rate, upward rounding to next $50.
- [ ] A09 — Preserve manual admin payment verification and project/deliverable release decisions; record audit evidence.
- [ ] A10 — Least-privilege execute grants for the three identified SECURITY DEFINER functions.
- [ ] A11 — Enable Supabase compromised-password protection.
- [x] A12 — No customer refund workflow; refund handling remains outside Reevizit (policy decision; ensure no misleading workflow).
- [ ] A13 — Disaster recovery programme, backup retention verification, RPO/RTO and isolated restore testing.
- [ ] A14 — Restore Render API when owner is financially ready; production runtime verification is blocked until then.
- [ ] A15 — Enforce environment separation for finance exports.
- [ ] A16 — Enforce milestone/project/environment ownership on every milestone update.

## Commercial rules to preserve

- NGN is authoritative for Version One catalogue, checkout and payment. USD is display/marketing only and is not payable.
- Consultation commitment is 10%, non-refundable, and credited toward the 50% initial project payment.
- Another 40% completes the initial 50%; final 50% is the remaining balance.
- Only verified payments reduce invoice balances.
- Invoice generation is not proof of payment or authorization to release a project/deliverable.
- Payment processing fees are absorbed by Reevizit.

## Production release checklist

- [ ] All applicable workstreams implemented and committed.
- [ ] API tests and web build pass.
- [ ] Isolated database migration and lifecycle tests pass.
- [ ] Current `main` changes reconciled with this queue; no unrelated work overwritten.
- [ ] Production migration history and schema differences reviewed; no blind migration or fake history.
- [ ] Render API restored by the owner.
- [ ] Owner explicitly authorizes production deployment and any live database changes.
- [ ] Controlled production checkout, webhook, payment, admin and finance verification completed as applicable.
- [ ] Production deployment commit, migration IDs, date, test results and evidence recorded here.

**Important:** This queue is a staging area for implementation, not a claim that changes are production-ready. Nothing on this branch should be described as deployed until the production release checklist is completed.
