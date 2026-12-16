# Reevizit Financial Operations V1 — Integration Contract

Status: implementation specification
Date: 2026-12-16
Target branch: feature/financial-operations-v1
Base: main
Scope: build the second financial-operations module and integrate it with the existing consultation checkout without rewriting that checkout.

## 1. Architecture decision

Reevizit has two separately maintainable modules:

- **Part 1 — Consultation commitment checkout (existing, frozen):** the public 10% commitment-fee checkout, Paystack initialization and verification, consultation record, receipt, consultation-credit decision/allocation and existing webhook handling.
- **Part 2 — Project financial operations (new):** agreed NGN project price, 50/50 client collection schedule, professional assignment/fee, 50/50 professional payable schedule, payout execution and project-level financial visibility.
- **Shared financial infrastructure:** existing project identity, payment/event records, Paystack settlement ingestion, bank reconciliation, journal ledger, audit log and admin authentication.

The modules have separate application services/routes and tests. They must not create separate payment truth, settlement truth or accounting ledgers.

## 2. Existing Part 1 — freeze boundary

Do not rewrite, rename, refactor or change the behaviour of these existing flows as part of Part 2:

- `POST /api/v1/consultations/checkout`
- Existing Paystack callback/verification and webhook processing for consultation payments
- Existing consultation and commitment-credit records and decision actions
- Existing consultation receipts and receipt PDF behaviour
- Existing project creation/linkage from an accepted consultation
- Existing consultation commitment accounting postings

Existing records remain authoritative. Part 2 consumes the existing consultation/project/credit state through an explicit adapter. It must never create a second consultation payment, duplicate the commitment receipt, or independently post the same commitment payment to the ledger.

Any required correction to Part 1 must be proposed separately, with a regression test and explicit review; it is not silently included in Part 2.

## 3. Existing infrastructure to reuse

The repository and connected database already contain substantial infrastructure. Part 2 must reuse rather than duplicate it:

- `reevizit_projects` and `reevizit_consultations`: permanent project and consultation identities; projects can reference their originating consultation.
- `reevizit_quotes`, quote versions and quote items: versioned commercial quote and agreed scope.
- `reevizit_invoices` and invoice items: project invoice records, including consultation-credit application.
- `reevizit_payment_attempts`, `reevizit_payment_links`, `reevizit_payments`, `reevizit_payment_events`, `reevizit_receipts`: Paystack attempts, provider references, verified collections, event deduplication and receipts.
- `reevizit_payment_allocations` and consultation commitment allocation tables: controlled allocation of receipts and commitment credit.
- `reevizit_paystack_settlements`, settlement-payment allocations, settlement ingestions and bank statement tables: provider-to-bank settlement and reconciliation.
- `reevizit_accounts`, `reevizit_journal_entries`, `reevizit_journal_lines`: existing central double-entry ledger.
- `reevizit_audit_log`, project activity and financial activity: audit and operational history.
- Existing admin API, admin finance page and Paystack security/settlement modules.

The existing API already exposes quote, project, invoice and invoice payment-attempt operations. Inspect their SQL RPC contracts and tests before extending them. Do not create a second invoice/payment/settlement implementation.

## 4. Part 2 — business rules to implement

### Client project collections
- V1 project pricing, invoices, client payment requests and professional fees/payouts are NGN.
- Client pays exactly 50% of the agreed project price before commencement and exactly 50% after completion/acceptance.
- No partial payment is permitted against either instalment.
- Each payment request is immutable. If the agreed amount changes, cancel the old request and issue a new request with a new internal ID and provider reference.
- A successful Paystack webhook confirms a collection; it does not mean bank settlement, professional payout or project commencement has occurred.
- Final deliverables are not released until the final client payment is confirmed, per the agreed workflow.
- Commitment credit is applied only through the existing consultation-credit approval/allocation mechanism and exactly once against the linked project invoice. Do not treat it as a new cash collection.

