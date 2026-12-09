create or replace function public.reevizit_admin_auto_match_statement_line(
  p_statement_line_id uuid,
  p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_line public.reevizit_bank_statement_lines;
  v_payment uuid;
  v_refund uuid;
  v_settlement uuid;
  v_candidates integer:=0;
begin
  select * into v_line from public.reevizit_bank_statement_lines
    where id=p_statement_line_id for update;
  if not found or v_line.match_status<>'unmatched' or v_line.reference is null then
    raise exception 'Statement line requires an unmatched line with a reference' using errcode='23514';
  end if;

  if v_line.direction='credit' then
    select (array_agg(id order by id))[1],count(*) into v_payment,v_candidates from public.reevizit_payments
    where currency=v_line.currency and amount_received=v_line.amount
      and v_line.reference in (provider_reference,provider_transaction_id)
      and status in ('confirmed','exception_review');
    if v_candidates=0 then
      select min(id),count(*) into v_settlement,v_candidates from public.reevizit_paystack_settlements
      where currency=v_line.currency and net_amount=v_line.amount
        and v_line.reference in (bank_reference,settlement_reference)
        and bank_statement_line_id is null;
    end if;
  else
    select min(id),count(*) into v_refund,v_candidates from public.reevizit_refunds
    where currency=v_line.currency and amount=v_line.amount
      and v_line.reference in (provider_refund_reference,provider_refund_id)
      and status='succeeded';
  end if;

  if v_candidates<>1 then
    raise exception 'Automatic match requires exactly one matching payment, refund or settlement; found %',v_candidates using errcode='23514';
  end if;
  return public.reevizit_admin_match_statement_line(
    p_statement_line_id,v_payment,v_refund,v_settlement,p_actor_user_id
  );
end $$;

revoke all on function public.reevizit_admin_auto_match_statement_line(uuid,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_auto_match_statement_line(uuid,uuid) to service_role;
