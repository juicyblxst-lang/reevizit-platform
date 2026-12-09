create or replace function public.reevizit_admin_apply_consultation_credit(
 p_consultation_id uuid,p_project_id uuid,p_actor_user_id uuid,p_project_currency text
) returns jsonb language plpgsql set search_path=''
as $function$
declare v_result jsonb; v_consultation public.reevizit_consultations; v_project public.reevizit_projects;
 v_quote public.reevizit_quotes; v_credit numeric(18,2);
begin
 if p_project_currency not in ('USD','NGN') then raise exception 'Unsupported project currency' using errcode='22023'; end if;
 select * into v_project from public.reevizit_projects where id=p_project_id;
 if not found then raise exception 'Project not found' using errcode='23503'; end if;
 if v_project.quote_id is not null then
  select * into v_quote from public.reevizit_quotes where id=v_project.quote_id;
  if not found or v_quote.currency<>p_project_currency then
   raise exception 'Project currency must match its accepted quote' using errcode='23514'; end if;
 end if;
 v_result:=public.reevizit_admin_apply_consultation_credit(p_consultation_id,p_project_id,p_actor_user_id);
 select * into v_consultation from public.reevizit_consultations where id=p_consultation_id;
 if p_project_currency='USD' then v_credit:=v_consultation.commitment_fee_usd;
 else
  if v_project.quote_id is not null then v_credit:=round(v_consultation.commitment_fee_usd*v_quote.fx_rate_value,2);
  else v_credit:=round(v_consultation.commitment_fee_usd*v_consultation.fx_rate_value,2); end if;
 end if;
 update public.reevizit_consultations set amount_credited_project_currency=v_credit,updated_at=now()
 where id=p_consultation_id;
 return v_result||jsonb_build_object('amount_credited_project_currency',v_credit,'project_currency',p_project_currency);
end $function$;
revoke all on function public.reevizit_admin_apply_consultation_credit(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_apply_consultation_credit(uuid,uuid,uuid,text) to service_role;

create or replace function public.reevizit_admin_create_invoice_with_consultation(
 p_project_id uuid,p_quote_id uuid,p_currency text,p_items jsonb,p_actor_user_id uuid,
 p_due_date date default null,p_discount numeric default 0,p_consultation_id uuid default null
) returns jsonb language plpgsql set search_path=''
as $function$
declare v_result jsonb; v_invoice public.reevizit_invoices; v_credit jsonb; v_credit_amount numeric(18,2):=0;
begin
 v_result:=public.reevizit_admin_create_invoice(p_project_id,p_quote_id,p_currency,p_items,p_actor_user_id,p_due_date,p_discount);
 select * into v_invoice from public.reevizit_invoices where id=(v_result->'invoice'->>'id')::uuid for update;
 if p_consultation_id is not null then
  v_credit:=public.reevizit_admin_apply_consultation_credit(p_consultation_id,p_project_id,p_actor_user_id,p_currency);
  v_credit_amount:=(v_credit->>'amount_credited_project_currency')::numeric;
  if v_credit_amount>v_invoice.subtotal-v_invoice.discount then
   raise exception 'Consultation credit exceeds the project invoice amount; revise the invoice scope or discount' using errcode='23514';
  end if;
  update public.reevizit_invoices set consultation_credit_applied=v_credit_amount,updated_at=now()
  where id=v_invoice.id returning * into v_invoice;
 end if;
 return jsonb_build_object('invoice',to_jsonb(v_invoice),'consultation_credit',v_credit);
end $function$;