### Professional obligations and payouts
- A professional must be assigned, accept the scope/fee and confirm availability before the project is ready to commence.
- The agreed professional fee is recorded against the project and must not be inferred from the client invoice or Reevizit's markup.
- Professional compensation is 50% on commencement and 50% after successful completion/client acceptance.
- The ordinary payout target is within 24–48 hours after the relevant payout condition is met and funds are available. Payout and settlement are separate states.
- In the initial operating stage, payouts normally follow settlement of the corresponding client funds. As Reevizit builds working capital, an authorised admin may pay from company funds to avoid unreasonable delay.
- An early/working-capital payout must still be linked to the same professional obligation and project; later client settlement must not pay that obligation twice.
- Failed/returned transfers remain outstanding obligations and require a new controlled payout attempt, not a second payable.
- Professional payout must never be triggered merely by a Paystack charge-success webhook.

### Delivery operations (financially relevant events only)
- Client-facing delivery target is a maximum promised window, not a mandatory waiting period.
- Professional production deadline is separate from the client-facing delivery target.
- Internal quality control, client acceptance, final payment confirmation, bank settlement and professional payout are distinct events/states.
- Operational acceptance is supplied by the project workflow; the financial module consumes the acceptance event rather than inventing its own acceptance policy.

### Rare exceptions
- Duplicate actual payments, overpayments, chargebacks, provider reversals and exceptional/legal refunds are rare-case exceptions.
- V1 needs safe recording, quarantine/review and auditability; it does not need an elaborate automated exception product.
- Never delete or overwrite a real payment. Never count an excess or duplicate receipt as earned revenue automatically.

## 5. Integration contract

### Part 1 → Part 2
The handoff is a stable internal project/consultation identity, not a copied payment record.

Required facts:
- `project_id` (canonical, immutable)
- `consultation_id` (originating consultation)
- client identity/contact reference
- selected service/package snapshots
- commitment payment/receipt reference (read-only reference)
- commitment-credit state and approved amount/currency
- environment (test/live)

Part 2 must verify that the consultation is linked to the same project and environment. It must not infer linkage from client email, name, amount or date.

### Part 2 → shared payment/accounting infrastructure
Part 2 creates project invoices and fixed-amount payment obligations using existing invoice/payment-attempt primitives, with an explicit purpose/instalment identity. Paystack references and webhook verification remain owned by the existing payment service.

A provider payment is posted once to the existing `reevizit_payments` record and existing journal pipeline. Settlement ingestion/reconciliation continues to use that payment ID and provider reference. Part 2 reads the resulting payment and settlement state; it does not post a second collection or settlement journal.

### Professional payout boundary
Professional payout is a new module because the current database has no first-class professional assignment/payable/transfer records. Add a separate professional-finance domain that references `project_id`, professional ID, agreed fee, instalment obligation and payout attempt. Do not overload client payment tables to represent professional transfers.

Payout records must connect to the central ledger using unique source IDs/events and existing account codes. A transfer confirmation or bank debit is the evidence of cash leaving; an admin-entered status alone must not fabricate a completed transfer.

## 6. State boundaries — never collapse these

For client collection:
1. payment request created
2. Paystack attempt initialized
3. payment verified/confirmed
4. Paystack settlement ingested
5. bank credit reconciled

For professional payout:
1. professional assigned/accepted
2. payable obligation established
3. payout authorized
4. transfer initiated
5. transfer confirmed / bank debit reconciled

For project:
1. project accepted and priced
2. professional confirmed
3. commencement instalment settled / funding gate met
4. project commenced
5. work submitted and internally quality-checked
6. client acceptance recorded
7. final client payment confirmed
8. final deliverables released
9. professional final payable settled
10. project financially closed

A state transition in one sequence must not silently imply completion in another.

## 7. Data and safety invariants

- NGN-only for new Part 2 project commerce in V1; preserve original currency/FX snapshots on existing consultation records and historical transactions.
- Store NGN amounts in integer kobo at API/domain boundaries; do not use floating-point arithmetic for financial decisions. Existing numeric database columns may be retained where migration compatibility requires them, with exact decimal validation/conversion.
- Every financial record includes environment and stable internal IDs; test and live data never mix.
- Every payment attempt has an immutable amount, currency, purpose, invoice/project and unique idempotency key/provider reference.
- Database RPCs own transactional multi-record financial mutations.
- Journal entries are balanced, immutable after posting and corrected only by reversal/adjustment.
- All operations are idempotent. Replayed webhooks, retries or admin requests cannot duplicate a collection, payable or payout.
- No secrets or provider credentials in browser code.
- No live database migration or production data mutation during this implementation phase. Migrations are authored and tested locally/isolated first.

