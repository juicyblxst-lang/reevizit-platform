begin;

alter table public.reevizit_catalogue_services
  add column if not exists display_order integer not null default 100;

update public.reevizit_catalogue_services
set status='archived', updated_at=now()
where slug in ('brand-collateral-design','packaging-design');

insert into public.reevizit_catalogue_services
  (division,name,slug,summary,description,deliverables,process,status,
   indicative_price_min,indicative_price_max,indicative_price_currency,indicative_price_note,
   display_order,published_at)
values
('design','Logo Design','logo-design',
 'Best for: Startups and small businesses that need a professional logo quickly.',
 'We design a logo for your business. You receive logo concepts, a finalised mark, and the files you need to use it across web, print, and social. The process includes revision rounds so the finished logo reflects what you actually want.',
 '["Logo concepts","Final logo files (SVG, PNG, PDF)","Usage notes"]'::jsonb,
 '[]'::jsonb,'published',150,150,'USD','Starting price. Final scope is confirmed during consultation.',10,now()),
('design','Logo & Visual Identity','logo-visual-identity',
 'Best for: Businesses that want a consistent look across every touchpoint, not just a logo.',
 'We design a logo and the visual system around it — colour palette, typography, and direction — so your business looks consistent everywhere it appears. Includes a basic brand guidelines document so anyone using the brand applies it correctly.',
 '["Logo suite","Colour palette","Typography system","Visual direction","Basic brand guidelines","Full asset exports"]'::jsonb,
 '[]'::jsonb,'published',250,250,'USD','Starting price. Final scope is confirmed during consultation.',20,now()),
('design','Website Design & Development','website-design-development',
 'Best for: Businesses that want a finished, live website without managing a developer.',
 'We design and build your website end to end, and take it live. Covers strategy, design, responsive build, CMS setup so you can edit content yourself, basic SEO, analytics, and launch support.',
 '["Strategy","Full design","Responsive build","CMS setup","Basic SEO","Analytics","Launch support"]'::jsonb,
 '[]'::jsonb,'published',1000,2000,'USD','Indicative project range. Final scope is confirmed during consultation.',30,now()),
('design','E-commerce Store Design','ecommerce-store-design',
 'Best for: Product brands that need an online store ready to sell from.',
 'We design and set up an online store for your products. Covers store structure, product and collection pages, checkout flow, promotional sections, and platform configuration so the store is ready to sell from.',
 '["Store strategy","Product page design","Checkout flow","Collection pages","Promo modules","Platform setup"]'::jsonb,
 '[]'::jsonb,'published',1000,1000,'USD','Starting price. Final scope is confirmed during consultation.',40,now()),
('design','UI Design for Web & Mobile Apps','ui-design-web-mobile-apps',
 'Best for: SaaS and app teams that need a clean, buildable interface.',
 'We design the interface for your web or mobile product — screens, states, and a component library your developers can build from. Currently in development.',
 '["Screen designs","Component library","Responsive states","Interactive prototype","Developer handoff"]'::jsonb,
 '[]'::jsonb,'published',null,null,null,'Waitlist open. Pricing will be announced when this service launches.',50,now()),
('design','Motion Graphics','motion-graphics',
 'Best for: Social-first brands that need on-brand animation for ads and launches.',
 'We create a set of brand animations for social, ads, and launches. Covers an animated logo, kinetic typography, lower thirds, transitions, and cut-down versions sized for social platforms.',
 '["Animated logo","Kinetic typography","Lower thirds","Transitions","Social media cuts"]'::jsonb,
 '[]'::jsonb,'published',500,500,'USD','Starting price. Final scope is confirmed during consultation.',60,now()),
('technology','AI Customer Support Agent','ai-customer-support-agent',
 'Best for: Businesses answering the same customer questions every day and losing time doing it.',
 'We design, build, and deploy an AI support agent trained on your own content — FAQs, documentation, and help centre articles — so it answers accurately and does not invent information. The agent resolves what it can and hands off to a human with full conversation context when it cannot. Implementation covers knowledge base setup, brand voice configuration, and integration with your existing helpdesk or CRM.',
 '["AI resolution agent configured and deployed","Knowledge base ingestion and validation","Conversation memory and session history","Escalation and human handoff rules","Omnichannel deployment (web chat, email, or existing channel)","Performance dashboard for resolution rate and handoff volume","Handover documentation and team training"]'::jsonb,
 '[]'::jsonb,'published',5000,15000,'USD','Indicative project range. Final scope is confirmed during consultation.',10,now()),
