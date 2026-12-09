alter table public.reevizit_projects add column if not exists consultation_id uuid references public.reevizit_consultations(id);
alter table public.reevizit_consultations add column if not exists amount_credited_project_currency numeric(18,2) not null default 0 check (amount_credited_project_currency>=0);
create unique index if not exists reevizit_projects_consultation_id_unique on public.reevizit_projects(consultation_id) where consultation_id is not null;

create or replace function public.reevizit_admin_apply_consultation_credit(
 p_consultation_id uuid,p_project_id uuid,p_actor_user_id uuid
) returns jsonb language plpgsql set search_path=''
as $function$
declare v_consultation public.reevizit_consultations; v_project public.reevizit_projects;
 v_quote public.reevizit_quotes; v_credit numeric(18,2);
begin
 select * into v_consultation from public.reevizit_consultations where id=p_consultation_id for update;
 if not found or v_consultation.payment_status<>'paid' or v_consultation.credit_status<>'available'
  then raise exception 'A paid, unapplied consultation credit is required' using errcode='23514'; end if;
 select * into v_project from public.reevizit_projects where id=p_project_id for update;
 if not found then raise exception 'Project not found' using errcode='23503'; end if;
 if lower(v_project.client_email)<>lower(v_consultation.client_email) then
  raise exception 'Consultation and project client email do not match' using errcode='23514'; end if;
 if v_project.quote_id is not null then
  select * into v_quote from public.reevizit_quotes where id=v_project.quote_id;
  if not found then raise exception 'Project quote not found' using errcode='23503'; end if;
  if v_quote.currency='USD' then v_credit:=v_consultation.commitment_fee_usd;
  elsif v_quote.currency='NGN' and coalesce(v_quote.fx_rate_value,0)>0 then
   v_credit:=round(v_consultation.commitment_fee_usd*v_quote.fx_rate_value,2);
  else raise exception 'The agreed quote has no valid exchange-rate snapshot for credit conversion' using errcode='23514'; end if;
 else
  v_credit:=v_consultation.commitment_fee_usd;
 end if;
 update public.reevizit_projects set consultation_id=v_consultation.id,updated_at=now() where id=v_project.id;
 update public.reevizit_consultations set credit_status='applied',agreed_project_id=v_project.id,
  amount_credited_usd=commitment_fee_usd,amount_credited_project_currency=v_credit,updated_at=now()
 where id=v_consultation.id returning * into v_consultation;
 insert into public.reevizit_financial_activity(entity_type,entity_id,event_type,metadata)
 values('consultation',v_consultation.id,'commitment_credit_applied',
  jsonb_build_object('project_id',v_project.id,'project_number',v_project.project_number,
   'amount_credited_usd',v_consultation.amount_credited_usd,
   'amount_credited_project_currency',v_credit,'currency',coalesce(v_quote.currency,'USD'),
   'actor_user_id',p_actor_user_id));
 return jsonb_build_object('consultation_id',v_consultation.id,'project_id',v_project.id,
  'amount_credited_usd',v_consultation.amount_credited_usd,
  'amount_credited_project_currency',v_credit,'credit_status',v_consultation.credit_status);
end $function$;

create or replace function public.reevizit_admin_create_project_from_quote_with_consultation(
 p_quote_id uuid,p_title text,p_target_date date,p_actor_user_id uuid,p_consultation_id uuid default null
) returns jsonb language plpgsql set search_path=''
as $function$
declare v_project jsonb; v_project_id uuid; v_credit jsonb;
begin
 v_project:=public.reevizit_admin_create_project_from_quote(p_quote_id,p_title,p_target_date,p_actor_user_id);
 v_project_id:=(v_project->>'id')::uuid;
 if p_consultation_id is not null then
  v_credit:=public.reevizit_admin_apply_consultation_credit(p_consultation_id,v_project_id,p_actor_user_id);
 end if;
 return jsonb_build_object('project',v_project,'consultation_credit',v_credit);
end $function$;
revoke all on function public.reevizit_admin_create_project_from_quote_with_consultation(uuid,text,date,uuid,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_project_from_quote_with_consultation(uuid,text,date,uuid,uuid) to service_role;
