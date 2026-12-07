-- The settlement match target was referenced by the original RPC but its FK column
-- was missing from the statement-line table.
alter table public.reevizit_bank_statement_lines
  add column if not exists matched_settlement_id uuid
  references public.reevizit_paystack_settlements(id);

alter table public.reevizit_bank_statement_lines
  drop constraint if exists reevizit_statement_line_one_match;

alter table public.reevizit_bank_statement_lines
  add constraint reevizit_statement_line_one_match
  check (num_nonnulls(matched_payment_id,matched_refund_id,matched_settlement_id)<=1);

-- Tighten manual statement matching to verified financial events only.

create or replace function public.reevizit_admin_match_statement_line(
  p_statement_line_id uuid,
  p_payment_id uuid,
  p_refund_id uuid,
  p_settlement_id uuid,
  p_actor_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line public.reevizit_bank_statement_lines;
  v_payment public.reevizit_payments;
  v_refund public.reevizit_refunds;
  v_settlement public.reevizit_paystack_settlements;
begin
  if p_actor_user_id is null then
    raise exception 'An acting administrator is required' using errcode='22023';
  end if;

  select * into v_line
  from public.reevizit_bank_statement_lines
  where id=p_statement_line_id
  for update;

  if not found or v_line.match_status<>'unmatched' then
    raise exception 'Statement line is not available for matching' using errcode='23514';
  end if;

  if num_nonnulls(p_payment_id,p_refund_id,p_settlement_id)<>1 then
    raise exception 'Choose exactly one payment, refund or settlement' using errcode='22023';
  end if;

  if p_payment_id is not null then
    select * into v_payment from public.reevizit_payments where id=p_payment_id;
    if not found or v_payment.status not in ('confirmed','exception_review')
      or v_line.direction<>'credit' or v_line.currency<>v_payment.currency
      or v_line.amount<>v_payment.amount_received
      or (v_line.reference is not null and v_line.reference not in (v_payment.provider_reference,v_payment.provider_transaction_id)) then
      raise exception 'Statement line does not match a verified payment' using errcode='23514';
    end if;
  elsif p_refund_id is not null then
    select * into v_refund from public.reevizit_refunds where id=p_refund_id;
    if not found or v_refund.status<>'succeeded'
      or v_line.direction<>'debit' or v_line.currency<>v_refund.currency
      or v_line.amount<>v_refund.amount
      or (v_line.reference is not null and v_line.reference not in (v_refund.provider_refund_reference,v_refund.provider_refund_id)) then
      raise exception 'Statement line does not match a succeeded refund' using errcode='23514';
    end if;
  else
    select * into v_settlement from public.reevizit_paystack_settlements where id=p_settlement_id;
    if not found or v_settlement.status not in ('recorded','review_required')
      or v_line.direction<>'credit' or v_line.currency<>v_settlement.currency
      or v_line.amount<>v_settlement.net_amount
      or (v_line.reference is not null and v_line.reference not in (v_settlement.bank_reference,v_settlement.settlement_reference)) then
      raise exception 'Statement line does not match an open settlement' using errcode='23514';
    end if;
    if v_settlement.bank_statement_line_id is not null then
      raise exception 'Settlement is already matched to a bank statement line' using errcode='23505';
    end if;
  end if;

  update public.reevizit_bank_statement_lines
  set match_status='matched',
      matched_payment_id=p_payment_id,
      matched_refund_id=p_refund_id,
      matched_settlement_id=p_settlement_id,
      matched_at=now(),
      matched_by=p_actor_user_id,
      resolution_note=null
  where id=p_statement_line_id
  returning * into v_line;

  if p_settlement_id is not null then
    update public.reevizit_paystack_settlements
    set bank_statement_line_id=v_line.id,status='matched'
    where id=p_settlement_id;
  end if;

  insert into public.reevizit_audit_log(
    action,entity_type,entity_id,metadata,actor_user_id
  ) values (
    'bank_statement_line_matched','bank_statement_line',v_line.id::text,
    jsonb_build_object('payment_id',p_payment_id,'refund_id',p_refund_id,
      'settlement_id',p_settlement_id,'amount',v_line.amount,'currency',v_line.currency),
    p_actor_user_id
  );

  return to_jsonb(v_line);
end
$$;

revoke all on function public.reevizit_admin_match_statement_line(uuid,uuid,uuid,uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_match_statement_line(uuid,uuid,uuid,uuid,uuid)
  to service_role;
