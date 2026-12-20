-- Workstream 4 hardening: discount audit records must capture the actor and
-- complete before/after commercial values, not only the discount reason.
begin;

-- RPC validation is primary; table constraints protect the same invariant if
-- an internal service path writes directly to these commercial records.
do $discount_bounds$
begin
  if exists(select 1 from public.reevizit_quote_versions where discount>subtotal) then
    raise exception 'Existing quote versions contain discounts above their subtotal';
  end if;
  if exists(select 1 from public.reevizit_invoices where discount>subtotal) then
    raise exception 'Existing invoices contain discounts above their subtotal';
  end if;
  if not exists(select 1 from pg_constraint where conname='reevizit_quote_versions_discount_not_above_subtotal_check'
    and conrelid='public.reevizit_quote_versions'::regclass) then
    alter table public.reevizit_quote_versions
      add constraint reevizit_quote_versions_discount_not_above_subtotal_check
      check (discount<=subtotal);
  end if;
  if not exists(select 1 from pg_constraint where conname='reevizit_invoices_discount_not_above_subtotal_check'
    and conrelid='public.reevizit_invoices'::regclass) then
    alter table public.reevizit_invoices
      add constraint reevizit_invoices_discount_not_above_subtotal_check
      check (discount<=subtotal);
  end if;
end
$discount_bounds$;

create or replace function public.reevizit_admin_create_quote_full_audited_with_discount_reason(
  p_inquiry_id uuid,p_client_name text,p_client_email text,p_currency text,p_title text,p_scope text,
  p_assumptions text,p_exclusions text,p_estimated_duration text,p_terms text,p_items jsonb,
  p_actor_user_id uuid,p_valid_until date,p_discount numeric,p_discount_reason text
)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_result jsonb;
  v_version public.reevizit_quote_versions;
begin
  if p_discount>0 and length(btrim(coalesce(p_discount_reason,''))) not between 10 and 500 then
    raise exception 'A discount reason between 10 and 500 characters is required' using errcode='22023';
  end if;
  perform set_config('reevizit.discount_reason',coalesce(p_discount_reason,''),true);
  v_result:=public.reevizit_admin_create_quote_full_audited(
    p_inquiry_id,p_client_name,p_client_email,p_currency,p_title,p_scope,p_assumptions,p_exclusions,
    p_estimated_duration,p_terms,p_items,p_actor_user_id,p_valid_until,p_discount
  );
  perform set_config('reevizit.discount_reason','',true);
  select * into v_version from public.reevizit_quote_versions
    where id=(v_result->'version'->>'id')::uuid;
  if p_discount>0 then
    insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
    values(p_actor_user_id,'quote.discount_authorized','quote_version',v_version.id::text,
      jsonb_build_object('quote_id',v_version.quote_id,'version',v_version.version_number,
        'before',jsonb_build_object('subtotal',0,'discount',0,'total',0,'currency',v_version.currency),
        'after',jsonb_build_object('subtotal',v_version.subtotal,'discount',v_version.discount,
          'total',v_version.total,'currency',v_version.currency),
        'discount_reason',v_version.discount_reason));
  end if;
  return jsonb_set(v_result,'{version}',to_jsonb(v_version),true);
end
$function$;

create or replace function public.reevizit_admin_create_quote_version_with_discount_reason(
  p_quote_id uuid,p_title text,p_scope text,p_assumptions text,p_exclusions text,
  p_estimated_duration text,p_terms text,p_items jsonb,p_actor_user_id uuid,
  p_discount numeric,p_discount_reason text
)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_result jsonb;
  v_version public.reevizit_quote_versions;
  v_previous public.reevizit_quote_versions;
  v_previous_discount numeric(18,2):=0;
  v_has_previous boolean:=false;
begin
  select * into v_previous from public.reevizit_quote_versions
    where quote_id=p_quote_id order by version_number desc limit 1;
  v_has_previous:=found;
  if v_has_previous then v_previous_discount:=coalesce(v_previous.discount,0); end if;
  if (p_discount>0 or v_previous_discount<>coalesce(p_discount,0))
    and length(btrim(coalesce(p_discount_reason,''))) not between 10 and 500 then
    raise exception 'A discount change reason between 10 and 500 characters is required' using errcode='22023';
  end if;
  perform set_config('reevizit.discount_reason',coalesce(p_discount_reason,''),true);
  v_result:=public.reevizit_admin_create_quote_version_full_audited(
    p_quote_id,p_title,p_scope,p_assumptions,p_exclusions,p_estimated_duration,p_terms,
    p_items,p_actor_user_id,p_discount
  );
  perform set_config('reevizit.discount_reason','',true);
  select * into v_version from public.reevizit_quote_versions
    where id=(v_result->'version'->>'id')::uuid;
  if v_previous_discount<>coalesce(p_discount,0) or p_discount>0 then
    insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
    values(p_actor_user_id,'quote.discount_changed','quote_version',v_version.id::text,
      jsonb_build_object('quote_id',p_quote_id,'version',v_version.version_number,
        'before',jsonb_build_object('subtotal',case when v_has_previous then v_previous.subtotal else 0 end,
          'discount',v_previous_discount,'total',case when v_has_previous then v_previous.total else 0 end,
          'currency',v_version.currency),
        'after',jsonb_build_object('subtotal',v_version.subtotal,'discount',v_version.discount,
          'total',v_version.total,'currency',v_version.currency),
        'before_discount',v_previous_discount,'after_discount',v_version.discount,
        'discount_reason',v_version.discount_reason));
  end if;
  return jsonb_set(v_result,'{version}',to_jsonb(v_version),true);
