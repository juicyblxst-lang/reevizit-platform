-- TEST-ONLY schema baseline for Reevizit incremental migration validation.
-- Captured schema-only from project migration state 20261206180944.
-- NO production rows, secrets, keys, or customer data are included.
-- This is not a substitute for the missing historical migration source files.
-- It exists solely to validate the subsequent 20261207* migrations in disposable CI.
create schema if not exists auth;
create schema if not exists storage;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create table if not exists auth.users (id uuid primary key);
create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create sequence public.reevizit_expense_ref_seq;

create sequence public.reevizit_inquiry_ref_seq;

create sequence public.reevizit_receipt_ref_seq;

create table public.reevizit_audit_log (id uuid default gen_random_uuid() not null, actor_user_id uuid, action text not null, entity_type text not null, entity_id text, metadata jsonb default '{}'::jsonb not null, created_at timestamp with time zone default now() not null);

create table public.reevizit_catalogue_package_services (package_id uuid not null, service_id uuid not null);

create table public.reevizit_catalogue_packages (id uuid default gen_random_uuid() not null, service_id uuid, name text not null, summary text not null, scope jsonb default '[]'::jsonb not null, deliverables jsonb default '[]'::jsonb not null, status text default 'draft'::text not null, indicative_price_min numeric(14,2), indicative_price_max numeric(14,2), indicative_price_currency text, display_order integer default 0 not null, published_at timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, division text, discount_percent numeric(5,2));

create table public.reevizit_catalogue_services (id uuid default gen_random_uuid() not null, division text not null, name text not null, slug text not null, summary text not null, description text, deliverables jsonb default '[]'::jsonb not null, process jsonb default '[]'::jsonb not null, status text default 'draft'::text not null, indicative_price_min numeric(14,2), indicative_price_max numeric(14,2), indicative_price_currency text, indicative_price_note text, published_at timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, display_order integer default 100 not null, service_category text default 'Other'::text not null, exclusions jsonb default '[]'::jsonb not null);

create table public.reevizit_consultations (id uuid default gen_random_uuid() not null, reference text not null, client_email text not null, service_ids uuid[] default '{}'::uuid[] not null, package_ids uuid[] default '{}'::uuid[] not null, selected_services jsonb default '[]'::jsonb not null, selected_packages jsonb default '[]'::jsonb not null, starting_value_usd numeric(18,2) not null, commitment_fee_usd numeric(18,2) not null, commitment_fee_ngn numeric(18,2) not null, fx_rate_id uuid, fx_rate_value numeric(18,6) not null, fx_rate_source text not null, fx_rate_observed_at timestamp with time zone not null, payment_status text default 'pending'::text not null, credit_status text default 'pending'::text not null, amount_credited_usd numeric(18,2) default 0 not null, agreed_project_id uuid, paid_at timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, amount_credited_project_currency numeric(18,2) default 0 not null);

create table public.reevizit_document_activity (id uuid default gen_random_uuid() not null, document_type text not null, document_id uuid not null, event_type text not null, metadata jsonb default '{}'::jsonb not null, actor_user_id uuid, created_at timestamp with time zone default now() not null);

create table public.reevizit_document_counters (document_type text not null, document_year integer not null, last_number integer default 0 not null);

create table public.reevizit_exchange_rates (id uuid default gen_random_uuid() not null, base_currency text not null, quote_currency text not null, rate numeric(20,8) not null, source text not null, observed_at timestamp with time zone not null, recorded_at timestamp with time zone default now() not null, is_admin_override boolean default false not null, recorded_by uuid);

create table public.reevizit_expenses (id uuid default gen_random_uuid() not null, expense_reference text not null, description text not null, category text not null, currency text not null, amount numeric(18,2) not null, incurred_at date not null, notes text, recorded_by uuid, created_at timestamp with time zone default now() not null);

create table public.reevizit_financial_activity (id uuid default gen_random_uuid() not null, entity_type text not null, entity_id uuid not null, event_type text not null, metadata jsonb default '{}'::jsonb not null, actor_user_id uuid, created_at timestamp with time zone default now() not null);

create table public.reevizit_inquiries (id uuid default gen_random_uuid() not null, reference text not null, name text not null, email text not null, phone text, brief text not null, status text default 'pending_review'::text not null, source text default 'public_website'::text not null, submitted_at timestamp with time zone default now() not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);

create table public.reevizit_inquiry_activity (id uuid default gen_random_uuid() not null, inquiry_id uuid not null, event_type text not null, from_status text, to_status text, note text, actor_user_id uuid, created_at timestamp with time zone default now() not null);

create table public.reevizit_inquiry_packages (inquiry_id uuid not null, package_id uuid not null, package_name_snapshot text not null, package_summary_snapshot text not null, package_price_snapshot numeric(14,2), package_currency_snapshot text, created_at timestamp with time zone default now() not null);

create table public.reevizit_inquiry_services (inquiry_id uuid not null, service_id uuid not null, service_name_snapshot text not null, service_slug_snapshot text not null);

create table public.reevizit_invoice_items (id uuid default gen_random_uuid() not null, invoice_id uuid not null, description text not null, quantity numeric(12,2) default 1 not null, unit_price numeric(18,2) not null, line_total numeric(18,2) generated always as (round((quantity * unit_price), 2)) stored, display_order integer default 0 not null);

create table public.reevizit_invoices (id uuid default gen_random_uuid() not null, invoice_number text not null, project_id uuid not null, quote_id uuid, currency text not null, subtotal numeric(18,2) not null, discount numeric(18,2) default 0 not null, amount_paid numeric(18,2) default 0 not null, status text default 'draft'::text not null, issued_at timestamp with time zone, due_date date, notes text, created_by uuid, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, fx_rate_id uuid, fx_rate_value numeric(20,8), fx_rate_source text, fx_rate_observed_at timestamp with time zone, consultation_credit_applied numeric(18,2) default 0 not null, total numeric(18,2) generated always as (((subtotal - discount) - consultation_credit_applied)) stored);

create table public.reevizit_payment_attempts (id uuid default gen_random_uuid() not null, invoice_id uuid, provider text not null, provider_reference text not null, idempotency_key text not null, currency text not null, amount numeric(18,2) not null, status text default 'created'::text not null, checkout_url text, provider_payload jsonb default '{}'::jsonb not null, expires_at timestamp with time zone, created_by uuid, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, consultation_id uuid);

create table public.reevizit_payment_events (id uuid default gen_random_uuid() not null, provider text not null, provider_event_id text not null, event_type text not null, signature_valid boolean not null, payload_hash text not null, processing_status text default 'received'::text not null, received_at timestamp with time zone default now() not null, processed_at timestamp with time zone);

create table public.reevizit_payment_exceptions (id uuid default gen_random_uuid() not null, invoice_id uuid, payment_id uuid, attempt_id uuid, exception_type text not null, status text default 'open'::text not null, amount_difference numeric(18,2), currency text, note text, resolved_by uuid, resolved_at timestamp with time zone, created_at timestamp with time zone default now() not null);

create table public.reevizit_payment_links (id uuid default gen_random_uuid() not null, invoice_id uuid, attempt_id uuid not null, provider text not null, currency text not null, amount numeric(18,2) not null, status text default 'active'::text not null, expires_at timestamp with time zone not null, created_at timestamp with time zone default now() not null, failed_attempts integer default 0 not null, failure_reason text, fx_rate_id uuid, fx_rate_value numeric(20,8), fx_rate_source text, fx_rate_observed_at timestamp with time zone, consultation_id uuid);

create table public.reevizit_payments (id uuid default gen_random_uuid() not null, invoice_id uuid, attempt_id uuid, provider text not null, provider_transaction_id text, provider_reference text not null, currency text not null, amount_received numeric(18,2) not null, amount_applied numeric(18,2) not null, status text not null, received_at timestamp with time zone not null, confirmed_at timestamp with time zone default now() not null, raw_event_id text, created_at timestamp with time zone default now() not null, consultation_id uuid);

create table public.reevizit_project_activity (id uuid default gen_random_uuid() not null, project_id uuid not null, event_type text not null, from_status text, to_status text, note text, metadata jsonb default '{}'::jsonb not null, actor_user_id uuid, created_at timestamp with time zone default now() not null);

create table public.reevizit_project_milestones (id uuid default gen_random_uuid() not null, project_id uuid not null, title text not null, description text, status text default 'pending'::text not null, target_date date, completed_at timestamp with time zone, display_order integer default 0 not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);

create table public.reevizit_projects (id uuid default gen_random_uuid() not null, project_number text not null, quote_id uuid, inquiry_id uuid, client_name text not null, client_email text not null, title text not null, status text default 'awaiting_payment'::text not null, support_starts_at timestamp with time zone, accepted_at timestamp with time zone, target_date date, admin_notes text, created_by uuid, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, deliverable_links jsonb default '[]'::jsonb not null, client_accepted_at timestamp with time zone, revision_rounds integer default 0 not null, consultation_id uuid);

create table public.reevizit_quote_version_items (id uuid default gen_random_uuid() not null, quote_version_id uuid not null, description text not null, quantity numeric(12,2) default 1 not null, unit_price numeric(18,2) not null, line_total numeric(18,2) generated always as (round((quantity * unit_price), 2)) stored, display_order integer default 0 not null);

create table public.reevizit_quote_versions (id uuid default gen_random_uuid() not null, quote_id uuid not null, version_number integer not null, title text not null, scope text not null, assumptions text, exclusions text, subtotal numeric(18,2) not null, discount numeric(18,2) default 0 not null, total numeric(18,2) generated always as ((subtotal - discount)) stored, currency text not null, estimated_duration text, terms text, created_by uuid, created_at timestamp with time zone default now() not null);

create table public.reevizit_quotes (id uuid default gen_random_uuid() not null, quote_number text not null, inquiry_id uuid, client_name text not null, client_email text not null, currency text not null, current_version integer default 1 not null, status text default 'draft'::text not null, valid_until date, issued_at timestamp with time zone, accepted_at timestamp with time zone, accepted_via text, acceptance_note text, created_by uuid, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null, fx_rate_id uuid, fx_rate_value numeric(20,8), fx_rate_source text, fx_rate_observed_at timestamp with time zone);

create table public.reevizit_receipts (id uuid default gen_random_uuid() not null, receipt_number text not null, payment_id uuid not null, invoice_id uuid, currency text not null, amount numeric(18,2) not null, issued_at timestamp with time zone default now() not null, issued_by uuid, consultation_id uuid);

create table public.reevizit_refunds (id uuid default gen_random_uuid() not null, payment_id uuid not null, invoice_id uuid not null, provider text not null, provider_refund_reference text, currency text not null, amount numeric(18,2) not null, status text default 'requested'::text not null, reason text not null, requested_by uuid, resolved_by uuid, created_at timestamp with time zone default now() not null, resolved_at timestamp with time zone, provider_refund_id text, idempotency_key text);

alter table public.reevizit_audit_log add constraint reevizit_audit_log_pkey PRIMARY KEY (id);

alter table public.reevizit_catalogue_package_services add constraint reevizit_catalogue_package_services_pkey PRIMARY KEY (package_id, service_id);

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_pkey PRIMARY KEY (id);

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_pkey PRIMARY KEY (id);

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_slug_key UNIQUE (slug);

alter table public.reevizit_consultations add constraint reevizit_consultations_pkey PRIMARY KEY (id);

alter table public.reevizit_consultations add constraint reevizit_consultations_reference_key UNIQUE (reference);

alter table public.reevizit_document_activity add constraint reevizit_document_activity_pkey PRIMARY KEY (id);

alter table public.reevizit_document_counters add constraint reevizit_document_counters_pkey PRIMARY KEY (document_type, document_year);

alter table public.reevizit_exchange_rates add constraint reevizit_exchange_rates_pkey PRIMARY KEY (id);

alter table public.reevizit_expenses add constraint reevizit_expenses_expense_reference_key UNIQUE (expense_reference);

alter table public.reevizit_expenses add constraint reevizit_expenses_pkey PRIMARY KEY (id);

alter table public.reevizit_financial_activity add constraint reevizit_financial_activity_pkey PRIMARY KEY (id);

alter table public.reevizit_inquiries add constraint reevizit_inquiries_pkey PRIMARY KEY (id);

alter table public.reevizit_inquiries add constraint reevizit_inquiries_reference_key UNIQUE (reference);

alter table public.reevizit_inquiry_activity add constraint reevizit_inquiry_activity_pkey PRIMARY KEY (id);

alter table public.reevizit_inquiry_packages add constraint reevizit_inquiry_packages_pkey PRIMARY KEY (inquiry_id, package_id);

alter table public.reevizit_inquiry_services add constraint reevizit_inquiry_services_pkey PRIMARY KEY (inquiry_id, service_id);

alter table public.reevizit_invoice_items add constraint reevizit_invoice_items_pkey PRIMARY KEY (id);

alter table public.reevizit_invoices add constraint reevizit_invoices_invoice_number_key UNIQUE (invoice_number);

alter table public.reevizit_invoices add constraint reevizit_invoices_pkey PRIMARY KEY (id);

alter table public.reevizit_payment_attempts add constraint reevizit_payment_attempts_idempotency_key_key UNIQUE (idempotency_key);

alter table public.reevizit_payment_attempts add constraint reevizit_payment_attempts_pkey PRIMARY KEY (id);

alter table public.reevizit_payment_attempts add constraint reevizit_payment_attempts_provider_reference_key UNIQUE (provider_reference);

alter table public.reevizit_payment_events add constraint reevizit_payment_events_pkey PRIMARY KEY (id);

alter table public.reevizit_payment_events add constraint reevizit_payment_events_provider_provider_event_id_key UNIQUE (provider, provider_event_id);

alter table public.reevizit_payment_exceptions add constraint reevizit_payment_exceptions_pkey PRIMARY KEY (id);

alter table public.reevizit_payment_links add constraint reevizit_payment_links_attempt_id_key UNIQUE (attempt_id);

alter table public.reevizit_payment_links add constraint reevizit_payment_links_pkey PRIMARY KEY (id);

alter table public.reevizit_payments add constraint reevizit_payments_pkey PRIMARY KEY (id);

alter table public.reevizit_payments add constraint reevizit_payments_provider_provider_reference_key UNIQUE (provider, provider_reference);

alter table public.reevizit_payments add constraint reevizit_payments_provider_provider_transaction_id_key UNIQUE (provider, provider_transaction_id);

alter table public.reevizit_project_activity add constraint reevizit_project_activity_pkey PRIMARY KEY (id);

alter table public.reevizit_project_milestones add constraint reevizit_project_milestones_pkey PRIMARY KEY (id);

alter table public.reevizit_projects add constraint reevizit_projects_pkey PRIMARY KEY (id);

alter table public.reevizit_projects add constraint reevizit_projects_project_number_key UNIQUE (project_number);

alter table public.reevizit_projects add constraint reevizit_projects_quote_unique UNIQUE (quote_id);

alter table public.reevizit_quote_version_items add constraint reevizit_quote_version_items_pkey PRIMARY KEY (id);

alter table public.reevizit_quote_versions add constraint reevizit_quote_versions_pkey PRIMARY KEY (id);

alter table public.reevizit_quote_versions add constraint reevizit_quote_versions_quote_id_version_number_key UNIQUE (quote_id, version_number);

alter table public.reevizit_quotes add constraint reevizit_quotes_pkey PRIMARY KEY (id);

alter table public.reevizit_quotes add constraint reevizit_quotes_quote_number_key UNIQUE (quote_number);

alter table public.reevizit_receipts add constraint reevizit_receipts_pkey PRIMARY KEY (id);

alter table public.reevizit_receipts add constraint reevizit_receipts_receipt_number_key UNIQUE (receipt_number);

alter table public.reevizit_refunds add constraint reevizit_refunds_pkey PRIMARY KEY (id);

alter table public.reevizit_refunds add constraint reevizit_refunds_provider_refund_reference_key UNIQUE (provider_refund_reference);

CREATE INDEX reevizit_audit_actor_idx ON public.reevizit_audit_log USING btree (actor_user_id);

CREATE INDEX reevizit_audit_log_entity_created_idx ON public.reevizit_audit_log USING btree (entity_type, entity_id, created_at DESC);

alter table public.reevizit_audit_log add constraint reevizit_audit_log_metadata_check CHECK (jsonb_typeof(metadata) = 'object'::text);