('technology','Payment & Wallet Platform','payment-wallet-platform',
 'Best for: Products that need user balances, transfers between users, and a clean record of every transaction.',
 'We design and build payment and wallet infrastructure for products that hold user balances and move money between accounts. The build centres on a double-entry ledger, so every transaction produces balanced entries your finance team can audit. It includes user wallets, peer-to-peer transfers, transaction history, and an admin dashboard, with security and reconciliation built in from the start rather than added after launch.',
 '["User accounts and wallet balances","Peer-to-peer transfers and transaction processing","Double-entry ledger with reconciliation","Transaction history and admin dashboard","Secure authentication and access controls","Compliance-ready architecture (KYC/AML integration points)","Source code and handover documentation"]'::jsonb,
 '[]'::jsonb,'published',10000,30000,'USD','Indicative project range. Final scope is confirmed during consultation.',20,now()),
('technology','Crypto Trading Bot & Analytics Dashboard','crypto-trading-bot-analytics-dashboard',
 'Best for: Traders who have a strategy and want it running automatically, with a clear view of how it’s performing.',
 'We build automated crypto trading systems that execute your strategy on live exchange data. The bot is built with risk controls, paper-trading validation before live deployment, and full trade logging. It comes with a dashboard for monitoring performance, reviewing trade history, and adjusting parameters, so you can see how the strategy is behaving without reading raw logs.',
 '["Trading bot built to your defined strategy","Real-time exchange integration","Risk limits and execution controls","Paper-trading validation before go-live","Performance dashboard with trade history and export","Deployment with monitoring","Source code and documentation"]'::jsonb,
 '[]'::jsonb,'published',4000,12000,'USD','Indicative project range. Final scope is confirmed during consultation.',30,now())
on conflict (slug) do update set
 division=excluded.division,name=excluded.name,summary=excluded.summary,description=excluded.description,
 deliverables=excluded.deliverables,process=excluded.process,status=excluded.status,
 indicative_price_min=excluded.indicative_price_min,indicative_price_max=excluded.indicative_price_max,
 indicative_price_currency=excluded.indicative_price_currency,indicative_price_note=excluded.indicative_price_note,
 display_order=excluded.display_order,published_at=excluded.published_at,updated_at=now();

update public.reevizit_catalogue_services
set status='archived',updated_at=now()
where slug in ('brand-identity-design','brand-collateral-design','packaging-design');

update public.reevizit_catalogue_packages
set status='archived',updated_at=now()
where name='Complete Branding Package';

do $$
declare
  v_identity uuid;
  v_website uuid;
  v_ecommerce uuid;
  v_ui uuid;
  v_motion uuid;
  v_pkg uuid;
