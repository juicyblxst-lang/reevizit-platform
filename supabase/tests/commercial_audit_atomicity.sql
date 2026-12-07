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

  create function pg_temp.reject_quote_revision_audit()
  returns trigger language plpgsql as $trigger$
  begin
    if new.action='quote.version_created' then
      raise exception 'intentional audit sink failure for rollback test';
    end if;
    return new;
  end
  $trigger$;

  create trigger ci_reject_quote_revision_audit
  before insert on public.reevizit_audit_log
  for each row execute function pg_temp.reject_quote_revision_audit();

  begin
    perform public.reevizit_admin_create_quote_version_full_audited(
      v_quote_id,'Version three','This revision must roll back',null,null,null,null,
      '[{"description":"Rollback line","quantity":1,"unit_price":200}]'::jsonb,
      v_actor,0
    );
  exception when others then
    v_rejected:=true;
  end;

  drop trigger ci_reject_quote_revision_audit on public.reevizit_audit_log;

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
end
$$;

rollback;
