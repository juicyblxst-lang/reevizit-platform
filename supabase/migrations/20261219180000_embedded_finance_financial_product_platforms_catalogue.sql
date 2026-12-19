-- Embedded Finance & Financial Product Platforms catalogue service and outcome packages.
-- Prices are starting prices in NGN. Regulated financial capabilities are partner-delivered.
begin;

do $migration$
declare
  v_service uuid;
  v_package uuid;
begin
  select id into v_service
  from public.reevizit_catalogue_services
  where slug = 'embedded-finance-financial-product-platforms'
  limit 1;

  if v_service is null then
    insert into public.reevizit_catalogue_services
      (division, service_category, name, slug, summary, description, deliverables, process,
       status, indicative_price_min, indicative_price_max, indicative_price_currency,
       indicative_price_note, display_order, published_at)
    values
      ('technology', 'Fintech & Payment Infrastructure', 'Embedded Finance & Financial Product Platforms',
       'embedded-finance-financial-product-platforms', 'Bring financial services directly into your existing business platform, allowing your customers, vendors or partners to access services like payments, payouts and financing without having to leave your platform.', 'Bring financial services directly into your existing business platform, allowing your customers, vendors or partners to access services like payments, payouts and financing without having to leave your platform.

Pricing: All prices are starting prices in Nigerian Naira (₦).

Scope note: Financial capabilities may include payments, seller payouts, lending integrations and other financial services embedded into platforms such as marketplaces, e-commerce businesses, logistics platforms and property platforms. Regulated financial services, licences, custody of customer funds and lending capital must be provided by appropriately licensed institutions and partners.',
       '[]'::jsonb, '[]'::jsonb, 'published', null, null, null,
       'All prices are starting prices in Nigerian Naira (₦).', 80, now())
    returning id into v_service;
  else
    update public.reevizit_catalogue_services
    set division = 'technology',
        service_category = 'Fintech & Payment Infrastructure',
        name = 'Embedded Finance & Financial Product Platforms',
        summary = 'Bring financial services directly into your existing business platform, allowing your customers, vendors or partners to access services like payments, payouts and financing without having to leave your platform.',
        description = 'Bring financial services directly into your existing business platform, allowing your customers, vendors or partners to access services like payments, payouts and financing without having to leave your platform.' || E'\n\n' || 'Pricing: All prices are starting prices in Nigerian Naira (₦).

