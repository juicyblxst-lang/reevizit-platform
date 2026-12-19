-- Digital Lending & Credit Management Platforms catalogue service and outcome packages.
-- Prices are starting prices in NGN. Lending capital and regulated lending responsibilities are excluded.
begin;

do $migration$
declare
  v_service uuid;
  v_package uuid;
begin
  select id into v_service
  from public.reevizit_catalogue_services
  where slug = 'digital-lending-credit-management-platforms'
  limit 1;

  if v_service is null then
    insert into public.reevizit_catalogue_services
      (division, service_category, name, slug, summary, description, deliverables, process,
       status, indicative_price_min, indicative_price_max, indicative_price_currency,
       indicative_price_note, display_order, published_at)
    values
      ('technology', 'Fintech & Payment Infrastructure', 'Digital Lending & Credit Management Platforms',
       'digital-lending-credit-management-platforms', 'Make it easier to offer and manage loans through a digital platform where customers can apply, receive loan decisions, track repayments and manage their loan accounts, while your team oversees the entire lending process.', 'Make it easier to offer and manage loans through a digital platform where customers can apply, receive loan decisions, track repayments and manage their loan accounts, while your team oversees the entire lending process.

Pricing: All prices are starting prices in Nigerian Naira (₦).

Scope exclusions: Lending capital, lender-of-record responsibilities, financial licences and regulatory approvals, third-party verification subscriptions, credit bureau fees, bank and payment processing charges, guaranteed loan approvals or repayments, legal opinions, debt recovery services and ongoing platform maintenance are excluded unless separately agreed. Regulatory requirements depend on the client’s operating country and business model.',
       '[]'::jsonb, '[]'::jsonb, 'published', null, null, null,
       'All prices are starting prices in Nigerian Naira (₦).', 60, now())
    returning id into v_service;
  else
    update public.reevizit_catalogue_services
    set division = 'technology',
        service_category = 'Fintech & Payment Infrastructure',
        name = 'Digital Lending & Credit Management Platforms',
        summary = 'Make it easier to offer and manage loans through a digital platform where customers can apply, receive loan decisions, track repayments and manage their loan accounts, while your team oversees the entire lending process.',
        description = 'Make it easier to offer and manage loans through a digital platform where customers can apply, receive loan decisions, track repayments and manage their loan accounts, while your team oversees the entire lending process.' || E'\n\n' || 'Pricing: All prices are starting prices in Nigerian Naira (₦).