CREATE INDEX reevizit_catalogue_package_services_service_idx ON public.reevizit_catalogue_package_services USING btree (service_id);

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_check CHECK (indicative_price_min IS NULL OR indicative_price_max IS NULL OR indicative_price_max >= indicative_price_min);

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_check1 CHECK (indicative_price_min IS NULL AND indicative_price_max IS NULL AND indicative_price_currency IS NULL OR indicative_price_min IS NOT NULL AND indicative_price_max IS NOT NULL AND indicative_price_currency IS NOT NULL);

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_check2 CHECK (status <> 'published'::text OR published_at IS NOT NULL);

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_deliverables_check CHECK (jsonb_typeof(deliverables) = 'array'::text);

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_discount_percent_check CHECK (discount_percent IS NULL OR discount_percent >= 0::numeric AND discount_percent <= 100::numeric);

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_division_check CHECK (division IS NULL OR (division = ANY (ARRAY['design'::text, 'technology'::text])));

CREATE UNIQUE INDEX reevizit_catalogue_packages_division_name_unique ON public.reevizit_catalogue_packages USING btree (division, lower(name)) WHERE (division IS NOT NULL);

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_indicative_price_max_check CHECK (indicative_price_max IS NULL OR indicative_price_max >= 0::numeric);

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_indicative_price_min_check CHECK (indicative_price_min IS NULL OR indicative_price_min >= 0::numeric);

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_indicative_price_currency_check CHECK (indicative_price_currency IS NULL OR (indicative_price_currency = ANY (ARRAY['NGN'::text, 'USD'::text])));

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_name_check CHECK (length(TRIM(BOTH FROM name)) >= 1 AND length(TRIM(BOTH FROM name)) <= 160);

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_owner_check CHECK (service_id IS NOT NULL AND division IS NULL OR service_id IS NULL AND division IS NOT NULL);

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_scope_check CHECK (jsonb_typeof(scope) = 'array'::text);

CREATE INDEX reevizit_catalogue_packages_service_idx ON public.reevizit_catalogue_packages USING btree (service_id, display_order) WHERE (status = 'published'::text);

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_status_check CHECK (status = ANY (ARRAY['draft'::text, 'published'::text, 'archived'::text, 'disabled'::text]));

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_summary_check CHECK (length(TRIM(BOTH FROM summary)) >= 1 AND length(TRIM(BOTH FROM summary)) <= 500);

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_check CHECK (indicative_price_min IS NULL OR indicative_price_max IS NULL OR indicative_price_max >= indicative_price_min);

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_check1 CHECK (indicative_price_min IS NULL AND indicative_price_max IS NULL AND indicative_price_currency IS NULL OR indicative_price_min IS NOT NULL AND indicative_price_max IS NOT NULL AND indicative_price_currency IS NOT NULL);

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_check2 CHECK (status <> 'published'::text OR published_at IS NOT NULL);

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_deliverables_check CHECK (jsonb_typeof(deliverables) = 'array'::text);

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_division_check CHECK (division = ANY (ARRAY['design'::text, 'technology'::text]));

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_indicative_price_currency_check CHECK (indicative_price_currency IS NULL OR (indicative_price_currency = ANY (ARRAY['NGN'::text, 'USD'::text])));

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_indicative_price_min_check CHECK (indicative_price_min IS NULL OR indicative_price_min >= 0::numeric);

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_indicative_price_max_check CHECK (indicative_price_max IS NULL OR indicative_price_max >= 0::numeric);

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_name_check CHECK (length(TRIM(BOTH FROM name)) >= 1 AND length(TRIM(BOTH FROM name)) <= 160);

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_process_check CHECK (jsonb_typeof(process) = 'array'::text);

CREATE INDEX reevizit_catalogue_services_public_idx ON public.reevizit_catalogue_services USING btree (division, name) WHERE (status = 'published'::text);

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_slug_check CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'::text);

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_status_check CHECK (status = ANY (ARRAY['draft'::text, 'published'::text, 'archived'::text, 'disabled'::text]));

alter table public.reevizit_catalogue_services add constraint reevizit_catalogue_services_summary_check CHECK (length(TRIM(BOTH FROM summary)) >= 1 AND length(TRIM(BOTH FROM summary)) <= 500);

alter table public.reevizit_consultations add constraint reevizit_consultations_amount_credited_project_currency_check CHECK (amount_credited_project_currency >= 0::numeric);

alter table public.reevizit_consultations add constraint reevizit_consultations_amount_credited_usd_check CHECK (amount_credited_usd >= 0::numeric);

alter table public.reevizit_consultations add constraint reevizit_consultations_commitment_fee_ngn_check CHECK (commitment_fee_ngn > 0::numeric);

alter table public.reevizit_consultations add constraint reevizit_consultations_commitment_fee_usd_check CHECK (commitment_fee_usd > 0::numeric);

alter table public.reevizit_consultations add constraint reevizit_consultations_credit_consistency CHECK (credit_status <> 'applied'::text OR agreed_project_id IS NOT NULL AND amount_credited_usd > 0::numeric);

alter table public.reevizit_consultations add constraint reevizit_consultations_credit_status_check CHECK (credit_status = ANY (ARRAY['pending'::text, 'available'::text, 'applied'::text, 'forfeited'::text]));

alter table public.reevizit_consultations add constraint reevizit_consultations_fx_rate_value_check CHECK (fx_rate_value > 0::numeric);

alter table public.reevizit_consultations add constraint reevizit_consultations_payment_status_check CHECK (payment_status = ANY (ARRAY['pending'::text, 'paid'::text, 'review_required'::text, 'failed'::text]));

alter table public.reevizit_consultations add constraint reevizit_consultations_starting_value_usd_check CHECK (starting_value_usd > 0::numeric);

alter table public.reevizit_document_activity add constraint reevizit_document_activity_document_type_check CHECK (document_type = ANY (ARRAY['quote'::text, 'invoice'::text]));

CREATE INDEX reevizit_document_activity_idx ON public.reevizit_document_activity USING btree (document_type, document_id, created_at DESC);

alter table public.reevizit_document_counters add constraint reevizit_document_counters_document_type_check CHECK (document_type = ANY (ARRAY['quote'::text, 'invoice'::text, 'project'::text]));

alter table public.reevizit_document_counters add constraint reevizit_document_counters_document_year_check CHECK (document_year >= 2020 AND document_year <= 2200);

alter table public.reevizit_document_counters add constraint reevizit_document_counters_last_number_check CHECK (last_number >= 0);

alter table public.reevizit_exchange_rates add constraint reevizit_exchange_rates_base_currency_check CHECK (base_currency = 'USD'::text);

CREATE INDEX reevizit_exchange_rates_observed_idx ON public.reevizit_exchange_rates USING btree (observed_at DESC);

alter table public.reevizit_exchange_rates add constraint reevizit_exchange_rates_quote_currency_check CHECK (quote_currency = 'NGN'::text);

alter table public.reevizit_exchange_rates add constraint reevizit_exchange_rates_rate_check CHECK (rate > 0::numeric);

alter table public.reevizit_expenses add constraint reevizit_expenses_amount_check CHECK (amount > 0::numeric);

alter table public.reevizit_expenses add constraint reevizit_expenses_currency_check CHECK (currency = ANY (ARRAY['NGN'::text, 'USD'::text]));

alter table public.reevizit_expenses add constraint reevizit_expenses_description_check CHECK (length(btrim(description)) >= 2 AND length(btrim(description)) <= 500);

alter table public.reevizit_inquiries add constraint reevizit_inquiries_brief_check CHECK (length(TRIM(BOTH FROM brief)) >= 20 AND length(TRIM(BOTH FROM brief)) <= 5000);

alter table public.reevizit_inquiries add constraint reevizit_inquiries_email_check CHECK (length(email) <= 254);

CREATE INDEX reevizit_inquiries_email_idx ON public.reevizit_inquiries USING btree (email);

alter table public.reevizit_inquiries add constraint reevizit_inquiries_name_check CHECK (length(TRIM(BOTH FROM name)) >= 2 AND length(TRIM(BOTH FROM name)) <= 120);

alter table public.reevizit_inquiries add constraint reevizit_inquiries_phone_check CHECK (phone IS NULL OR length(phone) <= 32);

alter table public.reevizit_inquiries add constraint reevizit_inquiries_source_check CHECK (source = 'public_website'::text);

alter table public.reevizit_inquiries add constraint reevizit_inquiries_status_check CHECK (status = ANY (ARRAY['pending_review'::text, 'approved'::text, 'declined'::text, 'converted'::text, 'closed'::text]));

CREATE INDEX reevizit_inquiries_status_submitted_idx ON public.reevizit_inquiries USING btree (status, submitted_at DESC);

CREATE INDEX reevizit_inquiry_activity_actor_idx ON public.reevizit_inquiry_activity USING btree (actor_user_id);

alter table public.reevizit_inquiry_activity add constraint reevizit_inquiry_activity_event_type_check CHECK (event_type = ANY (ARRAY['submitted'::text, 'status_changed'::text, 'note_added'::text]));

CREATE INDEX reevizit_inquiry_activity_inquiry_created_idx ON public.reevizit_inquiry_activity USING btree (inquiry_id, created_at DESC);

alter table public.reevizit_inquiry_packages add constraint reevizit_inquiry_packages_package_currency_snapshot_check CHECK (package_currency_snapshot IS NULL OR (package_currency_snapshot = ANY (ARRAY['USD'::text, 'NGN'::text])));

CREATE INDEX reevizit_inquiry_packages_package_idx ON public.reevizit_inquiry_packages USING btree (package_id);

alter table public.reevizit_inquiry_packages add constraint reevizit_inquiry_packages_package_price_snapshot_check CHECK (package_price_snapshot IS NULL OR package_price_snapshot >= 0::numeric);

CREATE INDEX reevizit_inquiry_services_service_idx ON public.reevizit_inquiry_services USING btree (service_id);

alter table public.reevizit_invoice_items add constraint reevizit_invoice_items_description_check CHECK (length(btrim(description)) >= 1 AND length(btrim(description)) <= 500);

alter table public.reevizit_invoice_items add constraint reevizit_invoice_items_display_order_check CHECK (display_order >= 0);

CREATE INDEX reevizit_invoice_items_invoice_idx ON public.reevizit_invoice_items USING btree (invoice_id);

alter table public.reevizit_invoice_items add constraint reevizit_invoice_items_quantity_check CHECK (quantity > 0::numeric);

alter table public.reevizit_invoice_items add constraint reevizit_invoice_items_unit_price_check CHECK (unit_price >= 0::numeric);

alter table public.reevizit_invoices add constraint reevizit_invoice_total_nonnegative CHECK (total >= 0::numeric);

alter table public.reevizit_invoices add constraint reevizit_invoices_amount_paid_check CHECK (amount_paid >= 0::numeric);

alter table public.reevizit_invoices add constraint reevizit_invoices_check CHECK (discount <= subtotal);

alter table public.reevizit_invoices add constraint reevizit_invoices_check1 CHECK (amount_paid <= (subtotal - discount));

alter table public.reevizit_invoices add constraint reevizit_invoices_consultation_credit_applied_check CHECK (consultation_credit_applied >= 0::numeric);

alter table public.reevizit_invoices add constraint reevizit_invoices_currency_check CHECK (currency = ANY (ARRAY['NGN'::text, 'USD'::text]));

alter table public.reevizit_invoices add constraint reevizit_invoices_discount_check CHECK (discount >= 0::numeric);

CREATE INDEX reevizit_invoices_fx_rate_idx ON public.reevizit_invoices USING btree (fx_rate_id);

CREATE INDEX reevizit_invoices_project_idx ON public.reevizit_invoices USING btree (project_id, created_at DESC);

CREATE INDEX reevizit_invoices_quote_idx ON public.reevizit_invoices USING btree (quote_id);

alter table public.reevizit_invoices add constraint reevizit_invoices_status_check CHECK (status = ANY (ARRAY['draft'::text, 'issued'::text, 'partially_paid'::text, 'paid'::text, 'overdue'::text, 'cancelled'::text]));

CREATE INDEX reevizit_invoices_status_due_idx ON public.reevizit_invoices USING btree (status, due_date);

alter table public.reevizit_invoices add constraint reevizit_invoices_subtotal_check CHECK (subtotal >= 0::numeric);

alter table public.reevizit_payment_attempts add constraint reevizit_payment_attempts_amount_check CHECK (amount > 0::numeric);

alter table public.reevizit_payment_attempts add constraint reevizit_payment_attempts_currency_check CHECK (currency = ANY (ARRAY['NGN'::text, 'USD'::text, 'USDT'::text]));

CREATE INDEX reevizit_payment_attempts_invoice_idx ON public.reevizit_payment_attempts USING btree (invoice_id, created_at DESC);

alter table public.reevizit_payment_attempts add constraint reevizit_payment_attempts_owner_check CHECK (num_nonnulls(invoice_id, consultation_id) = 1);

alter table public.reevizit_payment_attempts add constraint reevizit_payment_attempts_provider_check CHECK (provider = ANY (ARRAY['paystack'::text, 'crypto_manual'::text]));

alter table public.reevizit_payment_attempts add constraint reevizit_payment_attempts_status_check CHECK (status = ANY (ARRAY['created'::text, 'pending'::text, 'succeeded'::text, 'failed'::text, 'expired'::text, 'underpaid'::text, 'overpaid'::text, 'review_required'::text, 'cancelled'::text]));

CREATE INDEX reevizit_payment_attempts_status_idx ON public.reevizit_payment_attempts USING btree (status, created_at DESC);

alter table public.reevizit_payment_events add constraint reevizit_payment_events_processing_status_check CHECK (processing_status = ANY (ARRAY['received'::text, 'processed'::text, 'ignored'::text, 'failed'::text, 'review_required'::text]));

CREATE INDEX reevizit_payment_exceptions_attempt_idx ON public.reevizit_payment_exceptions USING btree (attempt_id);

alter table public.reevizit_payment_exceptions add constraint reevizit_payment_exceptions_exception_type_check CHECK (exception_type = ANY (ARRAY['duplicate'::text, 'underpayment'::text, 'overpayment'::text, 'wrong_network'::text, 'expired_invoice'::text, 'cancelled_invoice'::text, 'unmatched'::text, 'wrong_currency'::text, 'provider_mismatch'::text]));

CREATE INDEX reevizit_payment_exceptions_invoice_idx ON public.reevizit_payment_exceptions USING btree (invoice_id);

CREATE INDEX reevizit_payment_exceptions_payment_idx ON public.reevizit_payment_exceptions USING btree (payment_id);

alter table public.reevizit_payment_exceptions add constraint reevizit_payment_exceptions_status_check CHECK (status = ANY (ARRAY['open'::text, 'reviewing'::text, 'resolved'::text, 'dismissed'::text]));

CREATE INDEX reevizit_payment_exceptions_status_idx ON public.reevizit_payment_exceptions USING btree (status, created_at DESC);

alter table public.reevizit_payment_links add constraint reevizit_payment_links_amount_check CHECK (amount > 0::numeric);

alter table public.reevizit_payment_links add constraint reevizit_payment_links_currency_check CHECK (currency = ANY (ARRAY['NGN'::text, 'USD'::text, 'USDT'::text]));

alter table public.reevizit_payment_links add constraint reevizit_payment_links_failed_attempts_check CHECK (failed_attempts >= 0 AND failed_attempts <= 3);

CREATE INDEX reevizit_payment_links_fx_rate_idx ON public.reevizit_payment_links USING btree (fx_rate_id);

CREATE INDEX reevizit_payment_links_invoice_idx ON public.reevizit_payment_links USING btree (invoice_id);

alter table public.reevizit_payment_links add constraint reevizit_payment_links_owner_check CHECK (num_nonnulls(invoice_id, consultation_id) = 1);

alter table public.reevizit_payment_links add constraint reevizit_payment_links_provider_check CHECK (provider = ANY (ARRAY['paystack'::text, 'crypto_manual'::text]));

alter table public.reevizit_payment_links add constraint reevizit_payment_links_status_check CHECK (status = ANY (ARRAY['active'::text, 'expired'::text, 'cancelled'::text, 'used'::text]));

alter table public.reevizit_payments add constraint reevizit_payments_amount_received_check CHECK (amount_received > 0::numeric);

CREATE INDEX reevizit_payments_attempt_idx ON public.reevizit_payments USING btree (attempt_id);

alter table public.reevizit_payments add constraint reevizit_payments_check CHECK (amount_applied >= 0::numeric AND amount_applied <= amount_received);

alter table public.reevizit_payments add constraint reevizit_payments_currency_check CHECK (currency = ANY (ARRAY['NGN'::text, 'USD'::text, 'USDT'::text]));

CREATE INDEX reevizit_payments_invoice_idx ON public.reevizit_payments USING btree (invoice_id, received_at DESC);

