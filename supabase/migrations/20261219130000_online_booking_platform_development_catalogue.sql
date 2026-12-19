-- Online Booking Platform Development catalogue service and outcome packages.
-- Prices are starting prices in NGN. No payment or financial history is modified.
begin;

do $migration$
declare
  v_service uuid;
  v_package uuid;
begin
  select id into v_service
  from public.reevizit_catalogue_services
  where slug = 'online-booking-platform-development'
  limit 1;

  if v_service is null then
    insert into public.reevizit_catalogue_services
      (division, service_category, name, slug, summary, description, deliverables, process,
       status, indicative_price_min, indicative_price_max, indicative_price_currency,
       indicative_price_note, display_order, published_at)
    values
      ('technology', 'Digital Platforms & Experiences', 'Online Booking Platform Development',
       'online-booking-platform-development',
       'Make it easy for your customers to book your services online, choose available dates and times, and manage their reservations without the back-and-forth of manual scheduling.',
       'Make it easy for your customers to book your services online, choose available dates and times, and manage their reservations without the back-and-forth of manual scheduling.',
       '[]'::jsonb, '[]'::jsonb, 'published', null, null, null,
       'All prices are starting prices in Nigerian Naira (₦).', 30, now())
    returning id into v_service;
  else
    update public.reevizit_catalogue_services
    set division = 'technology',
        service_category = 'Digital Platforms & Experiences',
        name = 'Online Booking Platform Development',
        summary = 'Make it easy for your customers to book your services online, choose available dates and times, and manage their reservations without the back-and-forth of manual scheduling.',
        description = 'Make it easy for your customers to book your services online, choose available dates and times, and manage their reservations without the back-and-forth of manual scheduling.',
        deliverables = '[]'::jsonb,
        process = '[]'::jsonb,
        status = 'published',
        indicative_price_min = null,
        indicative_price_max = null,
        indicative_price_currency = null,
        indicative_price_note = 'All prices are starting prices in Nigerian Naira (₦).',
        display_order = 30,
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
       'Make it easy for your customers to book your services online, choose available dates and times, and manage their reservations without the back-and-forth of manual scheduling.',
       '["Online booking interface","Service and appointment listings","Availability and calendar management","Customer booking forms","Booking confirmations","Basic email notifications","Customer booking records","Administrative booking dashboard","Basic booking management","Testing and deployment"]'::jsonb,
       '[]'::jsonb, 'published', 2500000, 2500000, 'NGN', 10, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Make it easy for your customers to book your services online, choose available dates and times, and manage their reservations without the back-and-forth of manual scheduling.',
        scope = '["Online booking interface","Service and appointment listings","Availability and calendar management","Customer booking forms","Booking confirmations","Basic email notifications","Customer booking records","Administrative booking dashboard","Basic booking management","Testing and deployment"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 2500000, indicative_price_max = 2500000,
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
       'Make it easy for your customers to book your services online, choose available dates and times, and manage their reservations without the back-and-forth of manual scheduling.',
       '["Everything in Foundation","Customer registration and accounts","Online payment integration","Rescheduling and cancellation workflows","Multiple staff or service-provider scheduling","Advanced availability management","Automated booking reminders","Expanded administrative controls","Booking reports and activity tracking"]'::jsonb,
       '[]'::jsonb, 'published', 4500000, 4500000, 'NGN', 20, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Make it easy for your customers to book your services online, choose available dates and times, and manage their reservations without the back-and-forth of manual scheduling.',
        scope = '["Everything in Foundation","Customer registration and accounts","Online payment integration","Rescheduling and cancellation workflows","Multiple staff or service-provider scheduling","Advanced availability management","Automated booking reminders","Expanded administrative controls","Booking reports and activity tracking"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 4500000, indicative_price_max = 4500000,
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
       'Make it easy for your customers to book your services online, choose available dates and times, and manage their reservations without the back-and-forth of manual scheduling.',
       '["Everything in Launch","Multi-location booking management","Advanced scheduling and booking rules","Multiple resources and staff coordination","Expanded payment and business system integrations","Advanced customer booking management","More comprehensive reporting","Expanded workflow automation","Advanced administrative capabilities"]'::jsonb,
       '[]'::jsonb, 'published', 6500000, 6500000, 'NGN', 30, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Make it easy for your customers to book your services online, choose available dates and times, and manage their reservations without the back-and-forth of manual scheduling.',
        scope = '["Everything in Launch","Multi-location booking management","Advanced scheduling and booking rules","Multiple resources and staff coordination","Expanded payment and business system integrations","Advanced customer booking management","More comprehensive reporting","Expanded workflow automation","Advanced administrative capabilities"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 6500000, indicative_price_max = 6500000,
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
  where slug = 'online-booking-platform-development'
    and division = 'technology'
    and service_category = 'Digital Platforms & Experiences'
    and status = 'published';

  select count(*) into v_package_count
  from public.reevizit_catalogue_packages p
  join public.reevizit_catalogue_services s on s.id = p.service_id
  where s.slug = 'online-booking-platform-development'
    and p.status = 'published'
    and (
      (p.name = 'Foundation' and p.indicative_price_min = 2500000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Launch' and p.indicative_price_min = 4500000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Both' and p.indicative_price_min = 6500000 and p.indicative_price_currency = 'NGN')
    );

  if v_service_count <> 1 or v_package_count <> 3 then
    raise exception 'Online Booking Platform Development catalogue verification failed; rolling back.';
  end if;
end
$verify$;

commit;
