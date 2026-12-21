# Reevizit owner decision register

**Purpose:** Preserve owner decisions as implementation requirements. Do not reopen settled decisions or ask the owner to repeat them.

## Agreed implementation focus
1. Double-entry accounting.
2. Complete payment lifecycle.
3. Internal operational controls.
4. Reconciliation and financial controls.

Project lifecycle expansion is intentionally limited to the already-approved manual operating model. Do not invent automated customer portals, revision workflows, project communications or staff operations. Security preferences explicitly answered in the later owner questionnaire are recorded below; unanswered security choices remain open and must not be guessed.

## Settled commercial, customer and project rules

- Consultation commitment is **10%** and credited toward the project if the client proceeds.
- USD is the commercial base currency.
- NGN, USD and USDT are separate accounting currencies. No silent conversion and no combined cross-currency totals.
- Paystack: **sandbox first**; production charges remain disabled.
- USDT customer-payment support remains in scope but activation is deferred until token/network precision, provider, custody/settlement and confirmation policy are resolved.
- Inquiries and consultations are handled manually by the owner through WhatsApp. No automated customer qualification or AI-led customer conversation.
- Quotes are manually created and approved after consultation; validity is selected per quote.
- Quote acceptance/decline is confirmed through WhatsApp and manually recorded by the owner.
- Projects are manually created after quote acceptance.
- Project start payment/deposit requirement is configurable per project.
- Project completion is manually marked by the owner; client delivery confirmation is not mandatory.
- Revision allowance is set manually per project; extra revisions carry an additional fee determined manually.
- Cancellation terms and any amount owed are decided case by case by the owner.
- Deadlines, milestones and deliverables are set manually per project.
- Project files are managed externally; Reevizit tracks project details and delivery status.
- Private project notes are owner-only; project activity history is chronological.
- Reevizit does not process or record refunds. Any exceptional refund is handled manually outside the website and outside Reevizit. Payment confirmation, unpaid follow-up, client notifications, overdue charges and contractor payouts are handled manually.
- The system calculates and records website financial activity; the owner retains approval and verification control.
- External bank transfers, cash payments and expenses can be entered manually into the same accounting system while preserving method and currency.
- One business/location and one owner operator for now; do not create additional staff accounts.
- Important actions require an audit trail. Posted financial records are immutable; corrections use traceable adjustments/reversals.
- Important irreversible financial/admin actions require explicit confirmation.
- Automated database/financial backups: daily for 30 days and monthly for 12 months.
- Backup restore requires explicit owner approval; never overwrite current data automatically.
- Backup verification preference was asked as Decision 64, but the answer is not present in the retrievable decision record. Do not claim an answer or invent a recovery-test policy.
- Unified owner dashboard should show actual revenue, expenses, invoices, active projects, cash position and performance. Currency balances remain separate.
- Finance exports are not a current priority; accurate in-app accounting and reporting come first.
- Expenses: category suggestion can be changed or left uncategorized; receipt attachment optional; entered manually; record and post in one step; actual payment method required; vendor/payee not required.
- Reconciliation: automatically match exact cases, suggest uncertain matches for owner selection, detect duplicates, retain unmatched exceptions; daily matching plus manual on-demand reconciliation; explicit confirmation before finalization; differences investigated and corrected manually; preserve complete history.
- Financial dashboard date range is owner-selectable and remembers the last selection.
- External currency conversion records original amount/currency, converted amount/currency, actual rate and transaction date.
- FX rates are retrieved live, then reviewed or overridden by the owner before use. Preserve source, timestamp and override. Later rate changes never silently rewrite history; revaluation is suggested and requires owner approval.
- Financial periods can be closed and manually reopened. Closed-period corrections use traceable adjustments/reversals. A period cannot close while reconciliation exceptions remain unresolved.
- Financial backup retention: daily 30 days and monthly 12 months.

## Known later security/privacy decisions

The following decisions are specifically retrievable from the later owner questionnaire and must be applied where the corresponding feature exists:

