-- Correct consultation lifecycle: checkout records only consultation + payment attempt.
alter table public.reevizit_consultations
  add column if not exists client_name text,
  add column if not exists client_phone text,
  add column if not exists inquiry_id uuid references public.reevizit_inquiries(id);

alter table public.reevizit_projects
  add column if not exists consultation_id uuid references public.reevizit_consultations(id);
create unique index if not exists reevizit_projects_consultation_id_unique
  on public.reevizit_projects(consultation_id) where consultation_id is not null;

alter table public.reevizit_payment_attempts
  add column if not exists commitment_terms_version text,
  add column if not exists commitment_terms_accepted_at timestamptz;
drop function if exists public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text);

alter table public.reevizit_payment_attempts
  add column if not exists commitment_terms_version text,
  add column if not exists commitment_terms_accepted_at timestamptz;

create or replace function public.reevizit_public_create_consultation_checkout(
  p_name text,
  p_email text,
  p_phone text,
  p_service_ids uuid[],
  p_package_ids uuid[],
  p_idempotency_key text,
  p_commitment_terms_accepted boolean,
  p_commitment_terms_version text
)
returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  v_services uuid[] := coalesce(p_service_ids, '{}'::uuid[]);
  v_packages uuid[] := coalesce(p_package_ids, '{}'::uuid[]);
  v_all_services uuid[] := '{}'::uuid[];
  v_consultation public.reevizit_consultations;
  v_attempt public.reevizit_payment_attempts;
  v_selection_services jsonb;
  v_selection_packages jsonb;
  v_existing public.reevizit_payment_attempts;
  v_rate public.reevizit_exchange_rates;
  v_usd_total numeric(18,2);
  v_fee_usd numeric(18,2);
  v_fee_ngn numeric(18,2);
  v_title text;
  v_reference text;
  v_year integer := extract(year from now())::integer;
