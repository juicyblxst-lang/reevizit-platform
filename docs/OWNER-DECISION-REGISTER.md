# Reevizit owner decision register

**Purpose:** Collect only decisions that cannot safely be made by implementation work alone.

## Agreed implementation focus

The current execution focus is:
1. Double-entry accounting.
2. Complete payment lifecycle.
3. Internal operational controls.
4. Reconciliation and financial controls.

Project lifecycle expansion and the separate Stage 9 security scope are deferred. Do not broaden implementation into those areas until the owner reopens them.

## Active owner decisions — ask one at a time

### Decision 4 — Production database migration strategy
**Why owner input is required:** The shared live Supabase project has historical migration-source gaps. Production migration-history repair can affect Reevizit and must not be guessed.

**Options**
- A — Recover historical source files and reconcile every version before any live change.
- B — Approve a reviewed forward-only migration baseline/repair strategy after a complete schema and data comparison.
- C — Defer production release until migration history can be fully reconstructed.

**Important:** GitHub path-history searches for representative missing Stage 7/8/9 migration sources returned no commits. A verified external archive or original authoring environment is needed to recover those files.

### Decision 5 — Production release authorization
**Why owner input is required:** Merging the feature branch and deploying production are irreversible business release decisions.

**Options**
- A — Keep feature branch and preview only.
- B — Approve a staged production release after all launch gates pass.
- C — Approve a specific production release plan with a named release window and rollback owner.

**Timing:** Do not ask this decision until the required technical and operational launch gates have passed.

### Decision 1 — Paystack merchant activation
**Why owner input is required:** Real merchant credentials, account capability, webhook secret, fees and production activation belong to the owner/provider.

**Options**
- A — Keep checkout disabled until merchant sandbox details are supplied.
- B — Configure and test sandbox first; production remains disabled.
- C — Prepare for production activation, subject to verified merchant credentials and a separate explicit release approval.

**Implementation boundary:** The code can be prepared, but no real charge or production activation is permitted without verified merchant configuration and explicit release approval.


### Decision 3 — First owner administrator
**Status:** Settled on 7 December 2026 — **A, with a future switch to B**.

**Selected approach:** The owner will supply the email address to invite. Account invitation and initial administrator onboarding will be owner-controlled. The system must not invent an address, create credentials, or grant an unverified account administrator access.

**Future caveat:** The owner intends to switch to **B** later: the owner creates the account directly in Supabase Auth, then the implementation verifies and assigns the trusted administrator role. Treat this as a planned future transition, not current authorization. Do not switch automatically; obtain explicit owner confirmation when the owner is ready.

**Immediate status:** **Account status update (7 December 2026):** The owner supplied Supabase Auth user details showing that the specified email already has an account and is confirmed. A new invitation is therefore unnecessary. Read-only verification against the active Supabase project confirmed the supplied user ID/email pair and a non-null email confirmation timestamp. The account's trusted `app_metadata` currently contains provider/business/other-app metadata but **does not contain** `role: "admin"` or `roles: ["admin"]`. Do not treat account existence or confirmation as admin authorization. The Reevizit API explicitly grants admin access only when trusted `app_metadata.role === "admin"` or `app_metadata.roles` contains `"admin"`. The connected Supabase integration has no Auth Admin update-user action; no metadata or permissions have been changed.

### Decision 4 — Production database migration strategy
**Why owner input is required:** The shared live Supabase project has historical migration-source gaps. Production migration-history repair can affect Reevizit and must not be guessed.

**Options**
- A — Recover historical source files and reconcile every version before any live change.
- B — Approve a reviewed forward-only migration baseline/repair strategy after a complete schema and data comparison.
- C — Defer production release until migration history can be fully reconstructed.

**Important:** GitHub path-history searches for representative missing Stage 7/8/9 migration sources returned no commits. A verified external archive or original authoring environment is needed to recover those files.

### Decision 5 — Production release authorization
**Why owner input is required:** Merging the feature branch and deploying production are irreversible business release decisions.

**Options**
- A — Keep feature branch and preview only.
- B — Approve a staged production release after all launch gates pass.
- C — Approve a specific production release plan with a named release window and rollback owner.

**Timing:** Do not ask this decision until the required technical and operational launch gates have passed.

## Deferred decisions — do not ask yet

### Stage 9 scope
The repository's `docs/STAGE-9-CHECKLIST.md` explicitly says Stage 9 is not scoped or approved. The previous proposal covered security, testing and system integrity, but the owner has deferred project-lifecycle expansion and security work. Reopen this only when requested.

### Service catalogue and commercial content
Final service names, scope, deliverables, exclusions, indicative prices and package composition remain owner-controlled. Defer until the commercial-content workstream is reopened.

### Final brand identity
Reevizit name, logo, wordmark, typography and visual assets remain provisional. Defer until the brand workstream is reopened.

## Settled decisions — do not ask the owner to reconfirm

- USDT customer-payment scope: **B — retain customer-facing USDT payment support in scope, but defer activation** until token precision/decimal handling, network and token contract, provider, custody/settlement destination and confirmation policy are resolved and implemented. USDT remains a separate accounting currency; no silent conversion to USD or NGN.

- Consultation commitment is 10%.
- The consultation commitment is non-refundable under the approved arrangement.
- If a project proceeds, the commitment is credited toward that agreed project.
- USD is the commercial base currency.
- NGN, USD and USDT remain separate accounting currencies.
- No silent conversion between USD and USDT or between accounting currencies.

## Decision handling

- Ask only one active decision at a time.
- Present A/B/C choices.
- Register the selected answer before moving to the next decision.
- A decision is not permission to perform account-owner KYC, expose secrets, mutate production data, merge or deploy unless that specific action is explicitly authorized.
