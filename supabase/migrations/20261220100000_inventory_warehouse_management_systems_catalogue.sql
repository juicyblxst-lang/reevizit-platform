-- Publish Inventory & Warehouse Management Systems under Business Systems & Operations.
-- Prices are starting prices in NGN. Package scope preserves the supplied deliverables.
begin;
do $migration$
declare
  v_service uuid;
  v_package uuid;
begin
  select id into v_service from public.reevizit_catalogue_services
  where slug = 'inventory-warehouse-management-systems' limit 1;
  if v_service is null then
    insert into public.reevizit_catalogue_services
      (division, service_category, name, slug, summary, description, deliverables, process, status,
       indicative_price_min, indicative_price_max, indicative_price_currency, indicative_price_note, display_order, published_at)
    values
      ('technology','Business Systems & Operations','Inventory & Warehouse Management Systems',
       'inventory-warehouse-management-systems',
       'Keep track of your stock, know what’s available, monitor what comes in and goes out, and manage your inventory across your business without relying on scattered spreadsheets or manual records.',
       'Keep track of your stock, know what’s available, monitor what comes in and goes out, and manage your inventory across your business without relying on scattered spreadsheets or manual records.',
       '[]'::jsonb,'[]'::jsonb,'published',null,null,null,'All prices are starting prices in Nigerian Naira (₦).',10,now())
    returning id into v_service;
  else
    update public.reevizit_catalogue_services set
      division='technology', service_category='Business Systems & Operations',
      name='Inventory & Warehouse Management Systems',
      summary='Keep track of your stock, know what’s available, monitor what comes in and goes out, and manage your inventory across your business without relying on scattered spreadsheets or manual records.',
      description='Keep track of your stock, know what’s available, monitor what comes in and goes out, and manage your inventory across your business without relying on scattered spreadsheets or manual records.',
      deliverables='[]'::jsonb, process='[]'::jsonb, status='published',
      indicative_price_min=null, indicative_price_max=null, indicative_price_currency=null,
      indicative_price_note='All prices are starting prices in Nigerian Naira (₦).',
      display_order=10, published_at=coalesce(published_at,now()), updated_at=now()
    where id=v_service;
  end if;

  select id into v_package from public.reevizit_catalogue_packages where service_id=v_service and name='Foundation' limit 1;
  if v_package is null then
    insert into public.reevizit_catalogue_packages
      (service_id,name,summary,scope,deliverables,status,indicative_price_min,indicative_price_max,indicative_price_currency,display_order,discount_percent,published_at)
    values (v_service,'Foundation','A practical starting point for businesses that need reliable stock visibility and control across a single warehouse or stock location.',
      '["Custom inventory management system","Product and item registration","Product categories and SKU management","Single warehouse or stock location","Stock level tracking","Recording of incoming and outgoing stock","Basic stock adjustment management","Low-stock notifications","Basic inventory dashboard","Stock movement history","Basic inventory reports","Administrative access and controls","Testing and deployment"]'::jsonb,
      '[]'::jsonb,'published',4500000,4500000,'NGN',10,0,now());
  else
    update public.reevizit_catalogue_packages set summary='A practical starting point for businesses that need reliable stock visibility and control across a single warehouse or stock location.',
      scope='["Custom inventory management system","Product and item registration","Product categories and SKU management","Single warehouse or stock location","Stock level tracking","Recording of incoming and outgoing stock","Basic stock adjustment management","Low-stock notifications","Basic inventory dashboard","Stock movement history","Basic inventory reports","Administrative access and controls","Testing and deployment"]'::jsonb,
      deliverables='[]'::jsonb,status='published',indicative_price_min=4500000,indicative_price_max=4500000,indicative_price_currency='NGN',
      display_order=10,discount_percent=0,published_at=coalesce(published_at,now()),updated_at=now()
    where id=v_package;
  end if;

  select id into v_package from public.reevizit_catalogue_packages where service_id=v_service and name='Launch' limit 1;
  if v_package is null then
    insert into public.reevizit_catalogue_packages
      (service_id,name,summary,scope,deliverables,status,indicative_price_min,indicative_price_max,indicative_price_currency,display_order,discount_percent,published_at)
    values (v_service,'Launch','For growing operations that need multiple storage locations, structured purchasing, supplier coordination and more advanced inventory oversight.',
      '["Everything in Foundation","Multiple warehouse and storage location management","Stock transfers between locations","Purchase order management","Supplier records and management","Stock receiving and dispatch workflows","Advanced stock movement tracking","Inventory valuation and reporting","Expanded user roles and permissions","Automated stock alerts","Advanced inventory reports"]'::jsonb,
      '[]'::jsonb,'published',7500000,7500000,'NGN',20,0,now());
  else
    update public.reevizit_catalogue_packages set summary='For growing operations that need multiple storage locations, structured purchasing, supplier coordination and more advanced inventory oversight.',
      scope='["Everything in Foundation","Multiple warehouse and storage location management","Stock transfers between locations","Purchase order management","Supplier records and management","Stock receiving and dispatch workflows","Advanced stock movement tracking","Inventory valuation and reporting","Expanded user roles and permissions","Automated stock alerts","Advanced inventory reports"]'::jsonb,
      deliverables='[]'::jsonb,status='published',indicative_price_min=7500000,indicative_price_max=7500000,indicative_price_currency='NGN',
      display_order=20,discount_percent=0,published_at=coalesce(published_at,now()),updated_at=now()
    where id=v_package;
  end if;

  select id into v_package from public.reevizit_catalogue_packages where service_id=v_service and name='Both' limit 1;
  if v_package is null then
    insert into public.reevizit_catalogue_packages
      (service_id,name,summary,scope,deliverables,status,indicative_price_min,indicative_price_max,indicative_price_currency,display_order,discount_percent,published_at)
    values (v_service,'Both','For businesses ready for comprehensive inventory, warehouse, purchasing and operational control across a more complex operation.',
      '["Everything in Launch","Advanced multi-warehouse inventory management","More comprehensive stock transfer workflows","Advanced purchasing and supplier workflows","Batch, serial number and expiry-date tracking where required","Barcode scanning integration where supported","Advanced inventory forecasting and restocking insights","Deeper accounting and business system integrations","Comprehensive inventory analytics","Advanced administrative and operational controls"]'::jsonb,
      '[]'::jsonb,'published',12500000,12500000,'NGN',30,0,now());
  else
    update public.reevizit_catalogue_packages set summary='For businesses ready for comprehensive inventory, warehouse, purchasing and operational control across a more complex operation.',
      scope='["Everything in Launch","Advanced multi-warehouse inventory management","More comprehensive stock transfer workflows","Advanced purchasing and supplier workflows","Batch, serial number and expiry-date tracking where required","Barcode scanning integration where supported","Advanced inventory forecasting and restocking insights","Deeper accounting and business system integrations","Comprehensive inventory analytics","Advanced administrative and operational controls"]'::jsonb,
      deliverables='[]'::jsonb,status='published',indicative_price_min=12500000,indicative_price_max=12500000,indicative_price_currency='NGN',
      display_order=30,discount_percent=0,published_at=coalesce(published_at,now()),updated_at=now()
    where id=v_package;
  end if;
end
$migration$;
commit;