begin
  if p_commitment_terms_accepted is distinct from true
    or p_commitment_terms_version is distinct from 'consultation-commitment-v1' then
    raise exception 'Consultation commitment terms must be accepted' using errcode='22023';
  end if;

  if length(btrim(coalesce(p_name,''))) not between 2 and 120
    or length(btrim(coalesce(p_email,''))) not between 3 and 254
    or position('@' in p_email)<=1 or position('.' in split_part(p_email,'@',2))<=1
    or length(coalesce(p_phone,'')) > 32
    or length(coalesce(p_idempotency_key,'')) not between 16 and 128
    or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$'
    or cardinality(v_services) > 20
    or cardinality(v_packages) > 10
    or cardinality(v_services) + cardinality(v_packages) = 0 then
    raise exception 'Invalid consultation checkout details' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('consultation-checkout:'||p_idempotency_key,0));
  select * into v_existing from public.reevizit_payment_attempts where idempotency_key=p_idempotency_key;
  if found then
    if v_existing.commitment_terms_accepted_at is null
      or v_existing.commitment_terms_version is distinct from p_commitment_terms_version then
      raise exception 'A new checkout is required to record acceptance of the current consultation terms' using errcode='22023';
    end if;
    select * into v_consultation from public.reevizit_consultations where id=v_existing.consultation_id;
    if not found then raise exception 'Existing checkout is not a consultation commitment' using errcode='22023'; end if;
    return jsonb_build_object(
      'attempt',to_jsonb(v_existing),
      'email',v_consultation.client_email,
      'consultation_id',v_consultation.id,
      'consultation_reference',v_consultation.reference,
      'reused',true
    );
  end if;

  if cardinality(v_services) <> (select count(distinct x) from unnest(v_services) x)
    or cardinality(v_packages) <> (select count(distinct x) from unnest(v_packages) x) then
    raise exception 'Duplicate catalogue selections are not allowed' using errcode='22023';
  end if;

  if exists (
    select 1 from unnest(v_services) selected(id)
    left join public.reevizit_catalogue_services s on s.id=selected.id
    where s.id is null or s.status<>'published' or s.published_at>now()
  ) then
    raise exception 'One or more selected services are unavailable' using errcode='22023';
  end if;

  if exists (
    select 1 from unnest(v_packages) selected(id)
    left join public.reevizit_catalogue_packages p on p.id=selected.id
    where p.id is null or p.division not in ('design','technology')
      or p.status<>'published' or p.published_at>now()
  ) then
    raise exception 'One or more selected packages are unavailable' using errcode='22023';
  end if;

  select coalesce(array_agg(distinct service_id), '{}'::uuid[]) into v_all_services
  from (
    select unnest(v_services) as service_id
    union
    select ps.service_id
    from public.reevizit_catalogue_package_services ps
    where ps.package_id=any(v_packages)
  ) selected;

  if exists (
    select 1
    from public.reevizit_catalogue_package_services ps
    join public.reevizit_catalogue_services s on s.id=ps.service_id
    where ps.package_id=any(v_packages)
      and (s.status<>'published' or s.published_at>now())
  ) then
    raise exception 'A selected package contains an unavailable service' using errcode='22023';
  end if;

  if exists (
    select 1 from public.reevizit_catalogue_services s
    where s.id=any(v_services)
      and (s.indicative_price_min is null or s.indicative_price_currency<>'USD')
  ) then
    raise exception 'A selected service is missing a valid USD starting price' using errcode='22023';
  end if;

  if exists (
    select 1
    from public.reevizit_catalogue_packages p
    where p.id=any(v_packages)
      and not exists (
        select 1 from public.reevizit_catalogue_package_services ps
        join public.reevizit_catalogue_services s on s.id=ps.service_id
        where ps.package_id=p.id
      )
  ) then
    raise exception 'A selected package has no included services' using errcode='22023';
  end if;

  if exists (
    select 1
    from public.reevizit_catalogue_packages p
    join public.reevizit_catalogue_package_services ps on ps.package_id=p.id
    join public.reevizit_catalogue_services s on s.id=ps.service_id
    where p.id=any(v_packages)
      and (s.indicative_price_min is null or s.indicative_price_currency<>'USD')
  ) then
    raise exception 'A selected package is missing valid USD starting prices' using errcode='22023';
  end if;

  select
    coalesce((
      select sum(s.indicative_price_min)
      from public.reevizit_catalogue_services s
      where s.id=any(v_services)
        and not exists (
          select 1 from public.reevizit_catalogue_package_services ps
          where ps.package_id=any(v_packages) and ps.service_id=s.id
        )
    ),0)
    +
    coalesce((
      select sum(package_total.price)
      from (
        select p.id,
          round(sum(s.indicative_price_min) * (1-coalesce(p.discount_percent,0)/100),2) as price
        from public.reevizit_catalogue_packages p
        join public.reevizit_catalogue_package_services ps on ps.package_id=p.id
        join public.reevizit_catalogue_services s on s.id=ps.service_id
        where p.id=any(v_packages)
        group by p.id,p.discount_percent
      ) package_total
    ),0)
  into v_usd_total;

  if v_usd_total is null or v_usd_total<=0 then
    raise exception 'The selected work has no payable starting value' using errcode='22023';
  end if;

  select * into v_rate
  from public.reevizit_exchange_rates
  where base_currency='USD' and quote_currency='NGN'
    and observed_at >= now()-interval '36 hours'
  order by observed_at desc, recorded_at desc
  limit 1;
  if not found or v_rate.rate is null or v_rate.rate<=0 then
    raise exception 'A current USD to NGN reference rate is not available' using errcode='22023';
  end if;

  v_fee_usd := round(v_usd_total*0.10,2);
  v_fee_ngn := round((v_fee_usd*v_rate.rate)/100)*100;
  if v_fee_ngn<100 then v_fee_ngn:=100; end if;

  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) order by s.name),'[]'::jsonb)
    into v_selection_services from public.reevizit_catalogue_services s where s.id=any(v_all_services);
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) order by p.name),'[]'::jsonb)
    into v_selection_packages from public.reevizit_catalogue_packages p where p.id=any(v_packages);

  v_reference := 'CON-'||to_char(now(),'YYYY')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
  insert into public.reevizit_consultations(
    reference,client_name,client_email,client_phone,service_ids,package_ids,selected_services,selected_packages,
    starting_value_usd,commitment_fee_usd,commitment_fee_ngn,fx_rate_id,fx_rate_value,
    fx_rate_source,fx_rate_observed_at,environment
  ) values (
    v_reference,btrim(p_name),lower(btrim(p_email)),nullif(btrim(coalesce(p_phone,'')),''),
    v_all_services,v_packages,v_selection_services,v_selection_packages,
    v_usd_total,v_fee_usd,v_fee_ngn,v_rate.id,v_rate.rate,v_rate.source,v_rate.observed_at,
    coalesce(nullif(current_setting('reevizit.paystack_environment',true),''),'test')
  ) returning * into v_consultation;

  v_reference := 'RVZPAY-'||replace(gen_random_uuid()::text,'-','');
  insert into public.reevizit_payment_attempts(
    invoice_id,consultation_id,provider,provider_reference,idempotency_key,currency,amount,status,expires_at,
    commitment_terms_version,commitment_terms_accepted_at,environment
  ) values (
    null,v_consultation.id,'paystack',v_reference,p_idempotency_key,'NGN',v_fee_ngn,'created',now()+interval '24 hours',
    p_commitment_terms_version,now(),coalesce(nullif(current_setting('reevizit.paystack_environment',true),''),'test')
  ) returning * into v_attempt;

  return jsonb_build_object(
    'attempt',to_jsonb(v_attempt),'email',v_consultation.client_email,
    'consultation_id',v_consultation.id,'consultation_reference',v_consultation.reference,
    'usd_starting_value',v_usd_total,'usd_fee',v_fee_usd,'ngn_fee',v_fee_ngn,
    'fx_rate',v_rate.rate,'fx_rate_source',v_rate.source,'fx_rate_observed_at',v_rate.observed_at,
    'reused',false
  );
