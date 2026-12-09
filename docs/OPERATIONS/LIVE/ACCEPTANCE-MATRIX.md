# LIVE production acceptance matrix

**Baseline:** 9 December 2026.  
**Status:** Application release is deployed. LIVE Paystack configuration is owner-confirmed; first real-money lifecycle verification remains outstanding.

| Component / scenario | LIVE status | Required evidence |
|---|---|---|
| Production API deployment | PASS | Render deployment `dep-dcckl749v7es73as7670` live on merge commit `2229a70d`; build and API startup logs verified |
| Production website deployment | PASS | Vercel deployment `dpl_8H1UjiuniHVYWAzG5TNb6p4cqN6A` READY on merge commit `2229a70d`; production alias attached |
| Frontend-to-production-API routing | Previously reported configured; refresh required | Confirm production URL and successful API request |
| Production database schema | CATALOGUE MIGRATIONS VERIFIED; broader schema baseline still tracked | Shared Supabase catalogue migrations `20261209122150` and `20261209123051` applied; direct SQL verifies approved prices/packages |
| Owner admin sign-in and protected API | NOT VERIFIED | Successful login, session and authorization tests |
| Live Paystack mode and key configuration | OWNER-CONFIRMED; not independently authenticated | Owner confirms `PAYSTACK_MODE=live`, `PAYSTACK_LIVE_ENABLED=true` and the `sk_live_` key; secret values are not exposed to connected tools |
| Live webhook signing secret | OWNER-CONFIRMED; delivery pending | Owner confirms separate `whsec_` secret stored in Render and LIVE webhook registered in Paystack; signed live delivery remains untested |
| Live checkout initialization | NOT RUN | Paystack live initialization evidence |
| Real customer payment | NOT RUN | One small, legitimate owner-controlled NGN transaction |
| Callback verification | NOT RUN | Verified provider transaction |
| Signed webhook delivery | NOT RUN | Provider dashboard delivery and successful API response |
| Duplicate webhook idempotency | NOT RUN IN LIVE | Replayed same provider event creates no duplicate records |
| Receipt generation | NOT RUN IN LIVE | Production receipt number and download |
| Double-entry journal posting | NOT RUN IN LIVE | Exactly one balanced live journal |
| TEST/LIVE accounting separation | DATABASE INVARIANTS VERIFIED; LIVE SMOKE PENDING | Earlier database tests verify environment-scoped financial rows; confirm production finance summary after code promotion |
| New catalogue prices | PASS | Shared Supabase migrations applied; production frontend release includes approved fixed/starting price labels |
| Curated package totals | PASS | Shared Supabase verified: E-commerce $1,574.10; Full Web $2,024.10–$2,475; production frontend deployed |
| App & Product Launch Kit hidden | CODE DEPLOYED; VISUAL ACCEPTANCE PENDING | Production frontend merge includes the public-list filter; database record remains published |
| Service page back-button spacing | CODE DEPLOYED; VISUAL ACCEPTANCE PENDING | Production release contains CSS correction; manual desktop/tablet/mobile review not recorded |
| Payment confirmation layout | CODE DEPLOYED; VISUAL ACCEPTANCE PENDING | Production release contains responsive receipt/actions and back-control CSS; manual review not recorded |
| Orange Reevizit favicon | Source asset exists; production browser display not rechecked | Inspect production browser tab and deployed icon response |
| Settlement sync / bank matching | DEFERRED | Separate operational workstream; not part of this immediate launch gate |
| Independent backup and restore | NOT VERIFIED | Automated backup and isolated restore evidence |
| Critical alert delivery | NOT VERIFIED | Owner-directed alert test |

## Release decision

Do not mark a row passed because its TEST equivalent passed. Every LIVE row requires production-specific evidence. Record the production commit, schema/migration version, provider references and observation timestamp when each item is accepted.

## 9 December execution update

PR #1 is merged. Production Render and Vercel are both deployed on merge commit `2229a70d`. Render startup logs confirm the API is listening and the service is live. Post-merge CI run `48302830269` passed. Production Paystack remains safely locked to test mode; live credentials and live callback/webhook configuration are missing.

The production Vercel deployment is READY on the merged code commit. Automated build/deployment evidence is present, but a human visual check at desktop/tablet/mobile widths has not been recorded.

## Production deployment verification — 9 December 2026

- PR #1 merged successfully; merge commit `2229a70d36e9a58c32aa8bf3d81f77a8eb2a7fea`.
- GitHub post-merge check run `48302830269`: completed successfully.
- Render `dep-dcckl749v7es73as7670`: live; build succeeded; API listening on port 10000; service live message recorded.
- Vercel `dpl_8H1UjiuniHVYWAzG5TNb6p4cqN6A`: READY on the same commit.
- Supabase: 17 TEST payments, events and receipts; 3 TEST journals; zero LIVE records. Posted TEST journals are balanced (62,400.00 debit / 62,400.00 credit); zero unbalanced posted journals.
- Production Paystack safe mode: `PAYSTACK_MODE=test`, `PAYSTACK_LIVE_ENABLED=false`. No live charge.

## Deployment frequency control — 9 December 2026