- Decision 105: **C** — automatic recovery resume after one hour, with email notification.
- Decision 106: **A** — detect unusual patterns and notify immediately.
- Decision 107: **A** — retain approximate location permanently. This is sensitive operational metadata; store only the approved approximation, not precise coordinates.
- Decision 108: **A** — location information visible only to the owner.
- Decision 109: **A** — location granularity limited to country/city.
- Decision 149: **A** — store comparison snapshots in the main security database, not a separate history store.
- Decision 150: **A** — comparison snapshots immutable.
- Decision 151: **C** — preserve both original and corrected snapshots.
- Decision 152: **A** — owner authorizes corrections.
- Decision 153: **B** — correction reason optional.
- Decision 154: **B** — record correction timestamp only; do not separately record owner identity for this comparison correction event.
- Decisions 155–161: recorded option sequence **C, C, B, A, A, C, C** in the prior conversation summary, but their question wording/topics are unavailable in the retrievable record. Do not map these options to features until the original questions are recovered.
- Decision 162: comparison access question was asked, but no answer is present in the retrievable record.
- Decision 163: **C** — existing authentication is sufficient.
- Decision 164: **C** — do not track viewing activity.
- Decision 165: **C** — no separate unauthorized-attempt tracking.
- Decision 166: **C** — future-admin access should be configurable, but the owner subsequently said to leave future admins for now.
- Decision 167–168: exact topics and answers are unavailable in the retrievable record; do not infer.
- Decision 169: **A** — future admins cannot access incident records.
- Decision 170: **A** — notifications are owner-only.
- Decision 171: **A** — only the owner can view or change security settings. Future admins are out of scope for now.
- Decision 172: **C** — important security-setting changes require password re-entry and an email verification code.
- Decision 173: **C** — retain security-setting change history for one year.
- Decision 174: unanswered in the retrievable record; do not infer a notification method.
- Decision 200: no answer is recorded in the available context. Do not invent one.

**Questionnaire completeness note:** The owner reports having answered 199 questions. This repository register includes the settled requirements available in the current project record, but the full question/answer transcript for decisions 64–104, 110–148, 155–162 topics, 167–168 and 174–199 was not recoverable from the current context. Do not treat those gaps as rejected features or settled defaults. Recover the original conversation transcript before implementing any feature that depends on those missing choices.

## First owner administrator
- The owner account already exists and is email-confirmed in the intended Supabase Auth context.
- The implementation must verify the exact Auth project and assign the trusted admin claim through a supported Supabase Auth Admin/dashboard action.
- Reevizit authorization trusts `app_metadata.role === "admin"` or `app_metadata.roles` containing `"admin"`; never trust editable `user_metadata`.
- Do not use direct SQL updates to `auth.users`, invent credentials or claim that admin access is verified before a real login/API test.

## Production migration strategy and release authorization
- Historical Stage 7/8 migration-source gaps exist in a Supabase project shared with other applications.
- Do not fake migration history, replay timestamp-renamed migrations, reset the database or run a blind `db push`.
- Recover original migration sources and reconcile schema/history before live changes, or prepare a reviewed forward-only repair plan with complete schema/data comparison and explicit authorization.
- PR #1 must remain Draft/unmerged and production must remain untouched until all release gates pass and the owner explicitly approves release.

## Owner decisions that remain genuinely unresolved
- Backup integrity verification question (Decision 64) — answer not recoverable.
- Comparison access question (Decision 162) — unanswered.
- Decision 174 security-change notification method — unanswered.
- Decision 200 — unanswered.
- Production migration and production release are approval gates; do not infer authorization from the questionnaire.

## Decision handling
- Do not ask settled decisions again.
- Do not infer answers for missing transcript sections.
- Apply known decisions to existing implementation only where the relevant feature exists and can be safely implemented.
- Keep all production, shared database, secret, payment activation, merge and deployment boundaries intact.


## Catalogue approval — 7 December 2026
- The owner has approved the current Reevizit service catalogue as a provisional working baseline.
- This approval is not a freeze: service records, descriptions, packages, pricing, deliverables and other catalogue fields must remain editable through the existing authorized admin catalogue workflow.
- The owner expects to make further changes. Do not treat today's approval as final commercial content approval or as authorization to publish fabricated services/prices.

---

## December 2026 — Consultation, payment, project and production-readiness decisions

**Authority:** These are later, explicit owner decisions made during the A01–A16 system audit. Where they conflict with older questionnaire defaults or earlier README wording, this dated section controls the named workflow. Do not silently apply an older conflicting rule.

### Commercial and checkout policy

