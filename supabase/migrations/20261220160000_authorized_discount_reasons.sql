-- Require reasons for commercial discounts and retain them on quote/invoice
-- snapshots, with actor-attributed before/after audit entries.

begin;

alter table public.reevizit_quote_versions
  add column if not exists discount_reason text;
alter table public.reevizit_invoices
  add column if not exists discount_reason text;

do $constraints$
begin
  if not exists (select 1 from pg_constraint where conname='reevizit_quote_versions_discount_reason_length_check' and conrelid='public.reevizit_quote_versions'::regclass) then
    alter table public.reevizit_quote_versions
      add constraint reevizit_quote_versions_discount_reason_length_check
      check (discount_reason is null or length(btrim(discount_reason)) between 10 and 500);
  end if;
  if not exists (select 1 from pg_constraint where conname='reevizit_invoices_discount_reason_length_check' and conrelid='public.reevizit_invoices'::regclass) then
    alter table public.reevizit_invoices
      add constraint reevizit_invoices_discount_reason_length_check
      check (discount_reason is null or length(btrim(discount_reason)) between 10 and 500);
  end if;
end
$constraints$;

-- Quote versions are immutable. Inject the authorized reason into the
-- original INSERT rather than creating the version and attempting an UPDATE.
do $quote_reason_insert$
declare
  v_definition text;
begin
  v_definition:=pg_get_functiondef(
    'public.reevizit_admin_create_quote_full(uuid,text,text,text,text,text,text,text,text,text,jsonb,uuid,date,numeric)'::regprocedure
  );
  if position('discount_reason' in v_definition)=0 then
    v_definition:=replace(v_definition,
      $old$insert into public.reevizit_quote_versions(quote_id,version_number,title,scope,assumptions,exclusions,estimated_duration,terms,subtotal,discount,currency,created_by)$old$,
      $new$insert into public.reevizit_quote_versions(quote_id,version_number,title,scope,assumptions,exclusions,estimated_duration,terms,subtotal,discount,currency,created_by,discount_reason)$new$);
    v_definition:=replace(v_definition,
      $old$values(v_quote.id,1,btrim(p_title),btrim(p_scope),p_assumptions,p_exclusions,p_estimated_duration,p_terms,v_subtotal,p_discount,p_currency,p_actor_user_id)$old$,
      $new$values(v_quote.id,1,btrim(p_title),btrim(p_scope),p_assumptions,p_exclusions,p_estimated_duration,p_terms,v_subtotal,p_discount,p_currency,p_actor_user_id,nullif(btrim(coalesce(current_setting('reevizit.discount_reason',true),'')),''))$new$);
  end if;
  if position('discount_reason' in v_definition)=0
    or position('current_setting(''reevizit.discount_reason''' in v_definition)=0 then
    raise exception 'Could not safely add the authorized discount reason to initial quote version creation';
  end if;
  execute v_definition;

  v_definition:=pg_get_functiondef(
    'public.reevizit_admin_create_quote_version_full(uuid,text,text,text,text,text,text,jsonb,uuid,numeric)'::regprocedure
  );
  if position('current_setting(''reevizit.discount_reason''' in v_definition)=0 then
    v_definition:=replace(v_definition,
      $old$insert into public.reevizit_quote_versions(quote_id,version_number,title,scope,assumptions,exclusions,estimated_duration,terms,subtotal,discount,currency,created_by)$old$,
      $new$insert into public.reevizit_quote_versions(quote_id,version_number,title,scope,assumptions,exclusions,estimated_duration,terms,subtotal,discount,currency,created_by,discount_reason)$new$);
    v_definition:=replace(v_definition,
      $old$values(v_quote.id,v_next,btrim(p_title),btrim(p_scope),p_assumptions,p_exclusions,p_estimated_duration,p_terms,v_subtotal,p_discount,v_quote.currency,p_actor_user_id)$old$,
      $new$values(v_quote.id,v_next,btrim(p_title),btrim(p_scope),p_assumptions,p_exclusions,p_estimated_duration,p_terms,v_subtotal,p_discount,v_quote.currency,p_actor_user_id,nullif(btrim(coalesce(current_setting('reevizit.discount_reason',true),'')),''))$new$);
  end if;
  if position('current_setting(''reevizit.discount_reason''' in v_definition)=0 then
    raise exception 'Could not safely add the authorized discount reason to quote revision creation';
  end if;
  execute v_definition;
