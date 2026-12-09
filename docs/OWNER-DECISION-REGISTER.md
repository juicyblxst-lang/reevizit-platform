# Reevizit owner decision register

**Purpose:** Preserve owner decisions as implementation requirements. Do not reopen settled decisions or ask the owner to repeat them.

## Agreed implementation focus
1. Double-entry accounting.
2. Complete payment lifecycle.
3. Internal operational controls.
4. Reconciliation and financial controls.

Project lifecycle expansion is intentionally limited to the already-approved manual operating model. Do not invent automated customer portals, revision workflows, project communications or staff operations. Security preferences explicitly answered in the later owner questionnaire are recorded below; unanswered security choices remain open and must not be guessed.

## Settled commercial, customer and project rules

- Consultation commitment is **10%**, non-refundable under the agreed arrangement, and credited toward the project if the client proceeds.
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
