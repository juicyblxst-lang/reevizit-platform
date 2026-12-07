# Independent Stage Checklist Execution — 7 December 2026

## Scope and method

Reviewed all ten files `docs/STAGE-1-CHECKLIST.md` through `docs/STAGE-10-CHECKLIST.md` on `feature/branding-catalogue`. This report classifies outstanding unchecked items by whether they can be completed independently from the repository, require owner input, or require access/authorization to external systems.

This is an execution record, not a release approval. No production branch, production deployment, live Supabase database, Auth metadata, Paystack configuration, Vercel configuration, Render configuration, credentials or billing settings were changed.

## Current repository verification

- Working branch: `feature/branding-catalogue`.
- PR #1 remains open, Draft and unmerged.
- Current branch head at review: `a071ecb3c1b5dbbb95123828c08d2bac82002313`.
- GitHub Actions Reevizit checks run **#47873675022** (run number 447) completed successfully on that exact head.
- This is the strongest current automated evidence for the existing code. It does not replace browser acceptance, live database integration, provider sandbox testing or owner sign-off.

## Stage-by-stage disposition of unchecked items

### Stage 1 — Foundation
- Browser review of rendered page and responsive behavior: **requires a real browser/current deployed preview**. Not marked complete.
- Owner acceptance: **owner decision**. Not marked complete.
- Existing current-head CI success is evidence for automated build/tests only; it is not visual acceptance.

### Stage 2 — Brand and visual system
- Approval of visual direction, hierarchy, palette, typography and division presentation: **owner decision**.
- Final wordmark/artwork: **requires owner-supplied/approved brand assets**.
- Desktop/tablet/mobile browser checks and keyboard/accessibility review: **requires current rendered browser session**.
- None marked complete based on source inspection or build success.

### Stage 3 — Public website
- Every public route, responsive behavior, navigation and interactive elements: **browser acceptance required**.
- Copy, positioning and navigation approval: **owner decision**.
- Existing CI build does not prove these journeys work in a real browser.

### Stage 4 — Catalogue and inquiries
- Rate-limit migration on live Supabase: **blocked by migration-history reconciliation and explicit live-change authorization**.
- Live catalogue/inquiry persistence: **blocked by the same migration/database dependency and deployed-environment verification**.
- Browser journey/accessibility and owner catalogue review: **browser/owner acceptance**.
- Real service/package records: **owner must supply or approve; no records will be fabricated**.
- The PostgreSQL-backed rate-limit implementation and isolated SQL tests already exist in the feature branch; the live RPC migration remains unapplied.

### Stage 5 — API and database foundation
- Production/preview environment verification: **external dashboard verification**; do not expose secret values.
- Production API-to-Supabase live inquiry persistence: **blocked by migration and live verification gates**.
- Rate-limit migration: **same live migration blocker as Stage 4**.
- Owner-authenticated end-to-end tests: **requires verified trusted owner admin identity and deployed environment**.
- Secret exposure check: **independent source/build-artifact audit remains actionable**; current-head CI success alone is not a secret scan.
- Historical migration source recovery: **blocked pending verified external archive/original authoring source**. Existing reconciliation report documents missing originals and forbids fake history/replay.
- Audit-event transaction atomicity: **independent code-audit/fix work is actionable**, but must be done function-by-function because historical Stage 7/8 RPC source files are missing. Do not mass-replace RPCs from partial snapshots.

### Stage 6 — Admin dashboard
- Confirm intended Auth project and trusted `app_metadata.role=admin`: **owner/provider dashboard verification**. No privilege mutation performed.
- Login/refresh/logout/unauthorized rejection/protected operations: **requires verified admin identity and deployed API**.
- Public inquiry/catalogue persistence: **blocked by Stage 4 live migration dependency**.
- Responsive/keyboard/accessibility: **browser acceptance**.
- Owner-only security settings workspace: **independent implementation is possible only after scoping the unanswered prerequisite decisions and confirming exact behavior**. Recoverable decisions require owner-only access, password re-entry plus email code for important changes, and one-year history; do not invent missing decision topics or settings.
- Security-setting history: **same product-scope dependency**; not marked complete.

### Stage 7 — Quotes, invoices and project operations
- Live authenticated workflows: **requires owner admin and deployed database verification**.
- Manual-owner-action alignment: **independent source audit is actionable**; must ensure no automated customer-facing quote acceptance/project creation/completion/reminder/revision workflow is introduced.
- Private-note authorization and activity immutability/chronology: **independent SQL/RLS test review is actionable**, but live verification still requires database access.
- PDF visual review: **requires rendered PDFs with representative approved business records**.
- Document numbering and quote revision concurrency: **independent isolated SQL tests are actionable**.
- Quote expiry schedule: source/schedule audit is actionable; deployed schedule verification still requires Render/database access.
- Responsive/accessibility: **browser acceptance**.
- Commercial audit atomicity: **independent function-by-function review is actionable**, subject to missing historical RPC source constraints.

