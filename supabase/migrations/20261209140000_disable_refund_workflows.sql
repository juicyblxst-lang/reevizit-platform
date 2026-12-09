-- Reevizit has no refund workflow. Refunds, whether provider-initiated or offline,
-- are outside the website and outside the accounting application. Preserve the empty
-- legacy table only as a tombstone so older historical objects remain inspectable.
-- No refund records are present; the CHECK(false) constraint makes new records impossible.

alter table public.reevizit_payments
  drop constraint if exists reevizit_payments_status_check;
alter table public.reevizit_payments
  add constraint reevizit_payments_status_check
  check (status in ('confirmed','duplicate','exception_review'));

alter table public.reevizit_refunds
  add constraint reevizit_refunds_disabled_check check (false);
alter table public.reevizit_refunds enable row level security;
revoke all on public.reevizit_refunds from public, anon, authenticated, service_role;
comment on table public.reevizit_refunds is
  'Disabled legacy tombstone. Reevizit does not create, process, record or expose refunds. Any exceptional refund is handled manually outside the website and is not entered into Reevizit.';

drop trigger if exists reevizit_commitment_refund_block on public.reevizit_refunds;
drop trigger if exists reevizit_refunds_accounting_post on public.reevizit_refunds;

drop function if exists public.reevizit_admin_create_paystack_refund(uuid,numeric,text,uuid,text);
drop function if exists public.reevizit_admin_update_paystack_refund(uuid,text,text);
drop function if exists public.reevizit_admin_record_manual_refund(uuid,numeric,text,text,text,timestamptz,uuid,text);
drop function if exists public.reevizit_process_paystack_refund_event(text,text,text,text,text,numeric,text,text);
drop function if exists public.reevizit_account_for_refund();
drop function if exists public.reevizit_account_for_successful_refund();
drop function if exists public.reevizit_block_commitment_refund();

-- A statement line cannot be matched to a refund through the retained legacy RPC.
do $$
declare
  v_definition text;
begin
  v_definition := pg_get_functiondef(
    'public.reevizit_admin_match_statement_line(uuid,uuid,uuid,uuid,uuid)'::regprocedure
  );
  if position('Refund matching is not supported' in v_definition)=0 then
    v_definition := replace(
      v_definition,
      '  if p_actor_user_id is null then',
      '  if p_refund_id is not null then raise exception ''Refund matching is not supported'' using errcode=''22023''; end if;'||E'\n  if p_actor_user_id is null then'
    );
    execute v_definition;
  end if;
end
$$;

-- Paystack settlement reconciliation accepts only actual successful payment records.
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
language plpgsql security definer set search_path = '' as $$
declare
  v_settlement public.reevizit_paystack_settlements;
  v_item jsonb;
  v_payment public.reevizit_payments;
  v_total numeric(20,2):=0;
  v_allocated numeric(20,2);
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
  if exists(select 1 from public.reevizit_paystack_settlements where settlement_reference=btrim(p_settlement_reference)) then
    raise exception 'Settlement reference already exists' using errcode='23505';
  end if;
  insert into public.reevizit_paystack_settlements(
    settlement_reference,currency,gross_amount,fees_amount,net_amount,settled_at,
    bank_reference,recorded_by,notes
  ) values (
    btrim(p_settlement_reference),'NGN',p_gross_amount,p_fees_amount,
    p_gross_amount-p_fees_amount,p_settled_at,nullif(btrim(p_bank_reference),''),p_actor_user_id,p_notes
  ) returning * into v_settlement;
  for v_item in select value from jsonb_array_elements(p_payment_allocations) loop
    select * into v_payment from public.reevizit_payments
    where id=(v_item->>'payment_id')::uuid and provider='paystack' and currency='NGN'
      and status in ('confirmed','exception_review') for update;
    if not found then raise exception 'Settlement contains an unknown or ineligible payment' using errcode='23503'; end if;
    v_allocated:=(v_item->>'allocated_gross')::numeric;
    if v_allocated is null or v_allocated<=0 or v_allocated<>round(v_allocated,2)
      or v_allocated<>v_payment.amount_received
      or exists(select 1 from public.reevizit_paystack_settlement_payments where payment_id=v_payment.id) then
      raise exception 'Each Paystack payment must be allocated exactly once for its full gross amount' using errcode='23514';
    end if;
    insert into public.reevizit_paystack_settlement_payments(settlement_id,payment_id,allocated_gross)
    values(v_settlement.id,v_payment.id,v_allocated);
    v_total:=v_total+v_allocated;
  end loop;
  if v_total<>p_gross_amount then
    raise exception 'Settlement payment allocations (%) must equal gross amount (%)',v_total,p_gross_amount using errcode='23514';
  end if;
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('paystack_settlement_recorded','paystack_settlement',v_settlement.id::text,
    jsonb_build_object('gross_amount',p_gross_amount,'fees_amount',p_fees_amount,
      'net_amount',v_settlement.net_amount,'payment_count',jsonb_array_length(p_payment_allocations)),p_actor_user_id);
  return to_jsonb(v_settlement);
end
$$;
revoke all on function public.reevizit_admin_record_paystack_settlement(text,numeric,numeric,timestamptz,text,jsonb,text,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_record_paystack_settlement(text,numeric,numeric,timestamptz,text,jsonb,text,uuid) to service_role;

-- No refund event handler is callable. The webhook treats all non-charge events as ignored.
