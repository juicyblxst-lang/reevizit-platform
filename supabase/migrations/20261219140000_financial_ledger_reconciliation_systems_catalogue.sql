-- Financial Ledger & Reconciliation Systems catalogue service and outcome packages.
-- Prices are starting prices in NGN. No payment or financial history is modified.
begin;

do $migration$
declare
  v_service uuid;
  v_package uuid;
begin
  select id into v_service
  from public.reevizit_catalogue_services
  where slug = 'financial-ledger-reconciliation-systems'
  limit 1;

  if v_service is null then
    insert into public.reevizit_catalogue_services
      (division, service_category, name, slug, summary, description, deliverables, process,
       status, indicative_price_min, indicative_price_max, indicative_price_currency,
       indicative_price_note, display_order, published_at)
    values
      ('technology', 'Fintech & Payment Infrastructure', 'Financial Ledger & Reconciliation Systems',
       'financial-ledger-reconciliation-systems',
       'Bring your business transactions into one reliable financial system. Keep track of money coming in and going out, understand where every transaction stands, and make it easier to identify and resolve differences across your financial records.',
       'Bring your business transactions into one reliable financial system. Keep track of money coming in and going out, understand where every transaction stands, and make it easier to identify and resolve differences across your financial records.\n\nScope note: The system integrates with existing banks, payment gateways, POS channels, transfers, cash records and business systems where supported. It does not make Reevizit a bank or payment provider.',
       '[]'::jsonb, '[]'::jsonb, 'published', null, null, null,
       'All prices are starting prices in Nigerian Naira (₦).', 40, now())
    returning id into v_service;
  else
    update public.reevizit_catalogue_services
    set division = 'technology',
        service_category = 'Fintech & Payment Infrastructure',
        name = 'Financial Ledger & Reconciliation Systems',
        summary = 'Bring your business transactions into one reliable financial system. Keep track of money coming in and going out, understand where every transaction stands, and make it easier to identify and resolve differences across your financial records.',
        description = 'Bring your business transactions into one reliable financial system. Keep track of money coming in and going out, understand where every transaction stands, and make it easier to identify and resolve differences across your financial records.' || E'\n\n' || 'Scope note: The system integrates with existing banks, payment gateways, POS channels, transfers, cash records and business systems where supported. It does not make Reevizit a bank or payment provider.',
        deliverables = '[]'::jsonb,
        process = '[]'::jsonb,
        status = 'published',
        indicative_price_min = null,
        indicative_price_max = null,
        indicative_price_currency = null,
        indicative_price_note = 'All prices are starting prices in Nigerian Naira (₦).',
        display_order = 40,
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
      (v_service, 'Foundation',
       'Bring your business transactions into one reliable financial system. Keep track of money coming in and going out, understand where every transaction stands, and make it easier to identify and resolve differences across your financial records.',
       '["Centralised financial ledger","Double-entry accounting structure","Core transaction recording","Chart of accounts setup","Recording of income and expenses","Transaction categorisation","Integration with agreed primary financial sources","Basic transaction verification","Duplicate transaction prevention","Basic financial reports","Audit trail and transaction history"]'::jsonb,
       '[]'::jsonb, 'published', 4500000, 4500000, 'NGN', 10, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Bring your business transactions into one reliable financial system. Keep track of money coming in and going out, understand where every transaction stands, and make it easier to identify and resolve differences across your financial records.',
        scope = '["Centralised financial ledger","Double-entry accounting structure","Core transaction recording","Chart of accounts setup","Recording of income and expenses","Transaction categorisation","Integration with agreed primary financial sources","Basic transaction verification","Duplicate transaction prevention","Basic financial reports","Audit trail and transaction history"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 4500000, indicative_price_max = 4500000,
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
      (v_service, 'Launch',
       'Bring your business transactions into one reliable financial system. Keep track of money coming in and going out, understand where every transaction stands, and make it easier to identify and resolve differences across your financial records.',
       '["Everything in Foundation","Additional bank and payment channel integrations","Automated transaction reconciliation","Expanded transaction verification","Advanced ledger controls","Fee, refund and transfer recording","Reconciliation reports","Unmatched transaction identification","Expanded financial reporting","Improved financial monitoring"]'::jsonb,
       '[]'::jsonb, 'published', 8500000, 8500000, 'NGN', 20, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Bring your business transactions into one reliable financial system. Keep track of money coming in and going out, understand where every transaction stands, and make it easier to identify and resolve differences across your financial records.',
        scope = '["Everything in Foundation","Additional bank and payment channel integrations","Automated transaction reconciliation","Expanded transaction verification","Advanced ledger controls","Fee, refund and transfer recording","Reconciliation reports","Unmatched transaction identification","Expanded financial reporting","Improved financial monitoring"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 8500000, indicative_price_max = 8500000,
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
      (v_service, 'Both',
       'Bring your business transactions into one reliable financial system. Keep track of money coming in and going out, understand where every transaction stands, and make it easier to identify and resolve differences across your financial records.',
       '["Everything in Launch","Broader financial source integrations","Advanced reconciliation workflows","Expanded double-entry ledger controls","More comprehensive transaction monitoring","Advanced financial reporting","Expanded audit and transaction tracking","Centralised visibility across financial channels","More comprehensive financial control infrastructure"]'::jsonb,
       '[]'::jsonb, 'published', 12500000, 12500000, 'NGN', 30, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Bring your business transactions into one reliable financial system. Keep track of money coming in and going out, understand where every transaction stands, and make it easier to identify and resolve differences across your financial records.',
        scope = '["Everything in Launch","Broader financial source integrations","Advanced reconciliation workflows","Expanded double-entry ledger controls","More comprehensive transaction monitoring","Advanced financial reporting","Expanded audit and transaction tracking","Centralised visibility across financial channels","More comprehensive financial control infrastructure"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 12500000, indicative_price_max = 12500000,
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
  where slug = 'financial-ledger-reconciliation-systems'
    and division = 'technology'
    and service_category = 'Fintech & Payment Infrastructure'
    and status = 'published';

  select count(*) into v_package_count
  from public.reevizit_catalogue_packages p
  join public.reevizit_catalogue_services s on s.id = p.service_id
  where s.slug = 'financial-ledger-reconciliation-systems'
    and p.status = 'published'
    and (
      (p.name = 'Foundation' and p.indicative_price_min = 4500000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Launch' and p.indicative_price_min = 8500000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Both' and p.indicative_price_min = 12500000 and p.indicative_price_currency = 'NGN')
    );

  if v_service_count <> 1 or v_package_count <> 3 then
    raise exception 'Financial Ledger & Reconciliation Systems catalogue verification failed; rolling back.';
  end if;
end
$verify$;

commit;