- `vercel.json` now disables Git-triggered deployments for every branch using `git.deploymentEnabled: false`.
- Current production deployment remains `dpl_2hbHVR838kNECZjKLrj49URrVoW8`, READY on commit `2dcfab6b7b1ca048df6b47bccae144467bb50af8`.
- Future Vercel production deployments are manual release actions after all code changes and CI verification are complete; documentation-only commits must not trigger builds.


## Production callback configuration and coverage — 9 December 2026

- Render's non-secret production settings are staged without deployment: safe TEST mode, live flag disabled, canonical HTTPS callback and canonical frontend CORS origin.
- Public consultation checkout, admin consultation top-up and admin invoice payment all pass the configured callback URL to Paystack.
- The confirmation page accepts both `reference` and `trxref`; the API verifies with Paystack and processes the result through the environment-scoped idempotent payment RPC.
- Live secrets are not present in the direct Render service variable listing. Paystack LIVE dashboard webhook configuration still requires confirmation at `https://reevizit-api.onrender.com/api/v1/webhooks/paystack`.


## Current production acceptance update — 9 December 2026

- The owner confirms the production Paystack mode switches, live API key, separate webhook signing secret and LIVE webhook registration are complete. This is owner-confirmed configuration, not independent authentication evidence.
- Render variable names are present. Production API health and deployment must be rechecked on the reconciled release before the first transaction.
- Vercel Git deployments remain disabled; one manual production deployment is planned after CI passes.
- The published `Production Payment Verification` service is available in the shared catalogue and calculates an approximately ₦500 NGN commitment at the current FX rate.
- Pending: live API authentication, actual signed webhook delivery, first owner-controlled live payment, exactly-once payment/event/receipt/journal, receipt download, WhatsApp handoff, duplicate event behavior and live reconciliation.


## First real-money LIVE acceptance — 9 December 2026

| Acceptance item | Result | Evidence |
|---|---|---|
| Customer bank debit and Paystack success | PASS — owner observed | Paystack Dashboard transaction success for NGN 500; customer bank debit confirmed by owner |
| Production Paystack API verification | PASS — transaction confirmed | Reevizit LIVE payment row `c28dddf5-8e2e-4eb0-b053-335e861da5ea`, status `confirmed`, amount_received/applied NGN 500 |
| Signed LIVE webhook | PASS | `charge.success`, provider event `live:charge.success:6844362808`, `signature_valid=true` |
| Webhook processing | PASS | Exactly one matching event, status `processed` |
| Exactly-once payment record | PASS | Exactly one matching LIVE payment row |
| Receipt issuance | PASS | Exactly one receipt, `RCT-2026-000047`; owner confirms email receipt delivered |
| Double-entry journal | PASS | Exactly one posted journal; NGN 500 debit = NGN 500 credit |
| Duplicate webhook behavior | PARTIALLY VERIFIED | One matching event/payment exists after the first event; a deliberate duplicate-delivery replay test remains outstanding |
| Bank payout / settlement | PENDING | Check Paystack Payouts; Nigerian automatic schedule T+1 working day. Expected 10 Dec 2026 for the 9 Dec payment |
| Net settlement amount and payout bank credit | PENDING | Confirm actual fee, payout batch status and bank statement credit |
| Mobile visual acceptance | PENDING | Responsive CSS exists; actual iOS/Android viewport/device review has not yet been evidenced |
| Favicon browser acceptance | PENDING | Add conventional ICO fallback and cache-busted metadata; verify after production deployment |

The first real LIVE payment proves the core production checkout, signed webhook, payment confirmation, receipt issuance and balanced journal path. It does not yet prove bank payout completion, duplicate webhook replay handling, chargeback/refund lifecycle or cross-device visual acceptance.


## First Working Version — Owner Acceptance (9 December 2026)

<badge-placeholder>

| Area | Milestone assessment | Notes |
|---|---|---|
| Public customer website | ACCEPTED | Official production URL: https://reevizit.vercel.app |
| Service/package discovery and selection | ACCEPTED BY OWNER | Customer-facing catalogue and selection journey are the intended live entry point |
| LIVE Paystack checkout | EVIDENCED | First genuine NGN 500 payment succeeded |
| Provider verification and signed webhook | PASS | `charge.success`, signature valid and processed |
| Receipt delivery | PASS | `RCT-2026-000047`; owner confirmed email delivery |
| Double-entry posting | PASS | One posted journal; NGN 500 debit equals NGN 500 credit |
| Consultation continuation / WhatsApp handoff | ACCEPTED BY OWNER | Existing client journey continues through WhatsApp after commitment |
| First working client-facing version | ACCEPTED BY OWNER | This is the baseline release for receiving prospective-client enquiries |
| Security review and hardening | DEFERRED | Explicit next phase; not represented as completed |
| Admin and internal operations | DEFERRED | Explicit later phase |
| Settlement, duplicate replay, retry, refund/chargeback and backup/restore assurance | FOLLOW-UP | Track separately; do not infer completion from first payment |
| Physical-device mobile QA and favicon visual confirmation | FOLLOW-UP | Responsive source exists; manual device/browser acceptance remains |

The owner has explicitly declared this the first working version. This acceptance records that the client-facing business journey is usable for real prospects; it does not certify the deferred security, administration or financial-control work as complete.