## 8. Confirmed implementation gaps from initial inspection

- Existing project, quote, invoice, Paystack collection, settlement and double-entry infrastructure is present and should be reused.
- Existing code contains invoice creation/issue and Paystack invoice payment-attempt routes.
- Existing central accounting and Paystack settlement/reconciliation modules are present.
- The current schema inspection did not find first-class professional directory/assignment, professional payable instalments or professional transfer/payout tables.
- Existing invoice payment-attempt endpoint accepts an amount parameter. Part 2 must constrain this at the business/domain layer to the exact approved 50% instalment amount, rather than exposing arbitrary partial-payment behaviour.
- Existing invoice/payment models must be reviewed for any mismatch with the new NGN-only project-commercial policy before wiring UI. Do not change the existing consultation checkout to achieve this.

## 9. Build sequence

1. Freeze and regression-test Part 1 checkout behaviour.
2. Add a Part 2 domain boundary and read-only adapter for consultation → project → commitment-credit handoff.
3. Build professional identity/assignment, agreed fee and payable instalment records.
4. Add fixed 50/50 project instalment schedule and immutable payment-request enforcement on top of existing invoice/payment infrastructure.
5. Add professional payout authorization/transfer records and ledger postings, including working-capital payout support.
6. Add admin project-finance and professional-payout views without changing the existing consultation checkout UI.
7. Test end-to-end in isolated/test environment: commitment → same project → approved credit → agreed NGN quote/invoice → exact 50% collection → settlement → first payout → completion/acceptance → exact final 50% collection → settlement → final payout → reconciliation.
8. Only after tests and owner review, prepare a forward-only migration/release plan. No production apply or merge without explicit approval.

## 10. Non-goals for V1

- Rebuilding or redesigning the existing 10% consultation checkout.
- Multi-currency project commerce or USDT transactions.
- Automated complex refunds, chargeback case management or overpayment allocation.
- Automatic professional transfers unless provider eligibility and transfer API setup are verified.
- Automatically changing client/professional communication policy.
- Replacing existing settlement, accounting or reconciliation systems.


## 11. Implementation status — 16 December 2026

Working branch: `feature/financial-operations-v1` (based on `main`).

Implemented in this branch:
- `apps/api/src/project-finance-policy.js` and unit tests for exact NGN/kobo handling, 50/50 instalments and payout gating.
- `20261216090000_professional_finance_module.sql`: professional directory, project assignment, 50/50 payable obligations, manual payout records, ledger recognition/settlement, audit events and payout statement matching.
- `20261216091000_project_instalment_schedule.sql`: immutable 50/50 client instalments, fixed-amount Paystack attempt mapping and payment capture linkage.
- Additive admin API routes for professional directory, project assignment/acceptance, payable recognition, payout initiation/confirmation/failure, bank statement matching, project instalment listing and Paystack payment request creation.
- `/admin/finance/professionals` admin workspace for professional profiles, assignments, client instalments and professional payout operations.
- Isolated PostgreSQL lifecycle test covering professional acceptance, payable creation, fixed client instalment creation and payment capture, matched settlement funding, idempotent payout, bank debit matching and working-capital payout.

Validation:
- GitHub Actions run `49843831219` passed both validation and database jobs on the current branch.
- The database job applied the new migrations to an isolated PostgreSQL 17 test database and ran the existing accounting and financial lifecycle suites plus the new professional-finance lifecycle test.
- The API validation job passed syntax checks, API tests and the web application build.
- No live Supabase migration was applied. No production checkout behaviour was changed. No merge or deployment was performed.

