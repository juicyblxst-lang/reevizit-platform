-- Preserve customer requirements and agreed item-level NGN prices before payment.
-- New consultation records receive immutable brief and pricing snapshots. Historical
-- consultations remain nullable and are not rewritten.

begin;

alter table public.reevizit_consultations
  add column if not exists client_brief text,
  add column if not exists pricing_snapshot jsonb not null default '{}'::jsonb;

do $constraints$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='reevizit_consultations_client_brief_length_check'
      and conrelid='public.reevizit_consultations'::regclass
  ) then
    alter table public.reevizit_consultations
      add constraint reevizit_consultations_client_brief_length_check
      check (client_brief is null or length(btrim(client_brief)) between 20 and 5000);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname='reevizit_consultations_pricing_snapshot_object_check'
      and conrelid='public.reevizit_consultations'::regclass
  ) then
    alter table public.reevizit_consultations
      add constraint reevizit_consultations_pricing_snapshot_object_check
      check (jsonb_typeof(pricing_snapshot)='object');
  end if;
end
$constraints$;

create or replace function public.reevizit_guard_consultation_commercial_snapshot()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if old.client_brief is not null and new.client_brief is distinct from old.client_brief then
    raise exception 'A consultation brief is an immutable customer submission' using errcode='23514';
  end if;
  if old.pricing_snapshot <> '{}'::jsonb and new.pricing_snapshot is distinct from old.pricing_snapshot then
    raise exception 'A consultation price snapshot is immutable' using errcode='23514';
  end if;
  if old.payment_status <> 'pending'
    and (new.client_brief is distinct from old.client_brief
      or new.pricing_snapshot is distinct from old.pricing_snapshot) then
    raise exception 'A paid or reviewed consultation cannot change its commercial snapshot' using errcode='23514';
  end if;
  return new;
end
$function$;

drop trigger if exists reevizit_consultation_commercial_snapshot_immutable on public.reevizit_consultations;
create trigger reevizit_consultation_commercial_snapshot_immutable
before update on public.reevizit_consultations
for each row execute function public.reevizit_guard_consultation_commercial_snapshot();

create or replace function public.reevizit_public_create_consultation_checkout_with_brief(
  p_name text,
  p_email text,
  p_phone text,
  p_brief text,
  p_service_ids uuid[],
  p_package_ids uuid[],
  p_expected_pricing_snapshot jsonb,
  p_idempotency_key text,
  p_commitment_terms_accepted boolean,
  p_commitment_terms_version text,
  p_environment text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_result jsonb;
  v_consultation_id uuid;
  v_consultation public.reevizit_consultations;
  v_existing_attempt public.reevizit_payment_attempts;
  v_current_pricing jsonb;
  v_snapshot jsonb;
  v_brief text:=btrim(coalesce(p_brief,''));
begin
  if length(v_brief) not between 20 and 5000 then
    raise exception 'Project brief must contain between 20 and 5000 characters' using errcode='22023';
  end if;
  if p_environment not in ('test','live') then
    raise exception 'Invalid checkout environment' using errcode='22023';
  end if;
  if p_expected_pricing_snapshot is null or jsonb_typeof(p_expected_pricing_snapshot)<>'object' then
    raise exception 'A current backend pricing snapshot is required' using errcode='22023';
  end if;
  if length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$' then
    raise exception 'Invalid checkout idempotency identity' using errcode='22023';
  end if;
  -- Serialize on the idempotency identity before deciding whether this is a
  -- retry or a new commercial commitment.
  perform pg_advisory_xact_lock(hashtextextended('consultation-checkout:'||p_idempotency_key,0));
  select * into v_existing_attempt
  from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key;

  if not found then
    -- Keep catalogue commercial records stable while comparing the
    -- displayed snapshot with the authoritative calculation and creating the attempt.
    lock table public.reevizit_catalogue_packages,
      public.reevizit_catalogue_services,
      public.reevizit_catalogue_package_services in share mode;

    v_current_pricing:=public.reevizit_calculate_consultation_pricing(p_service_ids,p_package_ids);
    if p_expected_pricing_snapshot is distinct from v_current_pricing then
      raise exception 'Catalogue pricing changed. Review the updated selection and confirm it before payment.' using errcode='P0001';
    end if;
  end if;

  v_result:=public.reevizit_public_create_consultation_checkout(
    p_name,p_email,p_phone,p_service_ids,p_package_ids,p_idempotency_key,
    p_commitment_terms_accepted,p_commitment_terms_version,p_environment
  );
  v_consultation_id:=(v_result->>'consultation_id')::uuid;
  if v_consultation_id is null then
    raise exception 'Consultation checkout did not return a consultation identity' using errcode='23514';
  end if;

  select * into v_consultation
  from public.reevizit_consultations
  where id=v_consultation_id
  for update;
  if not found then
    raise exception 'Consultation checkout record was not found' using errcode='23503';
  end if;

  if v_result->>'reused'='true' then
    if v_consultation.client_brief is null or v_consultation.pricing_snapshot='{}'::jsonb then
      raise exception 'This older payment attempt has no customer brief and price snapshot. Start a new checkout.' using errcode='22023';
    end if;
    if v_consultation.client_brief is distinct from v_brief
      or lower(v_consultation.client_email) is distinct from lower(btrim(p_email))
      or v_consultation.client_name is distinct from btrim(p_name)
      or coalesce(v_consultation.client_phone,'') is distinct from coalesce(nullif(btrim(p_phone),''),'')
      or (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(v_consultation.service_ids,'{}'::uuid[])) x)
        is distinct from (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(p_service_ids,'{}'::uuid[])) x)
      or (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(v_consultation.package_ids,'{}'::uuid[])) x)
        is distinct from (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(p_package_ids,'{}'::uuid[])) x) then
      raise exception 'This checkout identity is already bound to different customer details or selections' using errcode='23514';
    end if;
    if p_expected_pricing_snapshot->>'currency' is distinct from v_consultation.pricing_snapshot->>'currency'
      or (p_expected_pricing_snapshot->>'starting_value_ngn')::numeric is distinct from (v_consultation.pricing_snapshot->>'starting_value_ngn')::numeric
      or (p_expected_pricing_snapshot->>'commitment_fee_ngn')::numeric is distinct from (v_consultation.pricing_snapshot->>'commitment_fee_ngn')::numeric
      or p_expected_pricing_snapshot->'services' is distinct from v_consultation.pricing_snapshot->'services'
      or p_expected_pricing_snapshot->'packages' is distinct from v_consultation.pricing_snapshot->'packages' then
      raise exception 'This checkout identity is bound to a different price snapshot. Start a new checkout to confirm updated pricing.' using errcode='23514';
    end if;
    v_snapshot:=v_consultation.pricing_snapshot;
  else
    if v_consultation.client_brief is not null and v_consultation.client_brief is distinct from v_brief then
      raise exception 'This checkout identity is already bound to a different project brief' using errcode='23514';
    end if;
    v_snapshot:=jsonb_build_object(
      'version',1,
      'captured_at',now(),
      'currency','NGN',
      'starting_value_ngn',(v_current_pricing->>'starting_value_ngn')::numeric,
      'commitment_rate',(v_current_pricing->>'commitment_rate')::numeric,
      'commitment_fee_ngn',(v_current_pricing->>'commitment_fee_ngn')::numeric,
      'services',coalesce(v_current_pricing->'services','[]'::jsonb),
      'packages',coalesce(v_current_pricing->'packages','[]'::jsonb)
    );
    update public.reevizit_consultations
    set client_brief=v_brief,pricing_snapshot=v_snapshot,updated_at=now()
    where id=v_consultation_id;
  end if;

  return v_result || jsonb_build_object(
    'client_brief_saved',true,
    'pricing_snapshot',v_snapshot
  );
