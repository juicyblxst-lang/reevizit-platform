# Catalogue specification and shared database record

**Baseline source:** feature branch catalogue migrations and current catalogue UI.  
**Target UI structure:** preserve the existing page layout and service-card structure.  
**Data boundary:** catalogue rows live in the shared Supabase project; they are not separately tagged TEST/LIVE. The price update below was applied to that shared project and is therefore visible to both preview and production API reads.

## Approved public price points

| Service | TEST catalogue price | Display rule |
|---|---:|---|
| Logo Design | USD 99 | Fixed price $99 |
| Logo & Visual Identity | USD 250 | Fixed price $250 |
| Website Design & Development | USD 1,499 minimum; existing USD 2,000 upper estimate retained | Starting from $1,499 |
| E-commerce Store Design | USD 999 | Starting from $999 |

The service names and stable slugs remain unchanged. The service formerly called “Logo & Visual Identity” is the existing logo-and-brand-identity offer; this change does not rename it.

## Curated combinations

The existing 10% curated-combination discount remains unchanged. Based on the updated included-service prices:

- **E-commerce Launch Kit:** Logo & Visual Identity ($250) + E-commerce Store Design ($999) + Motion Graphics ($500) = $1,749 separately; 10% discounted package = **$1,574.10**.
- **Full Web Launch Kit:** Logo & Visual Identity ($250) + Website Design & Development ($1,499–$2,000) + Motion Graphics ($500) = $2,249–$2,750 separately; 10% discounted package = **$2,024.10–$2,475**.
- **App & Product Launch Kit:** hidden from the public catalogue for now. Keep its underlying record available for a future decision; do not delete its history.

The package savings and separate totals must be calculated from the included service prices, not left at their previous values.

### Database verification — 9 December 2026

Direct SQL after applying migration `20261209122150_update_catalogue_pricing_and_curated_combinations.sql` confirmed:

- Logo Design: USD 99.00, fixed-price note.
- Logo & Visual Identity: USD 250.00, fixed-price note.
- Website Design & Development: USD 1,499.00–2,000.00.
- E-commerce Store Design: USD 999.00.
- E-commerce Launch Kit: USD 1,574.10.
- Full Web Launch Kit: USD 2,024.10–2,475.00.
- App & Product Launch Kit remains `published` in the database; it is hidden by the updated frontend filter, not deleted or archived.

The Supabase migration manager recorded the primary price migration as version `20261209122150` and the fixed-logo-note correction as version `20261209123051`. The file name was aligned to that version after execution. The migration was applied after `20261209180000`; do not replay historical migrations or infer execution order solely from the version sort order.

## Public catalogue UI

- Existing Design / Technology division structure remains.
- Existing category grouping remains.
- No layout redesign is authorized.
- The updated frontend code is included in the Vercel preview build `dpl_HQ8ctn9bzBR9nwq4BnTqakDz4oFA` (READY, code commit `eebd2bc`). Manual visual acceptance remains outstanding because preview access is protected.
- Future improvement only: within a selected division, provide category navigation/dropdown without changing the page layout. Planned Design categories: Logo & Branding; Web Development; Products & App Design; Video Editing. Categories with no published services remain empty until populated. This is planning only and is not implemented in this change.

## Visual corrections in scope

- Service listing: give the back control a clear separate position above the “What’re you looking for?” heading, with deliberate spacing and alignment.
- Payment confirmation: align the back control with the receipt/confirmation card and make its label/position visually intentional.
- Payment confirmation: keep Download receipt and Continue to WhatsApp below the receipt; make them responsive across desktop, tablet and mobile. Long receipt references and labels must wrap without horizontal overflow.
- Browser tab: the orange Reevizit favicon already exists at `apps/web/public/favicon.svg` and is already referenced by root metadata. Preserve it; no in-page logo or layout change is required.

## Change log

### 2026-12-09 — owner-requested catalogue update
- Price and curated-combination changes recorded.
- App & Product Launch Kit is to be hidden, not deleted.
- Category dropdown is documented as a future improvement only.


## Technology catalogue starting prices — owner-approved 10 December 2026

The three published Technology offers should use the same public **STARTING AT** treatment as Design services. The catalogue renderer already supports this when the price note begins with `Starting from`; no card-layout redesign is needed.

| Technology service | Public starting price | Retained upper estimate (consultation guidance) |
|---|---:|---:|
| AI Customer Support Agent | USD 1,500 | USD 15,000 |
| Payment & Wallet Platform (Fintech / Payments) | USD 10,000 | USD 30,000 |
| Crypto Trading Bot & Analytics Dashboard (Trading / Analytics) | USD 1,499 | USD 12,000 |

Stable service slugs remain unchanged. Migration `20261210100000_technology_catalogue_starting_prices.sql` updates only these three catalogue price fields and notes; it does not alter payment, quote, invoice, or journal history. The migration must be applied and verified against the shared Supabase catalogue before these values are considered live. Because catalogue rows are shared by TEST and LIVE, the database update will be visible to both environments once applied.
