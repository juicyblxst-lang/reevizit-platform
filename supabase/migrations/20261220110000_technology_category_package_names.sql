-- Category-specific Technology package naming.
-- Changes package labels only; IDs, prices, scope, summaries, statuses and ordering remain unchanged.
begin;
update public.reevizit_catalogue_packages p
set name = case
  when s.service_category = 'Digital Platforms & Experiences' and p.name = 'Foundation' then 'Essential'
  when s.service_category = 'Digital Platforms & Experiences' and p.name = 'Launch' then 'Advanced'
  when s.service_category = 'Digital Platforms & Experiences' and p.name = 'Both' then 'Complete'
  when s.service_category = 'Business Systems & Operations' and p.name = 'Foundation' then 'Core'
  when s.service_category = 'Business Systems & Operations' and p.name = 'Launch' then 'Advanced'
  when s.service_category = 'Business Systems & Operations' and p.name = 'Both' then 'Enterprise'
  when s.service_category = 'AI & Intelligent Automation' and p.name = 'Foundation' then 'Essential'
  when s.service_category = 'AI & Intelligent Automation' and p.name = 'Launch' then 'Advanced'
  when s.service_category = 'AI & Intelligent Automation' and p.name = 'Both' then 'Intelligent Suite'
  when s.service_category = 'Fintech & Payment Infrastructure' and p.name = 'Foundation' then 'Core'
  when s.service_category = 'Fintech & Payment Infrastructure' and p.name = 'Launch' then 'Advanced'
  when s.service_category = 'Fintech & Payment Infrastructure' and p.name = 'Both' then 'Enterprise'
  else p.name end,
  updated_at = now()
from public.reevizit_catalogue_services s
where p.service_id = s.id
  and s.division = 'technology'
  and s.service_category in ('Digital Platforms & Experiences','Business Systems & Operations','AI & Intelligent Automation','Fintech & Payment Infrastructure')
  and p.name in ('Foundation','Launch','Both');
commit;