end
$function$;

revoke all on function public.reevizit_public_create_consultation_checkout_with_brief(text,text,text,text,uuid[],uuid[],jsonb,text,boolean,text,text) from public,anon,authenticated;
grant execute on function public.reevizit_public_create_consultation_checkout_with_brief(text,text,text,text,uuid[],uuid[],jsonb,text,boolean,text,text) to service_role;

-- Keep package ownership and included-service resolution consistent when the
-- post-payment inquiry is created. Service-scoped packages use service_id;
-- division packages use package-service links. Archived components remain
-- included in explicitly priced packages without being republished.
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
set search_path to ''
as $function$
declare
  v_inquiry_id uuid;
  v_reference text;
  v_valid_package_count integer;
  v_requested_count integer:=coalesce(cardinality(p_service_ids),0);
  v_requested_package_count integer:=coalesce(cardinality(p_package_ids),0);
  v_all_service_ids uuid[]:='{}'::uuid[];
begin
  if length(btrim(coalesce(p_name,''))) not between 2 and 120
    or length(btrim(coalesce(p_email,''))) not between 3 and 254
    or position('@' in p_email)<=1
    or length(btrim(coalesce(p_brief,''))) not between 20 and 5000 then
    raise exception 'Invalid inquiry details' using errcode='22023';
  end if;
  if v_requested_count>20 or v_requested_package_count>10
    or v_requested_count+v_requested_package_count=0 then
    raise exception 'Inquiry selection exceeds the allowed limits' using errcode='22023';
  end if;
  if v_requested_count<>(select count(distinct x) from unnest(coalesce(p_service_ids,'{}'::uuid[])) x)
    or v_requested_package_count<>(select count(distinct x) from unnest(coalesce(p_package_ids,'{}'::uuid[])) x) then
    raise exception 'Duplicate inquiry selections are not allowed' using errcode='22023';
  end if;

  if v_requested_package_count>0 then
    select count(*) into v_valid_package_count
    from public.reevizit_catalogue_packages p
    where p.id=any(p_package_ids)
      and coalesce(
        p.division,
        (select parent_service.division from public.reevizit_catalogue_services parent_service where parent_service.id=p.service_id),
        (select component_service.division
          from public.reevizit_catalogue_package_services ps
          join public.reevizit_catalogue_services component_service on component_service.id=ps.service_id
          where ps.package_id=p.id order by component_service.id limit 1)
      ) in ('design','technology')
      and p.status='published' and p.published_at is not null and p.published_at<=now();
    if v_valid_package_count<>v_requested_package_count then
      raise exception 'One or more selected packages are unavailable' using errcode='22023';
    end if;
    if exists (
      select 1 from unnest(p_package_ids) selected(package_id)
      where cardinality(public.reevizit_package_component_service_ids(selected.package_id))=0
    ) then
      raise exception 'A selected package has no included services' using errcode='22023';
    end if;
  end if;

  select coalesce(array_agg(distinct selected.service_id),'{}'::uuid[])
  into v_all_service_ids
  from (
    select unnest(coalesce(p_service_ids,'{}'::uuid[])) as service_id
    union
    select component.service_id
    from unnest(coalesce(p_package_ids,'{}'::uuid[])) selected_package(package_id)
    cross join lateral unnest(public.reevizit_package_component_service_ids(selected_package.package_id)) component(service_id)
  ) selected
  where selected.service_id is not null;

  if exists (
    select 1
    from unnest(coalesce(p_service_ids,'{}'::uuid[])) selected(service_id)
    where not exists (
      select 1 from unnest(coalesce(p_package_ids,'{}'::uuid[])) selected_package(package_id)
      where selected.service_id=any(public.reevizit_package_component_service_ids(selected_package.package_id))
    )
    and not exists (
      select 1 from public.reevizit_catalogue_services s
      where s.id=selected.service_id and s.status='published'
        and s.published_at is not null and s.published_at<=now()
    )
  ) then
    raise exception 'One or more selected standalone services are unavailable' using errcode='22023';
  end if;

  v_reference:='RVQ-'||to_char(current_date,'YYYY')||'-'||
    lpad(nextval('public.reevizit_inquiry_ref_seq')::text,6,'0');

  insert into public.reevizit_inquiries(reference,name,email,phone,brief)
  values(v_reference,trim(p_name),lower(trim(p_email)),nullif(trim(coalesce(p_phone,'')),''),trim(p_brief))
  returning id into v_inquiry_id;

  insert into public.reevizit_inquiry_services(inquiry_id,service_id,service_name_snapshot,service_slug_snapshot)
  select v_inquiry_id,s.id,s.name,s.slug
  from public.reevizit_catalogue_services s
  where s.id=any(v_all_service_ids);

  insert into public.reevizit_inquiry_packages(
    inquiry_id,package_id,package_name_snapshot,package_summary_snapshot,package_price_snapshot,package_currency_snapshot
  )
  select
    v_inquiry_id,p.id,p.name,p.summary,
    case
      when p.indicative_price_min is not null then p.indicative_price_min
      when count(s.id)>0
        and count(s.indicative_price_min)=count(s.id)
        and count(s.indicative_price_max)=count(s.id)
        and count(s.indicative_price_currency)=count(s.id)
        and count(distinct s.indicative_price_currency)=1
      then round(sum(s.indicative_price_min)*(1-coalesce(p.discount_percent,0)/100),2)
      else null
    end,
    case
      when p.indicative_price_min is not null then p.indicative_price_currency
      when count(s.id)>0
        and count(s.indicative_price_min)=count(s.id)
        and count(s.indicative_price_max)=count(s.id)
        and count(distinct s.indicative_price_currency)=1
      then min(s.indicative_price_currency)
      else null
    end
  from public.reevizit_catalogue_packages p
  cross join lateral unnest(public.reevizit_package_component_service_ids(p.id)) component(service_id)
  join public.reevizit_catalogue_services s on s.id=component.service_id
  where p.id=any(coalesce(p_package_ids,'{}'::uuid[]))
  group by p.id;

  insert into public.reevizit_inquiry_activity(inquiry_id,event_type,to_status)
  values(v_inquiry_id,'submitted','pending_review');

  return jsonb_build_object(
    'id',v_inquiry_id,'reference',v_reference,'status','pending_review',
    'selected_package_count',v_requested_package_count
  );