begin
  select id into v_identity from public.reevizit_catalogue_services where slug='logo-visual-identity';
  select id into v_website from public.reevizit_catalogue_services where slug='website-design-development';
  select id into v_ecommerce from public.reevizit_catalogue_services where slug='ecommerce-store-design';
  select id into v_ui from public.reevizit_catalogue_services where slug='ui-design-web-mobile-apps';
  select id into v_motion from public.reevizit_catalogue_services where slug='motion-graphics';

  -- Upsert packages by their stable display name.
  select id into v_pkg from public.reevizit_catalogue_packages where name='E-commerce Launch Kit' limit 1;
  if v_pkg is null then
    insert into public.reevizit_catalogue_packages
      (division,name,summary,scope,deliverables,status,indicative_price_min,indicative_price_max,indicative_price_currency,display_order,discount_percent,published_at)
    values('design','E-commerce Launch Kit',
      'Best for: Product brands launching an online store with brand, store, and promo motion.',
      '["Logo & Visual Identity","E-commerce Store Design","Motion Graphics"]'::jsonb,
      '["Logo & Visual Identity","E-commerce Store Design","Motion Graphics"]'::jsonb,
      'published',1575,1575,'USD',10,10,now()) returning id into v_pkg;
  else
    update public.reevizit_catalogue_packages set division='design',
      summary='Best for: Product brands launching an online store with brand, store, and promo motion.',
      scope='["Logo & Visual Identity","E-commerce Store Design","Motion Graphics"]'::jsonb,
      deliverables='["Logo & Visual Identity","E-commerce Store Design","Motion Graphics"]'::jsonb,
      status='published',indicative_price_min=1575,indicative_price_max=1575,
      indicative_price_currency='USD',display_order=10,discount_percent=10,published_at=now(),updated_at=now()
      where id=v_pkg;
  end if;
  delete from public.reevizit_catalogue_package_services where package_id=v_pkg;
  insert into public.reevizit_catalogue_package_services(package_id,service_id) values(v_pkg,v_identity),(v_pkg,v_ecommerce),(v_pkg,v_motion);

  v_pkg := null;
  select id into v_pkg from public.reevizit_catalogue_packages where name='Full Web Launch Kit' limit 1;
  if v_pkg is null then
    insert into public.reevizit_catalogue_packages
      (division,name,summary,scope,deliverables,status,indicative_price_min,indicative_price_max,indicative_price_currency,display_order,discount_percent,published_at)
    values('design','Full Web Launch Kit',
      'Best for: Brands that need identity, a live website, and launch assets in one package.',
      '["Logo & Visual Identity","Website Design & Development","Motion Graphics"]'::jsonb,
      '["Logo & Visual Identity","Website Design & Development","Motion Graphics"]'::jsonb,
      'published',1575,2475,'USD',20,10,now()) returning id into v_pkg;
  else
    update public.reevizit_catalogue_packages set division='design',
      summary='Best for: Brands that need identity, a live website, and launch assets in one package.',
      scope='["Logo & Visual Identity","Website Design & Development","Motion Graphics"]'::jsonb,
      deliverables='["Logo & Visual Identity","Website Design & Development","Motion Graphics"]'::jsonb,
      status='published',indicative_price_min=1575,indicative_price_max=2475,
      indicative_price_currency='USD',display_order=20,discount_percent=10,published_at=now(),updated_at=now()
      where id=v_pkg;
  end if;
  delete from public.reevizit_catalogue_package_services where package_id=v_pkg;
  insert into public.reevizit_catalogue_package_services(package_id,service_id) values(v_pkg,v_identity),(v_pkg,v_website),(v_pkg,v_motion);

  v_pkg := null;
  select id into v_pkg from public.reevizit_catalogue_packages where name='App & Product Launch Kit' limit 1;
  if v_pkg is null then
    insert into public.reevizit_catalogue_packages
      (division,name,summary,scope,deliverables,status,indicative_price_min,indicative_price_max,indicative_price_currency,display_order,discount_percent,published_at)
    values('design','App & Product Launch Kit',
      'Best for: SaaS and app teams launching or promoting a product.',
      '["UI Design for Web & Mobile Apps","Motion Graphics"]'::jsonb,
      '["UI Design for Web & Mobile Apps","Motion Graphics"]'::jsonb,
      'published',null,null,null,30,10,now()) returning id into v_pkg;
  else
    update public.reevizit_catalogue_packages set division='design',
      summary='Best for: SaaS and app teams launching or promoting a product.',
      scope='["UI Design for Web & Mobile Apps","Motion Graphics"]'::jsonb,
      deliverables='["UI Design for Web & Mobile Apps","Motion Graphics"]'::jsonb,
      status='published',indicative_price_min=null,indicative_price_max=null,
      indicative_price_currency=null,display_order=30,discount_percent=10,published_at=now(),updated_at=now()
      where id=v_pkg;
  end if;
  delete from public.reevizit_catalogue_package_services where package_id=v_pkg;
  insert into public.reevizit_catalogue_package_services(package_id,service_id) values(v_pkg,v_ui),(v_pkg,v_motion);
end $$;

commit;
