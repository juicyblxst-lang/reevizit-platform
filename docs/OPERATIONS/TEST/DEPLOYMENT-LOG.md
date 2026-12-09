# TEST deployment log

| Date | Surface | Deployment / commit | Result | Evidence status |
|---|---|---|---|---|
| 9 Dec 2026 | Feature Render API | Feature service reported live on the current feature line; an earlier exact deployment record identifies `7ba25a6c85463bd4f74ca7b0d5404a7e5c8515f7` | Preview API available | Handoff-reported; exact current deployment commit not rechecked in this audit |
| 9 Dec 2026 | Vercel feature preview | Preview build/deployment attempts were affected by the free-per-day deployment quota in the supplied audit | Current feature head not confirmed deployed to Vercel | Not verified |
| 9 Dec 2026 | GitHub Actions | Run `48300022067` on code head `76b86f9696fc84ffec2d05ddc17ee7aa82bab085` | Validation and database jobs passed | Verified |
| 9 Dec 2026 | GitHub Actions | Run `48300319990` on documentation update commit `3dbb3dfc6346ba1c12aee1c230c6ed6ec3b3dd8a` | Validation and database jobs passed | Verified |

## Promotion rule

A CI pass is not a deployment. For every TEST deployment, record the exact commit, service, URL, deployment ID, build result, health check, database migration version and smoke-test evidence. The catalogue migration has passed isolated PostgreSQL CI but has not been applied to the shared Supabase project.
