-- Support explicitly priced NGN packages in consultation checkout.
-- Package-level prices are authoritative; included services are a fallback only.
-- Forward-only: does not modify existing invoices, payments, receipts, or ledger entries.
begin;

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
  v_inquiry jsonb;
  v_inquiry_id uuid;
  v_project public.reevizit_projects;
  v_invoice public.reevizit_invoices;
  v_attempt public.reevizit_payment_attempts;
  v_existing public.reevizit_payment_attempts;
  v_rate public.reevizit_exchange_rates;
  v_usd_total numeric(18,2) := 0;
  v_ngn_total numeric(18,2) := 0;
  v_fee_usd numeric(18,2) := 0;
  v_fee_ngn numeric(18,2) := 0;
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
    select p.client_email into v_title
    from public.reevizit_invoices i
    join public.reevizit_projects p on p.id=i.project_id
    where i.id=v_existing.invoice_id;
    return jsonb_build_object(
      'attempt',to_jsonb(v_existing),
      'email',v_title,
      'invoice_id',v_existing.invoice_id,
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
      and (s.indicative_price_min is null or s.indicative_price_max is null
        or s.indicative_price_min<=0 or s.indicative_price_currency not in ('USD','NGN'))
  ) then
    raise exception 'A selected service is missing a valid starting price or supported currency' using errcode='22023';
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
    where p.id=any(v_packages)
      and (
        (p.indicative_price_min is not null and
          (p.indicative_price_max is null or p.indicative_price_min<=0
            or p.indicative_price_currency not in ('USD','NGN')))
        or
        (p.indicative_price_min is null and not exists (
          select 1
          from public.reevizit_catalogue_package_services ps
          join public.reevizit_catalogue_services s on s.id=ps.service_id
          where ps.package_id=p.id
          group by ps.package_id
          having count(*)>0
            and count(*)=count(s.indicative_price_min)
            and count(*)=count(s.indicative_price_max)
            and count(distinct s.indicative_price_currency)=1
            and min(s.indicative_price_currency) in ('USD','NGN')
        ))
      )
  ) then
    raise exception 'A selected package needs a published price or consistently priced included services' using errcode='22023';
  end if;

  -- Standalone services retain their own currency. An explicit package price is
  -- authoritative; included service prices are only a fallback for unpriced packages.
  select
    coalesce(sum(priced.amount) filter (where priced.currency='USD'),0),
    coalesce(sum(priced.amount) filter (where priced.currency='NGN'),0)
  into v_usd_total,v_ngn_total
  from (
    select s.indicative_price_min as amount,s.indicative_price_currency as currency
    from public.reevizit_catalogue_services s
    where s.id=any(v_services)
      and not exists (
        select 1 from public.reevizit_catalogue_package_services ps
        where ps.package_id=any(v_packages) and ps.service_id=s.id
      )
    union all
    select
      case when p.indicative_price_min is not null then p.indicative_price_min
        else round(sum(s.indicative_price_min)*(1-coalesce(p.discount_percent,0)/100),2) end as amount,
      case when p.indicative_price_min is not null then p.indicative_price_currency
        else min(s.indicative_price_currency) end as currency
    from public.reevizit_catalogue_packages p
    join public.reevizit_catalogue_package_services ps on ps.package_id=p.id
    join public.reevizit_catalogue_services s on s.id=ps.service_id
    where p.id=any(v_packages)
    group by p.id,p.indicative_price_min,p.indicative_price_currency,p.discount_percent
  ) priced;

  if coalesce(v_usd_total,0)+coalesce(v_ngn_total,0)<=0 then
    raise exception 'The selected work has no payable starting value' using errcode='22023';
  end if;

  if v_usd_total>0 then
    select * into v_rate
    from public.reevizit_exchange_rates
    where base_currency='USD' and quote_currency='NGN'
      and observed_at >= now()-interval '36 hours'
    order by observed_at desc, recorded_at desc
    limit 1;
    if not found or v_rate.rate is null or v_rate.rate<=0 then
      raise exception 'A current USD to NGN reference rate is not available' using errcode='22023';
    end if;
    v_ngn_total := v_ngn_total + (v_usd_total*v_rate.rate);
    v_fee_usd := round((v_usd_total*0.10),2);
  end if;

  v_fee_ngn := round(((v_ngn_total*0.10)/100))*100;
  if v_fee_ngn<100 then v_fee_ngn:=100; end if;

  v_inquiry := public.reevizit_submit_inquiry(
    btrim(p_name), lower(btrim(p_email)), nullif(btrim(coalesce(p_phone,'')), ''),
    'Consultation checkout for the selected Reevizit services and packages.',
    v_all_services, v_packages
  );
  v_inquiry_id := (v_inquiry->>'id')::uuid;

  select 'Consultation - ' || left(string_agg(name, ', ' order by name),150)
  into v_title
  from (
    select s.name from public.reevizit_catalogue_services s
    where s.id=any(v_all_services)
    union
    select p.name from public.reevizit_catalogue_packages p where p.id=any(v_packages)
  ) selected_names;

  insert into public.reevizit_projects(
    project_number,inquiry_id,client_name,client_email,title,status
  ) values (
    public.reevizit_next_document_number('project',v_year),
    v_inquiry_id,btrim(p_name),lower(btrim(p_email)),left(coalesce(v_title,'Reevizit consultation'),200),'awaiting_payment'
  ) returning * into v_project;

  insert into public.reevizit_project_activity(project_id,event_type,to_status,note)
  values(v_project.id,'consultation_checkout_created','awaiting_payment','Customer started the 10% consultation commitment checkout.');

  insert into public.reevizit_invoices(
    invoice_number,project_id,currency,subtotal,discount,total,status,issued_at,
    fx_rate_id,fx_rate_value,fx_rate_source,fx_rate_observed_at
  ) values (
    public.reevizit_next_document_number('invoice',v_year),
    v_project.id,'NGN',v_fee_ngn,0,v_fee_ngn,'issued',now(),
    v_rate.id,v_rate.rate,v_rate.source,v_rate.observed_at
  ) returning * into v_invoice;

  insert into public.reevizit_invoice_items(invoice_id,description,quantity,unit_price,display_order)
  values(v_invoice.id,'Consultation commitment fee (10% of selected starting value)',1,v_fee_ngn,1);

  insert into public.reevizit_document_activity(document_type,document_id,event_type,metadata)
  values('invoice',v_invoice.id,'consultation_invoice_issued',
    jsonb_build_object('project_id',v_project.id,'inquiry_id',v_inquiry_id,
      'usd_starting_value',v_usd_total,'ngn_starting_value',v_ngn_total,
      'usd_fee',v_fee_usd,'ngn_fee',v_fee_ngn,'fx_rate',v_rate.rate));

  v_reference := 'RVZPAY-'||replace(gen_random_uuid()::text,'-','');
  insert into public.reevizit_payment_attempts(
    invoice_id,provider,provider_reference,idempotency_key,currency,amount,status,expires_at,
    commitment_terms_version,commitment_terms_accepted_at
  ) values (
    v_invoice.id,'paystack',v_reference,p_idempotency_key,'NGN',v_fee_ngn,'created',now()+interval '24 hours',
    p_commitment_terms_version,now()
  ) returning * into v_attempt;

  return jsonb_build_object(
    'attempt',to_jsonb(v_attempt),'email',v_project.client_email,
    'invoice_id',v_invoice.id,'inquiry_reference',v_inquiry->>'reference',
    'project_number',v_project.project_number,'usd_starting_value',v_usd_total,
    'ngn_starting_value',v_ngn_total,'usd_fee',v_fee_usd,'ngn_fee',v_fee_ngn,'fx_rate',v_rate.rate,
    'fx_rate_source',v_rate.source,'fx_rate_observed_at',v_rate.observed_at,
    'reused',false
  );
end;
$function$;


revoke all on function public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text) from public, anon, authenticated;
grant execute on function public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text) to service_role;

notify pgrst, 'reload schema';
commit;
