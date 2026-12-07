# Reevizit owner decision register

**Purpose:** Collect only decisions that cannot safely be made by implementation work alone. The assistant may complete research, code, documentation and tests without waiting, but must not make these decisions on the owner's behalf.

## Decision 1 — Stage 9 scope
**Why owner input is required:** Existing Stage 9 checklist explicitly says the scope was not recovered or approved. No product workflow should be invented.

**Decision needed:** Provide the previously agreed Stage 9 scope or choose to re-scope it deliberately.

## Decision 2 — Paystack merchant activation
**Why owner input is required:** Real merchant credentials, account capability, webhook secret, fees and production activation belong to the owner/provider.

**Options to present at decision session:**
- A — Keep checkout disabled until merchant sandbox details are supplied.
- B — Configure and test sandbox first; production remains disabled.
- C — Prepare for production activation, subject to verified merchant credentials and a separate explicit release approval.

## Decision 3 — USDT launch treatment
**Why owner input is required:** The provider, network, token contract, precision, destination/custody and confirmation policy define the financial risk and product behavior.

**Options to present at decision session:**
- A — Exclude USDT from customer payment and invoicing for the initial launch; retain it only as a separate internal accounting currency where appropriate.
- B — Keep USDT in scope, but defer activation until the owner selects provider/network/token and the amount model supports its precision.
- C — Select a specific supported provider/network/token and approve a complete implementation plan.

## Decision 4 — First owner administrator
**Why owner input is required:** A real owner-controlled email address and account invitation are required. No credentials may be fabricated.

**Options to present at decision session:**
- A — Owner supplies the email address to invite.
- B — Owner creates the account in Supabase Auth and the implementation session verifies the trusted admin role.
- C — Defer admin activation until another authorized operator is appointed.

## Decision 5 — Service catalogue and commercial content
**Why owner input is required:** Real service names, scope, deliverables, exclusions, indicative prices and package composition are commercial commitments.

**Options to present at decision session:**
- A — Use the previously approved catalogue/pricing content if already finalized.
- B — Keep the catalogue unpublished until the owner supplies final records.
- C — Approve a reviewed proposed catalogue as a working launch version.

## Decision 6 — Final brand identity
**Why owner input is required:** Reevizit name, logo, wordmark, typography and visual assets remain provisional.

**Options to present at decision session:**
- A — Keep the current temporary identity for a private preview only.
- B — Approve a final brand direction and supply/commission final logo assets.
- C — Revisit the name and identity before public launch.

## Decision 7 — Production database migration strategy
**Why owner input is required:** The shared live Supabase project has historical migration-source gaps. Production migration-history repair can affect Reevizit and must not be guessed.

**Options to present at decision session:**
- A — Recover historical source files and reconcile every version before any live change.
- B — Approve a reviewed forward-only baseline/repair strategy after a complete schema and data comparison.
- C — Defer production release until migration history can be fully reconstructed.

## Decision 8 — Production release authorization
**Why owner input is required:** Merging the feature branch and deploying production are irreversible business release decisions.

**Options to present at decision session:**
- A — Keep feature branch and preview only.
- B — Approve a staged production release after all launch gates pass.
- C — Approve a specific production release plan with a named release window and rollback owner.

## Decisions deliberately not requested yet
The assistant should continue all safe independent work before presenting the decision session. Do not ask the owner to reconfirm settled decisions such as separate NGN/USD/USDT accounting treatment, the 10% consultation commitment arrangement, USD commercial base currency, or no silent FX conversion.
