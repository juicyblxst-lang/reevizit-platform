-- Reevizit Design / Branding catalogue.
-- Division-level packages are distinct from legacy service-specific packages.
alter table public.reevizit_catalogue_packages
  alter column service_id drop not null;

alter table public.reevizit_catalogue_packages
  add column if not exists division text;

alter table public.reevizit_catalogue_packages
  add column if not exists discount_percent numeric(5,2);

alter table public.reevizit_catalogue_packages
  add constraint reevizit_catalogue_packages_discount_percent_check
  check (discount_percent is null or (discount_percent >= 0 and discount_percent <= 100));

alter table public.reevizit_catalogue_packages
  add constraint reevizit_catalogue_packages_division_check
  check (division is null or division in ('design', 'technology'));

alter table public.reevizit_catalogue_packages
  add constraint reevizit_catalogue_packages_owner_check
  check ((service_id is not null and division is null) or (service_id is null and division is not null));

create unique index if not exists reevizit_catalogue_packages_division_name_unique
  on public.reevizit_catalogue_packages (division, (lower(name)))
  where division is not null;

create table if not exists public.reevizit_catalogue_package_services (
  package_id uuid not null references public.reevizit_catalogue_packages(id) on delete cascade,
  service_id uuid not null references public.reevizit_catalogue_services(id) on delete restrict,
  primary key (package_id, service_id)
);

create index if not exists reevizit_catalogue_package_services_service_idx
  on public.reevizit_catalogue_package_services (service_id);

alter table public.reevizit_catalogue_package_services enable row level security;
revoke all on public.reevizit_catalogue_package_services from anon, authenticated;
grant select, insert, update, delete on public.reevizit_catalogue_package_services to service_role;

insert into public.reevizit_catalogue_services
  (division, name, slug, summary, description, deliverables, process, status,
   indicative_price_min, indicative_price_max, indicative_price_currency, indicative_price_note, published_at)
values
  ('design', 'Logo Design', 'logo-design',
   'A distinctive logo that gives your business a recognisable visual identity.',
   'A distinctive logo that gives your business a recognisable visual identity.',
   '["Initial logo concepts and creative direction","A primary logo and supporting variations","An icon or submark where appropriate","A logo presentation showing the visual direction","Final logo assets in suitable formats"]'::jsonb,
   '[]'::jsonb, 'published', 100, 100, 'USD',
   'Starting price. Final pricing depends on project scope and is confirmed during consultation.', now()),
  ('design', 'Brand Identity Design', 'brand-identity-design',
   'A coordinated visual identity that gives your business a consistent and recognisable look beyond its logo.',
   'A coordinated visual identity that gives your business a consistent and recognisable look beyond its logo.',
   '["Complete logo suite","Brand colour palette","Typography selection and hierarchy","Supporting visual elements and design language","A brand identity presentation or visual guide"]'::jsonb,
   '[]'::jsonb, 'published', 220, 220, 'USD',
   'Starting price. Final pricing depends on project scope and is confirmed during consultation.', now()),
  ('design', 'Brand Collateral Design', 'brand-collateral-design',
   'Professionally designed branded materials that help your business maintain a consistent appearance across its communications.',
   'Professionally designed branded materials that help your business maintain a consistent appearance across its communications.',
   '["Business cards","Letterheads","Email signatures","Company profiles and branded documents","Consistent application of your brand identity"]'::jsonb,
   '[]'::jsonb, 'published', 100, 100, 'USD',
   'Starting price. Final pricing depends on project scope and is confirmed during consultation.', now()),
  ('design', 'Packaging Design', 'packaging-design',
   'Visual packaging that presents your products professionally and makes them recognisable.',
   'Visual packaging that presents your products professionally and makes them recognisable.',
   '["Packaging concepts and visual direction","Packaging layouts and artwork","Product labels and stickers","Packaging mockups for presentation"]'::jsonb,
   '[]'::jsonb, 'published', 150, 150, 'USD',
   'Starting price. Final pricing depends on project scope and is confirmed during consultation.', now())