Scope exclusions: Lending capital, lender-of-record responsibilities, financial licences and regulatory approvals, third-party verification subscriptions, credit bureau fees, bank and payment processing charges, guaranteed loan approvals or repayments, legal opinions, debt recovery services and ongoing platform maintenance are excluded unless separately agreed. Regulatory requirements depend on the client’s operating country and business model.',
        deliverables = '[]'::jsonb,
        process = '[]'::jsonb,
        status = 'published',
        indicative_price_min = null,
        indicative_price_max = null,
        indicative_price_currency = null,
        indicative_price_note = 'All prices are starting prices in Nigerian Naira (₦).',
        display_order = 60,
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
      (v_service, 'Foundation', 'Make it easier to offer and manage loans through a digital platform where customers can apply, receive loan decisions, track repayments and manage their loan accounts, while your team oversees the entire lending process.',
       '["Digital lending platform development","Borrower registration and onboarding","Consumer and SME borrower profiles","Loan application management","One KYC or identity verification integration","Loan product configuration","Credit eligibility and policy rules","Basic affordability assessment","Loan review and approval workflows","Loan account creation","Interest, fees and repayment schedule calculations","Loan offer and agreement documents","One agreed loan disbursement integration","Repayment tracking and recording","Basic overdue loan monitoring","Borrower repayment reminders","Borrower dashboard","Loan officer and administrative dashboards","Basic portfolio reporting","Transaction records and audit history","Testing, deployment and handover"]'::jsonb, '[]'::jsonb, 'published', 12500000, 12500000, 'NGN', 10, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Make it easier to offer and manage loans through a digital platform where customers can apply, receive loan decisions, track repayments and manage their loan accounts, while your team oversees the entire lending process.',
        scope = '["Digital lending platform development","Borrower registration and onboarding","Consumer and SME borrower profiles","Loan application management","One KYC or identity verification integration","Loan product configuration","Credit eligibility and policy rules","Basic affordability assessment","Loan review and approval workflows","Loan account creation","Interest, fees and repayment schedule calculations","Loan offer and agreement documents","One agreed loan disbursement integration","Repayment tracking and recording","Basic overdue loan monitoring","Borrower repayment reminders","Borrower dashboard","Loan officer and administrative dashboards","Basic portfolio reporting","Transaction records and audit history","Testing, deployment and handover"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 12500000, indicative_price_max = 12500000,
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
      (v_service, 'Launch', 'Make it easier to offer and manage loans through a digital platform where customers can apply, receive loan decisions, track repayments and manage their loan accounts, while your team oversees the entire lending process.',
       '["Everything in Foundation","Multiple loan product configurations","Expanded consumer and SME lending workflows","Advanced credit scoring and decision rules","Credit bureau and additional verification integrations","Automated underwriting workflows","Multiple disbursement and repayment integrations","Automated repayments where supported","Direct debit and payment mandate integrations where available","Advanced repayment scheduling and restructuring","Collections and recovery workflows","Delinquency classification and escalation","Loan officer and collections team management","Approval hierarchies","Expanded borrower self-service features","Portfolio performance dashboards","Risk and repayment analytics","Expanded financial reporting","End-to-end integration testing"]'::jsonb, '[]'::jsonb, 'published', 25000000, 25000000, 'NGN', 20, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Make it easier to offer and manage loans through a digital platform where customers can apply, receive loan decisions, track repayments and manage their loan accounts, while your team oversees the entire lending process.',
        scope = '["Everything in Foundation","Multiple loan product configurations","Expanded consumer and SME lending workflows","Advanced credit scoring and decision rules","Credit bureau and additional verification integrations","Automated underwriting workflows","Multiple disbursement and repayment integrations","Automated repayments where supported","Direct debit and payment mandate integrations where available","Advanced repayment scheduling and restructuring","Collections and recovery workflows","Delinquency classification and escalation","Loan officer and collections team management","Approval hierarchies","Expanded borrower self-service features","Portfolio performance dashboards","Risk and repayment analytics","Expanded financial reporting","End-to-end integration testing"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 25000000, indicative_price_max = 25000000,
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
      (v_service, 'Both', 'Make it easier to offer and manage loans through a digital platform where customers can apply, receive loan decisions, track repayments and manage their loan accounts, while your team oversees the entire lending process.',
       '["Everything in Launch","Broader multi-product lending architecture","Advanced consumer, SME and specialized lending workflows","Configurable credit policy engine","Advanced underwriting and decision-making capabilities","Multiple credit bureau and financial data integrations","Advanced risk modelling integrations","Collateral and guarantor management where required","Complex repayment and restructuring workflows","Advanced collections and recovery management","Automated portfolio monitoring","Multi-branch and multi-entity administration","Advanced approval and exception management","Deeper banking, accounting and financial integrations","Advanced portfolio analytics","Risk exposure and delinquency reporting","Audit, compliance and operational reporting","Expanded API capabilities","Performance, scalability and security engineering","Testing, deployment and handover"]'::jsonb, '[]'::jsonb, 'published', 40000000, 40000000, 'NGN', 30, 0, now());
  else
    update public.reevizit_catalogue_packages
    set summary = 'Make it easier to offer and manage loans through a digital platform where customers can apply, receive loan decisions, track repayments and manage their loan accounts, while your team oversees the entire lending process.',
        scope = '["Everything in Launch","Broader multi-product lending architecture","Advanced consumer, SME and specialized lending workflows","Configurable credit policy engine","Advanced underwriting and decision-making capabilities","Multiple credit bureau and financial data integrations","Advanced risk modelling integrations","Collateral and guarantor management where required","Complex repayment and restructuring workflows","Advanced collections and recovery management","Automated portfolio monitoring","Multi-branch and multi-entity administration","Advanced approval and exception management","Deeper banking, accounting and financial integrations","Advanced portfolio analytics","Risk exposure and delinquency reporting","Audit, compliance and operational reporting","Expanded API capabilities","Performance, scalability and security engineering","Testing, deployment and handover"]'::jsonb,
        deliverables = '[]'::jsonb, status = 'published',
        indicative_price_min = 40000000, indicative_price_max = 40000000,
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
  where slug = 'digital-lending-credit-management-platforms'
    and division = 'technology'
    and service_category = 'Fintech & Payment Infrastructure'
    and status = 'published';

  select count(*) into v_package_count
  from public.reevizit_catalogue_packages p
  join public.reevizit_catalogue_services s on s.id = p.service_id
  where s.slug = 'digital-lending-credit-management-platforms'
    and p.status = 'published'
    and (
      (p.name = 'Foundation' and p.indicative_price_min = 12500000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Launch' and p.indicative_price_min = 25000000 and p.indicative_price_currency = 'NGN')
      or (p.name = 'Both' and p.indicative_price_min = 40000000 and p.indicative_price_currency = 'NGN')
    );

  if v_service_count <> 1 or v_package_count <> 3 then
    raise exception 'Digital Lending & Credit Management Platforms catalogue verification failed; rolling back.';
  end if;
end
$verify$;

commit;
