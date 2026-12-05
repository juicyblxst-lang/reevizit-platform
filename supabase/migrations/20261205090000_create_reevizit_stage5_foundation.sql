-- Reevizit-only Stage 5 foundation. All objects are namespaced to preserve other apps in this Supabase project.
create sequence public.reevizit_inquiry_ref_seq;

create table public.reevizit_catalogue_services (
  id uuid primary key default gen_random_uuid(),
  division text not null check (division in ('design','technology')),
  name text not null check (length(trim(name)) between 1 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  summary text not null check (length(trim(summary)) between 1 and 500),
  description text,
  deliverables jsonb not null default '[]'::jsonb check (jsonb_typeof(deliverables) = 'array'),
  process jsonb not null default '[]'::jsonb check (jsonb_typeof(process) = 'array'),
  status text not null default 'draft' check (status in ('draft','published','archived','disabled')),
  indicative_price_min numeric(14,2) check (indicative_price_min is null or indicative_price_min >= 0),
  indicative_price_max numeric(14,2) check (indicative_price_max is null or indicative_price_max >= 0),
  indicative_price_currency text check (indicative_price_currency is null or indicative_price_currency in ('NGN','USD')),
  indicative_price_note text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (indicative_price_min is null or indicative_price_max is null or indicative_price_max >= indicative_price_min),
  check ((indicative_price_min is null and indicative_price_max is null and indicative_price_currency is null) or (indicative_price_min is not null and indicative_price_max is not null and indicative_price_currency is not null)),
  check (status <> 'published' or published_at is not null)
);

create table public.reevizit_catalogue_packages (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.reevizit_catalogue_services(id) on delete restrict,
  name text not null check (length(trim(name)) between 1 and 160),
  summary text not null check (length(trim(summary)) between 1 and 500),
  scope jsonb not null default '[]'::jsonb check (jsonb_typeof(scope) = 'array'),
  deliverables jsonb not null default '[]'::jsonb check (jsonb_typeof(deliverables) = 'array'),
  status text not null default 'draft' check (status in ('draft','published','archived','disabled')),
  indicative_price_min numeric(14,2) check (indicative_price_min is null or indicative_price_min >= 0),
  indicative_price_max numeric(14,2) check (indicative_price_max is null or indicative_price_max >= 0),
  indicative_price_currency text check (indicative_price_currency is null or indicative_price_currency in ('NGN','USD')),
  display_order integer not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (indicative_price_min is null or indicative_price_max is null or indicative_price_max >= indicative_price_min),
  check ((indicative_price_min is null and indicative_price_max is null and indicative_price_currency is null) or (indicative_price_min is not null and indicative_price_max is not null and indicative_price_currency is not null)),
  check (status <> 'published' or published_at is not null)
);

create table public.reevizit_inquiries (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  name text not null check (length(trim(name)) between 2 and 120),
  email text not null check (length(email) <= 254),
  phone text check (phone is null or length(phone) <= 32),
  brief text not null check (length(trim(brief)) between 20 and 5000),
  status text not null default 'pending_review' check (status in ('pending_review','approved','declined','converted','closed')),
  source text not null default 'public_website' check (source = 'public_website'),
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reevizit_inquiry_services (
  inquiry_id uuid not null references public.reevizit_inquiries(id) on delete restrict,
  service_id uuid not null references public.reevizit_catalogue_services(id) on delete restrict,
  service_name_snapshot text not null,
  service_slug_snapshot text not null,
  primary key (inquiry_id, service_id)
);

create table public.reevizit_inquiry_activity (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.reevizit_inquiries(id) on delete restrict,
  event_type text not null check (event_type in ('submitted','status_changed','note_added')),
  from_status text,
  to_status text,
  note text,
  actor_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.reevizit_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index reevizit_catalogue_services_public_idx on public.reevizit_catalogue_services (division, name) where status = 'published';
create index reevizit_catalogue_packages_service_idx on public.reevizit_catalogue_packages (service_id, display_order) where status = 'published';
create index reevizit_inquiries_status_submitted_idx on public.reevizit_inquiries (status, submitted_at desc);
create index reevizit_inquiries_email_idx on public.reevizit_inquiries (email);
create index reevizit_inquiry_services_service_idx on public.reevizit_inquiry_services (service_id);
create index reevizit_inquiry_activity_inquiry_created_idx on public.reevizit_inquiry_activity (inquiry_id, created_at desc);
create index reevizit_audit_log_entity_created_idx on public.reevizit_audit_log (entity_type, entity_id, created_at desc);

alter table public.reevizit_catalogue_services enable row level security;
alter table public.reevizit_catalogue_packages enable row level security;
alter table public.reevizit_inquiries enable row level security;
alter table public.reevizit_inquiry_services enable row level security;
alter table public.reevizit_inquiry_activity enable row level security;
alter table public.reevizit_audit_log enable row level security;

revoke all on public.reevizit_catalogue_services, public.reevizit_catalogue_packages, public.reevizit_inquiries, public.reevizit_inquiry_services, public.reevizit_inquiry_activity, public.reevizit_audit_log from anon, authenticated;
grant select, insert, update, delete on public.reevizit_catalogue_services, public.reevizit_catalogue_packages, public.reevizit_inquiries, public.reevizit_inquiry_services to service_role;
grant select, insert on public.reevizit_inquiry_activity, public.reevizit_audit_log to service_role;
grant usage, select on sequence public.reevizit_inquiry_ref_seq to service_role;

create or replace function public.reevizit_reject_immutable_change()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'This Reevizit record is append-only';
end;
$$;

create trigger reevizit_inquiry_activity_immutable
before update or delete on public.reevizit_inquiry_activity
for each row execute function public.reevizit_reject_immutable_change();

create trigger reevizit_audit_log_immutable
before update or delete on public.reevizit_audit_log
for each row execute function public.reevizit_reject_immutable_change();

create or replace function public.reevizit_submit_inquiry(
  p_name text, p_email text, p_phone text, p_brief text, p_service_ids uuid[] default '{}'
)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  v_inquiry_id uuid;
  v_reference text;
  v_valid_count integer;
  v_requested_count integer := coalesce(cardinality(p_service_ids), 0);
begin
  if v_requested_count > 20 then
    raise exception 'Too many services selected' using errcode = '22023';
  end if;
  if v_requested_count > 0 then
    select count(*) into v_valid_count
    from public.reevizit_catalogue_services s
    where s.id = any(p_service_ids) and s.status = 'published' and s.published_at <= now();
    if v_valid_count <> v_requested_count then
      raise exception 'One or more selected services are unavailable' using errcode = '22023';
    end if;
  end if;
  v_reference := 'RVQ-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('public.reevizit_inquiry_ref_seq')::text, 6, '0');
  insert into public.reevizit_inquiries (reference, name, email, phone, brief)
  values (v_reference, trim(p_name), lower(trim(p_email)), nullif(trim(coalesce(p_phone, '')), ''), trim(p_brief))
  returning id into v_inquiry_id;
  insert into public.reevizit_inquiry_services (inquiry_id, service_id, service_name_snapshot, service_slug_snapshot)
  select v_inquiry_id, s.id, s.name, s.slug
  from public.reevizit_catalogue_services s where s.id = any(coalesce(p_service_ids, '{}'));
  insert into public.reevizit_inquiry_activity (inquiry_id, event_type, to_status)
  values (v_inquiry_id, 'submitted', 'pending_review');
  return jsonb_build_object('id', v_inquiry_id, 'reference', v_reference, 'status', 'pending_review');
end;
$$;

revoke all on function public.reevizit_submit_inquiry(text,text,text,text,uuid[]) from public, anon, authenticated;
grant execute on function public.reevizit_submit_inquiry(text,text,text,text,uuid[]) to service_role;
revoke all on function public.reevizit_reject_immutable_change() from public, anon, authenticated;
