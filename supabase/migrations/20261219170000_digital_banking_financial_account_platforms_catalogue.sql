-- Digital Banking & Financial Account Platforms catalogue service and outcome packages.
-- Prices are starting prices in NGN. Regulated banking services are partner-delivered.
begin;

do $migration$
declare
  v_service uuid;
  v_package uuid;
begin
  select id into v_service
  from public.reevizit_catalogue_services
  where slug = 'digital-banking-financial-account-platforms'
  limit 1;

  if v_service is null then
    insert into public.reevizit_catalogue_services
      (division, service_category, name, slug, summary, description, deliverables, process,
       status, indicative_price_min, indicative_price_max, indicative_price_currency,
       indicative_price_note, display_order, published_at)
    values
      ('technology', 'Fintech & Payment Infrastructure', 'Digital Banking & Financial Account Platforms',
       'digital-banking-financial-account-platforms', 'Give your customers a convenient way to access and manage their financial accounts online, check balances, view transactions, make transfers and access banking services through a secure digital platform.', 'Give your customers a convenient way to access and manage their financial accounts online, check balances, view transactions, make transfers and access banking services through a secure digital platform.

Pricing: All prices are starting prices in Nigerian Naira (₦).

Scope note: This service covers the development of digital banking and financial account technology. Banking licences, regulated financial services, custody of customer funds and the provision of banking services must be handled by appropriately licensed institutions and partners.',
       '[]'::jsonb, '[]'::jsonb, 'published', null, null, null,
       'All prices are starting prices in Nigerian Naira (₦).', 70, now())
    returning id into v_service;
  else
    update public.reevizit_catalogue_services
    set division = 'technology',
        service_category = 'Fintech & Payment Infrastructure',
        name = 'Digital Banking & Financial Account Platforms',
        summary = 'Give your customers a convenient way to access and manage their financial accounts online, check balances, view transactions, make transfers and access banking services through a secure digital platform.',
        description = 'Give your customers a convenient way to access and manage their financial accounts online, check balances, view transactions, make transfers and access banking services through a secure digital platform.' || E'\n\n' || 'Pricing: All prices are starting prices in Nigerian Naira (₦).

Scope note: This service covers the development of digital banking and financial account technology. Banking licences, regulated financial services, custody of customer funds and the provision of banking services must be handled by appropriately licensed institutions and partners.',
        deliverables = '[]'::jsonb,
        process = '[]'::jsonb,
        status = 'published',
        indicative_price_min = null,
        indicative_price_max = null,
        indicative_price_currency = null,
        indicative_price_note = 'All prices are starting prices in Nigerian Naira (₦).',
        display_order = 70,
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
      (v_service, 'Foundation', 'Give your customers a convenient way to access and manage their financial accounts online, check balances, view transactions, make transfers and access banking services through a secure digital platform.',
       '["Digital banking platform development","Customer registration and onboarding","Secure authentication","Digital account access and management","Account balance visibility","Transaction history and tracking","Funds transfer integration","Digital transaction receipts","Account statements","Customer banking dashboard","Administrative dashboard","Integration with an agreed banking or financial infrastructure partner","Testing and deployment"]'::jsonb, '[]'::jsonb, 'published', 15000000, 15000000, 'NGN', 10, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Give your customers a convenient way to access and manage their financial accounts online, check balances, view transactions, make transfers and access banking services through a secure digital platform.',
        scope = '["Digital banking platform development","Customer registration and onboarding","Secure authentication","Digital account access and management","Account balance visibility","Transaction history and tracking","Funds transfer integration","Digital transaction receipts","Account statements","Customer banking dashboard","Administrative dashboard","Integration with an agreed banking or financial infrastructure partner","Testing and deployment"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 15000000, indicative_price_max = 15000000,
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
      (v_service, 'Launch', 'Give your customers a convenient way to access and manage their financial accounts online, check balances, view transactions, make transfers and access banking services through a secure digital platform.',
       '["Everything in Foundation","Expanded digital banking capabilities","Additional financial service integrations","Advanced account management workflows","Expanded transfer and transaction capabilities","Enhanced customer self-service features","Advanced administrative controls","Expanded transaction monitoring","Improved reporting and operational visibility"]'::jsonb, '[]'::jsonb, 'published', 30000000, 30000000, 'NGN', 20, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Give your customers a convenient way to access and manage their financial accounts online, check balances, view transactions, make transfers and access banking services through a secure digital platform.',
        scope = '["Everything in Foundation","Expanded digital banking capabilities","Additional financial service integrations","Advanced account management workflows","Expanded transfer and transaction capabilities","Enhanced customer self-service features","Advanced administrative controls","Expanded transaction monitoring","Improved reporting and operational visibility"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 30000000, indicative_price_max = 30000000,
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
      (v_service, 'Both', 'Give your customers a convenient way to access and manage their financial accounts online, check balances, view transactions, make transfers and access banking services through a secure digital platform.',
       '["Everything in Launch","More comprehensive digital banking capabilities","Advanced financial account workflows","Deeper banking and financial infrastructure integrations","Expanded customer account management","Advanced transaction and operational controls","Comprehensive administrative management","Advanced reporting and monitoring","Greater platform customization and scalability"]'::jsonb, '[]'::jsonb, 'published', 50000000, 50000000, 'NGN', 30, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Give your customers a convenient way to access and manage their financial accounts online, check balances, view transactions, make transfers and access banking services through a secure digital platform.',
        scope = '["Everything in Launch","More comprehensive digital banking capabilities","Advanced financial account workflows","Deeper banking and financial infrastructure integrations","Expanded customer account management","Advanced transaction and operational controls","Comprehensive administrative management","Advanced reporting and monitoring","Greater platform customization and scalability"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 50000000, indicative_price_max = 50000000,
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
  where slug = 'digital-banking-financial-account-platforms'
    and division = 'technology'
    and service_category = 'Fintech & Payment Infrastructure'
    and status = 'published';

  select count(*) into v_package_count
  from public.reevizit_catalogue_packages p
  join public.reevizit_catalogue_services s on s.id = p.service_id
  where s.slug = 'digital-banking-financial-account-platforms'
    and p.status = 'published'
    and (
      (p.name = 'Foundation' and p.indicative_price_min = 15000000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Launch' and p.indicative_price_min = 30000000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Both' and p.indicative_price_min = 50000000 and p.indicative_price_currency = 'NGN')
    );

  if v_service_count <> 1 or v_package_count <> 3 then
    raise exception 'Digital Banking & Financial Account Platforms catalogue verification failed; rolling back.';
  end if;
end
$verify$;

commit;