end
$function$;

create or replace function public.reevizit_admin_create_invoice_audited_with_discount_reason(
  p_project_id uuid,p_quote_id uuid,p_currency text,p_items jsonb,p_actor_user_id uuid,
  p_due_date date,p_discount numeric,p_discount_reason text
)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_result jsonb;v_invoice public.reevizit_invoices;
begin
  if p_discount>0 and length(btrim(coalesce(p_discount_reason,''))) not between 10 and 500 then
    raise exception 'A discount reason between 10 and 500 characters is required' using errcode='22023';
  end if;
  v_result:=public.reevizit_admin_create_invoice_audited(
    p_project_id,p_quote_id,p_currency,p_items,p_actor_user_id,p_due_date,p_discount
  );
  update public.reevizit_invoices
    set discount_reason=nullif(btrim(coalesce(p_discount_reason,'')),'')
    where id=(v_result->'invoice'->>'id')::uuid
    returning * into v_invoice;
  if p_discount>0 then
    insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
    values(p_actor_user_id,'invoice.discount_authorized','invoice',v_invoice.id::text,
      jsonb_build_object('before',jsonb_build_object('subtotal',0,'discount',0,'total',0,'currency',v_invoice.currency),
        'after',jsonb_build_object('subtotal',v_invoice.subtotal,'discount',v_invoice.discount,
          'total',v_invoice.total,'currency',v_invoice.currency),
        'discount_reason',v_invoice.discount_reason));
  end if;
  return jsonb_set(v_result,'{invoice}',to_jsonb(v_invoice),true);
end
$function$;

create or replace function public.reevizit_admin_create_invoice_with_consultation_discount_reason(
  p_project_id uuid,p_quote_id uuid,p_currency text,p_items jsonb,p_actor_user_id uuid,
  p_due_date date,p_discount numeric,p_consultation_id uuid,p_environment text,p_discount_reason text
)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_result jsonb;v_invoice public.reevizit_invoices;
begin
  if p_discount>0 and length(btrim(coalesce(p_discount_reason,''))) not between 10 and 500 then
    raise exception 'A discount reason between 10 and 500 characters is required' using errcode='22023';
  end if;
  v_result:=public.reevizit_admin_create_invoice_with_consultation_audited(
    p_project_id,p_quote_id,p_currency,p_items,p_actor_user_id,p_due_date,p_discount,
    p_consultation_id,p_environment
  );
  update public.reevizit_invoices
    set discount_reason=nullif(btrim(coalesce(p_discount_reason,'')),'')
    where id=(v_result->'invoice'->>'id')::uuid
    returning * into v_invoice;
  if p_discount>0 then
    insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
    values(p_actor_user_id,'invoice.discount_authorized','invoice',v_invoice.id::text,
      jsonb_build_object('before',jsonb_build_object('subtotal',0,'discount',0,'total',0,'currency',v_invoice.currency),
        'after',jsonb_build_object('subtotal',v_invoice.subtotal,'discount',v_invoice.discount,
          'total',v_invoice.total,'currency',v_invoice.currency),
        'discount_reason',v_invoice.discount_reason,
        'consultation_credit_applied',v_invoice.consultation_credit_applied));
  end if;
  return jsonb_set(v_result,'{invoice}',to_jsonb(v_invoice),true);
end
$function$;

create or replace function public.reevizit_admin_update_draft_invoice_with_discount_reason(
  p_invoice_id uuid,p_due_date date,p_notes text,p_items jsonb,p_discount numeric,
  p_actor_user_id uuid,p_discount_reason text
)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_before public.reevizit_invoices;
  v_after public.reevizit_invoices;
  v_result jsonb;
