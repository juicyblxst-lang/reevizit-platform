-- Full consultation-to-project cycle against the real RPCs in an isolated PostgreSQL 17 database.
begin;
do $$
declare
  v_actor uuid:=gen_random_uuid();
  v_service uuid;
  v_empty_priced_package uuid;
  v_archived_service uuid;
  v_archived_package uuid;
  v_unpriced_archived_package uuid;
  v_service_package_one uuid;
  v_service_package_two uuid;
  v_archived_pricing jsonb;
  v_package uuid;
  v_admin_package jsonb;
  v_admin_package_id uuid;
  v_fallback_package uuid;
  v_pricing jsonb;
  v_service_pricing jsonb;
  v_rate uuid;
  v_checkout jsonb;
  v_checkout_retry jsonb;
  v_package_checkout jsonb;
  v_package_consultation uuid;
  v_package_attempt jsonb;
  v_package_event jsonb;
  v_package_payment uuid;
  v_collision_checkout jsonb;
  v_collision_attempt jsonb;
  v_collision_event jsonb;
  v_package_inquiry uuid;
  v_package_inquiry_result jsonb;
  v_package_inquiry_id uuid;
  v_standalone_inquiry_result jsonb;
  v_standalone_inquiry_id uuid;
  v_attempt jsonb;
  v_initialization_claim jsonb;
  v_duplicate_claim jsonb;
  v_finalized_attempt jsonb;
  v_lease_checkout jsonb;
  v_lease_claim jsonb;
  v_lease_attempt_id uuid;
  v_consultation uuid;
  v_reference text;
  v_event jsonb;
  v_retry jsonb;
  v_payment uuid;
  v_project uuid;
  v_inquiry uuid;
  v_quote uuid;
  v_reused jsonb;
  v_credit jsonb;
  v_count integer;
  v_checkout_exception jsonb;
  v_exception_attempt jsonb;
  v_exception_consultation uuid;
  v_exception_result jsonb;
  v_settlement jsonb;
  v_settlement_id uuid;
  v_statement jsonb;
  v_import_id uuid;
  v_statement_line uuid;
  v_clearing_balance numeric(20,2);
