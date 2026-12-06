alter table public.reevizit_invoices
 add column if not exists consultation_credit_applied numeric(18,2) not null default 0
 check (consultation_credit_applied>=0);

alter table public.reevizit_invoices drop column total;
alter table public.reevizit_invoices add column total numeric(18,2)
 generated always as (subtotal-discount-consultation_credit_applied) stored;
alter table public.reevizit_invoices add constraint reevizit_invoice_total_nonnegative
 check (total>=0);

create or replace function public.reevizit_admin_create_invoice_with_consultation(
 p_project_id uuid,p_quote_id uuid,p_currency text,p_items jsonb,p_actor_user_id uuid,
 p_due_date date default null,p_discount numeric default 0,p_consultation_id uuid default null
) returns jsonb language plpgsql set search_path=''
as $function$
declare v_result jsonb; v_invoice public.reevizit_invoices; v_project public.reevizit_projects;
 v_consultation public.reevizit_consultations; v_credit jsonb; v_credit_amount numeric(18,2):=0;
begin
 v_result:=public.reevizit_admin_create_invoice(p_project_id,p_quote_id,p_currency,p_items,p_actor_user_id,p_due_date,p_discount);
 v_invoice:=(v_result->'invoice')::text::jsonb;
 select * into v_invoice from public.reevizit_invoices where id=(v_result->'invoice'->>'id')::uuid for update;
 if p_consultation_id is not null then
  v_credit:=public.reevizit_admin_apply_consultation_credit(p_consultation_id,p_project_id,p_actor_user_id);
  v_credit_amount:=(v_credit->>'amount_credited_project_currency')::numeric;
  if v_credit_amount>v_invoice.subtotal-v_invoice.discount then
   raise exception 'Consultation credit exceeds the project invoice amount; revise the invoice scope or discount' using errcode='23514';
  end if;
  update public.reevizit_invoices set consultation_credit_applied=v_credit_amount,updated_at=now()
  where id=v_invoice.id returning * into v_invoice;
 end if;
 return jsonb_build_object('invoice',to_jsonb(v_invoice),'consultation_credit',v_credit);
end $function$;
revoke all on function public.reevizit_admin_create_invoice_with_consultation(uuid,uuid,text,jsonb,uuid,date,numeric,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_invoice_with_consultation(uuid,uuid,text,jsonb,uuid,date,numeric,uuid) to service_role;