end;
$function$;

revoke all on function public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text) from public, anon, authenticated;
grant execute on function public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text) to service_role;

-- Make the new eight-argument RPC visible to the Supabase Data API immediately.
notify pgrst, 'reload schema';

-- Exact successful consultation payments create the inquiry and project in the same
-- transaction as payment confirmation and receipt issuance.
do $migration$
declare
  v_definition text;
  v_injection text := $inject$
  if v_exception is null then
    if v_consultation.inquiry_id is null then
      v_inquiry := public.reevizit_submit_inquiry(
        v_consultation.client_name,v_consultation.client_email,v_consultation.client_phone,
        'Consultation secured. Reevizit will confirm scope and next steps.',
        v_consultation.service_ids,v_consultation.package_ids
      );
      v_inquiry_id := (v_inquiry->>'id')::uuid;
    else
      v_inquiry_id := v_consultation.inquiry_id;
    end if;
    select * into v_project from public.reevizit_projects
      where consultation_id=v_consultation.id for update;
    if not found then
      select 'Consultation - '||left(string_agg(item_name,', ' order by item_name),150)
        into v_title
      from (
        select s.name item_name from public.reevizit_catalogue_services s where s.id=any(v_consultation.service_ids)
        union
        select p.name item_name from public.reevizit_catalogue_packages p where p.id=any(v_consultation.package_ids)
      ) selected_names;
      insert into public.reevizit_projects(
        project_number,consultation_id,inquiry_id,client_name,client_email,title,status
      ) values (
        public.reevizit_next_document_number('project',extract(year from now())::integer),
        v_consultation.id,v_inquiry_id,v_consultation.client_name,v_consultation.client_email,
        left(coalesce(v_title,'Reevizit consultation'),200),'awaiting_payment'
      ) returning * into v_project;
      insert into public.reevizit_project_activity(project_id,event_type,to_status,note)
      values(v_project.id,'consultation_commitment_secured','awaiting_payment',
        'The 10% consultation commitment payment was verified by Paystack.');
    end if;
    update public.reevizit_consultations set inquiry_id=v_inquiry_id,agreed_project_id=v_project.id,
      updated_at=now() where id=v_consultation.id;
  end if;
  $inject$;
begin
  v_definition := pg_get_functiondef(
    'public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamp with time zone,boolean)'::regprocedure
  );
  v_definition := replace(v_definition,
    'declare'||chr(10)||' v_attempt public.reevizit_payment_attempts;',
    'declare'||chr(10)||' v_inquiry jsonb;'||chr(10)||' v_inquiry_id uuid;'||chr(10)||' v_project public.reevizit_projects;'||chr(10)||' v_title text;'||chr(10)||' v_attempt public.reevizit_payment_attempts;'
  );
  v_definition := replace(v_definition,
    'if v_exception is null then'||chr(10)||'   insert into public.reevizit_receipts',
    'if v_exception is null then'||chr(10)||'   insert into public.reevizit_receipts'
  );
  v_definition := replace(v_definition,
    'v_payment.id,null,v_consultation.id,''NGN'',p_amount) returning * into v_receipt;'||chr(10)||'  else',
    'v_payment.id,null,v_consultation.id,''NGN'',p_amount) returning * into v_receipt;'||chr(10)||'   '||v_injection||chr(10)||'  else'
  );
  if position('consultation_commitment_secured' in v_definition)=0 then
    raise exception 'Consultation webhook lifecycle injection failed';
  end if;
  execute v_definition;
end
$migration$;

notify pgrst, 'reload schema';
