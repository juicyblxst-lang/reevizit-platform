# LIVE deployment log

| Date | Surface | Production version | Result | Evidence status |
|---|---|---|---|---|
| 9 Dec 2026 audit snapshot | Render production API | `main`, abbreviated commit `8613b13a` | Existing production service; feature release not promoted | Supplied audit; refresh exact full SHA and deployment ID |
| 9 Dec 2026 audit snapshot | Vercel production website | `main` | Existing production website; feature release not promoted | Supplied audit; refresh exact deployment ID |
| 9 Dec 2026 audit snapshot | Paystack live configuration | No production Paystack variables listed | Not configured at that snapshot | Supplied audit |
| 9 Dec 2026 audit snapshot | Live payment activity | Zero | No live charge recorded | Supplied audit |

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

A successful TEST deployment or CI run must never be entered as a LIVE deployment. The current catalogue migration has not been applied to the shared Supabase project or production.