alter table public.reevizit_payments add constraint reevizit_payments_owner_check CHECK (num_nonnulls(invoice_id, consultation_id) = 1);

alter table public.reevizit_payments add constraint reevizit_payments_provider_check CHECK (provider = ANY (ARRAY['paystack'::text, 'crypto_manual'::text]));

alter table public.reevizit_payments add constraint reevizit_payments_status_check CHECK (status = ANY (ARRAY['confirmed'::text, 'duplicate'::text, 'exception_review'::text, 'refunded_partially'::text, 'refunded_fully'::text]));

CREATE INDEX reevizit_project_activity_idx ON public.reevizit_project_activity USING btree (project_id, created_at DESC);

alter table public.reevizit_project_milestones add constraint reevizit_project_milestones_display_order_check CHECK (display_order >= 0);

CREATE INDEX reevizit_project_milestones_project_idx ON public.reevizit_project_milestones USING btree (project_id, display_order);

alter table public.reevizit_project_milestones add constraint reevizit_project_milestones_status_check CHECK (status = ANY (ARRAY['pending'::text, 'in_progress'::text, 'awaiting_review'::text, 'approved'::text, 'blocked'::text, 'cancelled'::text]));

alter table public.reevizit_project_milestones add constraint reevizit_project_milestones_title_check CHECK (length(btrim(title)) >= 2 AND length(btrim(title)) <= 200);

alter table public.reevizit_projects add constraint reevizit_projects_client_email_check CHECK (length(btrim(client_email)) >= 3 AND length(btrim(client_email)) <= 254);

alter table public.reevizit_projects add constraint reevizit_projects_client_name_check CHECK (length(btrim(client_name)) >= 2 AND length(btrim(client_name)) <= 160);

CREATE UNIQUE INDEX reevizit_projects_consultation_id_unique ON public.reevizit_projects USING btree (consultation_id) WHERE (consultation_id IS NOT NULL);

CREATE INDEX reevizit_projects_inquiry_idx ON public.reevizit_projects USING btree (inquiry_id);

alter table public.reevizit_projects add constraint reevizit_projects_revision_rounds_check CHECK (revision_rounds >= 0);

alter table public.reevizit_projects add constraint reevizit_projects_status_check CHECK (status = ANY (ARRAY['awaiting_payment'::text, 'in_progress'::text, 'awaiting_client_review'::text, 'final_payment'::text, 'deliverables_released'::text, 'completed'::text, 'cancelled_pending_review'::text]));

CREATE INDEX reevizit_projects_status_idx ON public.reevizit_projects USING btree (status, updated_at DESC);

alter table public.reevizit_projects add constraint reevizit_projects_title_check CHECK (length(btrim(title)) >= 2 AND length(btrim(title)) <= 200);

alter table public.reevizit_quote_version_items add constraint reevizit_quote_version_items_description_check CHECK (length(btrim(description)) >= 1 AND length(btrim(description)) <= 500);

alter table public.reevizit_quote_version_items add constraint reevizit_quote_version_items_display_order_check CHECK (display_order >= 0);

alter table public.reevizit_quote_version_items add constraint reevizit_quote_version_items_quantity_check CHECK (quantity > 0::numeric);

alter table public.reevizit_quote_version_items add constraint reevizit_quote_version_items_unit_price_check CHECK (unit_price >= 0::numeric);

CREATE INDEX reevizit_quote_version_items_version_idx ON public.reevizit_quote_version_items USING btree (quote_version_id);

alter table public.reevizit_quote_versions add constraint reevizit_quote_versions_check CHECK (discount <= subtotal);

alter table public.reevizit_quote_versions add constraint reevizit_quote_versions_currency_check CHECK (currency = ANY (ARRAY['NGN'::text, 'USD'::text]));

alter table public.reevizit_quote_versions add constraint reevizit_quote_versions_discount_check CHECK (discount >= 0::numeric);

alter table public.reevizit_quote_versions add constraint reevizit_quote_versions_scope_check CHECK (length(btrim(scope)) >= 1 AND length(btrim(scope)) <= 10000);

alter table public.reevizit_quote_versions add constraint reevizit_quote_versions_subtotal_check CHECK (subtotal >= 0::numeric);

alter table public.reevizit_quote_versions add constraint reevizit_quote_versions_title_check CHECK (length(btrim(title)) >= 2 AND length(btrim(title)) <= 200);

alter table public.reevizit_quote_versions add constraint reevizit_quote_versions_version_number_check CHECK (version_number > 0);

alter table public.reevizit_quotes add constraint reevizit_quotes_accepted_via_check CHECK (accepted_via IS NULL OR (accepted_via = ANY (ARRAY['whatsapp'::text, 'email'::text, 'other'::text])));

alter table public.reevizit_quotes add constraint reevizit_quotes_client_email_check CHECK (length(btrim(client_email)) >= 3 AND length(btrim(client_email)) <= 254);

alter table public.reevizit_quotes add constraint reevizit_quotes_client_name_check CHECK (length(btrim(client_name)) >= 2 AND length(btrim(client_name)) <= 160);

alter table public.reevizit_quotes add constraint reevizit_quotes_currency_check CHECK (currency = ANY (ARRAY['NGN'::text, 'USD'::text]));

alter table public.reevizit_quotes add constraint reevizit_quotes_current_version_check CHECK (current_version > 0);

CREATE INDEX reevizit_quotes_fx_rate_idx ON public.reevizit_quotes USING btree (fx_rate_id);

CREATE INDEX reevizit_quotes_inquiry_idx ON public.reevizit_quotes USING btree (inquiry_id, created_at DESC);

alter table public.reevizit_quotes add constraint reevizit_quotes_status_check CHECK (status = ANY (ARRAY['draft'::text, 'issued'::text, 'accepted'::text, 'declined'::text, 'expired'::text, 'superseded'::text, 'cancelled'::text]));

CREATE INDEX reevizit_quotes_status_idx ON public.reevizit_quotes USING btree (status, created_at DESC);

alter table public.reevizit_receipts add constraint reevizit_receipts_amount_check CHECK (amount > 0::numeric);

alter table public.reevizit_receipts add constraint reevizit_receipts_currency_check CHECK (currency = ANY (ARRAY['NGN'::text, 'USD'::text, 'USDT'::text]));

CREATE INDEX reevizit_receipts_invoice_idx ON public.reevizit_receipts USING btree (invoice_id);

alter table public.reevizit_receipts add constraint reevizit_receipts_owner_check CHECK (num_nonnulls(invoice_id, consultation_id) = 1);

CREATE INDEX reevizit_receipts_payment_idx ON public.reevizit_receipts USING btree (payment_id);

alter table public.reevizit_refunds add constraint reevizit_refunds_amount_check CHECK (amount > 0::numeric);

alter table public.reevizit_refunds add constraint reevizit_refunds_currency_check CHECK (currency = ANY (ARRAY['NGN'::text, 'USD'::text, 'USDT'::text]));

CREATE UNIQUE INDEX reevizit_refunds_idempotency_uidx ON public.reevizit_refunds USING btree (idempotency_key) WHERE (idempotency_key IS NOT NULL);

CREATE INDEX reevizit_refunds_invoice_idx ON public.reevizit_refunds USING btree (invoice_id, created_at DESC);

CREATE UNIQUE INDEX reevizit_refunds_one_pending_per_payment_uidx ON public.reevizit_refunds USING btree (payment_id) WHERE (status = ANY (ARRAY['requested'::text, 'processing'::text]));

alter table public.reevizit_refunds add constraint reevizit_refunds_provider_check CHECK (provider = ANY (ARRAY['paystack'::text, 'crypto_manual'::text]));

CREATE UNIQUE INDEX reevizit_refunds_provider_refund_id_uidx ON public.reevizit_refunds USING btree (provider_refund_id) WHERE (provider_refund_id IS NOT NULL);

CREATE INDEX reevizit_refunds_reference_idx ON public.reevizit_refunds USING btree (provider_refund_reference);

alter table public.reevizit_refunds add constraint reevizit_refunds_status_check CHECK (status = ANY (ARRAY['requested'::text, 'processing'::text, 'succeeded'::text, 'failed'::text, 'cancelled'::text]));

alter table public.reevizit_audit_log add constraint reevizit_audit_log_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

alter table public.reevizit_catalogue_package_services add constraint reevizit_catalogue_package_services_package_id_fkey FOREIGN KEY (package_id) REFERENCES reevizit_catalogue_packages(id) ON DELETE CASCADE;

alter table public.reevizit_catalogue_package_services add constraint reevizit_catalogue_package_services_service_id_fkey FOREIGN KEY (service_id) REFERENCES reevizit_catalogue_services(id) ON DELETE RESTRICT;

alter table public.reevizit_catalogue_packages add constraint reevizit_catalogue_packages_service_id_fkey FOREIGN KEY (service_id) REFERENCES reevizit_catalogue_services(id) ON DELETE RESTRICT;

alter table public.reevizit_consultations add constraint reevizit_consultations_agreed_project_id_fkey FOREIGN KEY (agreed_project_id) REFERENCES reevizit_projects(id);

alter table public.reevizit_consultations add constraint reevizit_consultations_fx_rate_id_fkey FOREIGN KEY (fx_rate_id) REFERENCES reevizit_exchange_rates(id);

alter table public.reevizit_inquiry_activity add constraint reevizit_inquiry_activity_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

alter table public.reevizit_inquiry_activity add constraint reevizit_inquiry_activity_inquiry_id_fkey FOREIGN KEY (inquiry_id) REFERENCES reevizit_inquiries(id) ON DELETE RESTRICT;

alter table public.reevizit_inquiry_packages add constraint reevizit_inquiry_packages_inquiry_id_fkey FOREIGN KEY (inquiry_id) REFERENCES reevizit_inquiries(id) ON DELETE RESTRICT;

alter table public.reevizit_inquiry_packages add constraint reevizit_inquiry_packages_package_id_fkey FOREIGN KEY (package_id) REFERENCES reevizit_catalogue_packages(id) ON DELETE RESTRICT;

alter table public.reevizit_inquiry_services add constraint reevizit_inquiry_services_inquiry_id_fkey FOREIGN KEY (inquiry_id) REFERENCES reevizit_inquiries(id) ON DELETE RESTRICT;

alter table public.reevizit_inquiry_services add constraint reevizit_inquiry_services_service_id_fkey FOREIGN KEY (service_id) REFERENCES reevizit_catalogue_services(id) ON DELETE RESTRICT;

alter table public.reevizit_invoice_items add constraint reevizit_invoice_items_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES reevizit_invoices(id) ON DELETE RESTRICT;

alter table public.reevizit_invoices add constraint reevizit_invoices_fx_rate_id_fkey FOREIGN KEY (fx_rate_id) REFERENCES reevizit_exchange_rates(id) ON DELETE RESTRICT;

alter table public.reevizit_invoices add constraint reevizit_invoices_project_id_fkey FOREIGN KEY (project_id) REFERENCES reevizit_projects(id) ON DELETE RESTRICT;

alter table public.reevizit_invoices add constraint reevizit_invoices_quote_id_fkey FOREIGN KEY (quote_id) REFERENCES reevizit_quotes(id) ON DELETE RESTRICT;

alter table public.reevizit_payment_attempts add constraint reevizit_payment_attempts_consultation_id_fkey FOREIGN KEY (consultation_id) REFERENCES reevizit_consultations(id);

alter table public.reevizit_payment_attempts add constraint reevizit_payment_attempts_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES reevizit_invoices(id) ON DELETE RESTRICT;

alter table public.reevizit_payment_exceptions add constraint reevizit_payment_exceptions_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES reevizit_payment_attempts(id) ON DELETE RESTRICT;

alter table public.reevizit_payment_exceptions add constraint reevizit_payment_exceptions_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES reevizit_invoices(id) ON DELETE RESTRICT;

alter table public.reevizit_payment_exceptions add constraint reevizit_payment_exceptions_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES reevizit_payments(id) ON DELETE RESTRICT;

alter table public.reevizit_payment_links add constraint reevizit_payment_links_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES reevizit_payment_attempts(id) ON DELETE RESTRICT;

alter table public.reevizit_payment_links add constraint reevizit_payment_links_consultation_id_fkey FOREIGN KEY (consultation_id) REFERENCES reevizit_consultations(id);

alter table public.reevizit_payment_links add constraint reevizit_payment_links_fx_rate_id_fkey FOREIGN KEY (fx_rate_id) REFERENCES reevizit_exchange_rates(id) ON DELETE RESTRICT;

alter table public.reevizit_payment_links add constraint reevizit_payment_links_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES reevizit_invoices(id) ON DELETE RESTRICT;

alter table public.reevizit_payments add constraint reevizit_payments_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES reevizit_payment_attempts(id) ON DELETE RESTRICT;

alter table public.reevizit_payments add constraint reevizit_payments_consultation_id_fkey FOREIGN KEY (consultation_id) REFERENCES reevizit_consultations(id);

alter table public.reevizit_payments add constraint reevizit_payments_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES reevizit_invoices(id) ON DELETE RESTRICT;

alter table public.reevizit_project_activity add constraint reevizit_project_activity_project_id_fkey FOREIGN KEY (project_id) REFERENCES reevizit_projects(id) ON DELETE RESTRICT;

alter table public.reevizit_project_milestones add constraint reevizit_project_milestones_project_id_fkey FOREIGN KEY (project_id) REFERENCES reevizit_projects(id) ON DELETE RESTRICT;

alter table public.reevizit_projects add constraint reevizit_projects_consultation_id_fkey FOREIGN KEY (consultation_id) REFERENCES reevizit_consultations(id);

alter table public.reevizit_projects add constraint reevizit_projects_inquiry_id_fkey FOREIGN KEY (inquiry_id) REFERENCES reevizit_inquiries(id) ON DELETE RESTRICT;

alter table public.reevizit_projects add constraint reevizit_projects_quote_id_fkey FOREIGN KEY (quote_id) REFERENCES reevizit_quotes(id) ON DELETE RESTRICT;

alter table public.reevizit_quote_version_items add constraint reevizit_quote_version_items_quote_version_id_fkey FOREIGN KEY (quote_version_id) REFERENCES reevizit_quote_versions(id) ON DELETE RESTRICT;

alter table public.reevizit_quote_versions add constraint reevizit_quote_versions_quote_id_fkey FOREIGN KEY (quote_id) REFERENCES reevizit_quotes(id) ON DELETE RESTRICT;

alter table public.reevizit_quotes add constraint reevizit_quotes_fx_rate_id_fkey FOREIGN KEY (fx_rate_id) REFERENCES reevizit_exchange_rates(id) ON DELETE RESTRICT;

alter table public.reevizit_quotes add constraint reevizit_quotes_inquiry_id_fkey FOREIGN KEY (inquiry_id) REFERENCES reevizit_inquiries(id) ON DELETE RESTRICT;

alter table public.reevizit_receipts add constraint reevizit_receipts_consultation_id_fkey FOREIGN KEY (consultation_id) REFERENCES reevizit_consultations(id);

alter table public.reevizit_receipts add constraint reevizit_receipts_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES reevizit_invoices(id) ON DELETE RESTRICT;

alter table public.reevizit_receipts add constraint reevizit_receipts_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES reevizit_payments(id) ON DELETE RESTRICT;

alter table public.reevizit_refunds add constraint reevizit_refunds_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES reevizit_invoices(id) ON DELETE RESTRICT;

alter table public.reevizit_refunds add constraint reevizit_refunds_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES reevizit_payments(id) ON DELETE RESTRICT;