end
$function$;

revoke all on function public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[]) to service_role;

-- The verified Paystack event creates the inquiry from the exact brief submitted
-- at checkout, not a generic placeholder.
do $paystack_brief$
declare
  v_definition text;
begin
  v_definition:=pg_get_functiondef(
    'public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamp with time zone,boolean)'::regprocedure
  );
  if position('Consultation secured. Reevizit will confirm scope and next steps.' in v_definition)=0 then
    raise exception 'Paystack consultation inquiry source has drifted; brief integration aborted';
  end if;
  v_definition:=replace(
    v_definition,
    '''Consultation secured. Reevizit will confirm scope and next steps.''',
    'coalesce(nullif(v_consultation.client_brief,'''') ,''Consultation secured. Reevizit will confirm scope and next steps.'')'
  );
  if position('v_consultation.client_brief' in v_definition)=0 then
    raise exception 'Could not attach the customer brief to post-payment inquiry creation';
  end if;
  execute v_definition;
end
$paystack_brief$;

notify pgrst,'reload schema';
commit;
 then
    raise exception 'Invalid checkout idempotency identity' using errcode='22023';
  end if;

  perform set_config('reevizit.paystack_environment',p_environment,true);

  -- Serialize on the idempotency identity before deciding whether this is a
  -- retry or a new commercial commitment.
  perform pg_advisory_xact_lock(hashtextextended('consultation-checkout:'||p_idempotency_key,0));
  select * into v_existing_attempt
  from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key;

  if not found then
    -- Keep the catalogue stable while comparing the customer's displayed
    -- snapshot with the authoritative calculation and creating the attempt.
    perform 1 from public.reevizit_catalogue_packages p
      where p.id=any(coalesce(p_package_ids,'{}'::uuid[])) for share;
    perform 1 from public.reevizit_catalogue_services s
      where s.id=any(coalesce(p_service_ids,'{}'::uuid[]))
        or exists (
          select 1 from unnest(coalesce(p_package_ids,'{}'::uuid[])) selected(package_id)
          where s.id=any(public.reevizit_package_component_service_ids(selected.package_id))
        )
      for share;
    perform 1 from public.reevizit_catalogue_package_services ps
      where ps.package_id=any(coalesce(p_package_ids,'{}'::uuid[])) for share;

    v_current_pricing:=public.reevizit_calculate_consultation_pricing(p_service_ids,p_package_ids);
    if p_expected_pricing_snapshot is distinct from v_current_pricing then
      raise exception 'Catalogue pricing changed. Review the updated selection and confirm it before payment.' using errcode='P0001';
    end if;
  end if;

  v_result:=public.reevizit_public_create_consultation_checkout(
    p_name,p_email,p_phone,p_service_ids,p_package_ids,p_idempotency_key,
    p_commitment_terms_accepted,p_commitment_terms_version,p_environment
  );
  v_consultation_id:=(v_result->>'consultation_id')::uuid;
  if v_consultation_id is null then
    raise exception 'Consultation checkout did not return a consultation identity' using errcode='23514';
  end if;

  select * into v_consultation
  from public.reevizit_consultations
  where id=v_consultation_id
  for update;
  if not found then
    raise exception 'Consultation checkout record was not found' using errcode='23503';
  end if;

  if v_result->>'reused'='true' then
    if v_consultation.client_brief is null or v_consultation.pricing_snapshot='{}'::jsonb then
      raise exception 'This older payment attempt has no customer brief and price snapshot. Start a new checkout.' using errcode='22023';
    end if;
    if v_consultation.client_brief is distinct from v_brief
      or lower(v_consultation.client_email) is distinct from lower(btrim(p_email))
      or v_consultation.client_name is distinct from btrim(p_name)
      or coalesce(v_consultation.client_phone,'') is distinct from coalesce(nullif(btrim(p_phone),''),'')
      or (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(v_consultation.service_ids,'{}'::uuid[])) x)
        is distinct from (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(p_service_ids,'{}'::uuid[])) x)
      or (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(v_consultation.package_ids,'{}'::uuid[])) x)
        is distinct from (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(p_package_ids,'{}'::uuid[])) x) then
      raise exception 'This checkout identity is already bound to different customer details or selections' using errcode='23514';
    end if;
    if p_expected_pricing_snapshot->>'currency' is distinct from v_consultation.pricing_snapshot->>'currency'
      or (p_expected_pricing_snapshot->>'starting_value_ngn')::numeric is distinct from (v_consultation.pricing_snapshot->>'starting_value_ngn')::numeric
      or (p_expected_pricing_snapshot->>'commitment_fee_ngn')::numeric is distinct from (v_consultation.pricing_snapshot->>'commitment_fee_ngn')::numeric
      or p_expected_pricing_snapshot->'services' is distinct from v_consultation.pricing_snapshot->'services'
      or p_expected_pricing_snapshot->'packages' is distinct from v_consultation.pricing_snapshot->'packages' then
      raise exception 'This checkout identity is bound to a different price snapshot. Start a new checkout to confirm updated pricing.' using errcode='23514';
    end if;
    v_snapshot:=v_consultation.pricing_snapshot;
  else
    if v_consultation.client_brief is not null and v_consultation.client_brief is distinct from v_brief then
      raise exception 'This checkout identity is already bound to a different project brief' using errcode='23514';
    end if;
    v_snapshot:=jsonb_build_object(
      'version',1,
      'captured_at',now(),
      'currency','NGN',
      'starting_value_ngn',(v_current_pricing->>'starting_value_ngn')::numeric,
      'commitment_rate',(v_current_pricing->>'commitment_rate')::numeric,
      'commitment_fee_ngn',(v_current_pricing->>'commitment_fee_ngn')::numeric,
      'services',coalesce(v_current_pricing->'services','[]'::jsonb),
      'packages',coalesce(v_current_pricing->'packages','[]'::jsonb)
    );
    update public.reevizit_consultations
    set client_brief=v_brief,pricing_snapshot=v_snapshot,updated_at=now()
    where id=v_consultation_id;
  end if;

  return v_result || jsonb_build_object(
    'client_brief_saved',true,
    'pricing_snapshot',v_snapshot
  );
end
$function$;

revoke all on function public.reevizit_public_create_consultation_checkout_with_brief(text,text,text,text,uuid[],uuid[],jsonb,text,boolean,text,text) from public,anon,authenticated;
grant execute on function public.reevizit_public_create_consultation_checkout_with_brief(text,text,text,text,uuid[],uuid[],jsonb,text,boolean,text,text) to service_role;

-- Keep package ownership and included-service resolution consistent when the
-- post-payment inquiry is created. Service-scoped packages use service_id;
-- division packages use package-service links. Archived components remain
-- included in explicitly priced packages without being republished.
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
set search_path to ''
as $function$
declare
  v_inquiry_id uuid;
  v_reference text;
  v_valid_package_count integer;
  v_requested_count integer:=coalesce(cardinality(p_service_ids),0);
  v_requested_package_count integer:=coalesce(cardinality(p_package_ids),0);
  v_all_service_ids uuid[]:='{}'::uuid[];
begin
  if length(btrim(coalesce(p_name,''))) not between 2 and 120
    or length(btrim(coalesce(p_email,''))) not between 3 and 254
    or position('@' in p_email)<=1
    or length(btrim(coalesce(p_brief,''))) not between 20 and 5000 then
    raise exception 'Invalid inquiry details' using errcode='22023';
  end if;
  if v_requested_count>20 or v_requested_package_count>10
    or v_requested_count+v_requested_package_count=0 then
    raise exception 'Inquiry selection exceeds the allowed limits' using errcode='22023';
  end if;
  if v_requested_count<>(select count(distinct x) from unnest(coalesce(p_service_ids,'{}'::uuid[])) x)
    or v_requested_package_count<>(select count(distinct x) from unnest(coalesce(p_package_ids,'{}'::uuid[])) x) then
    raise exception 'Duplicate inquiry selections are not allowed' using errcode='22023';
  end if;

  if v_requested_package_count>0 then
    select count(*) into v_valid_package_count
    from public.reevizit_catalogue_packages p
    where p.id=any(p_package_ids)
      and coalesce(
        p.division,
        (select parent_service.division from public.reevizit_catalogue_services parent_service where parent_service.id=p.service_id),
        (select component_service.division
          from public.reevizit_catalogue_package_services ps
          join public.reevizit_catalogue_services component_service on component_service.id=ps.service_id
          where ps.package_id=p.id order by component_service.id limit 1)
      ) in ('design','technology')
      and p.status='published' and p.published_at is not null and p.published_at<=now();
    if v_valid_package_count<>v_requested_package_count then
      raise exception 'One or more selected packages are unavailable' using errcode='22023';
    end if;
    if exists (
      select 1 from unnest(p_package_ids) selected(package_id)
      where cardinality(public.reevizit_package_component_service_ids(selected.package_id))=0
    ) then
      raise exception 'A selected package has no included services' using errcode='22023';
    end if;
  end if;

  select coalesce(array_agg(distinct selected.service_id),'{}'::uuid[])
  into v_all_service_ids
  from (
    select unnest(coalesce(p_service_ids,'{}'::uuid[])) as service_id
    union
    select component.service_id
    from unnest(coalesce(p_package_ids,'{}'::uuid[])) selected_package(package_id)
    cross join lateral unnest(public.reevizit_package_component_service_ids(selected_package.package_id)) component(service_id)
  ) selected
  where selected.service_id is not null;

  if exists (
    select 1
    from unnest(coalesce(p_service_ids,'{}'::uuid[])) selected(service_id)
    where not exists (
      select 1 from unnest(coalesce(p_package_ids,'{}'::uuid[])) selected_package(package_id)
      where selected.service_id=any(public.reevizit_package_component_service_ids(selected_package.package_id))
    )
    and not exists (
      select 1 from public.reevizit_catalogue_services s
      where s.id=selected.service_id and s.status='published'
        and s.published_at is not null and s.published_at<=now()
    )
  ) then
    raise exception 'One or more selected standalone services are unavailable' using errcode='22023';
  end if;

  v_reference:='RVQ-'||to_char(current_date,'YYYY')||'-'||
    lpad(nextval('public.reevizit_inquiry_ref_seq')::text,6,'0');

  insert into public.reevizit_inquiries(reference,name,email,phone,brief)
  values(v_reference,trim(p_name),lower(trim(p_email)),nullif(trim(coalesce(p_phone,'')),''),trim(p_brief))
  returning id into v_inquiry_id;

  insert into public.reevizit_inquiry_services(inquiry_id,service_id,service_name_snapshot,service_slug_snapshot)
  select v_inquiry_id,s.id,s.name,s.slug
  from public.reevizit_catalogue_services s
  where s.id=any(v_all_service_ids);

  insert into public.reevizit_inquiry_packages(
    inquiry_id,package_id,package_name_snapshot,package_summary_snapshot,package_price_snapshot,package_currency_snapshot
  )
  select
    v_inquiry_id,p.id,p.name,p.summary,
    case
      when p.indicative_price_min is not null then p.indicative_price_min
      when count(s.id)>0
        and count(s.indicative_price_min)=count(s.id)
        and count(s.indicative_price_max)=count(s.id)
        and count(s.indicative_price_currency)=count(s.id)
        and count(distinct s.indicative_price_currency)=1
      then round(sum(s.indicative_price_min)*(1-coalesce(p.discount_percent,0)/100),2)
      else null
    end,
    case
      when p.indicative_price_min is not null then p.indicative_price_currency
      when count(s.id)>0
        and count(s.indicative_price_min)=count(s.id)
        and count(s.indicative_price_max)=count(s.id)
        and count(distinct s.indicative_price_currency)=1
      then min(s.indicative_price_currency)
      else null
    end
  from public.reevizit_catalogue_packages p
  cross join lateral unnest(public.reevizit_package_component_service_ids(p.id)) component(service_id)
  join public.reevizit_catalogue_services s on s.id=component.service_id
  where p.id=any(coalesce(p_package_ids,'{}'::uuid[]))
  group by p.id;

  insert into public.reevizit_inquiry_activity(inquiry_id,event_type,to_status)
  values(v_inquiry_id,'submitted','pending_review');

  return jsonb_build_object(
    'id',v_inquiry_id,'reference',v_reference,'status','pending_review',
    'selected_package_count',v_requested_package_count
  );
end
$function$;

revoke all on function public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[]) to service_role;

-- The verified Paystack event creates the inquiry from the exact brief submitted
-- at checkout, not a generic placeholder.
do $paystack_brief$
declare
  v_definition text;
begin
  v_definition:=pg_get_functiondef(
    'public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamp with time zone,boolean)'::regprocedure
  );
  if position('Consultation secured. Reevizit will confirm scope and next steps.' in v_definition)=0 then
    raise exception 'Paystack consultation inquiry source has drifted; brief integration aborted';
  end if;
  v_definition:=replace(
    v_definition,
    '''Consultation secured. Reevizit will confirm scope and next steps.''',
    'coalesce(nullif(v_consultation.client_brief,'''') ,''Consultation secured. Reevizit will confirm scope and next steps.'')'
  );
  if position('v_consultation.client_brief' in v_definition)=0 then
    raise exception 'Could not attach the customer brief to post-payment inquiry creation';
  end if;
  execute v_definition;
