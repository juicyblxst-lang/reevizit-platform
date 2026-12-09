-- Keep the two logo offers at fixed prices, not "starting from" prices.
-- Website and e-commerce services remain starting-price offers.
begin;

update public.reevizit_catalogue_services
set indicative_price_note = 'Fixed price: $99. Final scope is confirmed during consultation.',
    updated_at = now()
where slug = 'logo-design';

update public.reevizit_catalogue_services
set indicative_price_note = 'Fixed price: $250. Final scope is confirmed during consultation.',
    updated_at = now()
where slug = 'logo-visual-identity';

commit;
