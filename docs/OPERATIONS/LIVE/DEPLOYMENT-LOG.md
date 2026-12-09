# LIVE deployment log

| Date | Surface | Production version | Result | Evidence status |
|---|---|---|---|---|
| 9 Dec 2026 | Render production API | Service `reevizit-api`; deployment `dep-dcckfprtqb8s73bbc720`; commit `438b108217619a3a58c784cc30ca471427d018d7` | Live on `main`; docs-only update, application code remains the `8613b13a` baseline | Render deployment record verified |
| 9 Dec 2026 | Vercel production website | Deployment `dpl_JA5ewCwQEkruDSVtDxhmaxqp9A8k`; commit `438b108217619a3a58c784cc30ca471427d018d7` | READY on `main`; docs-only update, feature UI not promoted | Vercel deployment record verified |
| 9 Dec 2026 | Paystack live configuration | `PAYSTACK_MODE`, `PAYSTACK_LIVE_ENABLED`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_CALLBACK_URL`, `PAYSTACK_WEBHOOK_SECRET` absent from production Render service | Not configured | Render variable-name audit verified; no secret values read |
| 9 Dec 2026 | Live payment activity | 0 live payment rows at catalogue migration verification snapshot | No live charge recorded | Direct Supabase query verified |

## Production deployment procedure

For every production promotion, append:
- Release date/time and operator.
- Approved PR and merge commit.
- Render service, deployment ID, exact commit, health status.
- Vercel project, deployment ID, exact commit, readiness status.
- Production API base URL and frontend routing verification.
- Supabase migration versions applied and post-migration checks.
- Paystack mode and variable presence (never secret values).
- Webhook URL and signature verification result.
- Smoke-test and first-payment evidence.
- Rollback target and recovery outcome.

A successful TEST deployment or CI run must never be entered as a LIVE deployment. Catalogue migrations `20261209122150_update_catalogue_pricing_and_curated_combinations.sql` and `20261209123051_correct_fixed_logo_price_notes.sql` were applied to the shared Supabase project as versions `20261209122150` and `20261209123051`. This is a shared catalogue-data change, not a feature application deployment. The new frontend remains on the feature preview.

## 9 December 2026 — catalogue data update and feature preview

- Shared Supabase catalogue migrations `20261209122150` and `20261209123051` applied and verified. The second correction ensures Logo Design ($99) and Logo & Visual Identity ($250) are fixed-price offers, while Website and E-commerce retain 'Starting from' labels. E-commerce / Full Web curated package totals were also verified.
- The feature Vercel preview deployment `dpl_HQ8ctn9bzBR9nwq4BnTqakDz4oFA` is READY on commit `eebd2bcad1bd293cf212b0d4dcc6ca90e2ed0ef5`. It is not a production deployment. Preview SSO protection is enabled.
- The feature Render API preview service is separate. Its last confirmed live deployment is on docs-only commit `1d83e307`; the latest feature branch migration/documentation changes are still being built.
- Production Render and Vercel are live on `main` commit `438b1082`, which contains documentation-only changes. The catalogue frontend improvements have not been promoted.
- Live Paystack is blocked because all five required Paystack variables are absent from the production Render service. No live payment was initiated.
