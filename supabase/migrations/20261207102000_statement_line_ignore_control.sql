-- Allow administrators to close unrelated statement rows without disguising them as matches.

alter table public.reevizit_bank_statement_lines
  add column if not exists resolution_note text;

create or replace function public.reevizit_admin_ignore_statement_line(
  p_statement_line_id uuid,
  p_reason text,
  p_actor_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line public.reevizit_bank_statement_lines;
begin
  if p_statement_line_id is null
    or length(btrim(coalesce(p_reason,''))) not between 5 and 1000
    or p_actor_user_id is null then
    raise exception 'A statement line, reason and acting administrator are required'
      using errcode='22023';
  end if;

  select * into v_line
  from public.reevizit_bank_statement_lines
  where id=p_statement_line_id
  for update;

  if not found or v_line.match_status<>'unmatched' then
    raise exception 'Only an unmatched statement line can be ignored'
      using errcode='23514';
  end if;

  update public.reevizit_bank_statement_lines
  set match_status='ignored',
      resolution_note=btrim(p_reason),
      matched_at=now(),
      matched_by=p_actor_user_id
  where id=p_statement_line_id
  returning * into v_line;

  insert into public.reevizit_audit_log(
    action,entity_type,entity_id,metadata,actor_user_id
  ) values (
    'bank_statement_line_ignored','bank_statement_line',v_line.id::text,
    jsonb_build_object('amount',v_line.amount,'currency',v_line.currency,
      'direction',v_line.direction,'reference',v_line.reference,'reason',btrim(p_reason)),
    p_actor_user_id
  );

  return to_jsonb(v_line);
end
$$;

revoke all on function public.reevizit_admin_ignore_statement_line(uuid,text,uuid)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_ignore_statement_line(uuid,text,uuid)
  to service_role;
