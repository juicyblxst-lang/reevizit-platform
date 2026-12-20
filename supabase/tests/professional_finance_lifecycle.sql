-- Full professional assignment -> payable -> payout lifecycle.
-- Isolated PostgreSQL only. All fixtures and ledger entries roll back.
begin;

do $$
declare
  v_actor uuid:=gen_random_uuid();
  v_project uuid;
  v_professional jsonb;
  v_assignment jsonb;
  v_acceptance jsonb;
  v_completed jsonb;
  v_due jsonb;
  v_payout jsonb;
  v_repeat jsonb;
  v_confirmation jsonb;
  v_assignment_id uuid;
  v_professional_id uuid;
  v_completion_payable_id uuid;
  v_payout_id uuid;
  v_rejected boolean:=false;
begin
  insert into auth.users(id) values(v_actor);

  insert into public.reevizit_projects(
    project_number,client_name,client_email,title,status
  ) values (
    'CI-PRO-'||replace(gen_random_uuid()::text,'-',''),
    'Professional Lifecycle Client','professional-lifecycle@example.invalid',
    'Professional lifecycle integration test','in_progress'
  ) returning id into v_project;

  v_professional:=public.reevizit_admin_create_professional(
    'Lifecycle Professional','professional-lifecycle@example.invalid',
    '+2348000000000',array['Brand Identity Design'],v_actor
  );
  v_professional_id:=(v_professional->>'id')::uuid;
  if v_professional_id is null then
    raise exception 'Professional creation did not return an identifier';
  end if;

  v_assignment:=public.reevizit_admin_assign_professional_to_project(
    v_project,v_professional_id,101.01,
    jsonb_build_object('deliverables',jsonb_build_array('Brand identity system')),
    v_actor,'test'
  );
  v_assignment_id:=(v_assignment->>'id')::uuid;
  if v_assignment_id is null or v_assignment->>'status'<>'offered' then
    raise exception 'Professional assignment was not created in offered state';
  end if;

  v_acceptance:=public.reevizit_admin_accept_professional_assignment(
    v_assignment_id,now(),v_actor,'test'
  );
  if v_acceptance->'assignment'->>'status'<>'accepted'
    or jsonb_array_length(v_acceptance->'payables')<>2
    or (v_acceptance->'payables'->0->>'amount')::numeric<>50.50
    or (v_acceptance->'payables'->1->>'amount')::numeric<>50.51 then
    raise exception 'Assignment acceptance did not create exact 50/50 payables: %',v_acceptance;
  end if;
  v_completion_payable_id:=(v_acceptance->'payables'->1->>'id')::uuid;

  v_rejected:=false;
  begin
    perform public.reevizit_admin_accept_professional_assignment(
      v_assignment_id,now(),v_actor,'test'
    );
  exception when check_violation then
    v_rejected:=true;
  end;
  if not v_rejected then
    raise exception 'An already accepted assignment created a second pair of payables';
  end if;

  v_completed:=public.reevizit_admin_complete_professional_assignment(
    v_assignment_id,'Deliverables completed and submitted for review',v_actor,'test'
  );
  if v_completed->>'status'<>'completed' then
    raise exception 'Professional assignment completion was not recorded';
  end if;

  v_due:=public.reevizit_admin_mark_professional_payable_due(
    v_completion_payable_id,v_actor,'test'
  );
  if v_due->'payable'->>'status'<>'due'
    or v_due->'payable'->>'journal_entry_id' is null then
    raise exception 'Completion payable was not recognized and journaled';
  end if;

  if v_due->'payable'->>'status'<>'due'
    or v_due->'payable'->>'journal_entry_id' is null then
    raise exception 'Completion payable was not recognized and journaled';
  end if;

  v_rejected:=false;
  begin
    perform public.reevizit_admin_mark_professional_payable_due(
      v_completion_payable_id,v_actor,'test'
    );
  exception when check_violation then
    v_rejected:=true;
  end;
  if not v_rejected then
    raise exception 'A completion payable was recognized more than once';
  end if;

  -- A conflicting second journal payload for the same economic source/event
  -- must be rejected rather than silently creating or reusing another journal.
  v_rejected:=false;
  begin
    perform public.reevizit_post_journal(
      'professional_payable',v_completion_payable_id,'payable_recognized',
      'Conflicting duplicate professional payable journal','NGN',
      jsonb_build_array(
        jsonb_build_object('account_code','5030','debit',v_due->'payable'->>'amount','credit',0,'memo','Professional service cost'),
        jsonb_build_object('account_code','2020','debit',0,'credit',v_due->'payable'->>'amount','memo','Professional payable')
      ),now(),v_actor,
      jsonb_build_object('project_id',v_project,'assignment_id',v_assignment_id,
        'professional_id',v_professional_id,'milestone','completion')
    );
  exception when unique_violation then
    v_rejected:=true;
  end;
  if not v_rejected then
    raise exception 'A conflicting duplicate professional payable journal was accepted';
  end if;

  v_payout:=
    v_completion_payable_id,'working_capital',null,
    'Approved working capital for the lifecycle integration test',
    'ci-professional-payout-0001',v_actor,'test'
  );
  v_payout_id:=(v_payout->'payout'->>'id')::uuid;
  if v_payout_id is null or v_payout->'payout'->>'status'<>'initiated'
    or v_payout->'payout'->>'funding_source'<>'working_capital' then
    raise exception 'Professional payout was not initiated with approved working capital';
  end if;

  v_repeat:=public.reevizit_admin_initiate_professional_payout(
    v_completion_payable_id,'working_capital',null,
    'Approved working capital for the lifecycle integration test',
    'ci-professional-payout-0001',v_actor,'test'
  );
  if coalesce((v_repeat->>'reused')::boolean,false) is not true
    or (v_repeat->'payout'->>'id')::uuid<>v_payout_id then
    raise exception 'Professional payout idempotency did not reuse the original payout';
  end if;

  v_confirmation:=public.reevizit_admin_confirm_professional_payout(
    v_payout_id,'CI-BANK-REF-0001','Verified test transfer evidence',v_actor,'test'
  );
  if v_confirmation->'payout'->>'status'<>'confirmed'
    or v_confirmation->'payable'->>'status'<>'paid'
    or v_confirmation->'journal'->'entry'->>'id' is null then
    raise exception 'Payout confirmation did not settle the payable and post its journal';
  end if;

  if v_confirmation->'payout'->>'status'<>'confirmed'
    or v_confirmation->'payable'->>'status'<>'paid'
    or v_confirmation->'journal'->'entry'->>'id' is null then
    raise exception 'Payout confirmation did not settle the payable and post its journal';
  end if;

  v_rejected:=false;
  begin
    perform public.reevizit_admin_confirm_professional_payout(
      v_payout_id,'CI-BANK-REF-0001','Duplicate confirmation attempt',v_actor,'test'
    );
  exception when check_violation then
    v_rejected:=true;
  end;
  if not v_rejected then
    raise exception 'A confirmed professional payout was confirmed a second time';
  end if;

  v_rejected:=false;
  begin
    perform public.reevizit_admin_initiate_professional_payout(
      v_completion_payable_id,'working_capital',null,
      'Approved working capital for the lifecycle integration test',
      'ci-professional-payout-0002',v_actor,'test'
    );
  exception when check_violation then
    v_rejected:=true;
  end;
  if not v_rejected then
    raise exception 'A second payout with a new idempotency key was created for a paid payable';
  end if;

  v_repeat:=
    raise exception 'Retry after payout confirmation did not return the confirmed original payout';
  end if;

  begin
    perform public.reevizit_admin_mark_professional_payable_due(
      v_completion_payable_id,v_actor,'test'
    );
  exception when sqlstate '23514' then
    v_rejected:=true;
  end;
  if not v_rejected then
    raise exception 'A paid professional payable was allowed to be recognized twice';
  end if;

  if (select count(*) from public.reevizit_professional_payouts where payable_id=v_completion_payable_id)<>1
    or (select count(*) from public.reevizit_professional_financial_events
        where entity_type='payout' and entity_id=v_payout_id)<>2
    or (select count(*) from public.reevizit_journal_entries
        where source_type='professional_payable' and source_id=v_completion_payable_id)<>1
    or (select count(*) from public.reevizit_journal_entries
        where source_type='professional_payout' and source_id=v_payout_id)<>1 then
    raise exception 'Professional lifecycle created duplicate payout, event or journal records';
  end if;
end
$$;

rollback;