### Stage 8 — Payments and financial systems
- Manual invoice confirmation mismatch: **highest-priority independent implementation task**. The current Paystack invoice webhook can increase invoice `amount_paid` and mark an invoice paid before owner confirmation. This must be corrected with a forward-only migration, isolated SQL lifecycle tests, API/admin action, idempotency and audit evidence. Consultation commitment handling must remain separately tested and must not be accidentally changed.
- Lifecycle tests: **independent implementation task**, coupled to the above change.
- Admin owner-confirmation action: **independent implementation task**, but must be implemented only after the database contract is defined and tested.
- The three items above are not marked complete in this report; they remain the immediate engineering priority.
- Isolated PostgreSQL/financial lifecycle suite currently passes on the reviewed head, but it does not yet test the required manual invoice confirmation behavior.
- Provider credentials/webhook/callback and full sandbox lifecycle: **owner/provider dashboard action**. No secrets in chat/Git.
- Consultation terms acceptance evidence: source/schema tests exist; deployed sandbox evidence remains **external test prerequisite**.
- Deployed owner payment confirmation and expiry scheduling: **deployed integration checks**.
- Live FX retrieval/review/override: source implementation can be reviewed independently; provider/network behavior and deployed acceptance remain external.
- USDT provider/network/token/custody/confirmation: **owner decision required**. USDT precision-safe accounting implementation is independent after token precision requirements are approved. Do not activate USDT against two-decimal amount columns.
- Production migration plan: **blocked on migration-source recovery and explicit authorization**.

### Stage 9 — Unscoped
- Recover/confirm approved requirements: **owner decision/transcript recovery required**.
- Scope, exclusions, dependencies, security boundaries and acceptance gates: **cannot be safely invented**.
- Implementation: **blocked until approved requirements exist**.
- No Stage 9 feature work is authorized by the existence of unrelated security or financial schema objects.

### Stage 10 — Release readiness
Every unchecked item is a release gate or depends on an earlier owner/provider/live-environment gate. It is not safe to mark any of these complete solely from repository inspection:
- Stage 9 requirements and Stage 1–8 owner review.
- Brand/copy/catalogue/package/commercial approval.
- Historical migration recovery, exact source-to-live mapping, independent migration review, shared-resource ownership and authorized migration.
- Production/preview Vercel/Render configuration, health checks, routing and production branch stability.
- First owner admin and full authentication/operations tests.
- Browser public journeys and complete Paystack sandbox/provider/exception/reconciliation testing.
- Accounting opening balances, statements, settlements, expenses, refunds, export permissions, schedules, backup/restore and incident rehearsal.
- RLS/service-role, shared advisor triage, MFA/leaked-password posture, secrets, CSRF/origin/rate limits, accessibility and release-commit CI.
- Owner decisions, secure credentials, migration/deployment authorization, production smoke test and operational handoff acceptance.

## Work to execute next without waiting for owner decisions

1. Correct Paystack invoice webhook behavior so successful invoice events are receipts awaiting owner verification, not invoice settlement.
2. Add an explicit owner confirmation RPC/API/UI flow; post invoice balance/status and accounting allocation only on confirmation.
3. Add isolated SQL tests for webhook-only pending state, confirmation exactly once, duplicate event/retry, late/partial/overpayment exceptions and consultation commitment regression.
4. Map Stage 7 commercial mutation audit events and make required events atomic with the business transaction where safe.
5. Add isolated concurrency and authorization tests for document numbering, quote revisions, project private notes and activity history.
6. Perform a source/build-output secret exposure audit and report only findings, never secret values.
7. Audit expiry/reconciliation scheduling code and add deterministic tests where missing.
8. Update each stage checklist only when the corresponding implementation/test evidence exists.

## Owner/external items intentionally left open

- Approve visual direction, final brand assets, website copy and real catalogue/package content.
- Confirm Stage 9 scope and any missing questionnaire decisions that affect implementation.
- Verify intended Supabase Auth project, trusted admin claim and successful fresh admin login.
- Supply Paystack sandbox credentials securely and configure callback/webhook dashboard settings.
- Resolve USDT provider, network, token contract/precision, custody/settlement and confirmation policy.
- Recover original historical migration sources or provide a verified archive.
- Authorize any live shared Supabase migration, production deployment/merge or other production mutation.
- Complete real-browser visual/accessibility acceptance and final operational sign-off.

## Safety boundary
PR #1 stays Draft and unmerged. No live Supabase migration, production deployment, Auth metadata change, Paystack activation, USDT activation, secret/configuration mutation, billing change or shared-resource change was performed.
