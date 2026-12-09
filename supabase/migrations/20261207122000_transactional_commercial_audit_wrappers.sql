-- Transactional wrappers pair commercial mutations with their general audit event.
-- Existing domain RPCs remain the source of business rules and activity records.
-- The wrapper and audit insert commit or roll back together.

create or replace function public.reevizit_admin_create_quote_full_audited(
 p_inquiry_id uuid,p_client_name text,p_client_email text,p_currency text,p_title text,p_scope text,
 p_assumptions text,p_exclusions text,p_estimated_duration text,p_terms text,p_items jsonb,
 p_actor_user_id uuid,p_valid_until date default null,p_discount numeric default 0
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_result jsonb;
begin
 v_result:=public.reevizit_admin_create_quote_full(
  p_inquiry_id,p_client_name,p_client_email,p_currency,p_title,p_scope,p_assumptions,p_exclusions,
  p_estimated_duration,p_terms,p_items,p_actor_user_id,p_valid_until,p_discount
 );
 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'quote.created','quote',v_result->'quote'->>'id',
  jsonb_build_object('quote_number',v_result->'quote'->>'quote_number'));
 return v_result;
end
$function$;

create or replace function public.reevizit_admin_create_quote_version_full_audited(
 p_quote_id uuid,p_title text,p_scope text,p_assumptions text,p_exclusions text,p_estimated_duration text,
 p_terms text,p_items jsonb,p_actor_user_id uuid,p_discount numeric default 0
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_result jsonb;
begin
 v_result:=public.reevizit_admin_create_quote_version_full(
  p_quote_id,p_title,p_scope,p_assumptions,p_exclusions,p_estimated_duration,p_terms,p_items,p_actor_user_id,p_discount
 );
 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'quote.version_created','quote',p_quote_id::text,
  jsonb_build_object('version',v_result->'version'->>'version_number'));
 return v_result;
end
$function$;

create or replace function public.reevizit_admin_issue_quote_audited(
 p_quote_id uuid,p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_result jsonb;
begin
 v_result:=public.reevizit_admin_issue_quote(p_quote_id,p_actor_user_id);
 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'quote.issued','quote',p_quote_id::text,
  jsonb_build_object('quote_number',v_result->>'quote_number'));
 return v_result;
end
$function$;

create or replace function public.reevizit_admin_record_quote_decision_audited(
 p_quote_id uuid,p_decision text,p_channel text,p_note text,p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_result jsonb;
begin
 v_result:=public.reevizit_admin_record_quote_decision(p_quote_id,p_decision,p_channel,p_note,p_actor_user_id);
 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'quote.decision_recorded','quote',p_quote_id::text,
  jsonb_build_object('decision',p_decision,'channel',p_channel,'expired',coalesce((v_result->>'expired')::boolean,false)));
 return v_result;
end
$function$;

create or replace function public.reevizit_admin_create_project_from_quote_audited(
 p_quote_id uuid,p_title text,p_target_date date,p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_result jsonb;
begin
 v_result:=public.reevizit_admin_create_project_from_quote(p_quote_id,p_title,p_target_date,p_actor_user_id);
 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'project.created','project',v_result->>'id',
  jsonb_build_object('project_number',v_result->>'project_number'));
 return v_result;
end
$function$;

create or replace function public.reevizit_admin_create_milestone_audited(
 p_project_id uuid,p_title text,p_description text,p_target_date date,p_display_order integer,p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_result jsonb;
begin
 v_result:=public.reevizit_admin_create_milestone(p_project_id,p_title,p_description,p_target_date,p_display_order,p_actor_user_id);
 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'project.milestone_created','project',p_project_id::text,
  jsonb_build_object('milestone_id',v_result->>'id'));
 return v_result;
end
$function$;

create or replace function public.reevizit_admin_update_milestone_audited(
 p_milestone_id uuid,p_status text,p_target_date date,p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_result jsonb;
begin
 v_result:=public.reevizit_admin_update_milestone(p_milestone_id,p_status,p_target_date,p_actor_user_id);
 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'project.milestone_updated','project',v_result->>'project_id',
  jsonb_build_object('milestone_id',v_result->>'id'));
 return v_result;
end
$function$;