begin
  select * into v_before from public.reevizit_invoices where id=p_invoice_id for update;
  if not found or v_before.status<>'draft' then
    raise exception 'Only a draft invoice can be edited' using errcode='23514';
  end if;
  if (p_discount>0 or coalesce(v_before.discount,0)<>coalesce(p_discount,0))
    and length(btrim(coalesce(p_discount_reason,''))) not between 10 and 500 then
    raise exception 'A discount change reason between 10 and 500 characters is required' using errcode='22023';
  end if;
  perform set_config('reevizit.discount_reason',coalesce(p_discount_reason,''),true);
  v_result:=public.reevizit_admin_update_draft_invoice(
    p_invoice_id,p_due_date,p_notes,p_items,p_discount,p_actor_user_id
  );
  perform set_config('reevizit.discount_reason','',true);
  update public.reevizit_invoices
    set discount_reason=nullif(btrim(coalesce(p_discount_reason,'')),'')
    where id=p_invoice_id returning * into v_after;
  if coalesce(v_before.discount,0)<>coalesce(v_after.discount,0)
    or v_after.discount>0 or length(btrim(coalesce(p_discount_reason,'')))>=10 then
    insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
    values(p_actor_user_id,'invoice.discount_changed','invoice',p_invoice_id::text,
      jsonb_build_object('before',jsonb_build_object('subtotal',v_before.subtotal,
          'discount',v_before.discount,'total',v_before.total,'currency',v_before.currency,
          'discount_reason',v_before.discount_reason),
        'after',jsonb_build_object('subtotal',v_after.subtotal,'discount',v_after.discount,
          'total',v_after.total,'currency',v_after.currency,'discount_reason',v_after.discount_reason),
        'before_discount',v_before.discount,'after_discount',v_after.discount));
  end if;
  return jsonb_set(v_result,'{invoice}',to_jsonb(v_after),true);
end
$function$;

-- Include an explicit zero-value commercial baseline when a discounted package
-- is first created. The base audited mutation adds the authoritative after-state.
create or replace function public.reevizit_admin_create_catalogue_package_with_discount_reason(
  p_service_id uuid,p_payload jsonb,p_actor_user_id uuid,p_metadata jsonb,p_discount_reason text
)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_result jsonb;
  v_package public.reevizit_catalogue_packages;
  v_discount numeric(5,2):=coalesce(nullif(p_payload->>'discount_percent','')::numeric,0);
  v_reason text:=btrim(coalesce(p_discount_reason,''));
begin
  if v_discount<0 or v_discount>100 then
    raise exception 'Package discount must be between 0 and 100 percent' using errcode='22023';
  end if;
  if v_discount>0 and length(v_reason) not between 10 and 500 then
    raise exception 'A package discount reason between 10 and 500 characters is required' using errcode='22023';
  end if;
  v_result:=public.reevizit_admin_create_catalogue_package_audited(
    p_service_id,p_payload,p_actor_user_id,
    coalesce(p_metadata,'{}'::jsonb)||jsonb_build_object(
      'discount_percent_before',0,'discount_percent_after',v_discount,
      'discount_reason',case when v_discount>0 then v_reason else null end,
      'before',jsonb_build_object('discount_percent',0,'price_min',null,'price_max',null,'price_currency',null)
    )
  );
  update public.reevizit_catalogue_packages
    set discount_percent=v_discount where id=(v_result->>'id')::uuid
    returning * into v_package;
  return to_jsonb(v_package);
end
$function$;

revoke all on function public.reevizit_admin_create_quote_full_audited_with_discount_reason(uuid,text,text,text,text,text,text,text,text,text,jsonb,uuid,date,numeric,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_quote_version_with_discount_reason(uuid,text,text,text,text,text,text,jsonb,uuid,numeric,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_invoice_audited_with_discount_reason(uuid,uuid,text,jsonb,uuid,date,numeric,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_invoice_with_consultation_discount_reason(uuid,uuid,text,jsonb,uuid,date,numeric,uuid,text,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_update_draft_invoice_with_discount_reason(uuid,date,text,jsonb,numeric,uuid,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_catalogue_package_with_discount_reason(uuid,jsonb,uuid,jsonb,text) from public,anon,authenticated;

grant execute on function public.reevizit_admin_create_quote_full_audited_with_discount_reason(uuid,text,text,text,text,text,text,text,text,text,jsonb,uuid,date,numeric,text) to service_role;
grant execute on function public.reevizit_admin_create_quote_version_with_discount_reason(uuid,text,text,text,text,text,text,jsonb,uuid,numeric,text) to service_role;
grant execute on function public.reevizit_admin_create_invoice_audited_with_discount_reason(uuid,uuid,text,jsonb,uuid,date,numeric,text) to service_role;
grant execute on function public.reevizit_admin_create_invoice_with_consultation_discount_reason(uuid,uuid,text,jsonb,uuid,date,numeric,uuid,text,text) to service_role;
grant execute on function public.reevizit_admin_update_draft_invoice_with_discount_reason(uuid,date,text,jsonb,numeric,uuid,text) to service_role;
grant execute on function public.reevizit_admin_create_catalogue_package_with_discount_reason(uuid,jsonb,uuid,jsonb,text) to service_role;

notify pgrst,'reload schema';
commit;
