-- Customer Portal Development catalogue service and outcome packages.
-- Prices are starting prices in NGN. No payment or financial history is modified.
begin;

do $migration$
declare
  v_service uuid;
  v_package uuid;
begin
  select id into v_service
  from public.reevizit_catalogue_services
  where slug = 'customer-portal-development'
  limit 1;

  if v_service is null then
    insert into public.reevizit_catalogue_services
      (division, service_category, name, slug, summary, description, deliverables, process,
       status, indicative_price_min, indicative_price_max, indicative_price_currency,
       indicative_price_note, display_order, published_at)
    values
      ('technology', 'Digital Platforms & Experiences', 'Customer Portal Development',
       'customer-portal-development',
       'Give your customers a dedicated space to access their accounts, view their information, manage their activities and interact with your business without having to contact you for everything.',
       'We design and build a secure customer portal around your customers, services and business processes, giving customers a dedicated place to manage their relationship with your business.',
       '[]'::jsonb, '[]'::jsonb, 'published', null, null, null,
       'Package pricing starts from the amounts shown below. Final scope is confirmed during consultation.',
       20, now())
    returning id into v_service;
  else
    update public.reevizit_catalogue_services
    set division = 'technology',
        service_category = 'Digital Platforms & Experiences',
        name = 'Customer Portal Development',
        summary = 'Give your customers a dedicated space to access their accounts, view their information, manage their activities and interact with your business without having to contact you for everything.',
        description = 'We design and build a secure customer portal around your customers, services and business processes, giving customers a dedicated place to manage their relationship with your business.',
        deliverables = '[]'::jsonb,
        process = '[]'::jsonb,
        status = 'published',
        indicative_price_min = null,
        indicative_price_max = null,
        indicative_price_currency = null,
        indicative_price_note = 'Package pricing starts from the amounts shown below. Final scope is confirmed during consultation.',
        display_order = 20,
        published_at = coalesce(published_at, now()),
        updated_at = now()
    where id = v_service;
  end if;

  -- Foundation
  select id into v_package
  from public.reevizit_catalogue_packages
  where service_id = v_service and name = 'Foundation'
  limit 1;

  if v_package is null then
    insert into public.reevizit_catalogue_packages
      (division, service_id, name, summary, scope, deliverables, status,
       indicative_price_min, indicative_price_max, indicative_price_currency,
       display_order, discount_percent, published_at)
    values
      ('technology', v_service, 'Foundation',
       'For businesses that need a secure customer portal with the essential account and self-service features in place.',
       '["Customer registration and secure login","Personalized customer dashboard","Customer profile and account management","Access to relevant services and information","Transaction and activity visibility","Document access","Basic customer notifications","Administrative management","Testing and deployment"]'::jsonb,
       '[]'::jsonb, 'published', 3500000, 3500000, 'NGN', 10, 0, now());
  else
    update public.reevizit_catalogue_packages
    set division = 'technology',
        summary = 'For businesses that need a secure customer portal with the essential account and self-service features in place.',
        scope = '["Customer registration and secure login","Personalized customer dashboard","Customer profile and account management","Access to relevant services and information","Transaction and activity visibility","Document access","Basic customer notifications","Administrative management","Testing and deployment"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 3500000, indicative_price_max = 3500000,
        indicative_price_currency = 'NGN', display_order = 10,
        discount_percent = 0, published_at = coalesce(published_at, now()), updated_at = now()
    where id = v_package;
  end if;

  -- Launch
  select id into v_package
  from public.reevizit_catalogue_packages
  where service_id = v_service and name = 'Launch'
  limit 1;

  if v_package is null then
    insert into public.reevizit_catalogue_packages
      (division, service_id, name, summary, scope, deliverables, status,
       indicative_price_min, indicative_price_max, indicative_price_currency,
       display_order, discount_percent, published_at)
    values
      ('technology', v_service, 'Launch',
       'For businesses ready to give customers more ways to manage their accounts and complete common tasks independently.',
       '["Everything in Foundation","Expanded customer self-service features","More advanced customer workflows","Expanded account and activity management","Additional business system integrations","Improved notifications and communication","Enhanced administrative controls","Expanded reporting and visibility"]'::jsonb,
       '[]'::jsonb, 'published', 5500000, 5500000, 'NGN', 20, 0, now());
  else
    update public.reevizit_catalogue_packages
    set division = 'technology',
        summary = 'For businesses ready to give customers more ways to manage their accounts and complete common tasks independently.',
        scope = '["Everything in Foundation","Expanded customer self-service features","More advanced customer workflows","Expanded account and activity management","Additional business system integrations","Improved notifications and communication","Enhanced administrative controls","Expanded reporting and visibility"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 5500000, indicative_price_max = 5500000,
        indicative_price_currency = 'NGN', display_order = 20,
        discount_percent = 0, published_at = coalesce(published_at, now()), updated_at = now()
    where id = v_package;
  end if;

  -- Both
  select id into v_package
  from public.reevizit_catalogue_packages
  where service_id = v_service and name = 'Both'
  limit 1;

  if v_package is null then
    insert into public.reevizit_catalogue_packages
      (division, service_id, name, summary, scope, deliverables, status,
       indicative_price_min, indicative_price_max, indicative_price_currency,
       display_order, discount_percent, published_at)
    values
      ('technology', v_service, 'Both',
       'For businesses that need a more comprehensive portal with advanced self-service, integrations and operational visibility.',
       '["Everything in Launch","More comprehensive customer portal capabilities","Advanced self-service workflows","Deeper integration with business systems","Expanded customer management tools","Advanced reporting and operational visibility","More extensive customization and automation"]'::jsonb,
       '[]'::jsonb, 'published', 7500000, 7500000, 'NGN', 30, 0, now());
  else
    update public.reevizit_catalogue_packages
    set division = 'technology',
        summary = 'For businesses that need a more comprehensive portal with advanced self-service, integrations and operational visibility.',
        scope = '["Everything in Launch","More comprehensive customer portal capabilities","Advanced self-service workflows","Deeper integration with business systems","Expanded customer management tools","Advanced reporting and operational visibility","More extensive customization and automation"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 7500000, indicative_price_max = 7500000,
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
  where slug = 'customer-portal-development'
    and division = 'technology'
    and service_category = 'Digital Platforms & Experiences'
    and status = 'published';

  select count(*) into v_package_count
  from public.reevizit_catalogue_packages p
  join public.reevizit_catalogue_services s on s.id = p.service_id
  where s.slug = 'customer-portal-development'
    and p.status = 'published'
    and (
      (p.name = 'Foundation' and p.indicative_price_min = 3500000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Launch' and p.indicative_price_min = 5500000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Both' and p.indicative_price_min = 7500000 and p.indicative_price_currency = 'NGN')
    );

  if v_service_count <> 1 or v_package_count <> 3 then
    raise exception 'Customer Portal Development catalogue verification failed; rolling back.';
  end if;
end
$verify$;

commit;
