-- Reevizit Design / Branding catalogue.
-- Division-level packages are distinct from legacy service-specific packages.
alter table public.reevizit_catalogue_packages
  alter column service_id drop not null;

alter table public.reevizit_catalogue_packages
  add column if not exists division text;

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
  (service_id, division, name, summary, scope, deliverables, status,
   indicative_price_min, indicative_price_max, indicative_price_currency, display_order, published_at)
values
  (null, 'design', 'Complete Branding Package',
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
select 'USD', 'NGN', 1385.57, 'CBN NFEM (reported 2026-12-04)',
       '2026-12-04T00:00:00Z'::timestamptz, now(), false
where not exists (
  select 1 from public.reevizit_exchange_rates
  where base_currency = 'USD' and quote_currency = 'NGN'
);