end
$quote_reason_insert$;

create or replace function public.reevizit_admin_create_quote_full_audited_with_discount_reason(
  p_inquiry_id uuid,p_client_name text,p_client_email text,p_currency text,p_title text,p_scope text,
  p_assumptions text,p_exclusions text,p_estimated_duration text,p_terms text,p_items jsonb,
  p_actor_user_id uuid,p_valid_until date,p_discount numeric,p_discount_reason text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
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
  update public.reevizit_quote_versions
    set discount_reason=nullif(btrim(coalesce(p_discount_reason,'')),'')
    where id=(v_result->'version'->>'id')::uuid
    returning * into v_version;
  if p_discount>0 then
    insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
    values(p_actor_user_id,'quote.discount_authorized','quote_version',v_version.id::text,
      jsonb_build_object('quote_id',v_version.quote_id,'version',v_version.version_number,
        'subtotal',v_version.subtotal,'discount',v_version.discount,'total',v_version.total,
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
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_result jsonb;
  v_version public.reevizit_quote_versions;
  v_previous_discount numeric(18,2):=0;
begin
  select coalesce(discount,0) into v_previous_discount
  from public.reevizit_quote_versions
  where quote_id=p_quote_id
  order by version_number desc limit 1;
  if (p_discount>0 or coalesce(v_previous_discount,0)<>coalesce(p_discount,0))
    and length(btrim(coalesce(p_discount_reason,''))) not between 10 and 500 then
    raise exception 'A discount change reason between 10 and 500 characters is required' using errcode='22023';
  end if;
  perform set_config('reevizit.discount_reason',coalesce(p_discount_reason,''),true);
  v_result:=public.reevizit_admin_create_quote_version_full_audited(
    p_quote_id,p_title,p_scope,p_assumptions,p_exclusions,p_estimated_duration,p_terms,
    p_items,p_actor_user_id,p_discount
  );
  perform set_config('reevizit.discount_reason','',true);
  update public.reevizit_quote_versions
    set discount_reason=nullif(btrim(coalesce(p_discount_reason,'')),'')
    where id=(v_result->'version'->>'id')::uuid
    returning * into v_version;
  if coalesce(v_previous_discount,0)<>coalesce(p_discount,0) or p_discount>0 then
    insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
    values(p_actor_user_id,'quote.discount_changed','quote_version',v_version.id::text,
      jsonb_build_object('quote_id',p_quote_id,'version',v_version.version_number,
        'before_discount',coalesce(v_previous_discount,0),'after_discount',v_version.discount,
        'subtotal',v_version.subtotal,'total',v_version.total,
        'discount_reason',v_version.discount_reason));
  end if;
  return jsonb_set(v_result,'{version}',to_jsonb(v_version),true);
end
$function$;

create or replace function public.reevizit_admin_create_invoice_audited_with_discount_reason(
  p_project_id uuid,p_quote_id uuid,p_currency text,p_items jsonb,p_actor_user_id uuid,
  p_due_date date,p_discount numeric,p_discount_reason text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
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
      jsonb_build_object('subtotal',v_invoice.subtotal,'discount',v_invoice.discount,
        'total',v_invoice.total,'discount_reason',v_invoice.discount_reason));
  end if;
  return jsonb_set(v_result,'{invoice}',to_jsonb(v_invoice),true);
end
$function$;

create or replace function public.reevizit_admin_create_invoice_with_consultation_discount_reason(
  p_project_id uuid,p_quote_id uuid,p_currency text,p_items jsonb,p_actor_user_id uuid,
  p_due_date date,p_discount numeric,p_consultation_id uuid,p_environment text,p_discount_reason text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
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
      jsonb_build_object('subtotal',v_invoice.subtotal,'discount',v_invoice.discount,
        'total',v_invoice.total,'discount_reason',v_invoice.discount_reason,
        'consultation_credit_applied',v_invoice.consultation_credit_applied));
  end if;
  return jsonb_set(v_result,'{invoice}',to_jsonb(v_invoice),true);
end
$function$;

-- Pass the discount reason into the base draft-invoice UPDATE so the
-- immutable commercial reason and revised discount are written atomically.
do $invoice_discount_update$
declare
  v_definition text;
begin
  v_definition:=pg_get_functiondef(
    'public.reevizit_admin_update_draft_invoice(uuid,date,text,jsonb,numeric,uuid)'::regprocedure
  );
  if position('current_setting(''reevizit.discount_reason''' in v_definition)=0 then
    v_definition:=replace(
      v_definition,
      'discount=p_discount,due_date=p_due_date,notes=p_notes,updated_at=now()',
      'discount=p_discount,discount_reason=nullif(btrim(coalesce(current_setting(''reevizit.discount_reason'',true),'''')),''''),due_date=p_due_date,notes=p_notes,updated_at=now()'
    );
  end if;
  if position('current_setting(''reevizit.discount_reason''' in v_definition)=0 then
    raise exception 'Could not safely inject authorized discount reason into draft invoice update';
  end if;
  execute v_definition;
end
$invoice_discount_update$;

create or replace function public.reevizit_admin_update_draft_invoice_with_discount_reason(
  p_invoice_id uuid,p_due_date date,p_notes text,p_items jsonb,p_discount numeric,
  p_actor_user_id uuid,p_discount_reason text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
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
    where id=p_invoice_id
    returning * into v_after;
  if coalesce(v_before.discount,0)<>coalesce(v_after.discount,0) or v_after.discount>0
    or length(btrim(coalesce(p_discount_reason,'')))>=10 then
    insert into public.reevizit_audit_log(actor_user_id,action,entity_type,entity_id,metadata)
    values(p_actor_user_id,'invoice.discount_changed','invoice',p_invoice_id::text,
      jsonb_build_object('before_discount',v_before.discount,'after_discount',v_after.discount,
        'subtotal',v_after.subtotal,'total',v_after.total,
        'before_reason',v_before.discount_reason,'after_reason',v_after.discount_reason));
  end if;
  return jsonb_set(v_result,'{invoice}',to_jsonb(v_after),true);
end
$function$;

create or replace function public.reevizit_admin_create_catalogue_package_with_discount_reason(
  p_service_id uuid,p_payload jsonb,p_actor_user_id uuid,p_metadata jsonb,p_discount_reason text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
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
      'discount_reason',case when v_discount>0 then v_reason else null end
    )
  );
  update public.reevizit_catalogue_packages
    set discount_percent=v_discount
    where id=(v_result->>'id')::uuid
    returning * into v_package;
  return to_jsonb(v_package);
end
$function$;

create or replace function public.reevizit_admin_update_catalogue_package_with_discount_reason(
  p_package_id uuid,p_payload jsonb,p_actor_user_id uuid,p_metadata jsonb,p_discount_reason text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_existing public.reevizit_catalogue_packages;
  v_result jsonb;
  v_discount numeric(5,2);
  v_reason text:=btrim(coalesce(p_discount_reason,''));
  v_changed boolean;
begin
  select * into v_existing from public.reevizit_catalogue_packages
  where id=p_package_id for update;
  if not found then
    raise exception 'Catalogue package not found' using errcode='P0002';
  end if;
  v_discount:=case when p_payload ? 'discount_percent'
    then coalesce(nullif(p_payload->>'discount_percent','')::numeric,0)
    else coalesce(v_existing.discount_percent,0) end;
  if v_discount<0 or v_discount>100 then
    raise exception 'Package discount must be between 0 and 100 percent' using errcode='22023';
  end if;
  v_changed:=v_discount is distinct from coalesce(v_existing.discount_percent,0);
  if v_changed and length(v_reason) not between 10 and 500 then
    raise exception 'A package discount change reason between 10 and 500 characters is required' using errcode='22023';
  end if;
  v_result:=public.reevizit_admin_update_catalogue_package_audited(
    p_package_id,p_payload,p_actor_user_id,
    coalesce(p_metadata,'{}'::jsonb)||jsonb_build_object(
      'discount_percent_before',coalesce(v_existing.discount_percent,0),
      'discount_percent_after',v_discount,
      'discount_reason',case when v_changed then v_reason else null end
    )
  );
  return v_result;
end
$function$;

revoke all on function public.reevizit_admin_create_catalogue_package_audited(uuid,jsonb,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.reevizit_admin_update_catalogue_package_audited(uuid,jsonb,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_catalogue_package_audited(uuid,jsonb,uuid,jsonb) from service_role;
revoke all on function public.reevizit_admin_create_quote_full_audited(uuid,text,text,text,text,text,text,text,text,text,jsonb,uuid,date,numeric) from service_role;
revoke all on function public.reevizit_admin_create_quote_version_full_audited(uuid,text,text,text,text,text,text,jsonb,uuid,numeric) from service_role;
revoke all on function public.reevizit_admin_create_invoice_audited(uuid,uuid,text,jsonb,uuid,date,numeric) from service_role;
revoke all on function public.reevizit_admin_create_invoice_with_consultation_audited(uuid,uuid,text,jsonb,uuid,date,numeric,uuid,text) from service_role;
revoke all on function public.reevizit_admin_update_draft_invoice(uuid,date,text,jsonb,numeric,uuid) from service_role;
revoke all on function public.reevizit_admin_update_catalogue_package_audited(uuid,jsonb,uuid,jsonb) from service_role;
revoke all on function public.reevizit_admin_create_catalogue_package_with_discount_reason(uuid,jsonb,uuid,jsonb,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_update_catalogue_package_with_discount_reason(uuid,jsonb,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_catalogue_package_with_discount_reason(uuid,jsonb,uuid,jsonb,text) to service_role;
grant execute on function public.reevizit_admin_update_catalogue_package_with_discount_reason(uuid,jsonb,uuid,jsonb,text) to service_role;

revoke all on function public.reevizit_admin_create_quote_full_audited_with_discount_reason(uuid,text,text,text,text,text,text,text,text,text,jsonb,uuid,date,numeric,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_quote_version_with_discount_reason(uuid,text,text,text,text,text,text,jsonb,uuid,numeric,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_invoice_audited_with_discount_reason(uuid,uuid,text,jsonb,uuid,date,numeric,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_create_invoice_with_consultation_discount_reason(uuid,uuid,text,jsonb,uuid,date,numeric,uuid,text,text) from public,anon,authenticated;
revoke all on function public.reevizit_admin_update_draft_invoice_with_discount_reason(uuid,date,text,jsonb,numeric,uuid,text) from public,anon,authenticated;

grant execute on function public.reevizit_admin_create_quote_full_audited_with_discount_reason(uuid,text,text,text,text,text,text,text,text,text,jsonb,uuid,date,numeric,text) to service_role;
grant execute on function public.reevizit_admin_create_quote_version_with_discount_reason(uuid,text,text,text,text,text,text,jsonb,uuid,numeric,text) to service_role;
grant execute on function public.reevizit_admin_create_invoice_audited_with_discount_reason(uuid,uuid,text,jsonb,uuid,date,numeric,text) to service_role;
grant execute on function public.reevizit_admin_create_invoice_with_consultation_discount_reason(uuid,uuid,text,jsonb,uuid,date,numeric,uuid,text,text) to service_role;
grant execute on function public.reevizit_admin_update_draft_invoice_with_discount_reason(uuid,date,text,jsonb,numeric,uuid,text) to service_role;

notify pgrst,'reload schema';
commit;