on conflict (slug) do update set
  division = excluded.division,
  name = excluded.name,
  summary = excluded.summary,
  description = excluded.description,
  deliverables = excluded.deliverables,
  indicative_price_min = excluded.indicative_price_min,
  indicative_price_max = excluded.indicative_price_max,
  indicative_price_currency = excluded.indicative_price_currency,
  indicative_price_note = excluded.indicative_price_note,
  status = 'published',
  published_at = coalesce(public.reevizit_catalogue_services.published_at, now()),
  updated_at = now();

insert into public.reevizit_catalogue_packages
  (service_id, division, discount_percent, name, summary, scope, deliverables, status,
   indicative_price_min, indicative_price_max, indicative_price_currency, display_order, published_at)
values
  (null, 'design', 10, 'Complete Branding Package',
   'A complete visual branding solution that brings all four Branding services together, with a 10% saving compared with purchasing each service individually.',
   '["Logo Design","Brand Identity Design","Brand Collateral Design","Packaging Design"]'::jsonb,
   '[]'::jsonb, 'published', 513, 513, 'USD', 1, now())
on conflict (division, (lower(name))) where division is not null
do update set
  summary = excluded.summary,
  scope = excluded.scope,
  indicative_price_min = excluded.indicative_price_min,
  indicative_price_max = excluded.indicative_price_max,
  indicative_price_currency = excluded.indicative_price_currency,
  discount_percent = excluded.discount_percent,
  status = 'published',
  published_at = coalesce(public.reevizit_catalogue_packages.published_at, now()),
  updated_at = now();

insert into public.reevizit_catalogue_package_services (package_id, service_id)
select p.id, s.id
from public.reevizit_catalogue_packages p
join public.reevizit_catalogue_services s
  on s.division = 'design'
 and s.slug in ('logo-design', 'brand-identity-design', 'brand-collateral-design', 'packaging-design')
where p.division = 'design' and lower(p.name) = lower('Complete Branding Package')
on conflict do nothing;

-- Bootstrap the public USD/NGN display with the latest reported official NFEM reference.
-- Daily ingestion remains responsible for replacing this with each new published fixing.
insert into public.reevizit_exchange_rates
  (base_currency, quote_currency, rate, source, observed_at, recorded_at, is_admin_override)
select 'USD', 'NGN', 1385.57, 'CBN NFEM volume-weighted rate (reported 2026-12-04)',
       '2026-12-04T00:00:00Z'::timestamptz, now(), false
where not exists (
  select 1 from public.reevizit_exchange_rates
  where base_currency = 'USD' and quote_currency = 'NGN'
);


-- Preserve package intent on an inquiry, separately from the included service selections.
create table public.reevizit_inquiry_packages (
  inquiry_id uuid not null references public.reevizit_inquiries(id) on delete restrict,
  package_id uuid not null references public.reevizit_catalogue_packages(id) on delete restrict,
  package_name_snapshot text not null,
  package_summary_snapshot text not null,
  package_price_snapshot numeric(14,2),
  package_currency_snapshot text,
  created_at timestamptz not null default now(),
  primary key (inquiry_id, package_id),
  check (package_price_snapshot is null or package_price_snapshot >= 0),
  check (package_currency_snapshot is null or package_currency_snapshot in ('USD','NGN'))
);

create index reevizit_inquiry_packages_package_idx
  on public.reevizit_inquiry_packages (package_id);

alter table public.reevizit_inquiry_packages enable row level security;
revoke all on public.reevizit_inquiry_packages from anon, authenticated;
grant select, insert on public.reevizit_inquiry_packages to service_role;

