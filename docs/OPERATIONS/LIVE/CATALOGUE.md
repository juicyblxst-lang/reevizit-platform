# LIVE catalogue record

This file mirrors [the catalogue specification](../TEST/CATALOGUE.md), but records the production/shared database and public frontend deployment state separately.

## Production catalogue values

| Service | Production value | Verification |
|---|---:|---|
| Logo Design | USD 99.00 fixed | Shared Supabase row and fixed-price note directly verified; production UI deployment pending |
| Logo & Visual Identity | USD 250.00 fixed | Shared Supabase row and fixed-price note directly verified; production UI deployment pending |
| Website Design & Development | USD 1,499.00–2,000.00 | Shared Supabase row directly verified; production UI deployment pending |
| E-commerce Store Design | USD 999.00 | Shared Supabase row directly verified; production UI deployment pending |

## Curated combinations

| Package | Expected production price after promotion | Verification |
|---|---:|---|
| E-commerce Launch Kit | USD 1,574.10 | Shared Supabase row directly verified; production UI deployment pending |
| Full Web Launch Kit | USD 2,024.10–2,475 | Shared Supabase row directly verified; production UI deployment pending |
| App & Product Launch Kit | Hidden from public UI | Database row remains published; hidden only in feature frontend, production frontend pending |

Migrations `20261209122150` and `20261209123051` were applied to the shared Supabase project and the above values and fixed-logo notes were confirmed by direct SQL. Catalogue rows are not separately TEST/LIVE tagged, so this database change is visible to both production and preview API reads. The production website has not yet been updated with the feature frontend; the App & Product Launch Kit may still appear until that frontend is promoted.

## UI acceptance

- [ ] Service page back control is spaced/aligned correctly (implemented in feature preview; production pending).
- [ ] Payment confirmation back control aligns with the receipt card (implemented in feature preview; production pending).
- [ ] Receipt and action buttons are responsive on desktop, tablet and mobile (implemented in feature preview; manual visual acceptance pending).
- [ ] Download receipt works in production.
- [ ] WhatsApp handoff includes receipt and selected package/service details.
- [ ] Browser tab displays the orange Reevizit favicon.
- [ ] Existing page layout remains unchanged.

## Future category navigation

Planned only; no production implementation until separately approved. Preserve the existing design and page structure while adding category selection within Design/Technology. Planned Design categories: Logo & Branding; Web Development; Products & App Design; Video Editing.

## Execution evidence — 9 December 2026

Direct SQL after migration versions `20261209122150` and `20261209123051` returned the approved service prices, fixed logo price notes and curated-package values. Vercel preview build `dpl_GBbCvPxwmRmvsjAmmyCEqvnvrxGm` is READY on feature commit `ffb8a6a1`; production remains on `main` commit `438b1082` with the earlier frontend code. The new UI has not yet been promoted to production.