Scope note: Financial capabilities may include payments, seller payouts, lending integrations and other financial services embedded into platforms such as marketplaces, e-commerce businesses, logistics platforms and property platforms. Regulated financial services, licences, custody of customer funds and lending capital must be provided by appropriately licensed institutions and partners.',
        deliverables = '[]'::jsonb,
        process = '[]'::jsonb,
        status = 'published',
        indicative_price_min = null,
        indicative_price_max = null,
        indicative_price_currency = null,
        indicative_price_note = 'All prices are starting prices in Nigerian Naira (₦).',
        display_order = 80,
        published_at = coalesce(published_at, now()),
        updated_at = now()
    where id = v_service;
  end if;

  -- Foundation
  select id into v_package from public.reevizit_catalogue_packages
  where service_id = v_service and name = 'Foundation' limit 1;
  if v_package is null then
    insert into public.reevizit_catalogue_packages
      (service_id, name, summary, scope, deliverables, status,
       indicative_price_min, indicative_price_max, indicative_price_currency,
       display_order, discount_percent, published_at)
    values
      (v_service, 'Foundation', 'Bring financial services directly into your existing business platform, allowing your customers, vendors or partners to access services like payments, payouts and financing without having to leave your platform.',
       '["Embedded finance platform development","Integration of one agreed financial capability","Financial service integration architecture","Integration with an agreed financial infrastructure provider","Customer or business account linkage","Basic transaction processing workflows","Financial transaction records","Basic administrative dashboard","Transaction monitoring","Testing and deployment"]'::jsonb, '[]'::jsonb, 'published', 12500000, 12500000, 'NGN', 10, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Bring financial services directly into your existing business platform, allowing your customers, vendors or partners to access services like payments, payouts and financing without having to leave your platform.',
        scope = '["Embedded finance platform development","Integration of one agreed financial capability","Financial service integration architecture","Integration with an agreed financial infrastructure provider","Customer or business account linkage","Basic transaction processing workflows","Financial transaction records","Basic administrative dashboard","Transaction monitoring","Testing and deployment"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 12500000, indicative_price_max = 12500000,
        indicative_price_currency = 'NGN', display_order = 10,
        discount_percent = 0, published_at = coalesce(published_at, now()), updated_at = now()
    where id = v_package;
  end if;

  -- Launch
  select id into v_package from public.reevizit_catalogue_packages
  where service_id = v_service and name = 'Launch' limit 1;
  if v_package is null then
    insert into public.reevizit_catalogue_packages
      (service_id, name, summary, scope, deliverables, status,
       indicative_price_min, indicative_price_max, indicative_price_currency,
       display_order, discount_percent, published_at)
    values
      (v_service, 'Launch', 'Bring financial services directly into your existing business platform, allowing your customers, vendors or partners to access services like payments, payouts and financing without having to leave your platform.',
       '["Everything in Foundation","Multiple connected financial capabilities","Expanded financial service integrations","Advanced transaction workflows","Expanded customer and business account management","Automated financial operations","Enhanced administrative controls","Expanded transaction monitoring","Financial activity reporting"]'::jsonb, '[]'::jsonb, 'published', 25000000, 25000000, 'NGN', 20, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Bring financial services directly into your existing business platform, allowing your customers, vendors or partners to access services like payments, payouts and financing without having to leave your platform.',
        scope = '["Everything in Foundation","Multiple connected financial capabilities","Expanded financial service integrations","Advanced transaction workflows","Expanded customer and business account management","Automated financial operations","Enhanced administrative controls","Expanded transaction monitoring","Financial activity reporting"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 25000000, indicative_price_max = 25000000,
        indicative_price_currency = 'NGN', display_order = 20,
        discount_percent = 0, published_at = coalesce(published_at, now()), updated_at = now()
    where id = v_package;
  end if;

  -- Both
  select id into v_package from public.reevizit_catalogue_packages
  where service_id = v_service and name = 'Both' limit 1;
  if v_package is null then
    insert into public.reevizit_catalogue_packages
      (service_id, name, summary, scope, deliverables, status,
       indicative_price_min, indicative_price_max, indicative_price_currency,
       display_order, discount_percent, published_at)
    values
      (v_service, 'Both', 'Bring financial services directly into your existing business platform, allowing your customers, vendors or partners to access services like payments, payouts and financing without having to leave your platform.',
       '["Everything in Launch","Broader embedded finance ecosystem","Advanced financial product integration","Deeper financial infrastructure partnerships","Expanded payment and money movement workflows","Advanced transaction management","Comprehensive operational controls","Advanced reporting and monitoring","Greater platform customization and scalability"]'::jsonb, '[]'::jsonb, 'published', 40000000, 40000000, 'NGN', 30, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Bring financial services directly into your existing business platform, allowing your customers, vendors or partners to access services like payments, payouts and financing without having to leave your platform.',
        scope = '["Everything in Launch","Broader embedded finance ecosystem","Advanced financial product integration","Deeper financial infrastructure partnerships","Expanded payment and money movement workflows","Advanced transaction management","Comprehensive operational controls","Advanced reporting and monitoring","Greater platform customization and scalability"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 40000000, indicative_price_max = 40000000,
        indicative_price_currency = 'NGN', display_order = 30,
        discount_percent = 0, published_at = coalesce(published_at, now()), updated_at = now()
    where id = v_package;
  end if;
end
$migration$;

do $verify$
declare
  v_service_count integer;
  v_package_count integer;
begin
  select count(*) into v_service_count
  from public.reevizit_catalogue_services
  where slug = 'embedded-finance-financial-product-platforms'
    and division = 'technology'
    and service_category = 'Fintech & Payment Infrastructure'
    and status = 'published';

  select count(*) into v_package_count
  from public.reevizit_catalogue_packages p
  join public.reevizit_catalogue_services s on s.id = p.service_id
  where s.slug = 'embedded-finance-financial-product-platforms'
    and p.status = 'published'
    and (
      (p.name = 'Foundation' and p.indicative_price_min = 12500000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Launch' and p.indicative_price_min = 25000000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Both' and p.indicative_price_min = 40000000 and p.indicative_price_currency = 'NGN')
    );

  if v_service_count <> 1 or v_package_count <> 3 then
    raise exception 'Embedded Finance & Financial Product Platforms catalogue verification failed; rolling back.';
  end if;
end
$verify$;

commit;
