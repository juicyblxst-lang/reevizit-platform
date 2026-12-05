begin;
alter table public.reevizit_catalogue_services
  add column if not exists service_category text not null default 'Other',
  add column if not exists exclusions jsonb not null default '[]'::jsonb;
update public.reevizit_catalogue_services set
 service_category='Branding & Identity',
 exclusions='["Brand strategy or market research","Full brand guidelines","Trademark registration"]'::jsonb
where slug='logo-design';
update public.reevizit_catalogue_services set
 service_category='Branding & Identity',
 exclusions='["Brand strategy or positioning research","Packaging or print collateral design","Trademark registration"]'::jsonb
where slug='logo-visual-identity';
update public.reevizit_catalogue_services set
 service_category='Web & E-commerce',
 exclusions='["Copywriting and content entry","Paid advertising","Hosting and domain fees","Ongoing maintenance"]'::jsonb
where slug='website-design-development';
update public.reevizit_catalogue_services set
 service_category='Web & E-commerce',
 exclusions='["Product photography","Bulk product data entry","Platform subscription fees","Ongoing marketing"]'::jsonb
where slug='ecommerce-store-design';
update public.reevizit_catalogue_services set
 service_category='Product & App Design',
 exclusions='[]'::jsonb
where slug='ui-design-web-mobile-apps';
update public.reevizit_catalogue_services set
 service_category='Motion & Video',
 exclusions='["Scriptwriting","Voiceover","Live-action filming","Licensed music fees"]'::jsonb
where slug='motion-graphics';
update public.reevizit_catalogue_services set
 service_category='AI & Automation',
 exclusions='["Content writing for your knowledge base","Ongoing managed support after handover","Third-party platform subscription fees"]'::jsonb
where slug='ai-customer-support-agent';
update public.reevizit_catalogue_services set
 service_category='Fintech & Payments',
 exclusions='["Payment provider accounts","Money transmitter licensing","Legal or regulatory filings","Ongoing maintenance after handover"]'::jsonb
where slug='payment-wallet-platform';
update public.reevizit_catalogue_services set
 service_category='Trading & Analytics',
 exclusions='["Trading strategy design","Exchange account setup and API keys","Financial advice","Profit guarantees"]'::jsonb
where slug='crypto-trading-bot-analytics-dashboard';
commit;