end
$paystack_brief$;

notify pgrst,'reload schema';
commit;
 then
    raise exception 'Invalid checkout idempotency identity' using errcode='22023';
  end if;

  perform set_config('reevizit.paystack_environment',p_environment,true);

  -- Serialize on the idempotency identity before deciding whether this is a
  -- retry or a new commercial commitment.
  perform pg_advisory_xact_lock(hashtextextended('consultation-checkout:'||p_idempotency_key,0));
  select * into v_existing_attempt
  from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key;

  if not found then
    -- Keep catalogue commercial records stable while comparing the
    -- displayed snapshot with the authoritative calculation and creating the attempt.
    lock table public.reevizit_catalogue_packages,
      public.reevizit_catalogue_services,
      public.reevizit_catalogue_package_services in share mode;

    v_current_pricing:=public.reevizit_calculate_consultation_pricing(p_service_ids,p_package_ids);
    if p_expected_pricing_snapshot is distinct from v_current_pricing then
      raise exception 'Catalogue pricing changed. Review the updated selection and confirm it before payment.' using errcode='P0001';
    end if;
  end if;

  v_result:=public.reevizit_public_create_consultation_checkout(
    p_name,p_email,p_phone,p_service_ids,p_package_ids,p_idempotency_key,
    p_commitment_terms_accepted,p_commitment_terms_version,p_environment
  );
  v_consultation_id:=(v_result->>'consultation_id')::uuid;
  if v_consultation_id is null then
    raise exception 'Consultation checkout did not return a consultation identity' using errcode='23514';
  end if;

  select * into v_consultation
  from public.reevizit_consultations
  where id=v_consultation_id
  for update;
  if not found then
    raise exception 'Consultation checkout record was not found' using errcode='23503';
  end if;

  if v_result->>'reused'='true' then
    if v_consultation.client_brief is null or v_consultation.pricing_snapshot='{}'::jsonb then
      raise exception 'This older payment attempt has no customer brief and price snapshot. Start a new checkout.' using errcode='22023';
    end if;
    if v_consultation.client_brief is distinct from v_brief
      or lower(v_consultation.client_email) is distinct from lower(btrim(p_email))
      or v_consultation.client_name is distinct from btrim(p_name)
      or coalesce(v_consultation.client_phone,'') is distinct from coalesce(nullif(btrim(p_phone),''),'')
      or (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(v_consultation.service_ids,'{}'::uuid[])) x)
        is distinct from (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(p_service_ids,'{}'::uuid[])) x)
      or (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(v_consultation.package_ids,'{}'::uuid[])) x)
        is distinct from (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(p_package_ids,'{}'::uuid[])) x) then
      raise exception 'This checkout identity is already bound to different customer details or selections' using errcode='23514';
    end if;
    if p_expected_pricing_snapshot->>'currency' is distinct from v_consultation.pricing_snapshot->>'currency'
      or (p_expected_pricing_snapshot->>'starting_value_ngn')::numeric is distinct from (v_consultation.pricing_snapshot->>'starting_value_ngn')::numeric
      or (p_expected_pricing_snapshot->>'commitment_fee_ngn')::numeric is distinct from (v_consultation.pricing_snapshot->>'commitment_fee_ngn')::numeric
      or p_expected_pricing_snapshot->'services' is distinct from v_consultation.pricing_snapshot->'services'
      or p_expected_pricing_snapshot->'packages' is distinct from v_consultation.pricing_snapshot->'packages' then
      raise exception 'This checkout identity is bound to a different price snapshot. Start a new checkout to confirm updated pricing.' using errcode='23514';
    end if;
    v_snapshot:=v_consultation.pricing_snapshot;
  else
    if v_consultation.client_brief is not null and v_consultation.client_brief is distinct from v_brief then
      raise exception 'This checkout identity is already bound to a different project brief' using errcode='23514';
    end if;
    v_snapshot:=jsonb_build_object(
      'version',1,
      'captured_at',now(),
      'currency','NGN',
      'starting_value_ngn',(v_current_pricing->>'starting_value_ngn')::numeric,
      'commitment_rate',(v_current_pricing->>'commitment_rate')::numeric,
      'commitment_fee_ngn',(v_current_pricing->>'commitment_fee_ngn')::numeric,
      'services',coalesce(v_current_pricing->'services','[]'::jsonb),
      'packages',coalesce(v_current_pricing->'packages','[]'::jsonb)
    );
    update public.reevizit_consultations
    set client_brief=v_brief,pricing_snapshot=v_snapshot,updated_at=now()
    where id=v_consultation_id;
  end if;

  return v_result || jsonb_build_object(
    'client_brief_saved',true,
    'pricing_snapshot',v_snapshot
  );
