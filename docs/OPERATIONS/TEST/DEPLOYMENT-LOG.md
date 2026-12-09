# TEST deployment log

| Date | Surface | Deployment / commit | Result | Evidence status |
|---|---|---|---|---|
| 9 Dec 2026 | Feature Render API | Feature service reported live on the current feature line; an earlier exact deployment record identifies `7ba25a6c85463bd4f74ca7b0d5404a7e5c8515f7` | Preview API available | Handoff-reported; exact current deployment commit not rechecked in this audit |
| 9 Dec 2026 | Vercel feature preview | Deployment `dpl_HQ8ctn9bzBR9nwq4BnTqakDz4oFA`; `https://reevizit-eon7ygqt0-breeze-f859.vercel.app`; branch alias `reevizit-git-feature-branding-catalogue-breeze-f859.vercel.app`; commit `eebd2bcad1bd293cf212b0d4dcc6ca90e2ed0ef5` | READY | Build verified; visual acceptance still outstanding (preview SSO-protected) |
| 9 Dec 2026 | GitHub Actions | Run `48300022067` on code head `76b86f9696fc84ffec2d05ddc17ee7aa82bab085` | Validation and database jobs passed | Verified |
| 9 Dec 2026 | GitHub Actions | Run `48300319990` on documentation update commit `3dbb3dfc6346ba1c12aee1c230c6ed6ec3b3dd8a` | Validation and database jobs passed | Verified |
| 9 Dec 2026 | GitHub Actions | Run `48300633480` on feature code + operating records | Validation and database jobs passed | Verified |
| 9 Dec 2026 | Render feature API | Service `reevizit-api-catalogue-preview`; last confirmed live deployment `dep-dcckgcavm0tc73cqukt0` on commit `1d83e30718feb3bd02932f9db5fb7abdd90912ce`; subsequent docs-only deploy queued | API preview available | Deployment status verified; code unchanged since catalogue feature commit |

## Promotion rule

A CI pass is not a deployment. For every TEST deployment, record the exact commit, service, URL, deployment ID, build result, health check, database migration version and smoke-test evidence. Catalogue migrations `20261209122150` and `20261209123051` were applied to shared Supabase; service prices, fixed logo price notes and curated totals were verified. Catalogue records are shared by preview and production.
