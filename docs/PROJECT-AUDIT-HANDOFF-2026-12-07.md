# Reevizit Repository Audit and Chat Handoff — 7 December 2026

## Purpose
This file is the continuation handoff for the existing Reevizit build. It records the repository state, owner requirements that are recoverable, work performed in this audit, verified evidence, known implementation mismatches and the next safe actions. It is not production release approval.

## Repository identity and current state
- Repository: `juicyblxst-lang/reevizit-platform`
- Default/production branch: `main`
- Working branch: `feature/branding-catalogue`
- Pull request: [#1 — Reevizit catalogue, checkout and finance foundation](https://github.com/juicyblxst-lang/reevizit-platform/pull/1)
- PR #1 is open, Draft and unmerged.
- At the final audit snapshot, PR head was `b92fb21bdcf26b8bd57f938725a1f2a63b9dc214`; PR had 440 commits and 104 changed files.
- Branch comparison at the audit start: feature branch 429 commits ahead of `main`, zero behind. Recheck after new commits.
- GitHub repository tree contained 157 entries and was not truncated.
- No branch protection was enabled on either listed branch at the time of the metadata read.
- The feature branch remains the only permitted work target for this audit. Do not merge, deploy to production or change `main`.

## Architecture observed in repository
- `apps/web`: Next.js 15 App Router, React 19, TypeScript; public website, service catalogue, consultation checkout and owner admin workspaces.
- `apps/api`: Node.js ESM HTTP API; Supabase Auth/database integration, Paystack, finance export worker and settlement processing.
- `packages/shared`: shared contracts, catalogue validation and non-secret constants.
- `supabase/migrations`: Reevizit SQL migrations.
- `supabase/tests`: schema fixture, accounting invariants, financial lifecycle and inquiry-rate-limit integration tests.
- Hosting split: Vercel web, Render API, Supabase Auth/PostgreSQL/Storage.
- Runtime baseline: Node.js 22.
- Feature CI workflow: `.github/workflows/reevizit-checks.yml`.
- Production CI workflow: `.github/workflows/ci.yml`; it runs API syntax/tests and web build but not the feature workflow's isolated database suite.

## Automated verification
- Latest previously completed feature-head workflow observed before the current code patch: run **#47839363348**, completed successfully.
- A new workflow was triggered for the admin-cookie hardening commit **#44168c472700c9f42f4c0af86865e7768ef421d0**: run **#47873316733** completed successfully. The final PR head includes subsequent documentation-only commits.
- CI tests include API syntax, API unit tests, Next.js production build, isolated PostgreSQL 17/pg_cron startup, schema-only baseline restore, December 7 migration application, accounting invariants, financial lifecycle tests and inquiry-rate-limit SQL tests.
- CI's schema fixture is a captured schema-only baseline. Passing it does not prove clean replay of missing historical migrations or managed Supabase production integration.

## Owner decisions applied to project records
The owner has answered a long decision questionnaire and explicitly wants the answers applied rather than asked again. The currently retrievable decision register has been updated with the recoverable requirements, including:

### Commercial, operations and accounting
- Consultation commitment: 10%, non-refundable, credited to the project if it proceeds.
- USD is commercial base currency; NGN, USD and USDT remain separate accounting currencies, with no silent conversion or combined totals.
- Paystack sandbox first; production charges disabled.
- USDT remains in scope but payment activation deferred pending token precision, network/token identity, provider, custody/settlement and confirmation policy.
- Inquiries/consultations, quote creation/approval, quote acceptance recording, project creation, project deadlines, milestones, deliverables, completion, revisions, cancellation, refunds, external payment verification, client follow-up and contractor payouts are owner-operated/manual as specified in the main owner decision register.
- Project files remain external; private notes are owner-only; activity is chronological.
- External cash/bank payments and expenses can be manually entered into the same accounting ledger.
- Expenses: category suggestion may be changed/uncategorized; optional receipt; manual entry; record/post in one step; payment method required; vendor/payee not required.
- Reconciliation: exact auto-match where safe, uncertain matches suggested for owner confirmation, duplicates detected, daily plus on-demand matching, explicit finalization, manual correction and permanent history.
- FX: retrieve live rate then owner reviews/overrides; preserve source/timestamp/override; later revaluation suggested but owner-approved; never silently rewrite historic transactions.
- Period close: owner-controlled close/reopen; block closure with unresolved reconciliation exceptions; corrections via traceable adjustments/reversals.
- Backups: daily for 30 days and monthly for 12 months; restore only with explicit owner approval.

### Later security/privacy decisions recoverable from context
- Decision 105 C: automatic recovery resume after one hour plus email notification.
- Decision 106 A: detect unusual patterns and notify immediately.
- Decision 107 A: retain approximate location permanently; never collect/retain precise coordinates under this choice.
- Decision 108 A: location information owner-only.
- Decision 109 A: country/city granularity only.
- Decision 149 A: comparison snapshots stored in the main security database.
- Decision 150 A: comparison snapshots immutable.
- Decision 151 C: preserve original and corrected snapshots.
- Decision 152 A: owner authorizes corrections.
- Decision 153 B: correction reason optional.
- Decision 154 B: record correction timestamp only, not separate owner identity for that comparison correction event.
- Decisions 155–161 option sequence is recoverable as C, C, B, A, A, C, C, but their question wording/topics are not; do not apply these options to invented features.
- Decision 162 (comparison access) was asked but no answer is recoverable.
- Decision 163 C: existing authentication is sufficient.
- Decision 164 C: do not track viewing activity.
- Decision 165 C: no separate unauthorized-attempt tracking.
- Decision 166 C: future-admin access configurable; owner later said leave future admins for now.
- Decisions 167–168: topics and answers not recoverable.
- Decision 169 A: future admins cannot access incident records.
- Decision 170 A: notifications owner-only.
- Decision 171 A: only owner can view/change security settings; future admins out of scope for now.
- Decision 172 C: important security-setting changes require password re-entry plus email verification code.
- Decision 173 C: retain security-setting change history for one year.
- Decision 174 was asked but unanswered in the available record.
- Decision 200 was asked but unanswered in the available record.

### Decision transcript completeness warning
The owner reports 199 answers. The current personal-context retrieval does not contain the complete raw Q/A transcript. In particular, question text/answers for 64–104, 110–148, 155–162 topic mapping, 167–168 and 174–199 are not fully recoverable. This does not mean those answers do not exist. Do not claim the recovered list is a complete transcript; do not infer missing choices. The current `docs/OWNER-DECISION-REGISTER.md` records this explicitly. If the original conversation can be reopened, recover the missing blocks before implementing any feature that depends on them.

## Work performed in this audit
- Re-read the repository metadata, branch list, PR #1, branch comparison, full recursive tree and recent commit history.
- Re-read owner decision register and Stage 1–10 checklists, admin handoff, migration reconciliation report, CI workflows, package manifests, core API/auth/payment/finance modules, related tests and key accounting migrations.
- Corrected README architecture/setup/release boundaries to match the existing app, API and Supabase implementation.
- Corrected Stage 4 and Stage 5 checklists: inquiry rate limiting is PostgreSQL-backed, atomic, keyed-digest based and included in SQL CI; it is not process-local.
- Updated owner decision register with recoverable owner rules and explicit missing-transcript warnings.
- Corrected Stage 6 admin status: owner Auth account exists/was confirmed, but trusted role and live login must be independently verified; owner-only security settings and re-verification requirements are not implemented yet.
- Corrected Stage 7 to reflect the owner's manual project/quote workflow and distinguish implemented capability from permission to automate.
- Corrected Stage 8 to record a critical mismatch between the owner's manual invoice confirmation rule and current Paystack webhook behavior.
- Hardened `apps/api/src/admin-auth.js`: malformed percent-encoded cookie values are now ignored safely rather than throwing during admin-session parsing.
- Added a regression test in `apps/api/test/admin-auth.test.js` for malformed cookie input.
- These changes are on `feature/branding-catalogue`; no production branch, production service, live Supabase database, credentials or billing settings were changed. Final branch comparison: 440 commits ahead of `main`, zero behind.

## Critical findings from code review

### P0 — Paystack invoice confirmation policy mismatch (corrected in feature branch)
The owner's settled rule is that a successful provider notification must not automatically mark an invoice paid; the owner manually verifies and confirms/updates the invoice.

**Feature-branch correction is implemented and isolated-test verified.** Migration `20261207120000_paystack_invoice_owner_confirmation.sql` intercepts successful invoice webhooks and stores a pending verification envelope outside the immutable posted payment/event ledger. It does not create a payment/receipt/journal or change invoice balance/status. An owner-authenticated admin API and finance UI expose the pending queue and an explicit confirmation action. The owner confirmation RPC replays the existing payment processor transactionally, then stores confirmation actor/time and audit evidence. Consultation commitment payments remain on their existing flow.

- New integration test: `supabase/tests/paystack_owner_confirmation.sql`.
- GitHub Actions Reevizit checks run **#47876992869 (run #475)** passed on feature head `ab5a906a3e2ddabe0403bf001fed30235b80b434`, including API syntax/tests, web build, isolated migrations, accounting invariants, financial lifecycle, inquiry rate limits and owner-confirmation lifecycle tests.
- Still required: deployed feature-environment verification after the migration is authorized and applied to the correct database; Paystack sandbox checkout/webhook acceptance; live migration-source reconciliation and owner admin verification.
- No live Supabase migration, production deployment or production change was performed.

### P0 — Historical database migration-source gap
The shared Supabase project was last documented with 44 migration records: 4 belonging to other apps and 40 Reevizit records through `20261206180944`. Feature branch has 47 migration files, with one exact version/file match, 15 likely logical counterparts under different timestamps/names, and 24 history records without original source files/clear counterparts.
- December 7 migrations have not been applied to live Supabase.
- Do not fake migration history, replay renamed files, reset the database or run blind `db push`.
- Recover original migration sources or prepare a complete reviewed forward-only repair plan after schema/data comparison.
- Shared Known/AgentForge data must remain isolated.

### P1 — Audit event transaction atomicity
Some API mutation handlers perform the business database mutation and write a supplemental audit row in a separate PostgREST request. If the second write fails, the business operation may already have committed while the endpoint reports failure. This can create confusing retries and duplicate side effects.
- Build a function-by-function audit event ownership map.
- Move required audit writes into the same SQL transaction/RPC as the business mutation.
- Do not mass-replace historical RPCs while their original source migrations are missing.

### P1 — USDT precision
Inspected live payment-related amount columns use numeric scale 2. Token-level sub-cent amounts cannot be represented faithfully.
- Keep USDT as a separate accounting currency.
- Do not activate USDT customer payments until precision-safe amount representation is implemented end-to-end across payment, receipt, refund, journal, allocation, reconciliation, reports and exports, and provider/network/token/custody/confirmation choices are approved.

### P1 — Inquiry rate-limit deployment dependency
Feature API now calls `reevizit_consume_inquiry_rate_limit` and fails closed if unavailable. Migration `20261207119000_inquiry_rate_limits.sql` is not applied to live Supabase. Therefore inquiry submission is not operational against the shared database until a safe authorized migration is completed.

### P1 — Admin identity
The API trusts only `app_metadata.role=admin` or `app_metadata.roles` containing `admin`. The owner account exists/was confirmed in the earlier read-only check, but a fresh login and protected API test remain outstanding. Do not mutate `auth.users` directly with SQL.

### P1 — Owner-only security settings are not built
The repository currently has no complete owner security-settings workspace implementing the later owner decisions. The owner-only access, password plus email-code confirmation for important settings, and one-year change history must be implemented when that workstream is resumed. Decisions 162/174 and missing transcript segments remain unanswered/unknown and must not be guessed.

### P2 — Current-head preview and visual acceptance
- The feature API has previously deployed to Render; recheck current commit deployment before relying on it.
- The latest feature web preview has historically lagged the feature branch because Vercel free-per-day deployment quota blocked deployment creation. Verify preview commit SHA before visual/end-to-end acceptance.
- Browser/mobile/accessibility review remains outstanding.

### P2 — Documentation and CI drift
- README and Stage 4/5/6/7/8 checklists were stale and have been corrected in this audit.
- `.github/workflows/ci.yml` on `main` is lighter than the feature workflow and does not run database integration tests. Do not change production branch policy without owner approval; keep comprehensive feature checks on the working branch.

## Stage status snapshot
- Stage 1: foundation implemented; browser/owner acceptance outstanding.
- Stage 2: visual foundation implemented; final brand assets and browser/owner acceptance outstanding.
- Stage 3: public pages implemented; browser journey and content acceptance outstanding.
- Stage 4: catalogue/inquiry source implemented; database rate-limit migration and live inquiry journey remain blocked.
- Stage 5: backend/database foundation implemented; historical migration reconciliation and live operational verification remain blocked.
- Stage 6: admin UI/auth code implemented; trusted owner admin login and deployed API acceptance outstanding.
- Stage 7: schema/API capabilities exist; must be aligned to manual owner-operated business workflow and tested.
- Stage 8: extensive accounting/payment code and isolated SQL tests exist; manual invoice payment confirmation mismatch is a blocker, alongside provider and migration blockers.
- Stage 9: not scoped/approved; do not invent requirements.
- Stage 10: proposed release-readiness gate only; not complete.

## Next work order
1. Finish the Paystack invoice webhook/manual-confirmation mismatch and add SQL lifecycle tests.
2. Map audit writes and make required audit records transactionally atomic without recreating missing historical functions blindly.
3. Complete isolated regression suite and rerun current feature CI.
4. Reconcile Stage 4–8 owner decisions against every corresponding API route, database function and UI action.
5. Implement owner-only security settings from the recoverable 171–173 requirements only when the exact missing prerequisite questions have been recovered or proven irrelevant.
6. Re-verify admin login, Render feature deployment, Vercel preview commit and end-to-end journeys.
7. Prepare a safe migration-history recovery/forward-repair plan; do not apply it live without explicit approval.

## Release boundaries
- PR #1 stays Draft and unmerged.
- `main`, production Vercel and production Render remain untouched.
- No live Supabase migration, data mutation, migration-history repair, Auth metadata mutation, payment activation, credential changes, plan/billing change or new paid infrastructure was performed.
- All future agents must read this file, `docs/OWNER-DECISION-REGISTER.md`, `docs/EXECUTION-REGISTER-2026-12-07.md` and `supabase/tests/MIGRATION_HISTORY_RECONCILIATION.md` before continuing.


## Latest independent execution — Paystack invoice owner confirmation

- [x] Added forward-only migration `20261207120000_paystack_invoice_owner_confirmation.sql`.
- [x] Successful Paystack invoice webhook events now create a pending verification envelope only; no payment row, receipt, journal or invoice balance/status mutation occurs before owner confirmation.
- [x] Pending receipts are held outside the immutable payment-event ledger. Repeated notifications reuse the pending record; after owner confirmation the original processor writes the provider event and subsequent retries are idempotent.
- [x] Added service-role-only RPC `reevizit_admin_confirm_paystack_invoice_payment`; API requires an authenticated Reevizit admin session and passes the verified actor ID.
- [x] Added API GET pending-verifications and POST confirm endpoints.
- [x] Added admin finance queue with reference/transaction/amount and explicit browser confirmation prompt.
- [x] Added isolated lifecycle test for no webhook-only settlement, pending retry idempotency, exactly-once owner confirmation, receipt/payment uniqueness and audit evidence.
- [x] Existing financial lifecycle integration test still passes, including consultation commitment payment/refund restrictions; the new invoice-only interception excludes consultation commitments.
- [x] GitHub Actions run **#47876992869 (run #475)** passed on commit `ab5a906a3e2ddabe0403bf001fed30235b80b434`.
- [ ] Run the new owner queue and confirmation flow in a deployed feature environment after authorized migration application and trusted owner admin verification.
- [ ] Do not apply the migration to shared live Supabase, deploy production, merge PR #1 or enable Paystack live mode without explicit authorization.

## Next independent work
1. Continue function-by-function audit-event atomicity mapping and safe fixes where original RPC source is available.
2. Add Stage 7 quote/document numbering concurrency and private-note authorization tests.
3. Perform source/build-artifact secret exposure review without displaying secret values.
4. Audit expiry/reconciliation schedules and add deterministic tests where needed.
5. Recover missing historical migration sources and prepare a reviewed repair plan; do not fake migration history or blindly push.


### Final verification after migration cleanup
- [x] Removed an unnecessary event-ledger status constraint change; pending receipts remain in their separate verification table, while the immutable event ledger is written only after owner confirmation.
- [x] Re-ran the complete feature workflow on final code head `a1eceded034921ae8e1f9fcfb336eeb6a0ddc1ed`: GitHub Actions run **#47877322110 (run #482)** completed successfully, including API syntax/tests, web build and all isolated PostgreSQL suites.


## Latest progressive execution — supersedes older next-work snapshot

The older next-work items above have since been completed in the feature branch. Read the execution register and current stage checklists for exact commit/test evidence.

### Implemented and isolated-CI verified
- [x] Paystack invoice webhook owner-confirmation flow; successful invoice events remain pending until explicit owner confirmation.
- [x] Expanded Paystack lifecycle tests cover no pre-confirmation invoice/payment/receipt changes, duplicate webhook/confirmation idempotency, partial payment, overpayment and late payment exception routing.
- [x] Transactional commercial audit wrappers cover quote create/version/issue/decision, project create, milestone create/update, invoice create (including consultation-aware) and invoice issue.
- [x] Catalogue service/package create and update routes also use transaction-wrapped audit RPCs; the catalogue audit integration tests passed.
- [x] Project status and client-acceptance audit events are written by their existing database RPCs in the mutation transaction; duplicate API-level audit writes were removed.
- [x] Audit sink failure regression proves quote revision, quote version and document activity roll back together.
- [x] Concurrent document numbering (32 sessions) and concurrent quote revision (two sessions) regression tests.
- [x] Daily quote expiry cron migration at 02:10 Africa/Lagos and deterministic expiry test.
- [x] Daily accounting reconciliation schedule test verifies cron job configuration and same-day run-history idempotency.
- [x] Targeted source review and public build credential scan for recognizable Paystack secret keys, Supabase secret keys and service-role JWTs. This is not a full Git-history or deployed-environment scan.
- [x] Project admin notes are only returned through routes behind the shared admin guard; isolated SQL asserts anon/authenticated cannot directly read projects/activity, RLS is enabled, and the immutable project-activity trigger exists. Project activity API reads newest-first.

### Latest full automated evidence
- GitHub Actions run **#618** passed all checks: API syntax/tests, Next.js production build, public-build credential scan, isolated PostgreSQL 17 schema restore, all December 7 migrations, accounting invariants, reconciliation schedule, private project-note/activity access, document-number concurrency, quote-revision concurrency, quote expiry, commercial and catalogue audit wrapper/rollback tests, financial lifecycle, inquiry rate limits and Paystack owner-confirmation exception tests.
- Run #579 also passed after removing the duplicate project-acceptance audit request; run #561 passed the expanded Paystack partial/overpayment/late-payment cases.
- CI applies migrations only to isolated PostgreSQL. It does not authorize or verify a live Supabase migration.

### Remaining work — requires owner/external access or decisions
- Verify the intended Supabase Auth project, trusted `app_metadata.role=admin`, fresh owner login and protected operations.
- Authorize/review migration-history recovery and any live shared Supabase forward migration. The historical Stage 7/8 migration-source gaps remain unresolved.
- Apply the pending inquiry-rate-limit, owner-confirmation, quote-expiry and other feature migrations to the correct environment only after the source/history reconciliation and owner authorization.
- Verify Render/Vercel deployed commit SHAs and perform real-browser public/admin journeys, responsive and accessibility acceptance.
- Supply Paystack sandbox credentials securely and configure provider webhook/callback settings; complete real sandbox checkout and exception/reconciliation testing.
- Resolve USDT provider, network, token precision, custody and settlement policy before activation.
- Recover missing Stage 9 requirements and unanswered owner questionnaire decisions; do not invent scope.
- Complete PDF visual acceptance with approved real business records, opening balances, backup/restore and operational release rehearsal.

### Safety boundary remains unchanged
- Feature branch only; PR #1 remains Draft and unmerged.
- No live Supabase migration or data mutation, production deployment, Auth metadata change, provider credential/configuration change, Paystack live activation, USDT activation, billing change or paid infrastructure change was performed.