- **Currency authority:** NGN is authoritative for the Version One catalogue, pricing, checkout, payment and financial records. USD is display/marketing only and is never payable in Version One.
- **USD display:** Use a live FX rate for display conversion, round upward to the next USD $50, and show no cents. FX outages or stale rates must not block NGN checkout. FX changes never change NGN catalogue prices.
- **Consultation and invoice instalments:** The 10% non-refundable consultation commitment is credited toward the 50% initial project payment, not charged on top. The customer then pays another 40% to complete the initial 50%; the final 50% is the remaining balance. For a ₦4,500,000 project: ₦450,000 commitment, ₦1,800,000 additional initial payment, ₦2,250,000 final balance.
- **Invoice sequence — superseded by the later owner decision:** Invoices are prepared and issued manually by the administrator outside automated invoice-generation functionality. The platform must not automatically generate or email invoices after the 10% commitment or at another lifecycle stage. This changes invoice preparation only; automated consultation payment verification, automatic receipts after confirmed payments, ledger posting, payment tracking and reconciliation remain in scope. Existing project invoice records, instalment relationships and payment triggers must not be removed or altered without dependency review; they may still support recording manually issued project invoices and verified instalment payments. Only verified payments reduce balances.
- **Commitment fee:** Non-refundable.
- **Payment processing fees:** Absorbed by Reevizit.
- **Partial payment rule:** Follow the approved 50/50 project payment structure; do not invent alternative customer-facing partial-payment arrangements.
- **Discounts and price changes:** Existing backend-authoritative pricing and snapshot controls remain mandatory; never let frontend totals override the server's commercial calculation.

### A01–A16 audit decisions

| ID | Owner decision / required behaviour | Current disposition |
|---|---|---|
| A01 | A published, valid fixed-price package remains purchasable even if a component service is archived. An individual service purchase still depends on that service's publication status. | **Approved; implementation pending** |
| A02 | Payment expiry must be handled by a scheduled process. Reconcile provider and internal records before expiry; confirmed payments never expire; ambiguous outcomes go to manual reconciliation; all transitions auditable. | **Approved; implementation pending** |
| A03 | Enforce payment-session expiry atomically at database level. Never return an expired URL as valid. Check provider outcome before replacement; confirmed payments cannot receive another checkout; ambiguous outcomes are held for reconciliation. | **Approved; implementation pending** |
| A04 | Preserve identity immutability. Do not introduce a customer-facing identity correction workflow now. Any future correction must preserve the original payment/consultation history. | **Policy settled; no new correction workflow** |
| A05 | After a definitively expired/failed attempt, resume the original consultation with a fresh payment attempt. Preserve identity, brief, selection and commercial terms. Never reuse an expired Paystack URL or retry while payment outcome is successful/ambiguous. | **Approved; implementation pending** |
| A06 | Standalone public inquiry form is not part of the intended customer journey. Checkout collects customer details and project brief; internal inquiry records remain for operations and project lifecycle. | **Implemented** in commit 4448d7b135a21263ba70d068ff0413317bc0f548; CI passed. Public inquiry page redirects to services; public API route removed; internal inquiry records/admin routes retained. |
| A07 | Treat Paystack `abandoned` as definitive failure only after server-side verification of reference, environment, NGN currency and amount, and confirmation that no successful/ambiguous internal payment exists. Then expire the old attempt and allow a fresh attempt for the same consultation. Unverifiable or inconsistent outcomes remain in manual review. | **Owner approved; implemented in main; CI verification pending** |
| A08 | Separate NGN commercial pricing from USD display conversion. USD display may use live FX, but stale/unavailable FX must not block NGN checkout; round USD upward to the next $50; FX must not alter NGN prices. | **Approved; implementation pending** |
| A09 | Invoices are formal payment requests and customer/project financial records. The system must not autonomously approve business decisions or release projects/deliverables. An authorized administrator manually verifies payments and decides release; system records decisions and audit history. | **Policy settled; implementation/verification pending** |
| A10 | Apply least-privilege execution grants to reevizit_capture_project_instalment_payment(), reevizit_on_project_invoice_issued() and reevizit_sync_project_instalment_attempt_status(). Revoke unnecessary PUBLIC/anon/authenticated execution while preserving legitimate trigger execution and required roles. | **Approved; implementation pending** |
| A11 | Enable Supabase compromised-password protection for password creation/change/reset. Do not automatically lock out existing accounts. | **Approved; implementation pending** |
| A12 | No customer refund workflow in Reevizit. Refund requests, decisions and execution are handled manually outside the platform. Do not imply a refund occurred from an admin discussion or accounting reversal alone. | **Policy settled; ensure no misleading workflow** |
| A13 | Establish disaster recovery: automated backups, verify retention/availability, define RPO/RTO, perform isolated restore tests, validate customer/project/payment/invoice/accounting data and migration compatibility, document responsibilities and exercise recovery. Never test by overwriting production. | **Approved; implementation and restore evidence pending** |
| A14 | Production API and preview APIs are suspended due to billing. Owner intends to restore when financially able; do not pressure or make billing changes. Supabase/Vercel/GitHub are separate services. | **Operational blocker; production runtime verification pending** |
| A15 | Finance exports must be strictly environment-separated. Production exports contain production only; test exports contain test only; no combined export. Enforce on backend and label file/metadata. | **Approved; implementation pending** |
| A16 | Every milestone update must validate that the milestone belongs to the specified project and environment, and that the authenticated administrator is authorized. Reject mismatches and audit successful changes. | **Approved; implementation pending** |

