-- Additive project operating status. Legacy status and historical rows remain unchanged.
alter table public.reevizit_projects add column if not exists operational_status text not null default 'In view' check (operational_status in ('In view','Paused','Done','Forfeited'));
comment on column public.reevizit_projects.operational_status is 'Manual operational outcome; independent of legacy payment/project status. Existing rows default to In view pending admin review.';
