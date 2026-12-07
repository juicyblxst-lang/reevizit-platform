-- A Paystack charge belongs to one settlement. Do not allow a partial allocation
-- that would leave the remainder impossible to assign because payment_id is unique.

create or replace function public.reevizit_admin_record_paystack_settlement(
  p_settlement_reference text,
  p_gross_amount numeric,
  p_fees_amount numeric,
  p_settled_at timestamptz,
  p_bank_reference text,
  p_payment_allocations jsonb,
  p_notes text,
  p_actor_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settlement public.reevizit_paystack_settlements;
  v_item jsonb;
  v_payment public.reevizit_payments;
  v_total numeric(20,2):=0;
  v_allocated numeric(20,2);
  v_journal_lines jsonb;
begin
  if length(btrim(coalesce(p_settlement_reference,''))) not between 3 and 160
    or p_gross_amount is null or p_gross_amount<=0 or p_gross_amount<>round(p_gross_amount,2)
    or p_fees_amount is null or p_fees_amount<0 or p_fees_amount>p_gross_amount
    or p_fees_amount<>round(p_fees_amount,2) or p_settled_at is null
    or jsonb_typeof(p_payment_allocations)<>'array'
    or jsonb_array_length(p_payment_allocations)=0 or jsonb_array_length(p_payment_allocations)>500
    or (p_notes is not null and length(p_notes)>2000)
    or p_actor_user_id is null then
    raise exception 'Invalid Paystack settlement details' using errcode='22023';
  end if;

  if exists(
    select 1 from public.reevizit_paystack_settlements
    where settlement_reference=btrim(p_settlement_reference)
  ) then
    raise exception 'Settlement reference already exists' using errcode='23505';
  end if;

  insert into public.reevizit_paystack_settlements(
    settlement_reference,currency,gross_amount,fees_amount,net_amount,settled_at,
    bank_reference,recorded_by,notes
  ) values (
    btrim(p_settlement_reference),'NGN',p_gross_amount,p_fees_amount,
    p_gross_amount-p_fees_amount,p_settled_at,nullif(btrim(p_bank_reference),''),
    p_actor_user_id,p_notes
  ) returning * into v_settlement;

  for v_item in select value from jsonb_array_elements(p_payment_allocations) loop
    select * into v_payment
    from public.reevizit_payments
    where id=(v_item->>'payment_id')::uuid
      and provider='paystack' and currency='NGN'
      and status in ('confirmed','exception_review','refunded_partially','refunded_fully')
    for update;

    if not found then
      raise exception 'Settlement contains an unknown or ineligible payment' using errcode='23503';
    end if;

    v_allocated:=(v_item->>'allocated_gross')::numeric;
    if v_allocated is null or v_allocated<=0 or v_allocated<>round(v_allocated,2)
      or v_allocated<>v_payment.amount_received
      or exists(
        select 1 from public.reevizit_paystack_settlement_payments
        where payment_id=v_payment.id
      ) then
      raise exception 'Each Paystack payment must be allocated exactly once for its full gross amount'
        using errcode='23514';
    end if;

    insert into public.reevizit_paystack_settlement_payments(
      settlement_id,payment_id,allocated_gross
    ) values (v_settlement.id,v_payment.id,v_allocated);

    v_total:=v_total+v_allocated;
  end loop;

  if v_total<>p_gross_amount then
    raise exception 'Settlement payment allocations (%) must equal gross amount (%)',
      v_total,p_gross_amount using errcode='23514';
  end if;

  -- Omit zero-value lines: the journal engine requires every line to carry a positive debit or credit.
  select jsonb_agg(line order by line_order) into v_journal_lines
  from (
    select 1 as line_order,jsonb_build_object(
      'account_code','1010','debit',v_settlement.net_amount,'credit',0,
      'memo','Net settlement deposited to bank'
    ) as line where v_settlement.net_amount>0
    union all
    select 2,jsonb_build_object(
      'account_code','5010','debit',v_settlement.fees_amount,'credit',0,
      'memo','Paystack processing fees'
    ) where v_settlement.fees_amount>0
    union all
    select 3,jsonb_build_object(
      'account_code','1020','debit',0,'credit',v_settlement.gross_amount,
      'memo','Gross funds released from Paystack clearing'
    ) where v_settlement.gross_amount>0
  ) lines;

  perform public.reevizit_post_journal(
    'paystack_settlement',v_settlement.id,'settlement_recorded',
    'Paystack settlement '||v_settlement.settlement_reference,'NGN',
    v_journal_lines,p_settled_at,p_actor_user_id,
    jsonb_build_object('settlement_reference',v_settlement.settlement_reference,'bank_reference',p_bank_reference)
  );

  insert into public.reevizit_audit_log(
    action,entity_type,entity_id,metadata,actor_user_id
  ) values (
    'paystack_settlement_recorded','paystack_settlement',v_settlement.id::text,
    jsonb_build_object('gross_amount',p_gross_amount,'fees_amount',p_fees_amount,
      'net_amount',v_settlement.net_amount,'payment_count',jsonb_array_length(p_payment_allocations)),
    p_actor_user_id
  );

  return to_jsonb(v_settlement);
end
$$;

revoke all on function public.reevizit_admin_record_paystack_settlement(text,numeric,numeric,timestamptz,text,jsonb,text,uuid)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_record_paystack_settlement(text,numeric,numeric,timestamptz,text,jsonb,text,uuid)
  to service_role;
