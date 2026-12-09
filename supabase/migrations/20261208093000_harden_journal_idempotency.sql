-- Harden journal idempotency without rewriting historical posted entries.
-- The existing posting implementation is retained as a private internal function.
-- The public service-role entry point now compares a retry against the stored journal
-- before reusing it. Null source IDs are serialized and deduplicated by source_type/event.

alter function public.reevizit_post_journal(
  text,uuid,text,text,text,jsonb,timestamptz,uuid,jsonb
) rename to reevizit_post_journal_internal_v1;

create or replace function public.reevizit_post_journal(
  p_source_type text,
  p_source_id uuid,
  p_source_event text,
  p_description text,
  p_currency text,
  p_lines jsonb,
  p_effective_at timestamptz default now(),
  p_actor_user_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_existing public.reevizit_journal_entries;
  v_result jsonb;
  v_expected_lines jsonb;
  v_existing_lines jsonb;
  v_expected_metadata jsonb:=coalesce(p_metadata,'{}'::jsonb);
  v_description text:=btrim(coalesce(p_description,''));
begin
  if length(btrim(coalesce(p_source_type,''))) not between 2 and 60
     or length(btrim(coalesce(p_source_event,''))) not between 2 and 80
     or length(v_description) not between 3 and 500
     or p_currency not in ('NGN','USD','USDT')
     or jsonb_typeof(p_lines)<>'array'
     or jsonb_array_length(p_lines)<2
     or jsonb_array_length(p_lines)>100 then
    raise exception 'Invalid journal entry envelope' using errcode='22023';
  end if;

  -- Match the original function's lock key so all writers serialize on the same source.
  perform pg_advisory_xact_lock(hashtextextended(
    p_source_type||':'||coalesce(p_source_id::text,'manual')||':'||p_source_event,0));

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'account_code',v->>'account_code',
      'debit',round(coalesce((v->>'debit')::numeric,0),2),
      'credit',round(coalesce((v->>'credit')::numeric,0),2),
      'memo',left(v->>'memo',500)
    ) order by ord
  ),'[]'::jsonb)
  into v_expected_lines
  from jsonb_array_elements(p_lines) with ordinality as x(v,ord);

  select * into v_existing
  from public.reevizit_journal_entries
  where source_type=p_source_type
    and source_id is not distinct from p_source_id
    and source_event=p_source_event
  order by created_at,id
  limit 1;

  if found then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'account_code',a.account_code,
        'debit',l.debit,
        'credit',l.credit,
        'memo',l.memo
      ) order by l.line_number
    ),'[]'::jsonb)
    into v_existing_lines
    from public.reevizit_journal_lines l
    join public.reevizit_accounts a on a.id=l.account_id
    where l.journal_entry_id=v_existing.id;

    if v_existing.description<>v_description
       or v_existing.currency<>p_currency
       or v_existing.metadata<>v_expected_metadata
       or v_existing_lines<>v_expected_lines then
      raise exception 'Journal idempotency conflict: source/event already posted with a different payload'
        using errcode='23505',
          detail=jsonb_build_object(
            'source_type',p_source_type,
            'source_id',p_source_id,
            'source_event',p_source_event,
            'existing_entry_id',v_existing.id,
            'existing_description',v_existing.description,
            'requested_description',v_description,
            'existing_metadata',v_existing.metadata,
            'requested_metadata',v_expected_metadata,
            'existing_lines',v_existing_lines,
            'requested_lines',v_expected_lines
          )::text;
    end if;

    return jsonb_build_object('entry',to_jsonb(v_existing),'reused',true);
  end if;

  v_result:=public.reevizit_post_journal_internal_v1(
    p_source_type,p_source_id,p_source_event,v_description,p_currency,p_lines,
    p_effective_at,p_actor_user_id,v_expected_metadata
  );
  return v_result;
end $$;

revoke all on function public.reevizit_post_journal(text,uuid,text,text,text,jsonb,timestamptz,uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.reevizit_post_journal(text,uuid,text,text,text,jsonb,timestamptz,uuid,jsonb)
  to service_role;

revoke all on function public.reevizit_post_journal_internal_v1(text,uuid,text,text,text,jsonb,timestamptz,uuid,jsonb)
  from public,anon,authenticated,service_role;