end
$function$;

revoke all on function public.reevizit_public_create_consultation_checkout_with_brief(text,text,text,text,uuid[],uuid[],jsonb,text,boolean,text,text) from public,anon,authenticated;
grant execute on function public.reevizit_public_create_consultation_checkout_with_brief(text,text,text,text,uuid[],uuid[],jsonb,text,boolean,text,text) to service_role;

-- Keep package ownership and included-service resolution consistent when the
-- post-payment inquiry is created. Service-scoped packages use service_id;
-- division packages use package-service links. Archived components remain
-- included in explicitly priced packages without being republished.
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
set search_path to ''
as $function$
declare
  v_inquiry_id uuid;
  v_reference text;
  v_valid_package_count integer;
  v_requested_count integer:=coalesce(cardinality(p_service_ids),0);
  v_requested_package_count integer:=coalesce(cardinality(p_package_ids),0);
  v_all_service_ids uuid[]:='{}'::uuid[];
begin
  if length(btrim(coalesce(p_name,''))) not between 2 and 120
    or length(btrim(coalesce(p_email,''))) not between 3 and 254
    or position('@' in p_email)<=1
    or length(btrim(coalesce(p_brief,''))) not between 20 and 5000 then
    raise exception 'Invalid inquiry details' using errcode='22023';
  end if;
  if v_requested_count>20 or v_requested_package_count>10
    or v_requested_count+v_requested_package_count=0 then
    raise exception 'Inquiry selection exceeds the allowed limits' using errcode='22023';
  end if;
  if v_requested_count<>(select count(distinct x) from unnest(coalesce(p_service_ids,'{}'::uuid[])) x)
    or v_requested_package_count<>(select count(distinct x) from unnest(coalesce(p_package_ids,'{}'::uuid[])) x) then
    raise exception 'Duplicate inquiry selections are not allowed' using errcode='22023';
  end if;

  if v_requested_package_count>0 then
    select count(*) into v_valid_package_count
    from public.reevizit_catalogue_packages p
    where p.id=any(p_package_ids)
      and coalesce(
        p.division,
        (select parent_service.division from public.reevizit_catalogue_services parent_service where parent_service.id=p.service_id),
        (select component_service.division
          from public.reevizit_catalogue_package_services ps
          join public.reevizit_catalogue_services component_service on component_service.id=ps.service_id
          where ps.package_id=p.id order by component_service.id limit 1)
      ) in ('design','technology')
      and p.status='published' and p.published_at is not null and p.published_at<=now();
    if v_valid_package_count<>v_requested_package_count then
      raise exception 'One or more selected packages are unavailable' using errcode='22023';
    end if;
    if exists (
      select 1 from unnest(p_package_ids) selected(package_id)
      where cardinality(public.reevizit_package_component_service_ids(selected.package_id))=0
    ) then
      raise exception 'A selected package has no included services' using errcode='22023';
    end if;
  end if;

  select coalesce(array_agg(distinct selected.service_id),'{}'::uuid[])
  into v_all_service_ids
  from (
    select unnest(coalesce(p_service_ids,'{}'::uuid[])) as service_id
    union
    select component.service_id
    from unnest(coalesce(p_package_ids,'{}'::uuid[])) selected_package(package_id)
    cross join lateral unnest(public.reevizit_package_component_service_ids(selected_package.package_id)) component(service_id)
  ) selected
  where selected.service_id is not null;

  if exists (
    select 1
    from unnest(coalesce(p_service_ids,'{}'::uuid[])) selected(service_id)
    where not exists (
      select 1 from unnest(coalesce(p_package_ids,'{}'::uuid[])) selected_package(package_id)
      where selected.service_id=any(public.reevizit_package_component_service_ids(selected_package.package_id))
    )
    and not exists (
      select 1 from public.reevizit_catalogue_services s
      where s.id=selected.service_id and s.status='published'
        and s.published_at is not null and s.published_at<=now()
    )
  ) then
    raise exception 'One or more selected standalone services are unavailable' using errcode='22023';
  end if;

  v_reference:='RVQ-'||to_char(current_date,'YYYY')||'-'||
    lpad(nextval('public.reevizit_inquiry_ref_seq')::text,6,'0');

  insert into public.reevizit_inquiries(reference,name,email,phone,brief)
  values(v_reference,trim(p_name),lower(trim(p_email)),nullif(trim(coalesce(p_phone,'')),''),trim(p_brief))
  returning id into v_inquiry_id;

  insert into public.reevizit_inquiry_services(inquiry_id,service_id,service_name_snapshot,service_slug_snapshot)
  select v_inquiry_id,s.id,s.name,s.slug
  from public.reevizit_catalogue_services s
  where s.id=any(v_all_service_ids);

  insert into public.reevizit_inquiry_packages(
    inquiry_id,package_id,package_name_snapshot,package_summary_snapshot,package_price_snapshot,package_currency_snapshot
  )
  select
    v_inquiry_id,p.id,p.name,p.summary,
    case
      when p.indicative_price_min is not null then p.indicative_price_min
      when count(s.id)>0
        and count(s.indicative_price_min)=count(s.id)
        and count(s.indicative_price_max)=count(s.id)
        and count(s.indicative_price_currency)=count(s.id)
        and count(distinct s.indicative_price_currency)=1
      then round(sum(s.indicative_price_min)*(1-coalesce(p.discount_percent,0)/100),2)
      else null
    end,
    case
      when p.indicative_price_min is not null then p.indicative_price_currency
      when count(s.id)>0
        and count(s.indicative_price_min)=count(s.id)
        and count(s.indicative_price_max)=count(s.id)
        and count(distinct s.indicative_price_currency)=1
      then min(s.indicative_price_currency)
      else null
    end
  from public.reevizit_catalogue_packages p
  cross join lateral unnest(public.reevizit_package_component_service_ids(p.id)) component(service_id)
  join public.reevizit_catalogue_services s on s.id=component.service_id
  where p.id=any(coalesce(p_package_ids,'{}'::uuid[]))
  group by p.id;

  insert into public.reevizit_inquiry_activity(inquiry_id,event_type,to_status)
  values(v_inquiry_id,'submitted','pending_review');

  return jsonb_build_object(
    'id',v_inquiry_id,'reference',v_reference,'status','pending_review',
    'selected_package_count',v_requested_package_count
  );
