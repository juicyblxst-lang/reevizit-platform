-- Digital Wallets & Money Movement Systems catalogue service and outcome packages.
-- Prices are starting prices in NGN. Regulated money movement is partner-delivered.
begin;

do $migration$
declare
  v_service uuid;
  v_package uuid;
begin
  select id into v_service
  from public.reevizit_catalogue_services
  where slug = 'digital-wallets-money-movement-systems'
  limit 1;

  if v_service is null then
    insert into public.reevizit_catalogue_services
      (division, service_category, name, slug, summary, description, deliverables, process,
       status, indicative_price_min, indicative_price_max, indicative_price_currency,
       indicative_price_note, display_order, published_at)
    values
      ('technology', 'Fintech & Payment Infrastructure', 'Digital Wallets & Money Movement Systems',
       'digital-wallets-money-movement-systems', 'Give your customers a convenient way to hold and manage their digital wallet balances, add money, send and receive funds, and make transactions through one easy-to-use platform.', 'Give your customers a convenient way to hold and manage their digital wallet balances, add money, send and receive funds, and make transactions through one easy-to-use platform.

Scope note: Wallet infrastructure and regulated money movement are delivered through appropriate licensed financial institution or infrastructure partners. Reevizit develops the technology platform; it does not represent itself as a bank or independently hold customer funds.',
       '[]'::jsonb, '[]'::jsonb, 'published', null, null, null,
       'All prices are starting prices in Nigerian Naira (₦).', 50, now())
    returning id into v_service;
  else
    update public.reevizit_catalogue_services
    set division = 'technology',
        service_category = 'Fintech & Payment Infrastructure',
        name = 'Digital Wallets & Money Movement Systems',
        summary = 'Give your customers a convenient way to hold and manage their digital wallet balances, add money, send and receive funds, and make transactions through one easy-to-use platform.',
        description = 'Give your customers a convenient way to hold and manage their digital wallet balances, add money, send and receive funds, and make transactions through one easy-to-use platform.' || E'\n\n' || 'Scope note: Wallet infrastructure and regulated money movement are delivered through appropriate licensed financial institution or infrastructure partners. Reevizit develops the technology platform; it does not represent itself as a bank or independently hold customer funds.',
        deliverables = '[]'::jsonb,
        process = '[]'::jsonb,
        status = 'published',
        indicative_price_min = null,
        indicative_price_max = null,
        indicative_price_currency = null,
        indicative_price_note = 'All prices are starting prices in Nigerian Naira (₦).',
        display_order = 50,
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
      (v_service, 'Foundation', 'Give your customers a convenient way to hold and manage their digital wallet balances, add money, send and receive funds, and make transactions through one easy-to-use platform.',
       '["Digital wallet platform development","Customer registration and onboarding","Secure user authentication","Wallet account creation","Wallet balance management","Wallet funding integration","Withdrawals and transfers","Transaction history","Digital transaction receipts","Basic wallet dashboard","Administrative dashboard","Integration with an agreed financial infrastructure partner","Testing and deployment"]'::jsonb, '[]'::jsonb, 'published', 8500000, 8500000, 'NGN', 10, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Give your customers a convenient way to hold and manage their digital wallet balances, add money, send and receive funds, and make transactions through one easy-to-use platform.',
        scope = '["Digital wallet platform development","Customer registration and onboarding","Secure user authentication","Wallet account creation","Wallet balance management","Wallet funding integration","Withdrawals and transfers","Transaction history","Digital transaction receipts","Basic wallet dashboard","Administrative dashboard","Integration with an agreed financial infrastructure partner","Testing and deployment"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 8500000, indicative_price_max = 8500000,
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
      (v_service, 'Launch', 'Give your customers a convenient way to hold and manage their digital wallet balances, add money, send and receive funds, and make transactions through one easy-to-use platform.',
       '["Everything in Foundation","Expanded wallet funding channels","Additional transfer and withdrawal options","Expanded financial partner integrations","Advanced transaction management","Improved wallet administration","Expanded transaction monitoring","Additional wallet workflows","Enhanced reporting and operational controls"]'::jsonb, '[]'::jsonb, 'published', 15000000, 15000000, 'NGN', 20, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Give your customers a convenient way to hold and manage their digital wallet balances, add money, send and receive funds, and make transactions through one easy-to-use platform.',
        scope = '["Everything in Foundation","Expanded wallet funding channels","Additional transfer and withdrawal options","Expanded financial partner integrations","Advanced transaction management","Improved wallet administration","Expanded transaction monitoring","Additional wallet workflows","Enhanced reporting and operational controls"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 15000000, indicative_price_max = 15000000,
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
      (v_service, 'Both', 'Give your customers a convenient way to hold and manage their digital wallet balances, add money, send and receive funds, and make transactions through one easy-to-use platform.',
       '["Everything in Launch","Broader wallet ecosystem capabilities","Advanced wallet management workflows","Deeper financial infrastructure integrations","Expanded money movement capabilities","Advanced transaction controls","More comprehensive administrative tools","Expanded reporting and operational monitoring","Greater platform customization and scalability"]'::jsonb, '[]'::jsonb, 'published', 25000000, 25000000, 'NGN', 30, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Give your customers a convenient way to hold and manage their digital wallet balances, add money, send and receive funds, and make transactions through one easy-to-use platform.',
        scope = '["Everything in Launch","Broader wallet ecosystem capabilities","Advanced wallet management workflows","Deeper financial infrastructure integrations","Expanded money movement capabilities","Advanced transaction controls","More comprehensive administrative tools","Expanded reporting and operational monitoring","Greater platform customization and scalability"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 25000000, indicative_price_max = 25000000,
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
  where slug = 'digital-wallets-money-movement-systems'
    and division = 'technology'
    and service_category = 'Fintech & Payment Infrastructure'
    and status = 'published';

  select count(*) into v_package_count
  from public.reevizit_catalogue_packages p
  join public.reevizit_catalogue_services s on s.id = p.service_id
  where s.slug = 'digital-wallets-money-movement-systems'
    and p.status = 'published'
    and (
      (p.name = 'Foundation' and p.indicative_price_min = 8500000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Launch' and p.indicative_price_min = 15000000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Both' and p.indicative_price_min = 25000000 and p.indicative_price_currency = 'NGN')
    );

  if v_service_count <> 1 or v_package_count <> 3 then
    raise exception 'Digital Wallets & Money Movement Systems catalogue verification failed; rolling back.';
  end if;
end
$verify$;

commit;
