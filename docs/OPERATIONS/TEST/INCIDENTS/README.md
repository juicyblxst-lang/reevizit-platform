# TEST defect and incident register

Use [the incident template](../../INCIDENT-TEMPLATE.md) for new entries. This register records repository-history defects whose corrections are supported by commit subjects or the supplied handoff. Where the exact root cause was not preserved, it is labelled accordingly rather than inferred.

| Defect / risk | Location | Recorded correction | Verification / evidence |
|---|---|---|---|
| Catalogue package inclusions could be counted again as separately selected services | Catalogue selection and checkout calculations | Exclude services already included by a selected package from the selected-item total | Commit history includes duplicate-selection correction and catalogue tests |
| Settlement-sync history indexing used the wrong shape for loaded history | Paystack settlement sync API | Build indexes from loaded arrays; add regression tests for populated and empty arrays | Commit `65cd1d99` and follow-up verification record `d25beb64`; CI history |
| Settlement journal could be posted by both trigger and RPC | Settlement accounting migration/RPC | Remove duplicate RPC posting and retain one canonical trigger writer | Commit `0edbde1c`; 8 Dec handoff records correction |
| Generated invoice total path produced an incorrect generated value | Consultation invoice generation / SQL migration path | Correct generated invoice total and test lifecycle path | Handoff records repair; inspect migration `20261208090607_fix_consultation_invoice_generated_total.sql` |
| Malformed cookie parsing could disrupt admin authentication | `apps/api/src/admin-auth.js` | Tolerate malformed cookies safely | Commit history records auth-cookie fix and verification |
| Inquiry rate limiting was process-local and not coordinated across API instances | Public inquiry API | Replace with atomic PostgreSQL sliding-window RPC; fail closed if unavailable | Migration `20261207119000_inquiry_rate_limits.sql`; SQL integration tests |
| Payment confirmation could be mistaken for a successful redirect | Checkout confirmation and payment verification | Confirm only from verified provider/payment state; return official receipt details | Payment lifecycle and owner-confirmation tests |
| Duplicate provider events risked duplicate financial records | Paystack webhook and journal posting | Environment-scoped idempotency and duplicate-event rejection | Observed sandbox replay returned `duplicate_event`; one payment/event/receipt/journal |
| TEST and LIVE financial records could contaminate each other's reports and references | Payment, event, receipt, journal, settlement, reconciliation and finance queries | Immutable environment provenance and environment-scoped identifiers/queries | Environment separation SQL tests and 9 Dec audit |
| Website refund behavior contradicted the final business decision | Refund schema, APIs, webhooks, reports, exports and UI | Remove active website refund functionality; exceptional refunds are manual outside Reevizit | No-refund migrations `20261209140000`–`20261209160000`; database/CI checks |

## Known non-defects / limitations not to mislabel as fixed

- The real Paystack automatic HTTP 503 retry was not proven by the controlled rollback-and-retry test.
- Actual sandbox settlement ingestion and bank matching were not verified in the supplied handoff; admin settlement-sync work was deferred.
- A physically isolated staging Supabase database was not established.
- Vercel feature preview build is READY on code commit `ffb8a6a1`; manual visual acceptance is still outstanding because preview access is protected.
- The catalogue price migration was applied to shared Supabase as version `20261209122150` and its values were directly verified. It updates shared catalogue rows, not a separate TEST copy.

Add new incidents below using the template. Do not overwrite previous entries.
