-- Add the fintech catalogue service family as visible, unavailable entries.
-- No prices or deliverables are asserted for these services at this stage.
begin;

do $migration$
declare
  item jsonb;
  package_item jsonb;
  v_service uuid;
  v_package uuid;
  v_services jsonb := '[
    {
      "slug":"financial-ledger-reconciliation-systems",
      "name":"Financial Ledger & Reconciliation Systems",
      "summary":"Bring business transactions into one reliable financial system, maintain clear financial records, and identify differences across financial sources.",
      "display_order":40
    },
    {
      "slug":"digital-wallet-money-movements",
      "name":"Digital Wallet & Money Movements",
      "summary":"Create digital wallet experiences that help customers hold value, move money, and manage transfers through a connected financial platform.",
      "display_order":50
    },
    {
      "slug":"lending-credit-management-platforms",
      "name":"Lending & Credit Management Platforms",
      "summary":"Manage lending journeys, credit applications, repayment activity, and portfolio oversight through a structured digital platform.",
      "display_order":60
    },
    {
      "slug":"banking-financial-account-platforms",
      "name":"Banking & Financial Account Platforms",
      "summary":"Build digital account experiences for onboarding, account management, balances, transactions, and connected financial services.",
      "display_order":70
    },
    {
      "slug":"finance-financial-product-platforms",
      "name":"Finance & Financial Product Platforms",
      "summary":"Develop digital platforms for financial products, customer access, product operations, and the workflows that support them.",
      "display_order":80
    }
  ]'::jsonb;
begin
  for item in select value from jsonb_array_elements(v_services)
  loop
    select id into v_service
    from public.reevizit_catalogue_services
    where slug = item->>'slug'
    limit 1;

    if v_service is null then
      insert into public.reevizit_catalogue_services
        (division, service_category, name, slug, summary, description, deliverables, process,
         status, indicative_price_min, indicative_price_max, indicative_price_currency,
         indicative_price_note, display_order, published_at)
      values
        ('technology', 'Fintech & Payment Infrastructure', item->>'name', item->>'slug',
         item->>'summary', item->>'summary', '[]'::jsonb, '[]'::jsonb,
         'published', null, null, null, 'Availability and package details will be announced at launch.',
         (item->>'display_order')::integer, now())
      returning id into v_service;
    else
      update public.reevizit_catalogue_services
      set division = 'technology',
          service_category = 'Fintech & Payment Infrastructure',
          name = item->>'name',
          summary = item->>'summary',
          description = item->>'summary',
          deliverables = '[]'::jsonb,
          process = '[]'::jsonb,
          status = 'published',
          indicative_price_min = null,
          indicative_price_max = null,
          indicative_price_currency = null,
          indicative_price_note = 'Availability and package details will be announced at launch.',
          display_order = (item->>'display_order')::integer,
          published_at = coalesce(published_at, now()),
          updated_at = now()
      where id = v_service;
    end if;

    for package_item in
      select value from jsonb_array_elements('[
        {"name":"Foundation","display_order":10},
        {"name":"Launch","display_order":20},
        {"name":"Both","display_order":30}
      ]'::jsonb)
    loop
      select id into v_package
      from public.reevizit_catalogue_packages
      where service_id = v_service and name = package_item->>'name'
      limit 1;

      if v_package is null then
        insert into public.reevizit_catalogue_packages
          (service_id, name, summary, scope, deliverables, status,
           indicative_price_min, indicative_price_max, indicative_price_currency,
           display_order, discount_percent, published_at)
        values
          (v_service, package_item->>'name',
           'Package details will be announced when this service becomes available.',
           '[]'::jsonb, '[]'::jsonb, 'published', null, null, null,
           (package_item->>'display_order')::integer, 0, now());
      else
        update public.reevizit_catalogue_packages
        set summary = 'Package details will be announced when this service becomes available.',
            scope = '[]'::jsonb,
            deliverables = '[]'::jsonb,
            status = 'published',
            indicative_price_min = null,
            indicative_price_max = null,
            indicative_price_currency = null,
            display_order = (package_item->>'display_order')::integer,
            discount_percent = 0,
            published_at = coalesce(published_at, now()),
            updated_at = now()
        where id = v_package;
      end if;
    end loop;
  end loop;
end
$migration$;

do $verify$
declare
  v_service_count integer;
  v_package_count integer;
begin
  select count(*) into v_service_count
  from public.reevizit_catalogue_services
  where division = 'technology'
    and service_category = 'Fintech & Payment Infrastructure'
    and slug in (
      'financial-ledger-reconciliation-systems',
      'digital-wallet-money-movements',
      'lending-credit-management-platforms',
      'banking-financial-account-platforms',
      'finance-financial-product-platforms'
    )
    and status = 'published';

  select count(*) into v_package_count
  from public.reevizit_catalogue_packages p
  join public.reevizit_catalogue_services s on s.id = p.service_id
  where s.service_category = 'Fintech & Payment Infrastructure'
    and s.slug in (
      'financial-ledger-reconciliation-systems',
      'digital-wallet-money-movements',
      'lending-credit-management-platforms',
      'banking-financial-account-platforms',
      'finance-financial-product-platforms'
    )
    and p.status = 'published'
    and p.name in ('Foundation','Launch','Both')
    and p.indicative_price_min is null
    and p.indicative_price_max is null
    and p.indicative_price_currency is null;

  if v_service_count <> 5 or v_package_count <> 15 then
    raise exception 'Fintech catalogue verification failed; rolling back.';
  end if;
end
$verify$;

commit;