### Additional payment and project lifecycle rules

- A retry after expiry uses the same consultation but a new payment attempt and unique provider reference/idempotency identity.
- A successful provider payment must never be expired or replaced by a second checkout.
- An ambiguous provider result must be reconciled before retry.
- Invoice generation and invoice status do not constitute proof of payment or authorization to release a project/deliverable.
- The owner/admin makes project and deliverable release decisions manually; the system enforces authorization and records the decision.
- Refunds remain outside the platform; accounting must accurately record any actual manually executed financial effect without creating a customer refund workflow.
- Preserve internal inquiry records and the consultation/project relationship even though the standalone public inquiry entry point has been retired.

### Implementation and production-verification status model

Use these labels consistently in documentation, issues and pull requests:

1. **Decision approved** — owner policy is settled; no implementation claim.
2. **Implemented — not production-verified** — code/schema change exists, but production behaviour has not been verified.
3. **CI verified** — relevant automated checks passed in isolated CI. This is not production verification.
4. **Pending production verification** — requires the live API/database/provider or a controlled production-like verification that is currently unavailable.
5. **Production verified** — evidence from the intended production environment is recorded, including date, commit/migration, exact checks and outcome.
6. **Blocked** — an external dependency prevents the next verification step; state the dependency.

Never mark an item Production verified solely because a build, unit test, isolated PostgreSQL suite or static inspection passed.

### Known current production constraints and safety boundaries

- The production Render API reevizit-api is suspended due to billing. Runtime checkout, webhook, admin and export verification cannot be completed until the owner restores service.
- No production Paystack transaction, production deployment or live Supabase migration is authorized merely by these decisions.
- The recent inquiry-flow retirement commit 4448d7b135a21263ba70d068ff0413317bc0f548 passed the main CI workflow and the isolated database job. This does not prove the Vercel production deployment or live API runtime has been updated.
- Current live database inspection confirmed the checkout-with-brief RPC, idempotency unique index and advisory transaction lock, plus field-level retry consistency checks. This was read-only inspection; no live concurrent checkout or provider transaction was performed.
- Preserve existing migration-history safeguards. Do not fake migration records, reset the shared database, replay historical migrations under new names or run a blind production migration.
- Production release, live schema changes and payment activation remain explicit owner approval gates.

### Tracking rule

Every approved decision above must remain traceable to implementation evidence. When code is changed, update this register with the commit/PR, relevant tests and status. When a test cannot run because production infrastructure is unavailable, leave the item **Pending production verification** or **Blocked**; do not mark it complete. The linked GitHub tracking issue is the execution checklist for remaining work.



- **A02/A03/A05:** Added the scheduled API-side Paystack expiry reconciliation worker, DB expiry-resolution RPC, database-level expired-URL guard and fresh-attempt retry RPC for the same consultation. Worker reconciles provider status before expiry, successful payments go through the guarded processor, definitive failed/not-found attempts expire, and ambiguous outcomes go to manual review. Retry rejects confirmed/ambiguous payment records and preserves the consultation identity and commercial snapshot. Migration/test files are in `supabase/migrations/20261221000200_expired_paystack_reconciliation_and_consultation_retries.sql` and `supabase/tests/audit_decision_payment_expiry_and_retry.sql`. A separate HTTP test covers retry after expiry. A07 is now settled by the owner: after successful server-side Paystack verification and internal no-success checks, `abandoned` maps to definitive expiry and may enter the existing safe retry flow; ambiguous or inconsistent outcomes remain in manual review.
- **A08:** Confirmed NGN-only authoritative DB pricing and checkout, USD-only display conversion, upward $50 USD display rounding, no cents/kobo display, and no FX dependency for NGN checkout. FX freshness now uses the CBN publication date rather than resetting freshness on each successful fetch of an old publication.
- **A09/A04/A12:** Codified existing policy constraints in `docs/FINANCIAL-AND-IDENTITY-CONTROLS.md`; no customer-facing identity correction or refund workflow is being added. Admins remain responsible for payment verification and project/deliverable authorization.
- **A13:** Added `docs/DISASTER-RECOVERY-RUNBOOK.md`. RPO/RTO and retention are draft proposals; backup/PITR and Storage coverage plus isolated restore remain unverified.
- **A11:** Added `docs/SECURITY-LEAKED-PASSWORD-PROTECTION.md`. Supabase Auth leaked-password protection remains disabled/unverified pending dashboard configuration and plan confirmation; this is not a database migration.
- **A14:** Render billing suspension remains an external production blocker; no paid service or billing change was made.


