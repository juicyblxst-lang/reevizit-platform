-- Journal idempotency: exact retries reuse; conflicting retries fail.
-- Fixtures are rolled back and do not alter persistent financial records.
begin;

do $$
declare
  v_source uuid:=gen_random_uuid();
  v_result jsonb;
  v_entry_id uuid;
  v_rejected boolean:=false;
  v_lines jsonb:=jsonb_build_array(
    jsonb_build_object('account_code','1000','debit',1250,'credit',0,'memo','idempotency debit'),
    jsonb_build_object('account_code','4000','debit',0,'credit',1250,'memo','idempotency credit')
  );
begin
  v_result:=public.reevizit_post_journal(
    'journal_idempotency_test',v_source,'same_event',
    'Idempotency exact retry test','NGN',v_lines,now(),null,'{"test":true}'::jsonb
  );
  v_entry_id:=(v_result->'entry'->>'id')::uuid;

  v_result:=public.reevizit_post_journal(
    'journal_idempotency_test',v_source,'same_event',
    'Idempotency exact retry test','NGN',v_lines,now(),null,'{"test":true}'::jsonb
  );
  if coalesce((v_result->>'reused')::boolean,false) is not true
    or (v_result->'entry'->>'id')::uuid<>v_entry_id then
    raise exception 'Exact journal retry did not reuse the original entry';
  end if;

  v_rejected:=false;
  begin
    perform public.reevizit_post_journal(
      'journal_idempotency_test',v_source,'same_event',
      'Idempotency exact retry test','NGN',
      jsonb_build_array(
        jsonb_build_object('account_code','1000','debit',1250,'credit',0,'memo','changed debit'),
        jsonb_build_object('account_code','4000','debit',0,'credit',1250,'memo','idempotency credit')
      ),now(),null,'{"test":true}'::jsonb
    );
  exception when unique_violation then
    v_rejected:=true;
  end;
  if not v_rejected then
    raise exception 'Conflicting journal retry was silently accepted';
  end if;

  -- Null source IDs still have a deterministic source_type/event idempotency key.
  v_result:=public.reevizit_post_journal(
    'journal_idempotency_null_source',null,'same_event',
    'Null source idempotency test','NGN',v_lines,now(),null,'{"test":true}'::jsonb
  );
  v_entry_id:=(v_result->'entry'->>'id')::uuid;
  v_result:=public.reevizit_post_journal(
    'journal_idempotency_null_source',null,'same_event',
    'Null source idempotency test','NGN',v_lines,now(),null,'{"test":true}'::jsonb
  );
  if coalesce((v_result->>'reused')::boolean,false) is not true
    or (v_result->'entry'->>'id')::uuid<>v_entry_id then
    raise exception 'Null-source exact retry did not reuse the original entry';
  end if;

  v_rejected:=false;
  begin
    perform public.reevizit_post_journal(
      'journal_idempotency_null_source',null,'same_event',
      'Null source idempotency test','NGN',
      jsonb_build_array(
        jsonb_build_object('account_code','1000','debit',1250,'credit',0,'memo','changed debit'),
        jsonb_build_object('account_code','4000','debit',0,'credit',1250,'memo','idempotency credit')
      ),now(),null,'{"test":true}'::jsonb
    );
  exception when unique_violation then
    v_rejected:=true;
  end;
  if not v_rejected then
    raise exception 'Conflicting null-source retry was silently accepted';
  end if;
end
$$;

rollback;