Still required before release:
1. Run the new admin workflow against an isolated Supabase project and Paystack test mode, including a real test checkout/webhook/settlement cycle.
2. Verify the actual bank account custody/ownership representation before recording production settlement and payout bank statements.
3. Review accounting recognition and Nigerian legal/consumer obligations with the relevant professionals.
4. Review the admin UI in a deployed preview and complete owner acceptance.
5. Prepare a reviewed forward-only production migration and release plan; apply only after explicit approval.


## 12. Review and validation update — 16 December 2026

The CI database workflow now applies the specific December 10 invoice-accounting repair migration before the Part 2 migrations. It deliberately does not apply unrelated December 10 catalogue seed/price migrations to the schema-only fixture.

Additional controls added to the Part 2 draft:
- Commencement payable recognition now requires the exact paid commencement instalment and a bank-matched settlement allocation for that payment. The originating consultation commitment payment is not accepted as project funding.
- Settlement-funded professional payouts are capped by the remaining net proceeds attributable to that project within the selected settlement, as well as the settlement-wide remaining net amount.
- Payout bank-statement matching requires the NGN Bank ledger account (1010) and rejects a null/mismatched account code.
- Reused fixed-instalment checkout attempts are returned only while the same Paystack attempt remains pending, has a checkout URL and has not expired. Failed, expired or processed attempts require a new request.

The professional-finance database test now:
- Creates a fixed instalment attempt through the existing Paystack attempt RPC.
- Finalizes that attempt through the existing Paystack finalization RPC.
- Exercises the existing post-signature Paystack event-processing function to create the confirmed payment, update the invoice and trigger instalment capture.
- Verifies project-attributable net settlement allocation, payout idempotency, rejection of over-allocation across the two professional payables, ledger balancing and bank statement matching.

Latest CI run: 49846740372 — both database and validation jobs passed. The database job applied the December 10 invoice-accounting repair and both December 16 migrations to disposable PostgreSQL 17, then ran the full database test suite. The validation job passed API syntax/tests, the web build and public-asset secret scanning.

## 13. Preview and release boundary

- The existing Render preview API remains on feature/branding-catalogue; it was not repointed or replaced.
- The production API remains on main. The main branch tree has been restored to its pre-financial-operations baseline; no Part 2 migration was applied to Supabase.
- The financial-operations work remains isolated on feature/financial-operations-v1.
- No external Paystack test transaction or real webhook signature exchange has yet been performed against a hosted preview. CI exercises the existing database event processor after signature verification, not the external provider network boundary.
- The next integration branch should be created from the current main baseline, which already contains the catalogue work. Do not base future integration on the stale feature/branding-catalogue branch without first reconciling it to current main.
- Before hosted test-mode checkout, create an integration preview that uses the existing non-production API service only after an explicit branch plan is agreed. Do not change the current catalogue preview or point it at production credentials.


## 13. Backend HTTP verification — 16 December 2026

The isolated API HTTP test harness exercises the additive Part 2 admin endpoints with a child API server and mocked Supabase/Paystack requests. No live payout, bank transfer, provider charge, or production database write is performed by these tests.

Coverage includes:
- Admin authentication and rejection of malformed instalment IDs/idempotency keys.
- Exact fixed-NGN instalment checkout creation through the existing Paystack attempt RPCs, reuse only of a pending unexpired checkout, provider initialization failure handling, and rejection of generic invoice attempts where a fixed instalment schedule exists.
- Professional assignment fee validation and assignment creation.
- Professional availability-confirmation date validation and assignment acceptance.
- Payout request idempotency-key validation and working-capital payout initiation through the controlled payout RPC.
- Mandatory bank transfer reference before payout confirmation.

Latest verified feature-branch CI:
- Commit: `5793b27997fda57201c736a72a4023ef9ddeaa6f`
- Workflow run: [49848904759](https://github.com/juicyblxst-lang/reevizit-platform/actions/runs/49848904759)
- Result: both `validate` and `database` jobs completed successfully. API tests, web build, public-asset credential scan, isolated PostgreSQL migration application, accounting invariants, financial lifecycle tests and professional finance lifecycle tests passed.

This is automated test evidence, not production-readiness approval. The new migrations remain unapplied to live Supabase, the feature branch remains separate from `main`, and the existing Part 1 consultation commitment checkout remains outside this module's change boundary.