- **A11/A13 plan verification:** The connected Supabase organization was checked and is on the Free plan. Supabase documentation states leaked-password protection is Pro+ only; Free projects do not receive provider-managed daily database backups or downloadable backups, and database backups do not include Storage objects. A11 and A13 therefore remain operationally blocked without an eligible plan and an approved secure off-site backup arrangement. No billing or plan change was made.

## Mainline implementation status update — 21 December 2026

The approved decisions are being implemented directly on `main`; the temporary separate release queue was closed without merging. See `docs/PRODUCTION-IMPLEMENTATION-STATUS.md` for deployment and migration gates.

- **A01:** Already implemented in `20261220120000_authoritative_ngn_consultation_pricing.sql`. Fixed-price published packages can retain archived components; archived services are not independently purchasable. Avoid duplicating this rule.
- **A06:** Implemented in commit `4448d7b135a21263ba70d068ff0413317bc0f548`. Public inquiry page/API removed; internal inquiry records and admin management preserved. Production deployment not verified.
- **A10:** Implemented as a committed pending migration `20261221000100_harden_project_instalment_triggers_and_scope_milestones.sql`. It revokes PUBLIC/anon/authenticated direct execution on the three named trigger functions and retains service_role. Live database still has old grants until the migration is applied.

- **A15:** Legacy direct finance CSV export now filters rows by the server-selected payment environment and includes the environment in exported columns. The asynchronous export path already filtered and labelled environments. Code committed in `4e8d27dad190021b54b2cb8a1e28379b164effb4`; CI pending.
- **A16:** API route and database migration are committed on `main`. Milestone update now passes project ID and environment; database RPC checks the project's environment and that the milestone belongs to the specified project, then writes activity and audit records. Migration must be applied before deploying the new API route. CI verification is pending.
- **A02, A03, A05, A08, A11, A13 and A15:** Still require implementation and/or configuration/recovery work. A09 is a settled policy constraint: manual invoice issuance, with automated payment and accounting controls retained. Do not describe documentation alone as implementation.
- **A07:** Owner approved verified Paystack `abandoned` → expired/retryable; implemented in main with outcome classification tests.
- **A04 and A12:** Settled constraints, not new feature builds.
- **A14:** Render billing suspension; infrastructure blocker, not application-code work.

The A10/A16 regression SQL is `supabase/tests/audit_decision_security_and_milestone_scope.sql`; CI applies the migration and runs this test. CI result must be checked before marking these items CI verified.


## Authoritative negotiated-price and payment-allocation decision — 21 December 2026

The accepted quotation, not the original catalogue starting price, is authoritative for the final project value. The consultation checkout snapshot remains the immutable record of the original starting value and terms. The verified consultation payment remains the exact historical amount received.

When a consultation becomes a project:
1. Apply the exact verified consultation payment as a credit once; never recompute it as 10% of the negotiated final price.
2. Count that credit toward the first 50% of the accepted project value.
3. Calculate the additional commencement payment as 50% of the accepted value less the verified credit.
4. Calculate the completion payment as the remaining 50%.
5. Require the credit plus both outstanding instalments to reconcile exactly to the accepted project value in NGN kobo.

The original 10% consultation calculation governs checkout only. It is not a validation rule requiring the historical payment to equal 10% of a later negotiated quote. Any case where the credit already satisfies or exceeds the first 50% tranche, or exceeds the accepted project value, is held for explicit administrative schedule review rather than generating a zero/negative instalment or silently reallocating funds.

All ledger postings, invoice balances, receipts, payment requests and reconciliation must preserve the original receipt and its exact credit application. Examples in automated tests are regression fixtures only; the rule is amount-independent and applies across projects.