create or replace function public.reevizit_submit_inquiry(
  p_name text,
  p_email text,
  p_phone text,
  p_brief text,
  p_service_ids uuid[] default '{}',
  p_package_ids uuid[] default '{}'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_inquiry_id uuid;
  v_reference text;
  v_valid_count integer;
  v_valid_package_count integer;
  v_requested_count integer := coalesce(cardinality(p_service_ids), 0);
  v_requested_package_count integer := coalesce(cardinality(p_package_ids), 0);
begin
  if v_requested_count > 20 then
    raise exception 'Too many services selected' using errcode = '22023';
  end if;
  if v_requested_package_count > 10 then
    raise exception 'Too many packages selected' using errcode = '22023';
  end if;

  if v_requested_count > 0 then
    select count(*) into v_valid_count
    from public.reevizit_catalogue_services s
    where s.id = any(p_service_ids) and s.status = 'published' and s.published_at <= now();
    if v_valid_count <> v_requested_count then
      raise exception 'One or more selected services are unavailable' using errcode = '22023';
    end if;
  end if;

  if v_requested_package_count > 0 then
    select count(*) into v_valid_package_count
    from public.reevizit_catalogue_packages p
    where p.id = any(p_package_ids)
      and p.division in ('design','technology')
      and p.status = 'published'
      and p.published_at <= now();
    if v_valid_package_count <> v_requested_package_count then
      raise exception 'One or more selected packages are unavailable' using errcode = '22023';
    end if;

    if exists (
      select 1
      from public.reevizit_catalogue_package_services ps
      where ps.package_id = any(p_package_ids)
        and not (ps.service_id = any(coalesce(p_service_ids, '{}'::uuid[])))
    ) then
      raise exception 'A selected package is missing one or more included services' using errcode = '22023';
    end if;
  end if;

  v_reference := 'RVQ-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('public.reevizit_inquiry_ref_seq')::text, 6, '0');

  insert into public.reevizit_inquiries (reference, name, email, phone, brief)
  values (v_reference, trim(p_name), lower(trim(p_email)), nullif(trim(coalesce(p_phone, '')), ''), trim(p_brief))
  returning id into v_inquiry_id;

  insert into public.reevizit_inquiry_services (inquiry_id, service_id, service_name_snapshot, service_slug_snapshot)
  select v_inquiry_id, s.id, s.name, s.slug
  from public.reevizit_catalogue_services s
  where s.id = any(coalesce(p_service_ids, '{}'::uuid[]));

  insert into public.reevizit_inquiry_packages
    (inquiry_id, package_id, package_name_snapshot, package_summary_snapshot, package_price_snapshot, package_currency_snapshot)
  select
    v_inquiry_id,
    p.id,
    p.name,
    p.summary,
    case
      when count(ps.service_id) > 0
       and count(s.indicative_price_min) = count(ps.service_id)
       and count(s.indicative_price_max) = count(ps.service_id)
       and count(distinct s.indicative_price_currency) = 1
      then round(sum(s.indicative_price_min) * (1 - coalesce(p.discount_percent, 0) / 100), 2)
      else p.indicative_price_min
    end,
    case
      when count(ps.service_id) > 0
       and count(s.indicative_price_min) = count(ps.service_id)
       and count(s.indicative_price_max) = count(ps.service_id)
       and count(distinct s.indicative_price_currency) = 1
      then min(s.indicative_price_currency)
      else p.indicative_price_currency
    end
  from public.reevizit_catalogue_packages p
  left join public.reevizit_catalogue_package_services ps on ps.package_id = p.id
  left join public.reevizit_catalogue_services s on s.id = ps.service_id
  where p.id = any(coalesce(p_package_ids, '{}'::uuid[]))
  group by p.id;

  insert into public.reevizit_inquiry_activity (inquiry_id, event_type, to_status)
  values (v_inquiry_id, 'submitted', 'pending_review');

  return jsonb_build_object(
    'id', v_inquiry_id,
    'reference', v_reference,
    'status', 'pending_review',
    'selected_package_count', v_requested_package_count
  );
end;
$$;

revoke all on function public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[]) from public, anon, authenticated;
grant execute on function public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[]) to service_role;