CREATE OR REPLACE FUNCTION public.reevizit_admin_add_inquiry_note(p_inquiry_id uuid, p_note text, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_note text := trim(coalesce(p_note, ''));
begin
  if length(v_note) < 1 or length(v_note) > 2000 then
    raise exception 'Note must be between 1 and 2000 characters' using errcode = '22023';
  end if;

  if not exists (select 1 from public.reevizit_inquiries where id = p_inquiry_id) then
    raise exception 'Inquiry not found' using errcode = 'P0002';
  end if;

  insert into public.reevizit_inquiry_activity (inquiry_id, event_type, note, actor_user_id)
  values (p_inquiry_id, 'note_added', v_note, p_actor_user_id);

  insert into public.reevizit_audit_log (actor_user_id, action, entity_type, entity_id, metadata)
  values (p_actor_user_id, 'inquiry.note_added', 'inquiry', p_inquiry_id::text, jsonb_build_object('note_length', length(v_note)));

  return jsonb_build_object('inquiry_id', p_inquiry_id, 'created', true);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_add_project_revision(p_project_id uuid, p_note text, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_project public.reevizit_projects;
begin
 if length(btrim(coalesce(p_note,''))) not between 1 and 2000 then raise exception 'Revision note is required' using errcode='22023'; end if;
 update public.reevizit_projects set revision_rounds=revision_rounds+1,updated_at=now()
 where id=p_project_id returning * into v_project;
 if not found then raise exception 'Project not found' using errcode='P0002'; end if;
 insert into public.reevizit_project_activity(project_id,event_type,note,metadata,actor_user_id)
 values(p_project_id,'revision_recorded',btrim(p_note),jsonb_build_object('revision_round',v_project.revision_rounds),p_actor_user_id);
 return to_jsonb(v_project);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_apply_consultation_credit(p_consultation_id uuid, p_project_id uuid, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_consultation public.reevizit_consultations; v_project public.reevizit_projects;
 v_quote public.reevizit_quotes; v_credit numeric(18,2);
begin
 select * into v_consultation from public.reevizit_consultations where id=p_consultation_id for update;
 if not found or v_consultation.payment_status<>'paid' or v_consultation.credit_status<>'available'
  then raise exception 'A paid, unapplied consultation credit is required' using errcode='23514'; end if;
 select * into v_project from public.reevizit_projects where id=p_project_id for update;
 if not found then raise exception 'Project not found' using errcode='23503'; end if;
 if lower(v_project.client_email)<>lower(v_consultation.client_email) then
  raise exception 'Consultation and project client email do not match' using errcode='23514'; end if;
 if v_project.quote_id is not null then
  select * into v_quote from public.reevizit_quotes where id=v_project.quote_id;
  if not found then raise exception 'Project quote not found' using errcode='23503'; end if;
  if v_quote.currency='USD' then v_credit:=v_consultation.commitment_fee_usd;
  elsif v_quote.currency='NGN' and coalesce(v_quote.fx_rate_value,0)>0 then
   v_credit:=round(v_consultation.commitment_fee_usd*v_quote.fx_rate_value,2);
  else raise exception 'The agreed quote has no valid exchange-rate snapshot for credit conversion' using errcode='23514'; end if;
 else
  v_credit:=v_consultation.commitment_fee_usd;
 end if;
 update public.reevizit_projects set consultation_id=v_consultation.id,updated_at=now() where id=v_project.id;
 update public.reevizit_consultations set credit_status='applied',agreed_project_id=v_project.id,
  amount_credited_usd=commitment_fee_usd,amount_credited_project_currency=v_credit,updated_at=now()
 where id=v_consultation.id returning * into v_consultation;
 insert into public.reevizit_financial_activity(entity_type,entity_id,event_type,metadata)
 values('consultation',v_consultation.id,'commitment_credit_applied',
  jsonb_build_object('project_id',v_project.id,'project_number',v_project.project_number,
   'amount_credited_usd',v_consultation.amount_credited_usd,
   'amount_credited_project_currency',v_credit,'currency',coalesce(v_quote.currency,'USD'),
   'actor_user_id',p_actor_user_id));
 return jsonb_build_object('consultation_id',v_consultation.id,'project_id',v_project.id,
  'amount_credited_usd',v_consultation.amount_credited_usd,
  'amount_credited_project_currency',v_credit,'credit_status',v_consultation.credit_status);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_apply_consultation_credit(p_consultation_id uuid, p_project_id uuid, p_actor_user_id uuid, p_project_currency text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_result jsonb; v_consultation public.reevizit_consultations; v_project public.reevizit_projects;
 v_quote public.reevizit_quotes; v_credit numeric(18,2);
begin
 if p_project_currency not in ('USD','NGN') then raise exception 'Unsupported project currency' using errcode='22023'; end if;
 select * into v_project from public.reevizit_projects where id=p_project_id;
 if not found then raise exception 'Project not found' using errcode='23503'; end if;
 if v_project.quote_id is not null then
  select * into v_quote from public.reevizit_quotes where id=v_project.quote_id;
  if not found or v_quote.currency<>p_project_currency then
   raise exception 'Project currency must match its accepted quote' using errcode='23514'; end if;
 end if;
 v_result:=public.reevizit_admin_apply_consultation_credit(p_consultation_id,p_project_id,p_actor_user_id);
 select * into v_consultation from public.reevizit_consultations where id=p_consultation_id;
 if p_project_currency='USD' then v_credit:=v_consultation.commitment_fee_usd;
 else
  if v_project.quote_id is not null then v_credit:=round(v_consultation.commitment_fee_usd*v_quote.fx_rate_value,2);
  else v_credit:=round(v_consultation.commitment_fee_usd*v_consultation.fx_rate_value,2); end if;
 end if;
 update public.reevizit_consultations set amount_credited_project_currency=v_credit,updated_at=now()
 where id=p_consultation_id;
 return v_result||jsonb_build_object('amount_credited_project_currency',v_credit,'project_currency',p_project_currency);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_create_expense(p_description text, p_category text, p_currency text, p_amount numeric, p_incurred_at date, p_notes text, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_expense public.reevizit_expenses;
begin
 if length(btrim(coalesce(p_description,''))) not between 2 and 500 or length(btrim(coalesce(p_category,''))) not between 2 and 100
  or p_currency not in ('NGN','USD') or p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2)
  or p_incurred_at is null or (p_notes is not null and length(p_notes)>3000) then
  raise exception 'Invalid expense details' using errcode='22023';
 end if;
 insert into public.reevizit_expenses(expense_reference,description,category,currency,amount,incurred_at,notes,recorded_by)
 values('EXP-'||to_char(p_incurred_at,'YYYY')||'-'||lpad(nextval('public.reevizit_expense_ref_seq')::text,6,'0'),
  btrim(p_description),btrim(p_category),p_currency,p_amount,p_incurred_at,nullif(btrim(p_notes),''),p_actor_user_id)
 returning * into v_expense;
 insert into public.reevizit_financial_activity(entity_type,entity_id,event_type,metadata,actor_user_id)
 values('expense',v_expense.id,'expense_recorded',jsonb_build_object('currency',p_currency,'amount',p_amount),p_actor_user_id);
 return to_jsonb(v_expense);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_create_invoice(p_project_id uuid, p_quote_id uuid, p_currency text, p_items jsonb, p_actor_user_id uuid, p_due_date date DEFAULT NULL::date, p_discount numeric DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_project public.reevizit_projects;v_quote public.reevizit_quotes;v_invoice public.reevizit_invoices;v_subtotal numeric(18,2);v_year integer:=extract(year from now())::integer;
begin
 select * into v_project from public.reevizit_projects where id=p_project_id for update;
 if not found or p_currency not in ('NGN','USD') or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 50 then
  raise exception 'Invalid invoice details' using errcode='22023';end if;
 if p_quote_id is not null then
  select * into v_quote from public.reevizit_quotes where id=p_quote_id and status='accepted';
  if not found or v_project.quote_id<>p_quote_id or v_quote.currency<>p_currency then
   raise exception 'Invoice must match the accepted project quote and currency' using errcode='23514';end if;
 end if;
 select coalesce(sum((item->>'quantity')::numeric*(item->>'unit_price')::numeric),0)::numeric(18,2) into v_subtotal from jsonb_array_elements(p_items) item;
 if v_subtotal<=0 or p_discount<0 or p_discount>v_subtotal or exists(
  select 1 from jsonb_array_elements(p_items) item
  where length(btrim(coalesce(item->>'description',''))) not between 1 and 500
   or (item->>'quantity')::numeric<=0 or (item->>'unit_price')::numeric<0
 ) then raise exception 'Invalid invoice line items or totals' using errcode='22023';end if;
 insert into public.reevizit_invoices(invoice_number,project_id,quote_id,currency,subtotal,discount,status,due_date,created_by)
 values(public.reevizit_next_document_number('invoice',v_year),p_project_id,p_quote_id,p_currency,v_subtotal,p_discount,'draft',p_due_date,p_actor_user_id)
 returning * into v_invoice;
 insert into public.reevizit_invoice_items(invoice_id,description,quantity,unit_price,display_order)
 select v_invoice.id,btrim(item->>'description'),(item->>'quantity')::numeric,(item->>'unit_price')::numeric,coalesce((item->>'display_order')::integer,ord::integer)
 from jsonb_array_elements(p_items) with ordinality as x(item,ord);
 insert into public.reevizit_document_activity(document_type,document_id,event_type,metadata,actor_user_id)
 values('invoice',v_invoice.id,'invoice_created',jsonb_build_object('invoice_number',v_invoice.invoice_number),p_actor_user_id);
 return jsonb_build_object('invoice',to_jsonb(v_invoice));
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_create_invoice_with_consultation(p_project_id uuid, p_quote_id uuid, p_currency text, p_items jsonb, p_actor_user_id uuid, p_due_date date DEFAULT NULL::date, p_discount numeric DEFAULT 0, p_consultation_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_result jsonb; v_invoice public.reevizit_invoices; v_credit jsonb; v_credit_amount numeric(18,2):=0;
begin
 v_result:=public.reevizit_admin_create_invoice(p_project_id,p_quote_id,p_currency,p_items,p_actor_user_id,p_due_date,p_discount);
 select * into v_invoice from public.reevizit_invoices where id=(v_result->'invoice'->>'id')::uuid for update;
 if p_consultation_id is not null then
  v_credit:=public.reevizit_admin_apply_consultation_credit(p_consultation_id,p_project_id,p_actor_user_id,p_currency);
  v_credit_amount:=(v_credit->>'amount_credited_project_currency')::numeric;
  if v_credit_amount>v_invoice.subtotal-v_invoice.discount then
   raise exception 'Consultation credit exceeds the project invoice amount; revise the invoice scope or discount' using errcode='23514';
  end if;
  update public.reevizit_invoices set consultation_credit_applied=v_credit_amount,updated_at=now()
  where id=v_invoice.id returning * into v_invoice;
 end if;
 return jsonb_build_object('invoice',to_jsonb(v_invoice),'consultation_credit',v_credit);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_create_milestone(p_project_id uuid, p_title text, p_description text, p_target_date date, p_display_order integer, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_item public.reevizit_project_milestones;
begin
 if length(btrim(p_title)) not between 2 and 200 or (p_description is not null and length(p_description)>3000)
  or p_display_order<0 or p_display_order>10000 then raise exception 'Invalid milestone' using errcode='22023'; end if;
 insert into public.reevizit_project_milestones(project_id,title,description,target_date,display_order)
 values(p_project_id,btrim(p_title),p_description,p_target_date,p_display_order) returning * into v_item;
 insert into public.reevizit_project_activity(project_id,event_type,note,metadata,actor_user_id)
 values(p_project_id,'milestone_created',v_item.title,jsonb_build_object('milestone_id',v_item.id),p_actor_user_id);
 return to_jsonb(v_item);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_create_paystack_attempt(p_invoice_id uuid, p_amount numeric, p_idempotency_key text, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_invoice public.reevizit_invoices; v_project public.reevizit_projects;
 v_attempt public.reevizit_payment_attempts; v_existing public.reevizit_payment_attempts;
 v_due numeric(18,2); v_reference text;
begin
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2)
  or length(coalesce(p_idempotency_key,'')) not between 16 and 128 then
  raise exception 'Invalid payment amount or idempotency key' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('paystack-idem:'||p_idempotency_key,0));
 select * into v_existing from public.reevizit_payment_attempts where idempotency_key=p_idempotency_key;
 if found then
  if v_existing.invoice_id<>p_invoice_id or v_existing.provider<>'paystack' then
   raise exception 'Idempotency key is already assigned to another payment' using errcode='23505';
  end if;
  select * into v_project from public.reevizit_projects where id=(select project_id from public.reevizit_invoices where id=p_invoice_id);
  return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_project.client_email,'reused',true);
 end if;
 select * into v_invoice from public.reevizit_invoices where id=p_invoice_id for update;
 if not found or v_invoice.status not in ('issued','partially_paid','overdue') then
  raise exception 'Invoice is not payable' using errcode='23514';
 end if;
 if v_invoice.currency<>'NGN' then
  raise exception 'Paystack checkout is only enabled for NGN invoices until currency eligibility is verified' using errcode='22023';
 end if;
 v_due:=v_invoice.total-v_invoice.amount_paid;
 if p_amount>v_due then raise exception 'Payment amount exceeds invoice balance' using errcode='22023'; end if;
 select * into v_project from public.reevizit_projects where id=v_invoice.project_id;
 v_reference:='RVZPAY-'||replace(gen_random_uuid()::text,'-','');
 insert into public.reevizit_payment_attempts(invoice_id,provider,provider_reference,idempotency_key,currency,amount,status,expires_at,created_by)
 values(p_invoice_id,'paystack',v_reference,p_idempotency_key,'NGN',p_amount,'created',now()+interval '24 hours',p_actor_user_id)
 returning * into v_attempt;
 return jsonb_build_object('attempt',to_jsonb(v_attempt),'email',v_project.client_email,'reused',false);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_create_paystack_refund(p_payment_id uuid, p_amount numeric, p_reason text, p_actor_user_id uuid, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_payment public.reevizit_payments;v_refund public.reevizit_refunds;v_reserved numeric(18,2);
begin
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2)
  or length(btrim(coalesce(p_reason,''))) not between 3 and 1000
  or length(coalesce(p_idempotency_key,'')) not between 16 and 128 then
  raise exception 'Invalid refund details or idempotency key' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('refund-idem:'||p_idempotency_key,0));
 select * into v_refund from public.reevizit_refunds where idempotency_key=p_idempotency_key;
 if found then
  if v_refund.payment_id<>p_payment_id or v_refund.amount<>p_amount then
   raise exception 'Refund idempotency key is already assigned to another request' using errcode='23505';
  end if;
  select * into v_payment from public.reevizit_payments where id=p_payment_id;
  return jsonb_build_object('refund',to_jsonb(v_refund),'transaction_reference',v_payment.provider_reference,
   'transaction_id',v_payment.provider_transaction_id,'currency',v_payment.currency,'reused',true);
 end if;
 select * into v_payment from public.reevizit_payments where id=p_payment_id for update;
 if not found or v_payment.provider<>'paystack' or v_payment.status not in ('confirmed','refunded_partially')
  or v_payment.currency<>'NGN' or v_payment.amount_applied<=0 then
  raise exception 'Payment is not eligible for a Paystack refund' using errcode='23514';
 end if;
 if v_payment.consultation_id is not null then
  raise exception 'Consultation commitment refund requests require manual review and are not available in the invoice refund workflow' using errcode='23514';
 end if;
 select coalesce(sum(amount),0) into v_reserved from public.reevizit_refunds
 where payment_id=p_payment_id and status in ('requested','processing','succeeded');
 if p_amount>v_payment.amount_applied-v_reserved then
  raise exception 'Refund exceeds the remaining refundable amount' using errcode='22023';
 end if;
 insert into public.reevizit_refunds(payment_id,invoice_id,provider,provider_refund_reference,idempotency_key,currency,amount,status,reason,requested_by)
 values(v_payment.id,v_payment.invoice_id,'paystack','RVZRFND-'||replace(gen_random_uuid()::text,'-',''),p_idempotency_key,'NGN',p_amount,'requested',btrim(p_reason),p_actor_user_id)
 returning * into v_refund;
 return jsonb_build_object('refund',to_jsonb(v_refund),'transaction_reference',v_payment.provider_reference,
  'transaction_id',v_payment.provider_transaction_id,'currency',v_payment.currency,'reused',false);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_create_project_from_quote(p_quote_id uuid, p_title text, p_target_date date, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_quote public.reevizit_quotes; v_project public.reevizit_projects; v_year integer:=extract(year from now())::integer;
begin
 select * into v_quote from public.reevizit_quotes where id=p_quote_id for update;
 if not found or v_quote.status<>'accepted' then raise exception 'Project requires an accepted quote' using errcode='23514'; end if;
 if exists(select 1 from public.reevizit_projects where quote_id=p_quote_id) then raise exception 'A project already exists for this quote' using errcode='23505'; end if;
 if length(btrim(p_title)) not between 2 and 200 then raise exception 'Invalid project title' using errcode='22023'; end if;
 insert into public.reevizit_projects(project_number,quote_id,inquiry_id,client_name,client_email,title,status,target_date,created_by)
 values(public.reevizit_next_document_number('project',v_year),v_quote.id,v_quote.inquiry_id,v_quote.client_name,v_quote.client_email,btrim(p_title),'awaiting_payment',p_target_date,p_actor_user_id)
 returning * into v_project;
 insert into public.reevizit_project_activity(project_id,event_type,to_status,note,actor_user_id)
 values(v_project.id,'project_created','awaiting_payment','Created from accepted quote '||v_quote.quote_number,p_actor_user_id);
 insert into public.reevizit_document_activity(document_type,document_id,event_type,metadata,actor_user_id)
 values('quote',v_quote.id,'project_created',jsonb_build_object('project_id',v_project.id,'project_number',v_project.project_number),p_actor_user_id);
 return to_jsonb(v_project);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_create_project_from_quote_with_consultation(p_quote_id uuid, p_title text, p_target_date date, p_actor_user_id uuid, p_consultation_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_project jsonb; v_project_id uuid; v_credit jsonb;
begin
 v_project:=public.reevizit_admin_create_project_from_quote(p_quote_id,p_title,p_target_date,p_actor_user_id);
 v_project_id:=(v_project->>'id')::uuid;
 if p_consultation_id is not null then
  v_credit:=public.reevizit_admin_apply_consultation_credit(p_consultation_id,v_project_id,p_actor_user_id);
 end if;
 return jsonb_build_object('project',v_project,'consultation_credit',v_credit);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_create_quote(p_inquiry_id uuid, p_client_name text, p_client_email text, p_currency text, p_title text, p_scope text, p_items jsonb, p_actor_user_id uuid, p_valid_until date DEFAULT NULL::date, p_discount numeric DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_quote public.reevizit_quotes;
  v_version public.reevizit_quote_versions;
  v_subtotal numeric(18,2);
  v_year integer := extract(year from now())::integer;
begin
  if length(btrim(p_client_name)) not between 2 and 160 or length(btrim(p_client_email)) not between 3 and 254
     or p_currency not in ('NGN','USD') or length(btrim(p_title)) not between 2 and 200
     or length(btrim(p_scope)) not between 1 and 10000 or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 50 or p_discount < 0 then
    raise exception 'Invalid quote details' using errcode = '22023';
  end if;
  if p_inquiry_id is not null and not exists (
    select 1 from public.reevizit_inquiries where id = p_inquiry_id and status = 'approved'
  ) then
    raise exception 'Quote requires an approved inquiry' using errcode = '23514';
  end if;
  select coalesce(sum((item->>'quantity')::numeric * (item->>'unit_price')::numeric),0)::numeric(18,2)
    into v_subtotal from jsonb_array_elements(p_items) item
    where length(btrim(coalesce(item->>'description',''))) between 1 and 500
      and (item->>'quantity')::numeric > 0 and (item->>'unit_price')::numeric >= 0;
  if v_subtotal <= 0 or p_discount > v_subtotal or exists (
    select 1 from jsonb_array_elements(p_items) item
    where length(btrim(coalesce(item->>'description',''))) not between 1 and 500
      or (item->>'quantity')::numeric <= 0 or (item->>'unit_price')::numeric < 0
  ) then
    raise exception 'Invalid quote line items or totals' using errcode = '22023';
  end if;
  insert into public.reevizit_quotes(quote_number,inquiry_id,client_name,client_email,currency,current_version,status,valid_until,created_by)
  values (public.reevizit_next_document_number('quote',v_year),p_inquiry_id,btrim(p_client_name),lower(btrim(p_client_email)),p_currency,1,'draft',p_valid_until,p_actor_user_id)
  returning * into v_quote;
  insert into public.reevizit_quote_versions(quote_id,version_number,title,scope,subtotal,discount,currency,created_by)
  values (v_quote.id,1,btrim(p_title),btrim(p_scope),v_subtotal,p_discount,p_currency,p_actor_user_id)
  returning * into v_version;
  insert into public.reevizit_quote_version_items(quote_version_id,description,quantity,unit_price,display_order)
  select v_version.id, btrim(item->>'description'), (item->>'quantity')::numeric, (item->>'unit_price')::numeric,
         coalesce((item->>'display_order')::integer,0)
  from jsonb_array_elements(p_items) with ordinality as x(item,ord)
  order by coalesce((item->>'display_order')::integer,ord::integer);
  insert into public.reevizit_document_activity(document_type,document_id,event_type,metadata,actor_user_id)
  values ('quote',v_quote.id,'quote_created',jsonb_build_object('quote_number',v_quote.quote_number,'version',1),p_actor_user_id);
  return jsonb_build_object('quote',to_jsonb(v_quote),'version',to_jsonb(v_version));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_create_quote_full(p_inquiry_id uuid, p_client_name text, p_client_email text, p_currency text, p_title text, p_scope text, p_assumptions text, p_exclusions text, p_estimated_duration text, p_terms text, p_items jsonb, p_actor_user_id uuid, p_valid_until date DEFAULT NULL::date, p_discount numeric DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_quote public.reevizit_quotes; v_version public.reevizit_quote_versions; v_subtotal numeric(18,2); v_year integer:=extract(year from now())::integer;
declare v_client public.reevizit_inquiries;
begin
 if length(btrim(p_client_name)) not between 2 and 160 or length(btrim(p_client_email)) not between 3 and 254
  or p_currency not in ('NGN','USD') or length(btrim(p_title)) not between 2 and 200
  or length(btrim(p_scope)) not between 1 and 10000 or jsonb_typeof(p_items)<>'array'
  or jsonb_array_length(p_items) not between 1 and 50 or p_discount<0
  or (p_assumptions is not null and length(p_assumptions)>5000)
  or (p_exclusions is not null and length(p_exclusions)>5000)
  or (p_estimated_duration is not null and length(p_estimated_duration)>300)
  or (p_terms is not null and length(p_terms)>5000) then raise exception 'Invalid quote details' using errcode='22023'; end if;
 if p_inquiry_id is not null then
  select * into v_client from public.reevizit_inquiries where id=p_inquiry_id and status='approved';
  if not found or lower(btrim(v_client.email))<>lower(btrim(p_client_email)) or lower(btrim(v_client.name))<>lower(btrim(p_client_name)) then
   raise exception 'Quote client must match the approved inquiry' using errcode='23514';
  end if;
 end if;
 select coalesce(sum((item->>'quantity')::numeric*(item->>'unit_price')::numeric),0)::numeric(18,2) into v_subtotal
 from jsonb_array_elements(p_items) item;
 if v_subtotal<=0 or p_discount>v_subtotal or exists(select 1 from jsonb_array_elements(p_items) item
  where length(btrim(coalesce(item->>'description',''))) not between 1 and 500
   or (item->>'quantity')::numeric<=0 or (item->>'unit_price')::numeric<0) then
  raise exception 'Invalid quote line items or totals' using errcode='22023';
 end if;
 insert into public.reevizit_quotes(quote_number,inquiry_id,client_name,client_email,currency,current_version,status,valid_until,created_by)
 values(public.reevizit_next_document_number('quote',v_year),p_inquiry_id,btrim(p_client_name),lower(btrim(p_client_email)),p_currency,1,'draft',p_valid_until,p_actor_user_id)
 returning * into v_quote;
 insert into public.reevizit_quote_versions(quote_id,version_number,title,scope,assumptions,exclusions,estimated_duration,terms,subtotal,discount,currency,created_by)
 values(v_quote.id,1,btrim(p_title),btrim(p_scope),p_assumptions,p_exclusions,p_estimated_duration,p_terms,v_subtotal,p_discount,p_currency,p_actor_user_id)
 returning * into v_version;
 insert into public.reevizit_quote_version_items(quote_version_id,description,quantity,unit_price,display_order)
 select v_version.id,btrim(item->>'description'),(item->>'quantity')::numeric,(item->>'unit_price')::numeric,coalesce((item->>'display_order')::integer,ord::integer)
 from jsonb_array_elements(p_items) with ordinality as x(item,ord);
 insert into public.reevizit_document_activity(document_type,document_id,event_type,metadata,actor_user_id)
 values('quote',v_quote.id,'quote_created',jsonb_build_object('quote_number',v_quote.quote_number,'version',1),p_actor_user_id);
 return jsonb_build_object('quote',to_jsonb(v_quote),'version',to_jsonb(v_version));
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_create_quote_version(p_quote_id uuid, p_title text, p_scope text, p_items jsonb, p_actor_user_id uuid, p_discount numeric DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_quote public.reevizit_quotes;
  v_version public.reevizit_quote_versions;
  v_subtotal numeric(18,2);
  v_next integer;
begin
  select * into v_quote from public.reevizit_quotes where id=p_quote_id for update;
  if not found or v_quote.status in ('accepted','declined','cancelled','superseded') then
    raise exception 'Quote cannot be revised in its current state' using errcode = '23514';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'Invalid quote line items' using errcode = '22023';
  end if;
  select coalesce(sum((item->>'quantity')::numeric * (item->>'unit_price')::numeric),0)::numeric(18,2)
    into v_subtotal from jsonb_array_elements(p_items) item;
  if v_subtotal <= 0 or p_discount < 0 or p_discount > v_subtotal
    or exists(select 1 from jsonb_array_elements(p_items) item where length(btrim(coalesce(item->>'description',''))) not between 1 and 500 or (item->>'quantity')::numeric <= 0 or (item->>'unit_price')::numeric < 0) then
    raise exception 'Invalid quote line items or discount' using errcode = '22023';
  end if;
  v_next := v_quote.current_version + 1;
  insert into public.reevizit_quote_versions(quote_id,version_number,title,scope,subtotal,discount,currency,created_by)
  values (v_quote.id,v_next,btrim(p_title),btrim(p_scope),v_subtotal,p_discount,v_quote.currency,p_actor_user_id)
  returning * into v_version;
  insert into public.reevizit_quote_version_items(quote_version_id,description,quantity,unit_price,display_order)
  select v_version.id,btrim(item->>'description'),(item->>'quantity')::numeric,(item->>'unit_price')::numeric,coalesce((item->>'display_order')::integer,ord::integer)
  from jsonb_array_elements(p_items) with ordinality as x(item,ord);
  update public.reevizit_quotes set current_version=v_next,status='draft',issued_at=null,updated_at=now() where id=v_quote.id;
  insert into public.reevizit_document_activity(document_type,document_id,event_type,metadata,actor_user_id)
  values ('quote',v_quote.id,'quote_version_created',jsonb_build_object('version',v_next),p_actor_user_id);
  return jsonb_build_object('quote_id',v_quote.id,'version',to_jsonb(v_version));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_create_quote_version_full(p_quote_id uuid, p_title text, p_scope text, p_assumptions text, p_exclusions text, p_estimated_duration text, p_terms text, p_items jsonb, p_actor_user_id uuid, p_discount numeric DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_quote public.reevizit_quotes;v_version public.reevizit_quote_versions;v_subtotal numeric(18,2);v_next integer;
begin
 select * into v_quote from public.reevizit_quotes where id=p_quote_id for update;
 if not found or v_quote.status in ('accepted','declined','cancelled','superseded','expired') then raise exception 'Quote cannot be revised in its current state' using errcode='23514'; end if;
 if length(btrim(p_title)) not between 2 and 200 or length(btrim(p_scope)) not between 1 and 10000
  or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 50 or p_discount<0
  or (p_assumptions is not null and length(p_assumptions)>5000) or (p_exclusions is not null and length(p_exclusions)>5000)
  or (p_estimated_duration is not null and length(p_estimated_duration)>300) or (p_terms is not null and length(p_terms)>5000) then
  raise exception 'Invalid quote version' using errcode='22023'; end if;
 select coalesce(sum((item->>'quantity')::numeric*(item->>'unit_price')::numeric),0)::numeric(18,2) into v_subtotal from jsonb_array_elements(p_items) item;
 if v_subtotal<=0 or p_discount>v_subtotal or exists(select 1 from jsonb_array_elements(p_items) item
  where length(btrim(coalesce(item->>'description',''))) not between 1 and 500 or (item->>'quantity')::numeric<=0 or (item->>'unit_price')::numeric<0) then
  raise exception 'Invalid quote version line items' using errcode='22023'; end if;
 v_next:=v_quote.current_version+1;
 insert into public.reevizit_quote_versions(quote_id,version_number,title,scope,assumptions,exclusions,estimated_duration,terms,subtotal,discount,currency,created_by)
 values(v_quote.id,v_next,btrim(p_title),btrim(p_scope),p_assumptions,p_exclusions,p_estimated_duration,p_terms,v_subtotal,p_discount,v_quote.currency,p_actor_user_id)
 returning * into v_version;
 insert into public.reevizit_quote_version_items(quote_version_id,description,quantity,unit_price,display_order)
 select v_version.id,btrim(item->>'description'),(item->>'quantity')::numeric,(item->>'unit_price')::numeric,coalesce((item->>'display_order')::integer,ord::integer)
 from jsonb_array_elements(p_items) with ordinality as x(item,ord);
 update public.reevizit_quotes set current_version=v_next,status='draft',issued_at=null,updated_at=now() where id=v_quote.id;
 insert into public.reevizit_document_activity(document_type,document_id,event_type,metadata,actor_user_id)
 values('quote',v_quote.id,'quote_version_created',jsonb_build_object('version',v_next),p_actor_user_id);
 return jsonb_build_object('quote_id',v_quote.id,'version',to_jsonb(v_version));
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_expire_quotes(p_actor_user_id uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_count integer;
begin
 with expired as (
  update public.reevizit_quotes set status='expired',updated_at=now()
  where status='issued' and valid_until is not null and valid_until < current_date
  returning id,quote_number
 )
 insert into public.reevizit_document_activity(document_type,document_id,event_type,metadata,actor_user_id)
 select 'quote',id,'quote_expired',jsonb_build_object('quote_number',quote_number),p_actor_user_id from expired;
 get diagnostics v_count = row_count;
 return v_count;
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_fail_paystack_attempt(p_attempt_id uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 update public.reevizit_payment_attempts
 set status='failed',provider_payload=jsonb_build_object('initialization_error',left(coalesce(p_reason,'Provider initialization failed'),300)),updated_at=now()
 where id=p_attempt_id and status='created';
 update public.reevizit_consultations c
 set payment_status='failed',updated_at=now()
 from public.reevizit_payment_attempts a
 where a.id=p_attempt_id and a.consultation_id=c.id and c.payment_status='pending';
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_finalize_paystack_attempt(p_attempt_id uuid, p_checkout_url text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_attempt public.reevizit_payment_attempts;
begin
 select * into v_attempt from public.reevizit_payment_attempts where id=p_attempt_id for update;
 if not found or v_attempt.provider<>'paystack' or v_attempt.status<>'created' or v_attempt.expires_at<=now()
  or p_checkout_url !~ '^https://checkout\.paystack\.com/[A-Za-z0-9]+' then
  raise exception 'Payment attempt cannot be finalized' using errcode='23514';
 end if;
 update public.reevizit_payment_attempts set status='pending',checkout_url=p_checkout_url,updated_at=now()
 where id=p_attempt_id returning * into v_attempt;
 insert into public.reevizit_payment_links(invoice_id,consultation_id,attempt_id,provider,currency,amount,status,expires_at)
 values(v_attempt.invoice_id,v_attempt.consultation_id,v_attempt.id,'paystack','NGN',v_attempt.amount,'active',v_attempt.expires_at);
 return to_jsonb(v_attempt);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_finance_summary(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with currencies as (select unnest(array['NGN','USD']::text[]) currency),
invoice_payments as (
 select currency,sum(amount_applied) received from public.reevizit_payments
 where invoice_id is not null and status in ('confirmed','exception_review')
 and received_at>=p_from and received_at<p_to group by currency
),
consultation_payments as (
 select currency,sum(amount_applied) received from public.reevizit_payments
 where consultation_id is not null and status='confirmed'
 and received_at>=p_from and received_at<p_to group by currency
),
payments as (
 select currency,sum(received) received from (
  select * from invoice_payments union all select * from consultation_payments
 ) all_payments group by currency
),
refunds as (
 select currency,sum(amount) refunded from public.reevizit_refunds
 where status='succeeded' and resolved_at>=p_from and resolved_at<p_to group by currency
),
expenses as (
 select currency,sum(amount) spent from public.reevizit_expenses
 where incurred_at>=p_from::date and incurred_at<p_to::date group by currency
),
outstanding as (
 select currency,sum(greatest(total-amount_paid,0)) due from public.reevizit_invoices
 where status in ('issued','partially_paid','overdue') group by currency
)
select jsonb_build_object('from',p_from,'to',p_to,'currencies',
 jsonb_agg(jsonb_build_object('currency',c.currency,'received',coalesce(p.received,0),
 'refunded',coalesce(r.refunded,0),'expenses',coalesce(e.spent,0),
 'net_recorded_cash',coalesce(p.received,0)-coalesce(r.refunded,0)-coalesce(e.spent,0),
 'outstanding',coalesce(o.due,0)))
) from currencies c left join payments p using(currency)
left join refunds r using(currency) left join expenses e using(currency)
left join outstanding o using(currency);
$function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_financial_reconciliation()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with
payment_totals as (
 select invoice_id,currency,sum(amount_applied)::numeric(18,2) applied
 from public.reevizit_payments group by invoice_id,currency
),
refund_totals as (
 select invoice_id,currency,sum(amount)::numeric(18,2) refunded
 from public.reevizit_refunds where status='succeeded' group by invoice_id,currency
),
receipt_totals as (
 select invoice_id,currency,sum(amount)::numeric(18,2) receipted,count(*)::integer receipt_count
 from public.reevizit_receipts group by invoice_id,currency
),
invoice_checks as (
 select i.id,i.invoice_number,i.currency,i.total,i.amount_paid,
  coalesce(p.applied,0)::numeric(18,2) payment_applied,
  coalesce(r.refunded,0)::numeric(18,2) refunds_succeeded,
  (coalesce(p.applied,0)-coalesce(r.refunded,0))::numeric(18,2) expected_amount_paid,
  coalesce(rc.receipted,0)::numeric(18,2) receipt_total,coalesce(rc.receipt_count,0) receipt_count
 from public.reevizit_invoices i
 left join payment_totals p on p.invoice_id=i.id and p.currency=i.currency
 left join refund_totals r on r.invoice_id=i.id and r.currency=i.currency
 left join receipt_totals rc on rc.invoice_id=i.id and rc.currency=i.currency
),
consultation_payment_totals as (
 select consultation_id,sum(amount_applied) filter(where status='confirmed')::numeric(18,2) applied_payments
 from public.reevizit_payments where consultation_id is not null group by consultation_id
),
consultation_receipt_totals as (
 select consultation_id,sum(amount)::numeric(18,2) issued_receipts
 from public.reevizit_receipts where consultation_id is not null group by consultation_id
),
consultation_checks as (
 select c.id,c.reference,c.commitment_fee_ngn,c.payment_status,c.credit_status,
  coalesce(p.applied_payments,0)::numeric(18,2) applied_payments,
  coalesce(r.issued_receipts,0)::numeric(18,2) issued_receipts
 from public.reevizit_consultations c
 left join consultation_payment_totals p on p.consultation_id=c.id
 left join consultation_receipt_totals r on r.consultation_id=c.id
),
discrepancies as (
 select 'invoice_balance_mismatch'::text type,id entity_id,invoice_number reference,currency,
  amount_paid recorded_amount,expected_amount_paid expected_amount,
  'Invoice amount_paid does not equal applied payments less successful refunds.'::text detail
 from invoice_checks where abs(amount_paid-expected_amount_paid)>0.01
 union all
 select 'receipt_total_mismatch',id,invoice_number,currency,receipt_total,payment_applied,
  'Receipt totals do not equal the original applied payment amounts.'
 from invoice_checks where abs(receipt_total-payment_applied)>0.01
 union all
 select 'invoice_overpaid',id,invoice_number,currency,amount_paid,total,
  'Recorded invoice payments exceed the invoice total.'
 from invoice_checks where amount_paid-total>0.01
 union all
 select 'consultation_receipt_mismatch',id,reference,'NGN',issued_receipts,applied_payments,
  'Consultation commitment receipts do not match verified applied payments.'
 from consultation_checks where abs(issued_receipts-applied_payments)>0.01
 union all
 select 'paid_consultation_missing_receipt',id,reference,'NGN',applied_payments,commitment_fee_ngn,
  'A consultation marked paid has no matching official receipt.'
 from consultation_checks where payment_status='paid' and (issued_receipts<=0 or abs(issued_receipts-applied_payments)>0.01)
),
refund_overages as (
 select p.id payment_id,p.provider_reference,p.currency,p.amount_applied,
  coalesce(sum(r.amount) filter(where r.status='succeeded'),0)::numeric(18,2) refunded
 from public.reevizit_payments p left join public.reevizit_refunds r on r.payment_id=p.id
 group by p.id,p.provider_reference,p.currency,p.amount_applied
 having coalesce(sum(r.amount) filter(where r.status='succeeded'),0)-p.amount_applied>0.01
),
unresolved as (select count(*)::integer count from public.reevizit_payment_exceptions where status='open'),
pending_refunds as (select count(*)::integer count from public.reevizit_refunds where status in ('requested','processing')),
review_events as (select count(*)::integer count from public.reevizit_payment_events where processing_status not in ('processed','ignored')),
totals as (
 select
  (select count(*)::integer from public.reevizit_invoices) invoices,
  (select count(*)::integer from public.reevizit_payments) payments,
  (select count(*)::integer from public.reevizit_refunds) refunds,
  (select count(*)::integer from public.reevizit_receipts) receipts,
  (select count(*)::integer from public.reevizit_payment_events) events,
  (select count(*)::integer from public.reevizit_expenses) expenses,
  (select count(*)::integer from public.reevizit_consultations) consultations
),
all_discrepancies as (
 select coalesce(jsonb_agg(to_jsonb(d) order by d.type,d.reference),'[]'::jsonb) items from discrepancies d
),
refund_discrepancies as (
 select coalesce(jsonb_agg(jsonb_build_object('type','refund_exceeds_applied_payment','entity_id',payment_id,
  'reference',provider_reference,'currency',currency,'recorded_amount',refunded,'expected_amount',amount_applied,
  'detail','Successful refunds exceed the amount applied from this payment.') order by provider_reference),'[]'::jsonb) items
 from refund_overages
),
combined as (select (select items from all_discrepancies)||(select items from refund_discrepancies) items)
select jsonb_build_object(
 'generated_at',now(),
 'status',case when (totals.invoices+totals.payments+totals.refunds+totals.receipts+totals.events+totals.expenses+totals.consultations)=0 then 'no_activity'
  when jsonb_array_length(combined.items)>0 or unresolved.count>0 or pending_refunds.count>0 or review_events.count>0 then 'needs_review'
  else 'reconciled' end,
 'summary',jsonb_build_object('invoices',totals.invoices,'payments',totals.payments,'refunds',totals.refunds,
  'receipts',totals.receipts,'consultations',totals.consultations,'webhook_events',totals.events,'expenses',totals.expenses,
  'discrepancies',jsonb_array_length(combined.items),'open_payment_exceptions',unresolved.count,
  'pending_refunds',pending_refunds.count,'webhook_events_needing_review',review_events.count),
 'discrepancies',combined.items
)
from totals,unresolved,pending_refunds,review_events,combined;
$function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_issue_invoice(p_invoice_id uuid, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_invoice public.reevizit_invoices;
begin
 select * into v_invoice from public.reevizit_invoices where id=p_invoice_id for update;
 if not found or v_invoice.status<>'draft' then raise exception 'Only a draft invoice can be issued' using errcode='23514'; end if;
 update public.reevizit_invoices set status='issued',issued_at=now(),updated_at=now() where id=p_invoice_id returning * into v_invoice;
 insert into public.reevizit_document_activity(document_type,document_id,event_type,metadata,actor_user_id)
 values('invoice',p_invoice_id,'invoice_issued',jsonb_build_object('invoice_number',v_invoice.invoice_number),p_actor_user_id);
 return to_jsonb(v_invoice);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_issue_quote(p_quote_id uuid, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_quote public.reevizit_quotes; v_version public.reevizit_quote_versions;
begin
 select * into v_quote from public.reevizit_quotes where id=p_quote_id for update;
 if not found or v_quote.status not in ('draft','issued') then raise exception 'Quote cannot be issued in its current state' using errcode='23514'; end if;
 select * into v_version from public.reevizit_quote_versions where quote_id=p_quote_id and version_number=v_quote.current_version;
 if not found then raise exception 'Current quote version is missing' using errcode='23514'; end if;
 update public.reevizit_quotes set status='issued',issued_at=now(),updated_at=now() where id=p_quote_id returning * into v_quote;
 insert into public.reevizit_document_activity(document_type,document_id,event_type,metadata,actor_user_id)
 values('quote',p_quote_id,'quote_issued',jsonb_build_object('version',v_quote.current_version),p_actor_user_id);
 return to_jsonb(v_quote);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_record_client_acceptance(p_project_id uuid, p_note text, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_project public.reevizit_projects;
begin
 if p_note is not null and length(p_note)>2000 then raise exception 'Acceptance note is too long' using errcode='22023'; end if;
 update public.reevizit_projects set client_accepted_at=coalesce(client_accepted_at,now()),
 support_starts_at=coalesce(support_starts_at,now()),updated_at=now()
 where id=p_project_id returning * into v_project;
 if not found then raise exception 'Project not found' using errcode='P0002'; end if;
 insert into public.reevizit_project_activity(project_id,event_type,note,actor_user_id)
 values(p_project_id,'client_acceptance_recorded',p_note,p_actor_user_id);
 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'project.client_acceptance_recorded','project',p_project_id,jsonb_build_object('note',p_note));
 return to_jsonb(v_project);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_record_fx_rate(p_rate numeric, p_source text, p_observed_at timestamp with time zone, p_is_override boolean, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_rate public.reevizit_exchange_rates;
begin
 if p_rate is null or p_rate<=0 or p_rate>10000000 or p_rate<>round(p_rate,8)
  or length(btrim(coalesce(p_source,''))) not between 2 and 120 or p_observed_at is null
  or p_observed_at>now()+interval '5 minutes' then
  raise exception 'Invalid FX rate record' using errcode='22023';
 end if;
 insert into public.reevizit_exchange_rates(base_currency,quote_currency,rate,source,observed_at,is_admin_override,recorded_by)
 values('USD','NGN',p_rate,btrim(p_source),p_observed_at,coalesce(p_is_override,false),p_actor_user_id)
 returning * into v_rate;
 insert into public.reevizit_financial_activity(entity_type,entity_id,event_type,metadata,actor_user_id)
 values('exchange_rate',v_rate.id,'fx_rate_recorded',jsonb_build_object('rate',p_rate,'source',p_source,'observed_at',p_observed_at,'override',p_is_override),p_actor_user_id);
 return to_jsonb(v_rate);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_record_quote_decision(p_quote_id uuid, p_decision text, p_channel text, p_note text, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_quote public.reevizit_quotes;
begin
 if p_decision not in ('accepted','declined') or p_channel not in ('whatsapp','email','other')
   or (p_note is not null and length(p_note)>2000) then raise exception 'Invalid quote decision' using errcode='22023'; end if;
 select * into v_quote from public.reevizit_quotes where id=p_quote_id for update;
 if not found or v_quote.status <> 'issued' then raise exception 'Only an issued quote can receive a decision' using errcode='23514'; end if;
 if v_quote.valid_until is not null and v_quote.valid_until < current_date then
   update public.reevizit_quotes set status='expired',updated_at=now() where id=p_quote_id returning * into v_quote;
   insert into public.reevizit_document_activity(document_type,document_id,event_type,metadata,actor_user_id)
   values('quote',p_quote_id,'quote_expired',jsonb_build_object('quote_number',v_quote.quote_number),p_actor_user_id);
   return jsonb_build_object('expired',true,'quote',to_jsonb(v_quote));
 end if;
 update public.reevizit_quotes set status=p_decision,
 accepted_at=case when p_decision='accepted' then now() else accepted_at end,
 accepted_via=p_channel,acceptance_note=p_note,updated_at=now()
 where id=p_quote_id returning * into v_quote;
 insert into public.reevizit_document_activity(document_type,document_id,event_type,metadata,actor_user_id)
 values('quote',p_quote_id,'quote_'||p_decision,jsonb_build_object('channel',p_channel,'note',p_note,'version',v_quote.current_version),p_actor_user_id);
 return to_jsonb(v_quote);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_resolve_payment_exception(p_exception_id uuid, p_status text, p_note text, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_exception public.reevizit_payment_exceptions;
begin
 if p_status not in ('resolved','dismissed') or length(coalesce(p_note,'')) not between 1 and 2000 then
  raise exception 'A resolution status and note are required' using errcode='22023';
 end if;
 update public.reevizit_payment_exceptions set status=p_status,note=left(coalesce(note,'')||E'\n'||btrim(p_note),4000),
  resolved_by=p_actor_user_id,resolved_at=now() where id=p_exception_id and status in ('open','reviewing')
 returning * into v_exception;
 if not found then raise exception 'Open payment exception not found' using errcode='P0002'; end if;
 insert into public.reevizit_financial_activity(entity_type,entity_id,event_type,metadata,actor_user_id)
 values('payment_exception',v_exception.id,'exception_'||p_status,jsonb_build_object('payment_id',v_exception.payment_id,'exception_type',v_exception.exception_type,'note',p_note),p_actor_user_id);
 return to_jsonb(v_exception);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_set_deliverable_links(p_project_id uuid, p_links jsonb, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_project public.reevizit_projects;
begin
 if jsonb_typeof(p_links)<>'array' or jsonb_array_length(p_links)>30 or exists(
  select 1 from jsonb_array_elements(p_links) x
  where jsonb_typeof(x)<>'object'
    or length(btrim(coalesce(x->>'label',''))) not between 1 and 120
    or coalesce(x->>'url','') !~ '^https://'
    or length(x->>'url')>2048
 ) then raise exception 'Provide up to 30 labelled HTTPS deliverable links' using errcode='22023'; end if;
 update public.reevizit_projects set deliverable_links=p_links,updated_at=now()
 where id=p_project_id returning * into v_project;
 if not found then raise exception 'Project not found' using errcode='P0002'; end if;
 insert into public.reevizit_project_activity(project_id,event_type,metadata,actor_user_id)
 values(p_project_id,'deliverable_links_updated',jsonb_build_object('count',jsonb_array_length(p_links)),p_actor_user_id);
 return to_jsonb(v_project);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_update_draft_invoice(p_invoice_id uuid, p_due_date date, p_notes text, p_items jsonb, p_discount numeric, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_invoice public.reevizit_invoices; v_subtotal numeric(18,2);
begin
 select * into v_invoice from public.reevizit_invoices where id=p_invoice_id for update;
 if not found or v_invoice.status<>'draft' then raise exception 'Only a draft invoice can be edited' using errcode='23514'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 50
  or p_discount<0 or (p_notes is not null and length(p_notes)>3000) then raise exception 'Invalid invoice update' using errcode='22023'; end if;
 select coalesce(sum((item->>'quantity')::numeric*(item->>'unit_price')::numeric),0)::numeric(18,2)
 into v_subtotal from jsonb_array_elements(p_items) item;
 if v_subtotal<=0 or p_discount>v_subtotal or exists(
  select 1 from jsonb_array_elements(p_items) item
  where length(btrim(coalesce(item->>'description',''))) not between 1 and 500
  or (item->>'quantity')::numeric<=0 or (item->>'unit_price')::numeric<0
 ) then raise exception 'Invalid invoice line items or discount' using errcode='22023'; end if;
 delete from public.reevizit_invoice_items where invoice_id=p_invoice_id;
 insert into public.reevizit_invoice_items(invoice_id,description,quantity,unit_price,display_order)
 select p_invoice_id,btrim(item->>'description'),(item->>'quantity')::numeric,(item->>'unit_price')::numeric,coalesce((item->>'display_order')::integer,ord::integer)
 from jsonb_array_elements(p_items) with ordinality as x(item,ord);
 update public.reevizit_invoices set subtotal=v_subtotal,discount=p_discount,due_date=p_due_date,notes=p_notes,updated_at=now()
 where id=p_invoice_id returning * into v_invoice;
 insert into public.reevizit_document_activity(document_type,document_id,event_type,metadata,actor_user_id)
 values('invoice',p_invoice_id,'invoice_draft_updated',jsonb_build_object('subtotal',v_subtotal,'discount',p_discount),p_actor_user_id);
 return jsonb_build_object('invoice',to_jsonb(v_invoice));
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_update_inquiry_status(p_inquiry_id uuid, p_status text, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_current_status text;
  v_updated public.reevizit_inquiries%rowtype;
begin
  if p_status not in ('approved', 'declined', 'converted', 'closed') then
    raise exception 'Invalid target status' using errcode = '22023';
  end if;

  select status into v_current_status
  from public.reevizit_inquiries
  where id = p_inquiry_id
  for update;

  if not found then
    raise exception 'Inquiry not found' using errcode = 'P0002';
  end if;

  if not (
    (v_current_status = 'pending_review' and p_status in ('approved','declined')) or
    (v_current_status = 'approved' and p_status in ('converted','closed')) or
    (v_current_status = 'declined' and p_status = 'closed') or
    (v_current_status = 'converted' and p_status = 'closed')
  ) then
    raise exception 'Status transition is not allowed' using errcode = '22023';
  end if;

  update public.reevizit_inquiries
  set status = p_status, updated_at = now()
  where id = p_inquiry_id
  returning * into v_updated;

  insert into public.reevizit_inquiry_activity (inquiry_id, event_type, from_status, to_status, actor_user_id)
  values (p_inquiry_id, 'status_changed', v_current_status, p_status, p_actor_user_id);

  insert into public.reevizit_audit_log (actor_user_id, action, entity_type, entity_id, metadata)
  values (p_actor_user_id, 'inquiry.status_changed', 'inquiry', p_inquiry_id::text,
    jsonb_build_object('from', v_current_status, 'to', p_status));

  return jsonb_build_object('id', v_updated.id, 'reference', v_updated.reference, 'status', v_updated.status, 'updated_at', v_updated.updated_at);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_update_milestone(p_milestone_id uuid, p_status text, p_target_date date, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_item public.reevizit_project_milestones;
begin
 if p_status not in ('pending','in_progress','awaiting_review','approved','blocked','cancelled') then raise exception 'Invalid milestone status' using errcode='22023'; end if;
 update public.reevizit_project_milestones set status=p_status,target_date=p_target_date,
 completed_at=case when p_status='approved' then coalesce(completed_at,now()) else null end,updated_at=now()
 where id=p_milestone_id returning * into v_item;
 if not found then raise exception 'Milestone not found' using errcode='P0002'; end if;
 insert into public.reevizit_project_activity(project_id,event_type,note,metadata,actor_user_id)
 values(v_item.project_id,'milestone_updated',v_item.title,jsonb_build_object('milestone_id',v_item.id,'status',p_status),p_actor_user_id);
 return to_jsonb(v_item);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_update_paystack_refund(p_refund_id uuid, p_provider_refund_id text, p_status text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_refund public.reevizit_refunds;
begin
 if p_status not in ('processing','failed') then
  raise exception 'Invalid provider refund status' using errcode='22023';
 end if;
 update public.reevizit_refunds
 set provider_refund_id=coalesce(nullif(p_provider_refund_id,''),provider_refund_id),
  status=case when status in ('succeeded','failed') then status else p_status end,
  resolved_by=case when p_status='failed' then coalesce(resolved_by,requested_by) else resolved_by end,
  resolved_at=case when p_status='failed' then coalesce(resolved_at,now()) else resolved_at end
 where id=p_refund_id and status in ('requested','processing','succeeded','failed')
 returning * into v_refund;
 if not found then raise exception 'Refund request not found' using errcode='P0002'; end if;
 return to_jsonb(v_refund);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_admin_update_project_status(p_project_id uuid, p_status text, p_note text, p_actor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_project public.reevizit_projects; v_previous text; v_allowed boolean:=false;
begin
 if p_status not in ('awaiting_payment','in_progress','awaiting_client_review','final_payment','deliverables_released','completed','cancelled_pending_review')
   or (p_note is not null and length(p_note)>2000) then raise exception 'Invalid project update' using errcode='22023'; end if;
 select * into v_project from public.reevizit_projects where id=p_project_id for update;
 if not found then raise exception 'Project not found' using errcode='P0002'; end if;
 v_previous:=v_project.status;
 v_allowed := p_status=v_previous or
  (v_previous='awaiting_payment' and p_status in ('in_progress','cancelled_pending_review')) or
  (v_previous='in_progress' and p_status in ('awaiting_client_review','cancelled_pending_review')) or
  (v_previous='awaiting_client_review' and p_status in ('in_progress','final_payment','cancelled_pending_review')) or
  (v_previous='final_payment' and p_status in ('deliverables_released','cancelled_pending_review')) or
  (v_previous='deliverables_released' and p_status='completed') or
  (v_previous='cancelled_pending_review' and p_status in ('awaiting_payment','in_progress','awaiting_client_review','final_payment'));
 if not v_allowed then raise exception 'Project status transition is not allowed' using errcode='23514'; end if;
 if p_status='deliverables_released' and v_project.client_accepted_at is null then
   raise exception 'Record explicit client acceptance before releasing deliverables' using errcode='23514';
 end if;
 update public.reevizit_projects set status=p_status,updated_at=now() where id=p_project_id returning * into v_project;
 insert into public.reevizit_project_activity(project_id,event_type,from_status,to_status,note,actor_user_id)
 values(p_project_id,'status_changed',v_previous,p_status,p_note,p_actor_user_id);
 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'project.status_changed','project',p_project_id,jsonb_build_object('from_status',v_previous,'to_status',p_status,'note',p_note));
 return to_jsonb(v_project);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_expire_payment_links()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_count integer;
begin
 update public.reevizit_payment_links set status='expired'
 where status='active' and expires_at<=now();
 get diagnostics v_count=row_count;
 update public.reevizit_payment_attempts a set status='expired',updated_at=now()
 where status in ('created','pending') and expires_at<=now();
 return v_count;
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_next_document_number(p_document_type text, p_year integer)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_number integer; v_prefix text;
begin
  if p_document_type not in ('quote','invoice','project') or p_year < 2020 or p_year > 2200 then
    raise exception 'Invalid document numbering request' using errcode = '22023';
  end if;
  insert into public.reevizit_document_counters(document_type, document_year, last_number)
  values (p_document_type, p_year, 1)
  on conflict (document_type, document_year)
  do update set last_number = public.reevizit_document_counters.last_number + 1
  returning last_number into v_number;
  v_prefix := case p_document_type when 'quote' then 'QT-' when 'invoice' then 'INV-' else 'PRJ-' end;
  return v_prefix || p_year::text || '-' || lpad(v_number::text, 4, '0');
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reevizit_process_paystack_event(p_event_id text, p_event_type text, p_payload_hash text, p_reference text, p_transaction_id text, p_amount numeric, p_currency text, p_received_at timestamp with time zone, p_success boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 v_attempt public.reevizit_payment_attempts;
 v_invoice public.reevizit_invoices;
 v_consultation public.reevizit_consultations;
 v_existing public.reevizit_payments;
 v_payment public.reevizit_payments;
 v_receipt public.reevizit_receipts;
 v_due numeric(18,2);
 v_applied numeric(18,2):=0;
 v_exception text;
 v_status text;
 v_event_count integer;
begin
 if length(coalesce(p_event_id,'')) not between 1 and 200 or length(coalesce(p_payload_hash,''))<>64
  or length(coalesce(p_reference,'')) not between 1 and 200 or p_amount is null or p_amount<=0
  or p_amount<>round(p_amount,2) then raise exception 'Invalid webhook event envelope' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('paystack-event:'||p_event_id,0));
 if exists(select 1 from public.reevizit_payment_events where provider='paystack' and provider_event_id=p_event_id)
  then return jsonb_build_object('status','duplicate_event'); end if;
 select * into v_attempt from public.reevizit_payment_attempts where provider_reference=p_reference and provider='paystack' for update;
 if not found then
  insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
  values('paystack',p_event_id,p_event_type,true,p_payload_hash,'ignored',now());
  insert into public.reevizit_payment_exceptions(exception_type,status,note,currency)
  values('unmatched','open','Verified Paystack event did not match a known payment reference.',p_currency);
  return jsonb_build_object('status','ignored');
 end if;
 perform pg_advisory_xact_lock(hashtextextended('paystack-tx:'||coalesce(p_transaction_id,''),0));
 select * into v_existing from public.reevizit_payments
 where provider='paystack' and (provider_transaction_id=p_transaction_id or provider_reference=p_reference) limit 1;
 if not p_success then
  update public.reevizit_payment_links set failed_attempts=least(failed_attempts+1,3),
   failure_reason=left(coalesce(p_event_type,'Payment failed'),200),
   status=case when failed_attempts+1>=3 then 'expired' else status end
  where attempt_id=v_attempt.id and status='active';
  select failed_attempts into v_event_count from public.reevizit_payment_links where attempt_id=v_attempt.id;
  update public.reevizit_payment_attempts set status=case when coalesce(v_event_count,0)>=3 then 'expired' else 'pending' end,updated_at=now()
  where id=v_attempt.id;
  insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
  values('paystack',p_event_id,p_event_type,true,p_payload_hash,'processed',now());
  -- A failed charge is not a forfeiture. Keep the paid-commitment workflow pending so the client can retry.
  return jsonb_build_object('status',case when coalesce(v_event_count,0)>=3 then 'expired' else 'failed_attempt' end,
   'failed_attempts',coalesce(v_event_count,0));
 end if;
 if v_existing.id is not null then
  insert into public.reevizit_payment_exceptions(invoice_id,payment_id,attempt_id,exception_type,status,amount_difference,currency,note)
  values(v_attempt.invoice_id,v_existing.id,v_attempt.id,'duplicate','open',p_amount,p_currency,'Provider transaction or reference was already recorded.');
  update public.reevizit_payment_attempts set status='review_required',updated_at=now() where id=v_attempt.id;
  insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
  values('paystack',p_event_id,p_event_type,true,p_payload_hash,'review_required',now());
  return jsonb_build_object('status','duplicate_payment');
 end if;

 if v_attempt.consultation_id is not null then
  select * into v_consultation from public.reevizit_consultations where id=v_attempt.consultation_id for update;
  if not found then raise exception 'Consultation commitment not found' using errcode='23503'; end if;
  if p_currency<>'NGN' or v_attempt.currency<>'NGN' then v_exception:='wrong_currency';
  elsif v_attempt.status not in ('pending','created') or v_attempt.expires_at<=coalesce(p_received_at,now()) then v_exception:='expired_invoice';
  elsif p_amount<v_attempt.amount then v_exception:='underpayment';
  elsif p_amount>v_attempt.amount then v_exception:='overpayment';
  elsif v_consultation.payment_status<>'pending' then v_exception:='duplicate';
  end if;
  v_applied:=case when v_exception is null then p_amount else 0 end;
  v_status:=case when v_exception is null then 'confirmed' else 'exception_review' end;
  insert into public.reevizit_payments(invoice_id,consultation_id,attempt_id,provider,provider_transaction_id,provider_reference,currency,amount_received,amount_applied,status,received_at,raw_event_id)
  values(null,v_consultation.id,v_attempt.id,'paystack',p_transaction_id,p_reference,'NGN',p_amount,v_applied,v_status,coalesce(p_received_at,now()),p_event_id)
  returning * into v_payment;
  update public.reevizit_payment_attempts set status=case when v_exception='underpayment' then 'underpaid'
    when v_exception='overpayment' then 'overpaid' when v_exception is null then 'succeeded' else 'review_required' end,updated_at=now()
  where id=v_attempt.id;
  update public.reevizit_consultations set payment_status=case when v_exception is null then 'paid' else 'review_required' end,
    credit_status=case when v_exception is null then 'available' else 'pending' end,
    paid_at=case when v_exception is null then coalesce(p_received_at,now()) else null end,
    updated_at=now() where id=v_consultation.id;
  if v_exception is null then
   insert into public.reevizit_receipts(receipt_number,payment_id,invoice_id,consultation_id,currency,amount)
   values('RCT-'||to_char(coalesce(p_received_at,now()),'YYYY')||'-'||lpad(nextval('public.reevizit_receipt_ref_seq')::text,6,'0'),
    v_payment.id,null,v_consultation.id,'NGN',p_amount) returning * into v_receipt;
  else
   insert into public.reevizit_payment_exceptions(invoice_id,payment_id,attempt_id,exception_type,status,amount_difference,currency,note)
   values(null,v_payment.id,v_attempt.id,v_exception,'open',
    case when v_exception='underpayment' then v_attempt.amount-p_amount when v_exception='overpayment' then p_amount-v_attempt.amount else null end,
    p_currency,'Consultation commitment payment captured and requires administrator review.');
  end if;
  insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
  values('paystack',p_event_id,p_event_type,true,p_payload_hash,case when v_exception is null then 'processed' else 'review_required' end,now());
  insert into public.reevizit_financial_activity(entity_type,entity_id,event_type,metadata)
  values('consultation',v_consultation.id,case when v_exception is null then 'commitment_payment_confirmed' else 'commitment_payment_exception' end,
    jsonb_build_object('payment_id',v_payment.id,'amount_received',p_amount,'amount_credited_usd',v_consultation.commitment_fee_usd,'currency',p_currency,'exception',v_exception));
  return jsonb_build_object('status',v_status,'payment_id',v_payment.id,'receipt',case when v_receipt.id is null then null else to_jsonb(v_receipt) end,'exception',v_exception);
 end if;

 select * into v_invoice from public.reevizit_invoices where id=v_attempt.invoice_id for update;
 if p_currency<>'NGN' or v_attempt.currency<>'NGN' or v_invoice.currency<>'NGN' then v_exception:='wrong_currency';
 elsif v_attempt.status not in ('pending','created') or v_attempt.expires_at<=coalesce(p_received_at,now()) then v_exception:='expired_invoice';
 elsif p_amount<v_attempt.amount then v_exception:='underpayment';
 elsif p_amount>v_attempt.amount then v_exception:='overpayment';
 elsif v_invoice.status not in ('issued','partially_paid','overdue') then v_exception:='cancelled_invoice'; end if;
 v_due:=greatest(v_invoice.total-v_invoice.amount_paid,0);
 if v_exception is null then v_applied:=least(p_amount,v_due); if v_applied<p_amount then v_exception:='overpayment'; end if;
 elsif v_exception='overpayment' then v_applied:=least(p_amount,v_attempt.amount,v_due); else v_applied:=0; end if;
 v_status:=case when v_exception is null then 'confirmed' else 'exception_review' end;
 insert into public.reevizit_payments(invoice_id,consultation_id,attempt_id,provider,provider_transaction_id,provider_reference,currency,amount_received,amount_applied,status,received_at,raw_event_id)
 values(v_attempt.invoice_id,null,v_attempt.id,'paystack',p_transaction_id,p_reference,'NGN',p_amount,v_applied,v_status,coalesce(p_received_at,now()),p_event_id)
 returning * into v_payment;
 if v_applied>0 then
  update public.reevizit_invoices set amount_paid=amount_paid+v_applied,status=case when amount_paid+v_applied>=total then 'paid' else 'partially_paid' end,updated_at=now()
  where id=v_invoice.id;
  insert into public.reevizit_receipts(receipt_number,payment_id,invoice_id,consultation_id,currency,amount)
  values('RCT-'||to_char(coalesce(p_received_at,now()),'YYYY')||'-'||lpad(nextval('public.reevizit_receipt_ref_seq')::text,6,'0'),
   v_payment.id,v_invoice.id,null,'NGN',v_applied) returning * into v_receipt;
 end if;
 update public.reevizit_payment_attempts set status=case when v_exception='underpayment' then 'underpaid' when v_exception='overpayment' then 'overpaid' when v_exception is null then 'succeeded' else 'review_required' end,updated_at=now()
 where id=v_attempt.id;
 update public.reevizit_payment_links set status='used' where attempt_id=v_attempt.id and status='active';
 if v_exception is not null then
  insert into public.reevizit_payment_exceptions(invoice_id,payment_id,attempt_id,exception_type,status,amount_difference,currency,note)
  values(v_invoice.id,v_payment.id,v_attempt.id,v_exception,'open',
   case when v_exception='underpayment' then v_attempt.amount-p_amount when v_exception='overpayment' then p_amount-v_applied else null end,
   p_currency,'Payment captured and requires administrator review.');
 end if;
 insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
 values('paystack',p_event_id,p_event_type,true,p_payload_hash,case when v_exception is null then 'processed' else 'review_required' end,now());
 insert into public.reevizit_financial_activity(entity_type,entity_id,event_type,metadata)
 values('payment',v_payment.id,case when v_exception is null then 'payment_confirmed' else 'payment_exception' end,
  jsonb_build_object('invoice_id',v_invoice.id,'amount_received',p_amount,'amount_applied',v_applied,'currency',p_currency,'exception',v_exception));
 return jsonb_build_object('status',v_status,'payment_id',v_payment.id,'receipt',case when v_receipt.id is null then null else to_jsonb(v_receipt) end,'exception',v_exception);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reevizit_process_paystack_refund_event(p_event_id text, p_event_type text, p_payload_hash text, p_transaction_reference text, p_refund_reference text, p_amount numeric, p_currency text, p_status text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 v_refund public.reevizit_refunds;
 v_payment public.reevizit_payments;
 v_invoice public.reevizit_invoices;
 v_status text;
 v_already_succeeded boolean;
 v_total_refunded numeric(18,2);
begin
 if length(coalesce(p_event_id,'')) not between 1 and 240
  or length(coalesce(p_payload_hash,''))<>64
  or length(coalesce(p_transaction_reference,'')) not between 1 and 200
  or p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2)
  or p_currency<>'NGN'
  or p_status not in ('pending','processing','processed','failed','needs-attention') then
  raise exception 'Invalid refund webhook envelope' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('paystack-event:'||p_event_id,0));
 if exists(select 1 from public.reevizit_payment_events where provider='paystack' and provider_event_id=p_event_id) then
  return jsonb_build_object('status','duplicate_event');
 end if;
 select * into v_payment from public.reevizit_payments
 where provider='paystack' and provider_reference=p_transaction_reference for update;
 if not found then
  insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
  values('paystack',p_event_id,p_event_type,true,p_payload_hash,'ignored',now());
  insert into public.reevizit_payment_exceptions(exception_type,status,note,currency)
  values('unmatched','open','Verified Paystack refund event did not match a payment reference.','NGN');
  return jsonb_build_object('status','unmatched_refund');
 end if;
 select * into v_refund from public.reevizit_refunds
 where payment_id=v_payment.id
  and (p_refund_reference is null or provider_refund_id is null or provider_refund_id=p_refund_reference)
  and amount=p_amount and status in ('requested','processing','succeeded','failed')
 order by created_at asc limit 1 for update;
 if not found then
  insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
  values('paystack',p_event_id,p_event_type,true,p_payload_hash,'ignored',now());
  insert into public.reevizit_payment_exceptions(invoice_id,payment_id,exception_type,status,currency,note)
  values(v_payment.invoice_id,v_payment.id,'unmatched','open','NGN','Verified Paystack refund event did not match a pending refund request.');
  return jsonb_build_object('status','unmatched_refund');
 end if;
 v_already_succeeded := v_refund.status='succeeded';
 v_status := case p_status when 'processed' then 'succeeded' when 'failed' then 'failed'
  when 'needs-attention' then 'processing' when 'pending' then 'requested' else 'processing' end;
 if v_refund.status='succeeded' then v_status:='succeeded'; end if;
 if v_refund.status='failed' and v_status<>'succeeded' then v_status:='failed'; end if;
 update public.reevizit_refunds set status=v_status,
  provider_refund_id=coalesce(provider_refund_id,p_refund_reference),
  resolved_by=case when v_status in ('succeeded','failed') then coalesce(resolved_by,requested_by) else resolved_by end,
  resolved_at=case when v_status in ('succeeded','failed') then coalesce(resolved_at,now()) else resolved_at end
 where id=v_refund.id returning * into v_refund;
 if v_status='succeeded' and not v_already_succeeded then
  select * into v_invoice from public.reevizit_invoices where id=v_refund.invoice_id for update;
  update public.reevizit_invoices set amount_paid=greatest(amount_paid-v_refund.amount,0),
   status=case when greatest(amount_paid-v_refund.amount,0)=0
      then case when due_date is not null and due_date<current_date then 'overdue' else 'issued' end
    when greatest(amount_paid-v_refund.amount,0)<total then 'partially_paid' else 'paid' end,
   updated_at=now()
  where id=v_refund.invoice_id;
  select coalesce(sum(amount),0) into v_total_refunded from public.reevizit_refunds
   where payment_id=v_payment.id and status='succeeded';
  update public.reevizit_payments set status=case
   when v_total_refunded>=amount_applied then 'refunded_fully' else 'refunded_partially' end
   where id=v_payment.id;
  insert into public.reevizit_financial_activity(entity_type,entity_id,event_type,metadata,actor_user_id)
  values('refund',v_refund.id,'refund_processed',
   jsonb_build_object('payment_id',v_payment.id,'invoice_id',v_payment.invoice_id,'amount',v_refund.amount,'currency',v_refund.currency),
   v_refund.requested_by);
 end if;
 insert into public.reevizit_payment_events(provider,provider_event_id,event_type,signature_valid,payload_hash,processing_status,processed_at)
 values('paystack',p_event_id,p_event_type,true,p_payload_hash,'processed',now());
 return jsonb_build_object('status',v_status,'refund_id',v_refund.id);
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_public_create_consultation_checkout(p_name text, p_email text, p_phone text, p_service_ids uuid[], p_package_ids uuid[], p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_services uuid[] := coalesce(p_service_ids, '{}'::uuid[]);
  v_packages uuid[] := coalesce(p_package_ids, '{}'::uuid[]);
  v_all_services uuid[] := '{}'::uuid[];
  v_existing public.reevizit_payment_attempts;
  v_consultation public.reevizit_consultations;
  v_attempt public.reevizit_payment_attempts;
  v_rate public.reevizit_exchange_rates;
  v_usd_total numeric(18,2);
  v_fee_usd numeric(18,2);
  v_fee_ngn numeric(18,2);
  v_reference text;
  v_selection_services jsonb;
  v_selection_packages jsonb;
begin
  if length(btrim(coalesce(p_email,''))) not between 3 and 254
    or position('@' in p_email)<=1 or position('.' in split_part(p_email,'@',2))<=1
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$'
    or cardinality(v_services)>20 or cardinality(v_packages)>10
    or cardinality(v_services)+cardinality(v_packages)=0 then
    raise exception 'Invalid consultation checkout details' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('consultation-checkout:'||p_idempotency_key,0));
  select * into v_existing from public.reevizit_payment_attempts where idempotency_key=p_idempotency_key;
  if found then
    select * into v_consultation from public.reevizit_consultations where id=v_existing.consultation_id;
    if not found then raise exception 'Existing checkout is not a consultation commitment' using errcode='22023'; end if;
    return jsonb_build_object('attempt',to_jsonb(v_existing),'email',v_consultation.client_email,
      'consultation_id',v_consultation.id,'consultation_reference',v_consultation.reference,'reused',true);
  end if;

  if cardinality(v_services)<>(select count(distinct x) from unnest(v_services) x)
    or cardinality(v_packages)<>(select count(distinct x) from unnest(v_packages) x) then
    raise exception 'Duplicate catalogue selections are not allowed' using errcode='22023';
  end if;
  if exists(select 1 from unnest(v_services) x left join public.reevizit_catalogue_services s on s.id=x
    where s.id is null or s.status<>'published' or s.published_at>now()) then
    raise exception 'One or more selected services are unavailable' using errcode='22023';
  end if;
  if exists(select 1 from unnest(v_packages) x left join public.reevizit_catalogue_packages p on p.id=x
    where p.id is null or p.division not in ('design','technology') or p.status<>'published' or p.published_at>now()) then
    raise exception 'One or more selected packages are unavailable' using errcode='22023';
  end if;

  select coalesce(array_agg(distinct service_id),'{}'::uuid[]) into v_all_services
  from (
    select unnest(v_services) service_id
    union
    select ps.service_id from public.reevizit_catalogue_package_services ps where ps.package_id=any(v_packages)
  ) chosen;
  if exists(select 1 from public.reevizit_catalogue_package_services ps
    join public.reevizit_catalogue_services s on s.id=ps.service_id
    where ps.package_id=any(v_packages) and (s.status<>'published' or s.published_at>now())) then
    raise exception 'A selected package contains an unavailable service' using errcode='22023';
  end if;
  if exists(select 1 from public.reevizit_catalogue_services s where s.id=any(v_all_services)
    and (s.indicative_price_min is null or s.indicative_price_currency<>'USD')) then
    raise exception 'A selected service is missing a valid USD starting price' using errcode='22023';
  end if;
  if exists(select 1 from public.reevizit_catalogue_packages p where p.id=any(v_packages)
    and not exists(select 1 from public.reevizit_catalogue_package_services ps where ps.package_id=p.id)) then
    raise exception 'A selected package has no included services' using errcode='22023';
  end if;

  select coalesce((select sum(s.indicative_price_min) from public.reevizit_catalogue_services s
    where s.id=any(v_services) and not exists(
      select 1 from public.reevizit_catalogue_package_services ps
      where ps.package_id=any(v_packages) and ps.service_id=s.id)),0)
    + coalesce((select sum(x.price) from (
      select p.id,round(sum(s.indicative_price_min)*(1-coalesce(p.discount_percent,0)/100),2) price
      from public.reevizit_catalogue_packages p
      join public.reevizit_catalogue_package_services ps on ps.package_id=p.id
      join public.reevizit_catalogue_services s on s.id=ps.service_id
      where p.id=any(v_packages) group by p.id,p.discount_percent
    ) x),0) into v_usd_total;
  if v_usd_total is null or v_usd_total<=0 then raise exception 'The selected work has no payable starting value' using errcode='22023'; end if;

  select * into v_rate from public.reevizit_exchange_rates
  where base_currency='USD' and quote_currency='NGN' and observed_at>=now()-interval '72 hours'
  order by observed_at desc,recorded_at desc limit 1;
  if not found or v_rate.rate is null or v_rate.rate<=0 then
    raise exception 'A current USD to NGN reference rate is not available' using errcode='22023';
  end if;

  v_fee_usd:=round(v_usd_total*0.10,2);
  v_fee_ngn:=round((v_fee_usd*v_rate.rate)/100)*100;
  if v_fee_ngn<100 then v_fee_ngn:=100; end if;

  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) order by s.name),'[]'::jsonb)
  into v_selection_services from public.reevizit_catalogue_services s where s.id=any(v_all_services);
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) order by p.name),'[]'::jsonb)
  into v_selection_packages from public.reevizit_catalogue_packages p where p.id=any(v_packages);

  v_reference:='CON-'||to_char(now(),'YYYY')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
  insert into public.reevizit_consultations(
    reference,client_email,service_ids,package_ids,selected_services,selected_packages,
    starting_value_usd,commitment_fee_usd,commitment_fee_ngn,fx_rate_id,fx_rate_value,
    fx_rate_source,fx_rate_observed_at
  ) values (
    v_reference,lower(btrim(p_email)),v_all_services,v_packages,v_selection_services,v_selection_packages,
    v_usd_total,v_fee_usd,v_fee_ngn,v_rate.id,v_rate.rate,v_rate.source,v_rate.observed_at
  ) returning * into v_consultation;

  v_reference:='RVZPAY-'||replace(gen_random_uuid()::text,'-','');
  insert into public.reevizit_payment_attempts(
    invoice_id,consultation_id,provider,provider_reference,idempotency_key,currency,amount,status,expires_at
  ) values (null,v_consultation.id,'paystack',v_reference,p_idempotency_key,'NGN',v_fee_ngn,'created',now()+interval '24 hours')
  returning * into v_attempt;

  return jsonb_build_object('attempt',to_jsonb(v_attempt),'email',v_consultation.client_email,
    'consultation_id',v_consultation.id,'consultation_reference',v_consultation.reference,
    'usd_starting_value',v_usd_total,'usd_fee',v_fee_usd,'ngn_fee',v_fee_ngn,
    'fx_rate',v_rate.rate,'fx_rate_source',v_rate.source,'fx_rate_observed_at',v_rate.observed_at,'reused',false);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reevizit_reject_financial_ledger_mutation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin raise exception 'Financial ledger records are immutable; use compensating records' using errcode='55000'; end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_reject_immutable_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  raise exception 'This Reevizit record is append-only';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reevizit_reject_update_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  raise exception 'This record is immutable' using errcode = '55000';
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reevizit_snapshot_fx_rate()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_rate public.reevizit_exchange_rates;
begin
 if tg_op='UPDATE' and old.status='draft' and new.status='issued' and new.currency='USD' then
  select * into v_rate from public.reevizit_exchange_rates
  where observed_at<=now() order by observed_at desc,recorded_at desc limit 1;
  if not found then raise exception 'A recorded USD/NGN FX rate is required before issuing a USD document' using errcode='23514'; end if;
  new.fx_rate_id:=v_rate.id;new.fx_rate_value:=v_rate.rate;
  new.fx_rate_source:=v_rate.source;new.fx_rate_observed_at:=v_rate.observed_at;
 end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.reevizit_submit_inquiry(p_name text, p_email text, p_phone text, p_brief text, p_service_ids uuid[] DEFAULT '{}'::uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
    where s.id = any(p_service_ids)
      and s.status = 'published'
      and s.published_at <= now();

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
  from public.reevizit_catalogue_services s
  where s.id = any(coalesce(p_service_ids, '{}'));

  insert into public.reevizit_inquiry_activity (inquiry_id, event_type, to_status)
  values (v_inquiry_id, 'submitted', 'pending_review');

  return jsonb_build_object('id', v_inquiry_id, 'reference', v_reference, 'status', 'pending_review');
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reevizit_submit_inquiry(p_name text, p_email text, p_phone text, p_brief text, p_service_ids uuid[] DEFAULT '{}'::uuid[], p_package_ids uuid[] DEFAULT '{}'::uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE TRIGGER reevizit_audit_log_immutable BEFORE DELETE OR UPDATE ON reevizit_audit_log FOR EACH ROW EXECUTE FUNCTION reevizit_reject_immutable_change();

CREATE TRIGGER reevizit_document_activity_immutable BEFORE DELETE OR UPDATE ON reevizit_document_activity FOR EACH ROW EXECUTE FUNCTION reevizit_reject_update_delete();

CREATE TRIGGER reevizit_financial_activity_immutable BEFORE DELETE OR UPDATE ON reevizit_financial_activity FOR EACH ROW EXECUTE FUNCTION reevizit_reject_financial_ledger_mutation();

CREATE TRIGGER reevizit_inquiry_activity_immutable BEFORE DELETE OR UPDATE ON reevizit_inquiry_activity FOR EACH ROW EXECUTE FUNCTION reevizit_reject_immutable_change();

CREATE TRIGGER reevizit_invoices_fx_snapshot BEFORE UPDATE OF status ON reevizit_invoices FOR EACH ROW EXECUTE FUNCTION reevizit_snapshot_fx_rate();

CREATE TRIGGER reevizit_payment_events_immutable BEFORE DELETE OR UPDATE ON reevizit_payment_events FOR EACH ROW EXECUTE FUNCTION reevizit_reject_financial_ledger_mutation();

CREATE TRIGGER reevizit_payments_immutable BEFORE DELETE OR UPDATE ON reevizit_payments FOR EACH ROW EXECUTE FUNCTION reevizit_reject_financial_ledger_mutation();

CREATE TRIGGER reevizit_project_activity_immutable BEFORE DELETE OR UPDATE ON reevizit_project_activity FOR EACH ROW EXECUTE FUNCTION reevizit_reject_update_delete();

CREATE TRIGGER reevizit_quote_versions_immutable BEFORE DELETE OR UPDATE ON reevizit_quote_versions FOR EACH ROW EXECUTE FUNCTION reevizit_reject_update_delete();

CREATE TRIGGER reevizit_quotes_fx_snapshot BEFORE UPDATE OF status ON reevizit_quotes FOR EACH ROW EXECUTE FUNCTION reevizit_snapshot_fx_rate();

CREATE TRIGGER reevizit_receipts_immutable BEFORE DELETE OR UPDATE ON reevizit_receipts FOR EACH ROW EXECUTE FUNCTION reevizit_reject_financial_ledger_mutation();

alter table public.reevizit_audit_log enable row level security;

alter table public.reevizit_catalogue_package_services enable row level security;

alter table public.reevizit_catalogue_packages enable row level security;

alter table public.reevizit_catalogue_services enable row level security;

alter table public.reevizit_consultations enable row level security;

alter table public.reevizit_document_activity enable row level security;

alter table public.reevizit_document_counters enable row level security;

alter table public.reevizit_exchange_rates enable row level security;

alter table public.reevizit_expenses enable row level security;

alter table public.reevizit_financial_activity enable row level security;

alter table public.reevizit_inquiries enable row level security;

alter table public.reevizit_inquiry_activity enable row level security;

alter table public.reevizit_inquiry_packages enable row level security;

alter table public.reevizit_inquiry_services enable row level security;

alter table public.reevizit_invoice_items enable row level security;

alter table public.reevizit_invoices enable row level security;

alter table public.reevizit_payment_attempts enable row level security;

alter table public.reevizit_payment_events enable row level security;

alter table public.reevizit_payment_exceptions enable row level security;

alter table public.reevizit_payment_links enable row level security;

alter table public.reevizit_payments enable row level security;

alter table public.reevizit_project_activity enable row level security;

alter table public.reevizit_project_milestones enable row level security;

alter table public.reevizit_projects enable row level security;

alter table public.reevizit_quote_version_items enable row level security;

alter table public.reevizit_quote_versions enable row level security;

alter table public.reevizit_quotes enable row level security;

alter table public.reevizit_receipts enable row level security;

alter table public.reevizit_refunds enable row level security;
