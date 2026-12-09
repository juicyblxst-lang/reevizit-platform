alter table public.reevizit_payment_links alter column invoice_id drop not null;
alter table public.reevizit_payment_links add column if not exists consultation_id uuid references public.reevizit_consultations(id);
alter table public.reevizit_payment_links add constraint reevizit_payment_links_owner_check
  check (num_nonnulls(invoice_id, consultation_id)=1);

create or replace function public.reevizit_admin_finalize_paystack_attempt(p_attempt_id uuid,p_checkout_url text)
returns jsonb language plpgsql set search_path=''
as $function$
declare v_attempt public.reevizit_payment_attempts;
begin
 select * into v_attempt from public.reevizit_payment_attempts where id=p_attempt_id for update;
 if not found or v_attempt.provider<>'paystack' or v_attempt.status<>'created' or v_attempt.expires_at<=now()
  or p_checkout_url !~ '^https://checkout\.paystack\.com/[A-Za-z0-9]+' then
  raise exception 'Payment attempt cannot be finalized' using errcode='23514';
 end if;
 update public.reevizit_payment_attempts set status='pending',checkout_url=p_checkout_url,updated_at=now()
 where id=p_attempt_id returning * into v_attempt;
 insert into public.reevizit_payment_links(invoice_id,consultation_id,attempt_id,provider,currency,amount,status,expires_at)
 values(v_attempt.invoice_id,v_attempt.consultation_id,v_attempt.id,'paystack','NGN',v_attempt.amount,'active',v_attempt.expires_at);
 return to_jsonb(v_attempt);
end $function$;

create or replace function public.reevizit_admin_fail_paystack_attempt(p_attempt_id uuid,p_reason text)
returns void language plpgsql set search_path=''
as $function$
begin
 update public.reevizit_payment_attempts
 set status='failed',provider_payload=jsonb_build_object('initialization_error',left(coalesce(p_reason,'Provider initialization failed'),300)),updated_at=now()
 where id=p_attempt_id and status='created';
 update public.reevizit_consultations c
 set payment_status='failed',updated_at=now()
 from public.reevizit_payment_attempts a
 where a.id=p_attempt_id and a.consultation_id=c.id and c.payment_status='pending';
end $function$;

-- Admin-only allocation of a paid consultation credit to a newly agreed project.
create or replace function public.reevizit_admin_apply_consultation_credit(
 p_consultation_id uuid,p_project_id uuid,p_actor_user_id uuid
) returns jsonb language plpgsql set search_path=''
as $function$
declare v_consultation public.reevizit_consultations; v_project public.reevizit_projects;
begin
 select * into v_consultation from public.reevizit_consultations where id=p_consultation_id for update;
 if not found or v_consultation.payment_status<>'paid' or v_consultation.credit_status<>'available'
  then raise exception 'A paid, unapplied consultation credit is required' using errcode='23514'; end if;
 select * into v_project from public.reevizit_projects where id=p_project_id for update;
 if not found then raise exception 'Project not found' using errcode='23503'; end if;
 if lower(v_project.client_email)<>lower(v_consultation.client_email) then
  raise exception 'Consultation and project client email do not match' using errcode='23514';
 end if;
 update public.reevizit_consultations set
  credit_status='applied',agreed_project_id=v_project.id,
  amount_credited_usd=commitment_fee_usd,updated_at=now()
 where id=v_consultation.id returning * into v_consultation;
 insert into public.reevizit_financial_activity(entity_type,entity_id,event_type,metadata)
 values('consultation',v_consultation.id,'commitment_credit_applied',
  jsonb_build_object('project_id',v_project.id,'project_number',v_project.project_number,
    'amount_credited_usd',v_consultation.amount_credited_usd,'actor_user_id',p_actor_user_id));
 return jsonb_build_object('consultation_id',v_consultation.id,'project_id',v_project.id,
  'amount_credited_usd',v_consultation.amount_credited_usd,'credit_status',v_consultation.credit_status);
end $function$;
revoke all on function public.reevizit_admin_apply_consultation_credit(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_apply_consultation_credit(uuid,uuid,uuid) to service_role;
