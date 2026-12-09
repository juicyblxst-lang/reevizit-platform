-- Owner-approved catalogue pricing update (9 December 2026).
-- This migration updates catalogue records only; it does not alter payment or journal history.
begin;

update public.reevizit_catalogue_services
set indicative_price_min = 99,
    indicative_price_max = 99,
    indicative_price_currency = 'USD',
    indicative_price_note = 'Starting from $99. Final scope is confirmed during consultation.',
    updated_at = now()
where slug = 'logo-design';

update public.reevizit_catalogue_services
set indicative_price_min = 250,
    indicative_price_max = 250,
    indicative_price_currency = 'USD',
    indicative_price_note = 'Starting from $250. Final scope is confirmed during consultation.',
    updated_at = now()
where slug = 'logo-visual-identity';

update public.reevizit_catalogue_services
set indicative_price_min = 1499,
    indicative_price_max = 2000,
    indicative_price_currency = 'USD',
    indicative_price_note = 'Starting from $1,499. Final scope is confirmed during consultation.',
    updated_at = now()
where slug = 'website-design-development';

update public.reevizit_catalogue_services
set indicative_price_min = 999,
    indicative_price_max = 999,
    indicative_price_currency = 'USD',
    indicative_price_note = 'Starting from $999. Final scope is confirmed during consultation.',
    updated_at = now()
where slug = 'ecommerce-store-design';

-- Preserve the existing 10% curated-combination discount using the revised
-- included-service prices: (250 + 999 + 500) * 0.90 = 1,574.10.
update public.reevizit_catalogue_packages
set indicative_price_min = 1574.10,
    indicative_price_max = 1574.10,
    indicative_price_currency = 'USD',
    updated_at = now()
where division = 'design'
  and lower(name) = lower('E-commerce Launch Kit');

-- (250 + 1,499 + 500) * 0.90 = 2,024.10;
-- (250 + 2,000 + 500) * 0.90 = 2,475.00.
update public.reevizit_catalogue_packages
set indicative_price_min = 2024.10,
    indicative_price_max = 2475.00,
    indicative_price_currency = 'USD',
    updated_at = now()
where division = 'design'
  and lower(name) = lower('Full Web Launch Kit');

-- App & Product Launch Kit remains in the catalogue records for future use,
-- but is intentionally omitted from the public UI in this release.
commit;
