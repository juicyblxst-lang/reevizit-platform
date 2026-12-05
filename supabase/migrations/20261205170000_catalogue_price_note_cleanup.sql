update public.reevizit_catalogue_services
set indicative_price_note=case
 when indicative_price_min=indicative_price_max then 'Listed price. Final scope and any variations are confirmed during consultation.'
 else 'Indicative project range. Final scope is confirmed during consultation.'
end, updated_at=now()
where status='published' and indicative_price_currency='USD';