begin
  insert into auth.users(id) values(v_actor);

  insert into public.reevizit_catalogue_services(
    division,name,slug,summary,status,indicative_price_min,indicative_price_max,
    indicative_price_currency,published_at
  ) values(
    'technology','Lifecycle test service','lifecycle-test-service','Lifecycle test service',
    'published',10000,10000,'NGN',now()
  ) returning id into v_service;

  insert into public.reevizit_catalogue_packages(
    division,name,summary,scope,deliverables,status,published_at,
    indicative_price_min,indicative_price_max,indicative_price_currency,discount_percent
  ) values(
    'technology','Empty priced package','A deliberately invalid package','[]'::jsonb,'[]'::jsonb,
    'published',now(),1000,1000,'NGN',0
  ) returning id into v_empty_priced_package;
  v_count:=0;
  begin
    perform public.reevizit_calculate_consultation_pricing('{}'::uuid[],array[v_empty_priced_package]::uuid[]);
  exception when sqlstate '22023' then
    v_count:=1;
  end;
  if v_count<>1 then
    raise exception 'An explicitly priced package without included services passed consultation pricing';
  end if;
  delete from public.reevizit_catalogue_packages where id=v_empty_priced_package;

  v_count:=0;
  begin
    perform public.reevizit_admin_create_catalogue_package_with_discount_reason(
      v_service,
      jsonb_build_object('name','Reasonless discount package','summary','Test package','status','draft','discount_percent',15),
      v_actor,'{}'::jsonb,null
    );
  exception when sqlstate '22023' then
    v_count:=1;
  end;
  if v_count<>1 then
    raise exception 'Catalogue package discount without authorization reason was accepted';
  end if;

  v_admin_package:=public.reevizit_admin_create_catalogue_package_with_discount_reason(
    v_service,
    jsonb_build_object('name','Authorized discount package','summary','Test package','status','draft',
      'scope','[]'::jsonb,'deliverables','[]'::jsonb,'discount_percent',15),
    v_actor,'{}'::jsonb,'Approved 15 percent introductory commercial discount'
  );
  v_admin_package_id:=(v_admin_package->>'id')::uuid;
  if v_admin_package_id is null
    or (select discount_percent from public.reevizit_catalogue_packages where id=v_admin_package_id)<>15
    or not exists(select 1 from public.reevizit_audit_log
      where entity_type='catalogue_package' and entity_id=v_admin_package_id::text
        and action='catalogue.package_created' and actor_user_id=v_actor
        and metadata->>'discount_reason'='Approved 15 percent introductory commercial discount'
        and (metadata->>'discount_percent_before')::numeric=0
        and (metadata->>'discount_percent_after')::numeric=15
        and (metadata->'before'->>'discount_percent')::numeric=0
        and (metadata->'after'->>'discount_percent')::numeric=15) then
    raise exception 'Catalogue package discount reason, actor or before/after audit metadata was not persisted';
  end if;

  v_count:=0;
  begin
    perform public.reevizit_admin_update_catalogue_package_with_discount_reason(
      v_admin_package_id,jsonb_build_object('discount_percent',20),v_actor,'{}'::jsonb,null
    );
  exception when sqlstate '22023' then
    v_count:=1;
  end;
  if v_count<>1 then
    raise exception 'Catalogue package discount update without a reason was accepted';
  end if;
  perform public.reevizit_admin_update_catalogue_package_with_discount_reason(
    v_admin_package_id,jsonb_build_object('discount_percent',20),v_actor,'{}'::jsonb,
    'Approved revised discount after commercial review'
  );
  if (select discount_percent from public.reevizit_catalogue_packages where id=v_admin_package_id)<>20
    or not exists(select 1 from public.reevizit_audit_log
      where entity_type='catalogue_package' and entity_id=v_admin_package_id::text
        and action='catalogue.package_updated' and actor_user_id=v_actor
        and metadata->>'discount_reason'='Approved revised discount after commercial review'
        and (metadata->>'discount_percent_before')::numeric=15
        and (metadata->>'discount_percent_after')::numeric=20
        and (metadata->'before'->>'discount_percent')::numeric=15
        and (metadata->'after'->>'discount_percent')::numeric=20) then
    raise exception 'Catalogue package discount update did not preserve actor and before/after authorization audit';
  end if;

  insert into public.reevizit_exchange_rates(base_currency,quote_currency,rate,source,observed_at)
  values('USD','NGN',1500,'lifecycle_test',now()) returning id into v_rate;

  -- An explicit NGN package price must override its included component price,
  -- and a component selected both directly and through a package is charged once.
  insert into public.reevizit_catalogue_packages(
    division,service_id,name,summary,status,indicative_price_min,indicative_price_max,
    indicative_price_currency,published_at
  ) values(
    null,v_service,'NGN package precedence test','Package pricing precedence test',
    'published',4500000,4500000,'NGN',now()
  ) returning id into v_package;
  insert into public.reevizit_catalogue_package_services(package_id,service_id)
  values(v_package,v_service);
  if cardinality(public.reevizit_package_component_service_ids(v_package))<>1 then
    raise exception 'Canonical package component resolver did not de-duplicate parent and linked service';
  end if;

  v_pricing:=public.reevizit_calculate_consultation_pricing(
    array[v_service]::uuid[],array[v_package]::uuid[]
  );
  if (v_pricing->>'starting_value_ngn')::numeric<>4500000
    or (v_pricing->>'commitment_fee_ngn')::numeric<>450000 then
    raise exception 'Explicit NGN package pricing or component de-duplication failed: %',v_pricing;
  end if;

  insert into public.reevizit_catalogue_services(
    division,service_category,display_order,name,slug,summary,status,
    indicative_price_min,indicative_price_max,indicative_price_currency,published_at
  ) values(
    'design','Test',99,'Archived Package Component Test','archived-package-component-test',
    'Archived component used to validate explicit package price precedence.',
    'archived',null,null,null,null
  ) returning id into v_archived_service;

  insert into public.reevizit_catalogue_packages(
    division,name,summary,status,indicative_price_min,indicative_price_max,
    indicative_price_currency,published_at
  ) values(
    'design','Explicit NGN Package With Archived Component','Explicit price must remain sellable.',
    'published',200000,200000,'NGN',now()
  ) returning id into v_archived_package;
  insert into public.reevizit_catalogue_package_services(package_id,service_id)
  values(v_archived_package,v_archived_service);

  insert into public.reevizit_catalogue_packages(
    service_id,name,summary,status,indicative_price_min,indicative_price_max,
    indicative_price_currency,published_at
  ) values(
    v_service,'Service Option One','Mutually exclusive package test','published',10000,10000,'NGN',now()
  ) returning id into v_service_package_one;

  insert into public.reevizit_catalogue_packages(
    service_id,name,summary,status,indicative_price_min,indicative_price_max,
    indicative_price_currency,published_at
  ) values(
    v_service,'Service Option Two','Mutually exclusive package test','published',20000,20000,'NGN',now()
  ) returning id into v_service_package_two;

  v_count:=0;
  begin
    perform public.reevizit_calculate_consultation_pricing(
      '{}'::uuid[],array[v_service_package_one,v_service_package_two]::uuid[]
    );
  exception when sqlstate '22023' then
    v_count:=1;
  end;
  if v_count<>1 then
    raise exception 'Multiple mutually exclusive packages for one service were accepted';
  end if;

  v_count:=0;
  begin
    perform public.reevizit_submit_inquiry(
      'Invalid Package Combination','invalid-package-combination@example.invalid','+2348000000007',
      'This inquiry must reject two alternative packages for one service.',
      '{}'::uuid[],array[v_service_package_one,v_service_package_two]::uuid[]
    );
  exception when sqlstate '22023' then
    v_count:=1;
  end;
  if v_count<>1 then
    raise exception 'Inquiry submission accepted multiple packages for one service';
  end if;

  v_archived_pricing:=public.reevizit_calculate_consultation_pricing(
    '{}'::uuid[],array[v_archived_package]::uuid[]
  );
  if (v_archived_pricing->>'starting_value_ngn')::numeric<>200000
    or (v_archived_pricing->>'commitment_fee_ngn')::numeric<>20000 then
    raise exception 'An explicit NGN package was incorrectly blocked by an archived legacy component: %',v_archived_pricing;
  end if;

  insert into public.reevizit_catalogue_packages(
    division,name,summary,status,indicative_price_min,indicative_price_max,
    indicative_price_currency,published_at
  ) values(
    'design','Unpriced Package With Archived Component','Fallback pricing must require live NGN components.',
    'published',null,null,null,now()
  ) returning id into v_unpriced_archived_package;
  insert into public.reevizit_catalogue_package_services(package_id,service_id)
  values(v_unpriced_archived_package,v_archived_service);
  v_count:=0;
  begin
    perform public.reevizit_calculate_consultation_pricing(
      '{}'::uuid[],array[v_unpriced_archived_package]::uuid[]
    );
  exception when sqlstate '22023' then
    v_count:=1;
  end;
  if v_count<>1 then
    raise exception 'An unpriced package with an archived component was incorrectly accepted';
  end if;

  v_package_inquiry_result:=public.reevizit_submit_inquiry(
    'Package Selection Test','package-selection@example.invalid','+2348000000008',
    'A canonical package-only inquiry test with a complete brief.',
    array[v_service]::uuid[],array[v_package]::uuid[]
  );
  v_package_inquiry_id:=(v_package_inquiry_result->>'id')::uuid;
  if v_package_inquiry_id is null
    or exists(select 1 from public.reevizit_inquiry_services
      where inquiry_id=v_package_inquiry_id and service_id=v_service)
    or (select package_price_snapshot from public.reevizit_inquiry_packages
      where inquiry_id=v_package_inquiry_id and package_id=v_package) is distinct from 4500000
    or (select package_currency_snapshot from public.reevizit_inquiry_packages
      where inquiry_id=v_package_inquiry_id and package_id=v_package) is distinct from 'NGN' then
    raise exception 'Package components were duplicated as standalone services or package price snapshot was incorrect';
  end if;

  v_standalone_inquiry_result:=public.reevizit_submit_inquiry(
    'Standalone Service Snapshot Test','standalone-snapshot@example.invalid','+2348000000006',
    'A standalone service inquiry must preserve its NGN price range.',
    array[v_service]::uuid[],'{}'::uuid[]
  );
  v_standalone_inquiry_id:=(v_standalone_inquiry_result->>'id')::uuid;
  if v_standalone_inquiry_id is null
    or (select service_price_min_snapshot from public.reevizit_inquiry_services
      where inquiry_id=v_standalone_inquiry_id and service_id=v_service) is distinct from 10000
    or (select service_currency_snapshot from public.reevizit_inquiry_services
      where inquiry_id=v_standalone_inquiry_id and service_id=v_service) is distinct from 'NGN' then
    raise exception 'Standalone service inquiry did not preserve its NGN item price snapshot';
  end if;

  v_count:=0;
  begin
    update public.reevizit_inquiry_services
    set service_price_min_snapshot=0
    where inquiry_id=v_standalone_inquiry_id and service_id=v_service;
  exception when sqlstate '23514' then
    v_count:=1;
  end;
  if v_count<>1 then
    raise exception 'Standalone inquiry price snapshot was mutable';
  end if;

  v_count:=0;
  begin
    update public.reevizit_inquiry_packages
    set package_price_snapshot=0
    where inquiry_id=v_package_inquiry_id and package_id=v_package;
  exception when sqlstate '23514' then
    v_count:=1;
  end;
  if v_count<>1 then
    raise exception 'Package inquiry price snapshot was mutable';
  end if;

  update public.reevizit_catalogue_packages set discount_percent=10 where id=v_package;
  v_pricing:=public.reevizit_calculate_consultation_pricing('{}'::uuid[],array[v_package]::uuid[]);
  if (v_pricing->>'starting_value_ngn')::numeric<>4500000 then
    raise exception 'Authorized package discount incorrectly changed an explicit package price';
  end if;
  insert into public.reevizit_catalogue_packages(
    division,service_id,name,summary,status,discount_percent,published_at
  ) values(
    'technology',null,'Discount fallback test','Discount fallback test',
    'published',10,now()
  ) returning id into v_fallback_package;
  insert into public.reevizit_catalogue_package_services(package_id,service_id)
  values(v_fallback_package,v_service);
  v_pricing:=public.reevizit_calculate_consultation_pricing('{}'::uuid[],array[v_fallback_package]::uuid[]);
  if (v_pricing->>'starting_value_ngn')::numeric<>9000
    or (v_pricing->>'commitment_fee_ngn')::numeric<>900 then
    raise exception 'Authorized discount was not applied correctly to component-derived NGN package price: %',v_pricing;
  end if;
  begin
    update public.reevizit_catalogue_packages set discount_percent=101 where id=v_fallback_package;
    raise exception 'Database allowed a package discount above 100 percent';
  exception when check_violation then
    null;
  end;
  update public.reevizit_catalogue_services set status='archived' where id=v_service;
  v_pricing:=public.reevizit_calculate_consultation_pricing(
    '{}'::uuid[],array[v_package]::uuid[]
  );
  if (v_pricing->>'starting_value_ngn')::numeric<>4500000 then
    raise exception 'Explicitly priced package incorrectly rejected an archived included service';
  end if;
  update public.reevizit_catalogue_services set status='published' where id=v_service;

  perform set_config('reevizit.paystack_environment','test',true);
  v_pricing:=public.reevizit_calculate_consultation_pricing(array[v_service]::uuid[],'{}'::uuid[]);
  v_service_pricing:=v_pricing;

  update public.reevizit_catalogue_services
  set indicative_price_min=11000,indicative_price_max=11000
  where id=v_service;
  v_count:=0;
  begin
    perform public.reevizit_public_create_consultation_checkout_with_brief(
      'Lifecycle Test Client','lifecycle-client@example.invalid','+2348000000000',
      'We need a customer portal that helps our clients manage their accounts and requests.',
      array[v_service]::uuid[],'{}'::uuid[],v_service_pricing,'lifecycle-stale-price-idempotency-0001',
      true,'consultation-commitment-v1','test'
    );
  exception when sqlstate 'P0001' then
    v_count:=1;
  end;
  if v_count<>1 then
    raise exception 'Checkout accepted a stale customer price snapshot without requiring a refreshed acknowledgement';
  end if;
  update public.reevizit_catalogue_services
  set indicative_price_min=10000,indicative_price_max=10000
  where id=v_service;
  v_pricing:=public.reevizit_calculate_consultation_pricing(array[v_service]::uuid[],'{}'::uuid[]);
  v_service_pricing:=v_pricing;
  v_checkout:=public.reevizit_public_create_consultation_checkout_with_brief(
    'Lifecycle Test Client','lifecycle-client@example.invalid','+2348000000000',
    'We need a customer portal that helps our clients manage their accounts and requests.',
    array[v_service]::uuid[],'{}'::uuid[],v_service_pricing,'lifecycle-checkout-idempotency-0001',
    true,'consultation-commitment-v1','test'
  );
  v_attempt:=v_checkout->'attempt';
  v_consultation:=(v_checkout->>'consultation_id')::uuid;
  v_reference:=v_attempt->>'provider_reference';

  v_initialization_claim:=public.reevizit_admin_claim_paystack_attempt_initialization((v_attempt->>'id')::uuid);
  if v_initialization_claim->>'claimed'<>'true' then
    raise exception 'First provider initialization request did not acquire the atomic claim: %',v_initialization_claim;
  end if;
  v_duplicate_claim:=public.reevizit_admin_claim_paystack_attempt_initialization((v_attempt->>'id')::uuid);
  if v_duplicate_claim->>'claimed'<>'false' or v_duplicate_claim->>'state'<>'in_progress' then
    raise exception 'Concurrent provider initialization was not blocked: %',v_duplicate_claim;
  end if;
  v_finalized_attempt:=public.reevizit_admin_finalize_paystack_attempt(
    (v_attempt->>'id')::uuid,'https://checkout.paystack.com/lifecycle-test-token'
  );
  if v_finalized_attempt->>'provider_initialization_state'<>'completed'
    or v_finalized_attempt->>'status'<>'pending' then
    raise exception 'Claimed provider initialization did not finalize exactly once';
  end if;

  -- An expired initialization lease has an unknown provider outcome and must
  -- be held for review, never reclaimed for a second Paystack session.
  v_lease_checkout:=public.reevizit_public_create_consultation_checkout_with_brief(
    'Lease Review Client','lease-review@example.invalid','+2348000000002',
    'We need a second consultation checkout to test an expired provider initialization lease.',
    array[v_service]::uuid[],'{}'::uuid[],v_service_pricing,'lifecycle-expired-lease-idempotency-0001',
    true,'consultation-commitment-v1','test'
  );
  v_lease_attempt_id:=(v_lease_checkout->'attempt'->>'id')::uuid;
  v_lease_claim:=public.reevizit_admin_claim_paystack_attempt_initialization(v_lease_attempt_id);
  if v_lease_claim->>'claimed'<>'true' then
    raise exception 'A fresh payment attempt did not acquire its initialization lease';
  end if;
  update public.reevizit_payment_attempts
  set provider_initialization_lease_until=now()-interval '1 second'
  where id=v_lease_attempt_id;
  v_lease_claim:=public.reevizit_admin_claim_paystack_attempt_initialization(v_lease_attempt_id);
  if v_lease_claim->>'claimed'<>'false'
    or v_lease_claim->>'state'<>'review_required'
    or (select status from public.reevizit_payment_attempts where id=v_lease_attempt_id)<>'review_required' then
    raise exception 'An expired provider initialization lease was reclaimed instead of held for manual review: %',v_lease_claim;
  end if;

  if v_consultation is null or v_reference is null then
    raise exception 'Checkout did not return consultation and payment attempt identifiers';
  end if;
  if (select starting_value_ngn from public.reevizit_consultations where id=v_consultation)<>10000
    or (select commitment_fee_ngn from public.reevizit_consultations where id=v_consultation)<>1000 then
    raise exception 'Consultation did not snapshot the exact NGN starting value and 10 percent commitment';
  end if;
  if (select starting_value_usd is null or commitment_fee_usd is null or fx_rate_value<>1500
      from public.reevizit_consultations where id=v_consultation) then
    raise exception 'Derived USD compatibility snapshots were not preserved for the legacy project-credit path';
  end if;
  if (select client_brief<>'We need a customer portal that helps our clients manage their accounts and requests.'
      or pricing_snapshot->>'currency'<>'NGN'
      or (pricing_snapshot->>'starting_value_ngn')::numeric<>10000
      or (pricing_snapshot->>'commitment_fee_ngn')::numeric<>1000
      or (pricing_snapshot->'services'->0->>'amount_ngn')::numeric<>10000
      from public.reevizit_consultations where id=v_consultation) then
    raise exception 'Consultation brief or item-level NGN price snapshot was not preserved';
  end if;

  v_checkout_retry:=public.reevizit_public_create_consultation_checkout_with_brief(
    'Lifecycle Test Client','lifecycle-client@example.invalid','+2348000000000',
    'We need a customer portal that helps our clients manage their accounts and requests.',
    array[v_service]::uuid[],'{}'::uuid[],v_service_pricing,'lifecycle-checkout-idempotency-0001',
    true,'consultation-commitment-v1','test'
  );
  if v_checkout_retry->>'reused'<>'true'
    or (v_checkout_retry->>'consultation_id')::uuid<>v_consultation then
    raise exception 'An identical checkout retry did not reuse the original consultation identity';
  end if;
  begin
    perform public.reevizit_public_create_consultation_checkout_with_brief(
      'Different Client','different@example.invalid','+2348000000000',
      'We need a customer portal that helps our clients manage their accounts and requests.',
      array[v_service]::uuid[],'{}'::uuid[],v_service_pricing,'lifecycle-checkout-idempotency-0001',
      true,'consultation-commitment-v1','test'
    );
    raise exception 'An idempotency key was reused for a different customer identity';
  exception when check_violation then
    null;
  end;
  update public.reevizit_catalogue_services set indicative_price_min=12000,indicative_price_max=12000 where id=v_service;
  if (select (pricing_snapshot->>'starting_value_ngn')::numeric<>10000
      from public.reevizit_consultations where id=v_consultation) then
    raise exception 'Catalogue price change rewrote the confirmed consultation price snapshot';
  end if;
  v_count:=0;
  begin
    perform public.reevizit_public_create_consultation_checkout_with_brief(
      'Stale Price Client','stale-price@example.invalid','+2348000000004',
      'This request attempts to use an older catalogue price snapshot.',
      array[v_service]::uuid[],'{}'::uuid[],v_service_pricing,'stale-price-checkout-0001',
      true,'consultation-commitment-v1','test'
    );
  exception when raise_exception then
    v_count:=1;
  end;
  if v_count<>1 then
    raise exception 'Checkout accepted a stale price snapshot after the catalogue price changed';
  end if;
  update public.reevizit_catalogue_services set indicative_price_min=10000,indicative_price_max=10000 where id=v_service;
  v_count:=0;
  begin
    perform public.reevizit_public_create_consultation_checkout_with_brief(
      'Lifecycle Test Client','lifecycle-client@example.invalid','+2348000000000',
      'A different brief must not reuse the original checkout identity.',
      array[v_service]::uuid[],'{}'::uuid[],v_pricing,'lifecycle-checkout-idempotency-0001',
      true,'consultation-commitment-v1','test'
    );
  exception when check_violation then
    v_count:=1;
  end;
  if v_count<>1 then
    raise exception 'Checkout idempotency identity accepted a different customer brief';
  end if;
  begin
    update public.reevizit_consultations
    set client_brief='An altered brief that must never replace the original customer submission.'
    where id=v_consultation;
    raise exception 'Consultation brief immutability guard did not reject an update';
  exception when check_violation then
    null;
  end;
  begin
    update public.reevizit_consultations
    set pricing_snapshot=pricing_snapshot||jsonb_build_object('starting_value_ngn',999999)
    where id=v_consultation;
    raise exception 'Consultation pricing snapshot immutability guard did not reject an update';
  exception when check_violation then
    null;
  end;
  if (select selected_services is null or jsonb_array_length(selected_services)<>1
      from public.reevizit_consultations where id=v_consultation) then
    raise exception 'Consultation service identity snapshot was not preserved';
  end if;
  if (select invoice_id from public.reevizit_payment_attempts where id=(v_attempt->>'id')::uuid) is not null
    or (select consultation_id from public.reevizit_payment_attempts where id=(v_attempt->>'id')::uuid)<>v_consultation then
    raise exception 'Checkout must create a consultation-owned payment attempt without an invoice';
  end if;
  if exists(select 1 from public.reevizit_projects where consultation_id=v_consultation)
    or exists(select 1 from public.reevizit_invoices i join public.reevizit_projects p on p.id=i.project_id
      where p.consultation_id=v_consultation)
    or (select inquiry_id from public.reevizit_consultations where id=v_consultation) is not null then
    raise exception 'Checkout created inquiry/project/invoice before payment confirmation';
  end if;
  if (select client_name from public.reevizit_consultations where id=v_consultation)<>'Lifecycle Test Client'
    or (select client_phone from public.reevizit_consultations where id=v_consultation)<>'+2348000000000' then
    raise exception 'Checkout did not persist actual client contact details';
  end if;

  v_pricing:=public.reevizit_calculate_consultation_pricing('{}'::uuid[],array[v_package]::uuid[]);
  v_package_checkout:=public.reevizit_public_create_consultation_checkout_with_brief(
    'Package Lifecycle Client','package-lifecycle@example.invalid','+2348000000003',
    'We need the combined package to establish the identity and launch presence for our business.',
    '{}'::uuid[],array[v_package]::uuid[],v_pricing,'lifecycle-package-checkout-0001',
    true,'consultation-commitment-v1','test'
  );
  v_package_consultation:=(v_package_checkout->>'consultation_id')::uuid;
  v_package_attempt:=v_package_checkout->'attempt';
  if v_package_consultation is null
    or (select cardinality(service_ids)<>0 from public.reevizit_consultations where id=v_package_consultation)
    or (select jsonb_array_length(selected_packages)<>1 from public.reevizit_consultations where id=v_package_consultation)
    or (select starting_value_ngn from public.reevizit_consultations where id=v_package_consultation)<>4500000
    or (select commitment_fee_ngn from public.reevizit_consultations where id=v_package_consultation)<>450000
    or (select client_brief is null or pricing_snapshot='{}'::jsonb from public.reevizit_consultations where id=v_package_consultation) then
    raise exception 'Service-scoped package checkout did not preserve its parent component, brief or authoritative package amount';
  end if;
  v_package_event:=public.reevizit_process_paystack_event_guarded(
    'lifecycle-package-event','charge.success',repeat('e',64),v_package_attempt->>'provider_reference',
    'lifecycle-package-transaction',(v_package_attempt->>'amount')::numeric,'NGN',now(),true,'test'
  );
  if v_package_event->>'status'<>'confirmed' then
    raise exception 'Package consultation payment did not confirm: %',v_package_event;
  end if;
  v_package_payment:=(v_package_event->>'payment_id')::uuid;
  select inquiry_id into v_package_inquiry from public.reevizit_consultations where id=v_package_consultation;
  if v_package_inquiry is null
    or not exists(select 1 from public.reevizit_inquiry_services
      where inquiry_id=v_package_inquiry and service_id=v_service
        and service_price_min_snapshot=10000 and service_currency_snapshot='NGN')
    or (select brief from public.reevizit_inquiries where id=v_package_inquiry)<>'We need the combined package to establish the identity and launch presence for our business.' then
    raise exception 'Package component and exact customer brief were not linked to the paid inquiry';
  end if;
  if (select package_price_snapshot from public.reevizit_inquiry_packages
      where inquiry_id=v_package_inquiry and package_id=v_package)<>4500000
    or (select package_currency_snapshot from public.reevizit_inquiry_packages
      where inquiry_id=v_package_inquiry and package_id=v_package)<>'NGN' then
    raise exception 'Linked inquiry did not preserve the explicit NGN package price snapshot';
  end if;

  v_collision_checkout:=public.reevizit_public_create_consultation_checkout_with_brief(
    'Transaction Collision Client','transaction-collision@example.invalid','+2348000000009',
    'We need a separate checkout to verify duplicate provider transaction handling.',
    array[v_service]::uuid[],'{}'::uuid[],v_service_pricing,'lifecycle-transaction-collision-attempt',
    true,'consultation-commitment-v1','test'
  );
  v_collision_attempt:=v_collision_checkout->'attempt';
  v_collision_event:=public.reevizit_process_paystack_event_guarded(
    'lifecycle-transaction-collision-event','charge.success',repeat('f',64),
    v_collision_attempt->>'provider_reference','lifecycle-package-transaction',
    (v_collision_attempt->>'amount')::numeric,'NGN',now(),true,'test'
  );
  if v_collision_event->>'status'<>'duplicate_transaction_id_held'
    or v_collision_event->>'payment_created'<>'false'
    or (select count(*) from public.reevizit_payments
      where provider='paystack' and provider_transaction_id='lifecycle-package-transaction' and environment='test')<>1
    or not exists(select 1 from public.reevizit_payment_exceptions
      where attempt_id=(v_collision_attempt->>'id')::uuid and payment_id is null
        and exception_type='duplicate' and status='open' and environment='test')
    or (select status from public.reevizit_payment_attempts
      where id=(v_collision_attempt->>'id')::uuid)<>'review_required'
    or (select processing_status from public.reevizit_payment_events
      where provider_event_id='test:lifecycle-transaction-collision-event' and environment='test')<>'review_required' then
    raise exception 'Duplicate Paystack transaction ID was not held for review without a second payment: %',v_collision_event;
  end if;

  v_event:=public.reevizit_process_paystack_event_guarded(
    'lifecycle-event-1','charge.success',repeat('a',64),v_reference,
    'lifecycle-transaction-1',(v_attempt->>'amount')::numeric,'NGN',now(),true,'test'
  );
  if v_event->>'status'<>'confirmed' then
    raise exception 'Verified successful Paystack event did not confirm: %',v_event;
  end if;
  v_payment:=(v_event->>'payment_id')::uuid;

  select inquiry_id,agreed_project_id into v_inquiry,v_project
  from public.reevizit_consultations where id=v_consultation;
  if v_inquiry is null or v_project is null then
    raise exception 'Successful payment did not create and link inquiry and project';
  end if;
  if (select brief from public.reevizit_inquiries where id=v_inquiry)<>'We need a customer portal that helps our clients manage their accounts and requests.' then
    raise exception 'Paid inquiry did not inherit the exact checkout project brief';
  end if;
  if not exists(select 1 from public.reevizit_inquiry_services where inquiry_id=v_inquiry and service_id=v_service) then
    raise exception 'Package component service was not expanded into the linked inquiry';
  end if;
  if not exists(select 1 from public.reevizit_projects
    where id=v_project and consultation_id=v_consultation and inquiry_id=v_inquiry
      and client_name='Lifecycle Test Client' and client_email='lifecycle-client@example.invalid') then
    raise exception 'Created project does not preserve consultation and client links';
  end if;
  if (select count(*) from public.reevizit_receipts where payment_id=v_payment and consultation_id=v_consultation)<>1 then
    raise exception 'Successful consultation payment must create exactly one receipt';
  end if;
  if (select amount_received<>1000 or amount_applied<>1000 or currency<>'NGN' or environment<>'test'
      from public.reevizit_payments where id=v_payment)
    or (select amount<>1000 or currency<>'NGN' or environment<>'test'
      from public.reevizit_receipts where payment_id=v_payment) then
    raise exception 'Confirmed consultation payment and receipt do not match the exact NGN commitment amount';
  end if;
  if (select credit_status from public.reevizit_consultations where id=v_consultation)<>'available' then
    raise exception 'Verified commitment credit did not become available';
  end if;

  v_retry:=public.reevizit_process_paystack_event_guarded(
    'lifecycle-event-1','charge.success',repeat('a',64),v_reference,
    'lifecycle-transaction-1',(v_attempt->>'amount')::numeric,'NGN',now(),true,'test'
  );
  if v_retry->>'status'<>'duplicate_event' then
    raise exception 'Duplicate webhook event was not idempotent';
  end if;
  select count(*) into v_count from public.reevizit_projects where consultation_id=v_consultation;
  if v_count<>1 or (select count(*) from public.reevizit_receipts where payment_id=v_payment)<>1 then
    raise exception 'Duplicate webhook created duplicate project or receipt';
  end if;

  -- Reusing a provider event ID with a different payload is a collision,
  -- not an ordinary retry; it must be held without applying money twice.
  v_collision_event:=public.reevizit_process_paystack_event_guarded(
    'lifecycle-event-1','charge.success',repeat('e',64),v_reference,
    'lifecycle-transaction-1',(v_attempt->>'amount')::numeric,'NGN',now(),true,'test'
  );
  if v_collision_event->>'status'<>'event_id_collision_held'
    or v_collision_event->>'payment_created'<>'false'
    or (select count(*) from public.reevizit_payments
      where provider='paystack' and provider_reference=v_reference and environment='test')<>1
    or (select count(*) from public.reevizit_receipts where payment_id=v_payment)<>1
    or not exists(select 1 from public.reevizit_payment_exceptions
      where environment='test' and exception_type='duplicate' and status='open'
        and note like '%test:lifecycle-event-1%') then
    raise exception 'Changed Paystack event payload was not held as an event-ID collision: %',v_collision_event;
  end if;

  -- The consultation payment must post its applied NGN amount to Paystack
  -- clearing against the commitment liability exactly once.
  if not exists(select 1 from public.reevizit_journal_entries
      where source_type='payment' and source_id=v_payment and source_event='payment_applied'
        and status='posted' and currency='NGN' and environment='test')
    or not exists(
      select 1 from public.reevizit_journal_entries j
      join public.reevizit_journal_lines l on l.journal_entry_id=j.id
      join public.reevizit_accounts a on a.id=l.account_id
      where j.source_type='payment' and j.source_id=v_payment and j.source_event='payment_applied'
        and a.account_code='1020' and l.debit=1000 and l.credit=0
    )
    or not exists(
      select 1 from public.reevizit_journal_entries j
      join public.reevizit_journal_lines l on l.journal_entry_id=j.id
      join public.reevizit_accounts a on a.id=l.account_id
      where j.source_type='payment' and j.source_id=v_payment and j.source_event='payment_applied'
        and a.account_code='2000' and l.credit=1000 and l.debit=0
    ) then
    raise exception 'Consultation payment did not post the exact NGN receipt to clearing and commitment liability';
  end if;

  -- Carry the same consultation payment through Paystack settlement and bank
  -- statement matching so the ledger and cash reconciliation agree.
  v_settlement:=public.reevizit_admin_record_paystack_settlement(
    'CI-CONSULTATION-SETTLEMENT',1000,20,now(),'CI-BANK-CONSULTATION-SETTLEMENT',
    jsonb_build_array(jsonb_build_object('payment_id',v_payment,'allocated_gross',1000)),
    'Consultation payment settlement integration test',v_actor,'test'
  );
  v_settlement_id:=(v_settlement->>'id')::uuid;
  if v_settlement_id is null
    or (select status from public.reevizit_paystack_settlements where id=v_settlement_id)<>'recorded' then
    raise exception 'Consultation Paystack settlement was not recorded';
  end if;
  if not exists(
      select 1 from public.reevizit_journal_entries j
      join public.reevizit_journal_lines l on l.journal_entry_id=j.id
      join public.reevizit_accounts a on a.id=l.account_id
      where j.source_type='paystack_settlement' and j.source_id=v_settlement_id
        and j.status='posted' and a.account_code='1010' and l.debit=980
    )
    or not exists(
      select 1 from public.reevizit_journal_entries j
      join public.reevizit_journal_lines l on l.journal_entry_id=j.id
      join public.reevizit_accounts a on a.id=l.account_id
      where j.source_type='paystack_settlement' and j.source_id=v_settlement_id
        and j.status='posted' and a.account_code='5010' and l.debit=20
    )
    or not exists(
      select 1 from public.reevizit_journal_entries j
      join public.reevizit_journal_lines l on l.journal_entry_id=j.id
      join public.reevizit_accounts a on a.id=l.account_id
      where j.source_type='paystack_settlement' and j.source_id=v_settlement_id
        and j.status='posted' and a.account_code='1020' and l.credit=1000
    ) then
    raise exception 'Consultation settlement did not post net bank, fee expense and gross clearing';
  end if;
  v_statement:=public.reevizit_admin_import_bank_statement(
    '1010','NGN',current_date,current_date,'ci-consultation-settlement.csv',
    jsonb_build_array(jsonb_build_object('transaction_date',now(),'direction','credit',
      'amount',980,'reference','CI-BANK-CONSULTATION-SETTLEMENT',
      'description','Consultation settlement net deposit',
      'external_transaction_id','CI-BANK-CONSULTATION-SETTLEMENT')),v_actor,'test'
  );
  v_import_id:=(v_statement->'import'->>'id')::uuid;
  select id into v_statement_line from public.reevizit_bank_statement_lines
  where import_id=v_import_id and external_transaction_id='CI-BANK-CONSULTATION-SETTLEMENT';
  perform public.reevizit_admin_match_statement_line(v_statement_line,null,v_settlement_id,v_actor);
  if not exists(select 1 from public.reevizit_paystack_settlements
    where id=v_settlement_id and status='matched' and bank_statement_line_id=v_statement_line)
    or not exists(select 1 from public.reevizit_bank_statement_lines
      where id=v_statement_line and match_status='matched' and matched_settlement_id=v_settlement_id) then
    raise exception 'Consultation Paystack settlement was not reconciled to its bank statement deposit';
  end if;
  select coalesce(sum(l.debit-l.credit),0) into v_clearing_balance
  from public.reevizit_journal_entries j
  join public.reevizit_journal_lines l on l.journal_entry_id=j.id
  join public.reevizit_accounts a on a.id=l.account_id
  where a.account_code='1020' and j.status='posted'
    and ((j.source_type='payment' and j.source_id=v_payment)
      or (j.source_type='paystack_settlement' and j.source_id=v_settlement_id));
  if v_clearing_balance<>0 then
    raise exception 'Consultation payment clearing did not reconcile to zero after settlement: %',v_clearing_balance;
  end if;

  -- Failed and underpaid transactions never create inquiries or projects.
  v_checkout_exception:=public.reevizit_public_create_consultation_checkout(
    'Failed Lifecycle Client','failed-lifecycle@example.invalid','+2348000000001',
    array[v_service]::uuid[],'{}'::uuid[],'lifecycle-failed-idempotency-0001',
    true,'consultation-commitment-v1','test'
  );
  v_exception_attempt:=v_checkout_exception->'attempt';
  v_exception_consultation:=(v_checkout_exception->>'consultation_id')::uuid;
  v_exception_result:=public.reevizit_process_paystack_event_guarded(
    'lifecycle-failed-event','charge.failed',repeat('b',64),
    v_exception_attempt->>'provider_reference','lifecycle-failed-transaction',
    (v_exception_attempt->>'amount')::numeric,'NGN',now(),false,'test'
  );
  if v_exception_result->>'status'<>'failed_attempt'
    or exists(select 1 from public.reevizit_projects where consultation_id=v_exception_consultation)
    or (select inquiry_id from public.reevizit_consultations where id=v_exception_consultation) is not null then
    raise exception 'Failed consultation payment created an inquiry/project or was not kept retryable';
  end if;

  -- An explicit retry after a final failed charge receives a fresh durable
  -- checkout identity, while an ordinary network retry keeps the prior key.
  v_pricing:=public.reevizit_calculate_consultation_pricing(array[v_service]::uuid[],'{}'::uuid[]);
  v_checkout_retry:=public.reevizit_public_create_consultation_checkout_with_brief(
    'Failed Lifecycle Client','failed-lifecycle@example.invalid','+2348000000001',
    'We need to restart our consultation booking after the previous payment attempt failed.',
    array[v_service]::uuid[],'{}'::uuid[],v_pricing,'lifecycle-failed-explicit-retry-0001',
    true,'consultation-commitment-v1','test'
  );
  if v_checkout_retry->>'reused'='true'
    or (v_checkout_retry->>'consultation_id')::uuid=v_exception_consultation
    or v_checkout_retry->'attempt'->>'status'<>'created'
    or exists(select 1 from public.reevizit_projects
      where consultation_id=(v_checkout_retry->>'consultation_id')::uuid) then
    raise exception 'Explicit retry after a failed charge did not create a separate retryable payment attempt';
  end if;

  v_checkout_exception:=public.reevizit_public_create_consultation_checkout(
    'Underpaid Lifecycle Client','underpaid-lifecycle@example.invalid','+2348000000002',
    array[v_service]::uuid[],'{}'::uuid[],'lifecycle-underpaid-idempotency-0001',
    true,'consultation-commitment-v1','test'
  );
  v_exception_attempt:=v_checkout_exception->'attempt';
  v_exception_consultation:=(v_checkout_exception->>'consultation_id')::uuid;
  v_exception_result:=public.reevizit_process_paystack_event_guarded(
    'lifecycle-underpaid-event','charge.success',repeat('d',64),
    v_exception_attempt->>'provider_reference','lifecycle-underpaid-transaction',
    (v_exception_attempt->>'amount')::numeric-1,'NGN',now(),true,'test'
  );
  if v_exception_result->>'status'<>'exception_review'
    or exists(select 1 from public.reevizit_projects where consultation_id=v_exception_consultation)
    or (select inquiry_id from public.reevizit_consultations where id=v_exception_consultation) is not null then
    raise exception 'Underpaid consultation payment created an inquiry/project or bypassed exception review';
  end if;

  insert into public.reevizit_quotes(
    quote_number,inquiry_id,client_name,client_email,currency,status,
    accepted_at,fx_rate_id,fx_rate_value,fx_rate_source,fx_rate_observed_at
  ) values(
    'CI-LIFECYCLE-QUOTE-'||replace(gen_random_uuid()::text,'-',''),v_inquiry,
    'Lifecycle Test Client','lifecycle-client@example.invalid','NGN','accepted',
    now(),v_rate,1500,'lifecycle_test',now()
  ) returning id into v_quote;

  v_reused:=public.reevizit_admin_create_project_from_quote(
    v_quote,'Lifecycle Test Agreed Project',current_date+30,v_actor
  );
  if (v_reused->>'id')::uuid<>v_project then
    raise exception 'Quote acceptance created a second project instead of reusing consultation project';
  end if;
  if not exists(select 1 from public.reevizit_projects
    where id=v_project and quote_id=v_quote and consultation_id=v_consultation
      and operational_status='In view') then
    raise exception 'Quote acceptance did not preserve project identity and operational status';
  end if;

  v_credit:=public.reevizit_admin_apply_consultation_credit(v_consultation,v_project,v_actor,'NGN');
  if v_credit->>'credit_status'<>'applied' then
    raise exception 'Consultation commitment credit was not applied to accepted project';
  end if;
  if (select count(*) from public.reevizit_projects where consultation_id=v_consultation)<>1
    or (select credit_status from public.reevizit_consultations where id=v_consultation)<>'applied' then
    raise exception 'Consultation credit application changed project identity or failed to persist';
  end if;
  if (select amount_credited_project_currency from public.reevizit_consultations where id=v_consultation)<>1000 then
    raise exception 'NGN consultation credit did not preserve the exact NGN commitment amount';
  end if;

  raise notice 'FULL CONSULTATION LIFECYCLE PASSED: checkout -> Paystack confirmation -> receipt -> inquiry -> project -> accepted quote reuse -> credit';
end
$$;
rollback;
