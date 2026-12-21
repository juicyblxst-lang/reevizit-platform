-- Verifies commercial audit writes are transactionally coupled to mutations.
-- Requires the schema-only baseline and all 20261207* migrations.
begin;

do $$
declare
  v_actor uuid:=gen_random_uuid();
  v_created jsonb;
  v_quote_id uuid;
  v_version jsonb;
  v_rejected boolean:=false;
  v_current_version integer;
  v_version_count integer;
  v_audit_count integer;
  v_project jsonb;
  v_project_id uuid;
  v_project_environment text;
  v_milestone jsonb;
  v_invoice jsonb;
  v_invoice_id uuid;
  v_service jsonb;
  v_service_id uuid;
  v_package jsonb;
  v_package_id uuid;
begin
  insert into auth.users(id) values(v_actor);

  v_created:=public.reevizit_admin_create_quote_full_audited(
    null,'Audit Atomicity CI','audit-atomicity@example.invalid','NGN',
    'Audit test quote','Initial scope',null,null,null,null,
    '[{"description":"Initial line","quantity":1,"unit_price":100}]'::jsonb,
    v_actor,null,0
  );
  v_quote_id:=(v_created->'quote'->>'id')::uuid;

  select count(*) into v_audit_count from public.reevizit_audit_log
  where action='quote.created' and entity_id=v_quote_id::text;
  if v_audit_count<>1 then
    raise exception 'Quote creation must produce exactly one transactional audit event';
  end if;

  v_version:=public.reevizit_admin_create_quote_version_full_audited(
    v_quote_id,'Version two','Updated scope',null,null,null,null,
    '[{"description":"Updated line","quantity":1,"unit_price":150}]'::jsonb,
    v_actor,0
  );
  if (v_version->'version'->>'version_number')::integer<>2 then
    raise exception 'Successful audited quote revision did not create version two';
  end if;

  select count(*) into v_audit_count from public.reevizit_audit_log
  where action='quote.version_created' and entity_id=v_quote_id::text;
  if v_audit_count<>1 then
    raise exception 'Successful quote revision must produce exactly one audit event';
  end if;

  execute $ddl$
    create function pg_temp.reject_quote_revision_audit()
    returns trigger language plpgsql as $trigger$
    begin
      if new.action='quote.version_created' then
        raise exception 'intentional audit sink failure for rollback test';
      end if;
      return new;
    end
    $trigger$
  $ddl$;

  execute 'create trigger ci_reject_quote_revision_audit before insert on public.reevizit_audit_log for each row execute function pg_temp.reject_quote_revision_audit()';

  begin
    perform public.reevizit_admin_create_quote_version_full_audited(
      v_quote_id,'Version three','This revision must roll back',null,null,null,null,
      '[{"description":"Rollback line","quantity":1,"unit_price":200}]'::jsonb,
      v_actor,0
    );
  exception when others then
    v_rejected:=true;
  end;

  execute 'drop trigger ci_reject_quote_revision_audit on public.reevizit_audit_log';
  execute 'drop function pg_temp.reject_quote_revision_audit()';

  if not v_rejected then
    raise exception 'Audit sink failure did not abort the quote revision';
  end if;

  select current_version into v_current_version
  from public.reevizit_quotes where id=v_quote_id;
  select count(*) into v_version_count
  from public.reevizit_quote_versions where quote_id=v_quote_id;
  select count(*) into v_audit_count from public.reevizit_audit_log
  where action='quote.version_created' and entity_id=v_quote_id::text;

  if v_current_version<>2 or v_version_count<>2 or v_audit_count<>1 then
    raise exception 'Failed audit insert left partial quote revision state: version %, rows %, audit %',
      v_current_version,v_version_count,v_audit_count;
  end if;

  -- Exercise the remaining transactional wrappers end-to-end.
  perform public.reevizit_admin_issue_quote_audited(v_quote_id,v_actor);
  perform public.reevizit_admin_record_quote_decision_audited(
    v_quote_id,'accepted','whatsapp','Accepted in CI',v_actor
  );

  v_project:=public.reevizit_admin_create_project_from_quote_audited(
    v_quote_id,'Audit wrapper project',current_date+14,v_actor
  );
  v_project_id:=(v_project->>'id')::uuid;
  select environment into v_project_environment from public.reevizit_projects where id=v_project_id;

  perform public.reevizit_admin_update_project_status(
    v_project_id,'in_progress','Owner started the project',v_actor
  );
  perform public.reevizit_admin_record_client_acceptance(
    v_project_id,'Client acceptance recorded by owner',v_actor
  );

  v_milestone:=public.reevizit_admin_create_milestone_audited(
    v_project_id,'First milestone','Audit wrapper test',current_date+7,1,v_actor
  );
  perform public.reevizit_admin_update_milestone_audited(
    v_project_id,(v_milestone->>'id')::uuid,'in_progress',current_date+8,v_actor,v_project_environment
  );

  v_invoice:=public.reevizit_admin_create_invoice_audited(
    v_project_id,v_quote_id,'NGN',
    '[{"description":"Invoice line","quantity":1,"unit_price":150}]'::jsonb,
    v_actor,current_date+30,0
  );
  v_invoice_id:=(v_invoice->'invoice'->>'id')::uuid;
  perform public.reevizit_admin_issue_invoice_audited(v_invoice_id,v_actor);

  -- The consultation-aware wrapper must preserve its existing return shape and
  -- create the same single invoice event when no consultation credit is supplied.
  v_invoice:=public.reevizit_admin_create_invoice_with_consultation_audited(
    v_project_id,v_quote_id,'NGN',
    '[{"description":"Consultation-aware invoice line","quantity":1,"unit_price":50}]'::jsonb,
    v_actor,current_date+30,0,null
  );

  v_service:=public.reevizit_admin_create_catalogue_service_audited(
    '{"division":"design","name":"Audit Test Service","slug":"audit-test-service","summary":"Catalogue audit test"}'::jsonb,
    v_actor,jsonb_build_object('slug','audit-test-service','division','design')
  );
  v_service_id:=(v_service->>'id')::uuid;
  perform public.reevizit_admin_update_catalogue_service_audited(
    v_service_id,'{"summary":"Updated catalogue audit test"}'::jsonb,
    v_actor,jsonb_build_object('fields',jsonb_build_array('summary'))
  );

  v_package:=public.reevizit_admin_create_catalogue_package_audited(
    v_service_id,
    '{"name":"Audit Test Package","summary":"Package audit test","scope":["scope"],"deliverables":["deliverable"]}'::jsonb,
    v_actor,jsonb_build_object('service_id',v_service_id)
  );
  v_package_id:=(v_package->>'id')::uuid;
  perform public.reevizit_admin_update_catalogue_package_audited(
    v_package_id,
    jsonb_build_object('status','published','published_at',now()),
    v_actor,jsonb_build_object('fields',jsonb_build_array('status','published_at'))
  );

  if (select count(*) from public.reevizit_audit_log
      where action='quote.issued' and entity_id=v_quote_id::text)<>1
    or (select count(*) from public.reevizit_audit_log
      where action='quote.decision_recorded' and entity_id=v_quote_id::text)<>1
    or (select count(*) from public.reevizit_audit_log
      where action='project.created' and entity_id=v_project_id::text)<>1
    or (select count(*) from public.reevizit_audit_log
      where action='project.status_changed' and entity_id=v_project_id::text)<>1
    or (select count(*) from public.reevizit_audit_log
      where action='project.client_acceptance_recorded' and entity_id=v_project_id::text)<>1
    or (select count(*) from public.reevizit_audit_log
      where action='project.milestone_created' and entity_id=v_project_id::text)<>1
    or (select count(*) from public.reevizit_audit_log
      where action='project.milestone_updated' and entity_id=v_project_id::text)<>1
    or (select count(*) from public.reevizit_audit_log
      where action='invoice.created')<>2
    or (select count(*) from public.reevizit_audit_log
      where action='invoice.issued' and entity_id=v_invoice_id::text)<>1
    or (select count(*) from public.reevizit_audit_log
      where action='catalogue.service_created' and entity_id=v_service_id::text)<>1
    or (select count(*) from public.reevizit_audit_log
      where action='catalogue.service_updated' and entity_id=v_service_id::text)<>1
    or (select count(*) from public.reevizit_audit_log
      where action='catalogue.package_created' and entity_id=v_package_id::text)<>1
    or (select count(*) from public.reevizit_audit_log
      where action='catalogue.package_updated' and entity_id=v_package_id::text)<>1 then
    raise exception 'One or more commercial mutation wrappers did not write exactly one audit event';
  end if;
end
$$;

rollback;