create or replace function public.reevizit_admin_create_invoice_audited(
 p_project_id uuid,p_quote_id uuid,p_currency text,p_items jsonb,p_actor_user_id uuid,
 p_due_date date default null,p_discount numeric default 0
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_result jsonb;
begin
 v_result:=public.reevizit_admin_create_invoice(p_project_id,p_quote_id,p_currency,p_items,p_actor_user_id,p_due_date,p_discount);
 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'invoice.created','invoice',v_result->'invoice'->>'id',
  jsonb_build_object('invoice_number',v_result->'invoice'->>'invoice_number'));
 return v_result;
end
$function$;

create or replace function public.reevizit_admin_create_invoice_with_consultation_audited(
 p_project_id uuid,p_quote_id uuid,p_currency text,p_items jsonb,p_actor_user_id uuid,
 p_due_date date default null,p_discount numeric default 0,p_consultation_id uuid default null
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_result jsonb;
begin
 v_result:=public.reevizit_admin_create_invoice_with_consultation(
  p_project_id,p_quote_id,p_currency,p_items,p_actor_user_id,p_due_date,p_discount,p_consultation_id
 );
 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'invoice.created','invoice',v_result->'invoice'->>'id',
  jsonb_build_object('invoice_number',v_result->'invoice'->>'invoice_number',
   'consultation_credit_applied',coalesce(v_result->'consultation_credit'->>'amount_credited_project_currency','0')));
 return v_result;
end
$function$;

create or replace function public.reevizit_admin_issue_invoice_audited(
 p_invoice_id uuid,p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_result jsonb;
begin
 v_result:=public.reevizit_admin_issue_invoice(p_invoice_id,p_actor_user_id);
 insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
 values(p_actor_user_id,'invoice.issued','invoice',p_invoice_id::text,
  jsonb_build_object('invoice_number',v_result->>'invoice_number'));
 return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_quote_full_audited(uuid,text,text,text,text,text,text,text,text,text,jsonb,uuid,date,numeric) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_quote_version_full_audited(uuid,text,text,text,text,text,text,jsonb,uuid,numeric) from public,anon,authenticated;
revoke all on function public.reevizit_admin_issue_quote_audited(uuid,uuid) from public,anon,authenticated;
revoke all on function public.reevizit_admin_record_quote_decision_audited(uuid,text,text,text,uuid) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_project_from_quote_audited(uuid,text,date,uuid) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_milestone_audited(uuid,text,text,date,integer,uuid) from public,anon,authenticated;
revoke all on function public.reevizit_admin_update_milestone_audited(uuid,text,date,uuid) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_invoice_audited(uuid,uuid,text,jsonb,uuid,date,numeric) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_invoice_with_consultation_audited(uuid,uuid,text,jsonb,uuid,date,numeric,uuid) from public,anon,authenticated;
revoke all on function public.reevizit_admin_issue_invoice_audited(uuid,uuid) from public,anon,authenticated;

grant execute on function public.reevizit_admin_create_quote_full_audited(uuid,text,text,text,text,text,text,text,text,text,jsonb,uuid,date,numeric) to service_role;
grant execute on function public.reevizit_admin_create_quote_version_full_audited(uuid,text,text,text,text,text,text,jsonb,uuid,numeric) to service_role;
grant execute on function public.reevizit_admin_issue_quote_audited(uuid,uuid) to service_role;
grant execute on function public.reevizit_admin_record_quote_decision_audited(uuid,text,text,text,uuid) to service_role;
grant execute on function public.reevizit_admin_create_project_from_quote_audited(uuid,text,date,uuid) to service_role;
grant execute on function public.reevizit_admin_create_milestone_audited(uuid,text,text,date,integer,uuid) to service_role;
grant execute on function public.reevizit_admin_update_milestone_audited(uuid,text,date,uuid) to service_role;
grant execute on function public.reevizit_admin_create_invoice_audited(uuid,uuid,text,jsonb,uuid,date,numeric) to service_role;
grant execute on function public.reevizit_admin_create_invoice_with_consultation_audited(uuid,uuid,text,jsonb,uuid,date,numeric,uuid) to service_role;
grant execute on function public.reevizit_admin_issue_invoice_audited(uuid,uuid) to service_role;
