-- Issue one standalone consultation commitment invoice after a commitment payment is verified.
-- This document is separate from the payment receipt and from any later project invoice.
create table if not exists public.reevizit_consultation_invoices (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references public.reevizit_consultations(id),
  invoice_number text not null unique,
  client_email text not null,
  currency text not null default 'NGN' check (currency='NGN'),
  starting_value_usd numeric(18,2) not null check (starting_value_usd>0),
  commitment_fee_usd numeric(18,2) not null check (commitment_fee_usd>0),
  commitment_fee_ngn numeric(18,2) not null check (commitment_fee_ngn>0),
  fx_rate_value numeric(18,6) not null check (fx_rate_value>0),
  total numeric(18,2) not null check (total>0),
  amount_paid numeric(18,2) not null default 0 check (amount_paid>=0),
  status text not null default 'issued' check (status in ('issued','paid','void')),
  environment text not null check (environment in ('test','live')),
  issued_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(consultation_id)
);
alter table public.reevizit_consultation_invoices enable row level security;
revoke all on public.reevizit_consultation_invoices from anon, authenticated;
grant all on public.reevizit_consultation_invoices to service_role;

create or replace function public.reevizit_issue_consultation_invoice_after_payment()
returns trigger language plpgsql set search_path=''
as $function$
declare v_consultation public.reevizit_consultations; v_number text;
begin
 if new.payment_status='paid' and old.payment_status is distinct from 'paid' then
  select * into v_consultation from public.reevizit_consultations where id=new.id;
  if not found then raise exception 'Consultation invoice source not found' using errcode='23503'; end if;
  v_number:='RVZ-CINV-'||to_char(coalesce(new.paid_at,now()),'YYYY')||'-'||
    upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
  insert into public.reevizit_consultation_invoices(
    consultation_id,invoice_number,client_email,starting_value_usd,commitment_fee_usd,
    commitment_fee_ngn,fx_rate_value,total,amount_paid,status,environment
  ) values(
    v_consultation.id,v_number,v_consultation.client_email,v_consultation.starting_value_usd,
    v_consultation.commitment_fee_usd,v_consultation.commitment_fee_ngn,v_consultation.fx_rate_value,
    v_consultation.commitment_fee_ngn,v_consultation.commitment_fee_ngn,'paid',v_consultation.environment
  ) on conflict(consultation_id) do nothing;
 end if;
 return new;
end $function$;
drop trigger if exists reevizit_consultation_invoice_after_payment on public.reevizit_consultations;
create trigger reevizit_consultation_invoice_after_payment
after update of payment_status on public.reevizit_consultations
for each row execute function public.reevizit_issue_consultation_invoice_after_payment();

-- Backfill only already-confirmed consultations; unique consultation_id prevents duplicates.
insert into public.reevizit_consultation_invoices(
 consultation_id,invoice_number,client_email,starting_value_usd,commitment_fee_usd,
 commitment_fee_ngn,fx_rate_value,total,amount_paid,status,environment
)
select c.id,'RVZ-CINV-'||to_char(coalesce(c.paid_at,c.created_at),'YYYY')||'-'||
 upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),
 c.client_email,c.starting_value_usd,c.commitment_fee_usd,c.commitment_fee_ngn,
 c.fx_rate_value,c.commitment_fee_ngn,c.commitment_fee_ngn,'paid',c.environment
from public.reevizit_consultations c
where c.payment_status='paid'
on conflict(consultation_id) do nothing;