end
$function$;

revoke all on function public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[]) to service_role;

-- The verified Paystack event creates the inquiry from the exact brief submitted
-- at checkout, not a generic placeholder.
do $paystack_brief$
declare
  v_definition text;
begin
  v_definition:=pg_get_functiondef(
    'public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamp with time zone,boolean)'::regprocedure
  );
  if position('Consultation secured. Reevizit will confirm scope and next steps.' in v_definition)=0 then
    raise exception 'Paystack consultation inquiry source has drifted; brief integration aborted';
  end if;
  v_definition:=replace(
    v_definition,
    '''Consultation secured. Reevizit will confirm scope and next steps.''',
    'coalesce(nullif(v_consultation.client_brief,'''') ,''Consultation secured. Reevizit will confirm scope and next steps.'')'
  );
  if position('v_consultation.client_brief' in v_definition)=0 then
    raise exception 'Could not attach the customer brief to post-payment inquiry creation';
  end if;
  execute v_definition;
end
$paystack_brief$;

notify pgrst,'reload schema';
commit;
 then
    raise exception 'Invalid checkout idempotency identity' using errcode='22023';
  end if;

  perform set_config('reevizit.paystack_environment',p_environment,true);

  -- Serialize on the idempotency identity before deciding whether this is a
  -- retry or a new commercial commitment.
  perform pg_advisory_xact_lock(hashtextextended('consultation-checkout:'||p_idempotency_key,0));
  select * into v_existing_attempt
  from public.reevizit_payment_attempts
  where idempotency_key=p_idempotency_key;

  if not found then
    -- Keep the catalogue stable while comparing the customer's displayed
    -- snapshot with the authoritative calculation and creating the attempt.
    perform 1 from public.reevizit_catalogue_packages p
      where p.id=any(coalesce(p_package_ids,'{}'::uuid[])) for share;
    perform 1 from public.reevizit_catalogue_services s
      where s.id=any(coalesce(p_service_ids,'{}'::uuid[]))
        or exists (
          select 1 from unnest(coalesce(p_package_ids,'{}'::uuid[])) selected(package_id)
          where s.id=any(public.reevizit_package_component_service_ids(selected.package_id))
        )
      for share;
    perform 1 from public.reevizit_catalogue_package_services ps
      where ps.package_id=any(coalesce(p_package_ids,'{}'::uuid[])) for share;

    v_current_pricing:=public.reevizit_calculate_consultation_pricing(p_service_ids,p_package_ids);
    if p_expected_pricing_snapshot is distinct from v_current_pricing then
      raise exception 'Catalogue pricing changed. Review the updated selection and confirm it before payment.' using errcode='P0001';
    end if;
  end if;

  v_result:=public.reevizit_public_create_consultation_checkout(
    p_name,p_email,p_phone,p_service_ids,p_package_ids,p_idempotency_key,
    p_commitment_terms_accepted,p_commitment_terms_version,p_environment
  );
  v_consultation_id:=(v_result->>'consultation_id')::uuid;
  if v_consultation_id is null then
    raise exception 'Consultation checkout did not return a consultation identity' using errcode='23514';
  end if;

  select * into v_consultation
  from public.reevizit_consultations
  where id=v_consultation_id
  for update;
  if not found then
    raise exception 'Consultation checkout record was not found' using errcode='23503';
  end if;

  if v_result->>'reused'='true' then
    if v_consultation.client_brief is null or v_consultation.pricing_snapshot='{}'::jsonb then
      raise exception 'This older payment attempt has no customer brief and price snapshot. Start a new checkout.' using errcode='22023';
    end if;
    if v_consultation.client_brief is distinct from v_brief
      or lower(v_consultation.client_email) is distinct from lower(btrim(p_email))
      or v_consultation.client_name is distinct from btrim(p_name)
      or coalesce(v_consultation.client_phone,'') is distinct from coalesce(nullif(btrim(p_phone),''),'')
      or (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(v_consultation.service_ids,'{}'::uuid[])) x)
        is distinct from (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(p_service_ids,'{}'::uuid[])) x)
      or (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(v_consultation.package_ids,'{}'::uuid[])) x)
        is distinct from (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(coalesce(p_package_ids,'{}'::uuid[])) x) then
      raise exception 'This checkout identity is already bound to different customer details or selections' using errcode='23514';
    end if;
    if p_expected_pricing_snapshot->>'currency' is distinct from v_consultation.pricing_snapshot->>'currency'
      or (p_expected_pricing_snapshot->>'starting_value_ngn')::numeric is distinct from (v_consultation.pricing_snapshot->>'starting_value_ngn')::numeric
      or (p_expected_pricing_snapshot->>'commitment_fee_ngn')::numeric is distinct from (v_consultation.pricing_snapshot->>'commitment_fee_ngn')::numeric
      or p_expected_pricing_snapshot->'services' is distinct from v_consultation.pricing_snapshot->'services'
      or p_expected_pricing_snapshot->'packages' is distinct from v_consultation.pricing_snapshot->'packages' then
      raise exception 'This checkout identity is bound to a different price snapshot. Start a new checkout to confirm updated pricing.' using errcode='23514';
    end if;
    v_snapshot:=v_consultation.pricing_snapshot;
  else
    if v_consultation.client_brief is not null and v_consultation.client_brief is distinct from v_brief then
      raise exception 'This checkout identity is already bound to a different project brief' using errcode='23514';
    end if;
    v_snapshot:=jsonb_build_object(
      'version',1,
      'captured_at',now(),
      'currency','NGN',
      'starting_value_ngn',(v_current_pricing->>'starting_value_ngn')::numeric,
      'commitment_rate',(v_current_pricing->>'commitment_rate')::numeric,
      'commitment_fee_ngn',(v_current_pricing->>'commitment_fee_ngn')::numeric,
      'services',coalesce(v_current_pricing->'services','[]'::jsonb),
      'packages',coalesce(v_current_pricing->'packages','[]'::jsonb)
    );
    update public.reevizit_consultations
    set client_brief=v_brief,pricing_snapshot=v_snapshot,updated_at=now()
    where id=v_consultation_id;
  end if;

  return v_result || jsonb_build_object(
    'client_brief_saved',true,
    'pricing_snapshot',v_snapshot
  );
end
$function$;

revoke all on function public.reevizit_public_create_consultation_checkout_with_brief(text,text,text,text,uuid[],uuid[],jsonb,text,boolean,text,text) from public,anon,authenticated;
grant execute on function public.reevizit_public_create_consultation_checkout_with_brief(text,text,text,text,uuid[],uuid[],jsonb,text,boolean,text,text) to service_role;

-- Keep package ownership and included-service resolution consistent when the
-- post-payment inquiry is created. Service-scoped packages use service_id;
-- division packages use package-service links. Archived components remain
-- included in explicitly priced packages without being republished.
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
set search_path to ''
as $function$
declare
  v_inquiry_id uuid;
  v_reference text;
  v_valid_package_count integer;
  v_requested_count integer:=coalesce(cardinality(p_service_ids),0);
  v_requested_package_count integer:=coalesce(cardinality(p_package_ids),0);
  v_all_service_ids uuid[]:='{}'::uuid[];
begin
  if length(btrim(coalesce(p_name,''))) not between 2 and 120
    or length(btrim(coalesce(p_email,''))) not between 3 and 254
    or position('@' in p_email)<=1
    or length(btrim(coalesce(p_brief,''))) not between 20 and 5000 then
    raise exception 'Invalid inquiry details' using errcode='22023';
  end if;
  if v_requested_count>20 or v_requested_package_count>10
    or v_requested_count+v_requested_package_count=0 then
    raise exception 'Inquiry selection exceeds the allowed limits' using errcode='22023';
  end if;
  if v_requested_count<>(select count(distinct x) from unnest(coalesce(p_service_ids,'{}'::uuid[])) x)
    or v_requested_package_count<>(select count(distinct x) from unnest(coalesce(p_package_ids,'{}'::uuid[])) x) then
    raise exception 'Duplicate inquiry selections are not allowed' using errcode='22023';
  end if;

  if v_requested_package_count>0 then
    select count(*) into v_valid_package_count
    from public.reevizit_catalogue_packages p
    where p.id=any(p_package_ids)
      and coalesce(
        p.division,
        (select parent_service.division from public.reevizit_catalogue_services parent_service where parent_service.id=p.service_id),
        (select component_service.division
          from public.reevizit_catalogue_package_services ps
          join public.reevizit_catalogue_services component_service on component_service.id=ps.service_id
          where ps.package_id=p.id order by component_service.id limit 1)
      ) in ('design','technology')
      and p.status='published' and p.published_at is not null and p.published_at<=now();
    if v_valid_package_count<>v_requested_package_count then
      raise exception 'One or more selected packages are unavailable' using errcode='22023';
    end if;
    if exists (
      select 1 from unnest(p_package_ids) selected(package_id)
      where cardinality(public.reevizit_package_component_service_ids(selected.package_id))=0
    ) then
      raise exception 'A selected package has no included services' using errcode='22023';
    end if;
  end if;

  select coalesce(array_agg(distinct selected.service_id),'{}'::uuid[])
  into v_all_service_ids
  from (
    select unnest(coalesce(p_service_ids,'{}'::uuid[])) as service_id
    union
    select component.service_id
    from unnest(coalesce(p_package_ids,'{}'::uuid[])) selected_package(package_id)
    cross join lateral unnest(public.reevizit_package_component_service_ids(selected_package.package_id)) component(service_id)
  ) selected
  where selected.service_id is not null;

  if exists (
    select 1
    from unnest(coalesce(p_service_ids,'{}'::uuid[])) selected(service_id)
    where not exists (
      select 1 from unnest(coalesce(p_package_ids,'{}'::uuid[])) selected_package(package_id)
      where selected.service_id=any(public.reevizit_package_component_service_ids(selected_package.package_id))
    )
    and not exists (
      select 1 from public.reevizit_catalogue_services s
      where s.id=selected.service_id and s.status='published'
        and s.published_at is not null and s.published_at<=now()
    )
  ) then
    raise exception 'One or more selected standalone services are unavailable' using errcode='22023';
  end if;

  v_reference:='RVQ-'||to_char(current_date,'YYYY')||'-'||
    lpad(nextval('public.reevizit_inquiry_ref_seq')::text,6,'0');

  insert into public.reevizit_inquiries(reference,name,email,phone,brief)
  values(v_reference,trim(p_name),lower(trim(p_email)),nullif(trim(coalesce(p_phone,'')),''),trim(p_brief))
  returning id into v_inquiry_id;

  insert into public.reevizit_inquiry_services(inquiry_id,service_id,service_name_snapshot,service_slug_snapshot)
  select v_inquiry_id,s.id,s.name,s.slug
  from public.reevizit_catalogue_services s
  where s.id=any(v_all_service_ids);

  insert into public.reevizit_inquiry_packages(
    inquiry_id,package_id,package_name_snapshot,package_summary_snapshot,package_price_snapshot,package_currency_snapshot
  )
  select
    v_inquiry_id,p.id,p.name,p.summary,
    case
      when p.indicative_price_min is not null then p.indicative_price_min
      when count(s.id)>0
        and count(s.indicative_price_min)=count(s.id)
        and count(s.indicative_price_max)=count(s.id)
        and count(s.indicative_price_currency)=count(s.id)
        and count(distinct s.indicative_price_currency)=1
      then round(sum(s.indicative_price_min)*(1-coalesce(p.discount_percent,0)/100),2)
      else null
    end,
    case
      when p.indicative_price_min is not null then p.indicative_price_currency
      when count(s.id)>0
        and count(s.indicative_price_min)=count(s.id)
        and count(s.indicative_price_max)=count(s.id)
        and count(distinct s.indicative_price_currency)=1
      then min(s.indicative_price_currency)
      else null
    end
  from public.reevizit_catalogue_packages p
  cross join lateral unnest(public.reevizit_package_component_service_ids(p.id)) component(service_id)
  join public.reevizit_catalogue_services s on s.id=component.service_id
  where p.id=any(coalesce(p_package_ids,'{}'::uuid[]))
  group by p.id;

  insert into public.reevizit_inquiry_activity(inquiry_id,event_type,to_status)
  values(v_inquiry_id,'submitted','pending_review');

  return jsonb_build_object(
    'id',v_inquiry_id,'reference',v_reference,'status','pending_review',
    'selected_package_count',v_requested_package_count
  );
end
$function$;

revoke all on function public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[]) to service_role;

-- The verified Paystack event creates the inquiry from the exact brief submitted
-- at checkout, not a generic placeholder.
do $paystack_brief$
declare
  v_definition text;
begin
  v_definition:=pg_get_functiondef(
    'public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamp with time zone,boolean)'::regprocedure
  );
  if position('Consultation secured. Reevizit will confirm scope and next steps.' in v_definition)=0 then
    raise exception 'Paystack consultation inquiry source has drifted; brief integration aborted';
  end if;
  v_definition:=replace(
    v_definition,
    '''Consultation secured. Reevizit will confirm scope and next steps.''',
    'coalesce(nullif(v_consultation.client_brief,'''') ,''Consultation secured. Reevizit will confirm scope and next steps.'')'
  );
  if position('v_consultation.client_brief' in v_definition)=0 then
    raise exception 'Could not attach the customer brief to post-payment inquiry creation';
  end if;
  execute v_definition;
end
$paystack_brief$;

notify pgrst,'reload schema';
commit;
