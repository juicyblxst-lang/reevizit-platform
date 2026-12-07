-- Resolve payment exceptions without mutating immutable payment receipts.
-- Safe automatic allocations are limited to:
-- 1) invoice underpayments: move the received funds from unapplied liability to A/R;
-- 2) consultation overpayments: satisfy the exact non-refundable commitment and leave
--    any excess as an unapplied client-funds liability.
-- Other reviewed funds remain liabilities until a separate, documented action allocates them.

create or replace function public.reevizit_admin_resolve_payment_exception(
  p_exception_id uuid,
  p_status text,
  p_note text,
  p_actor_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_exception public.reevizit_payment_exceptions;
  v_payment public.reevizit_payments;
  v_invoice public.reevizit_invoices;
  v_consultation public.reevizit_consultations;
  v_amount numeric(20,2);
  v_unapplied_account text;
  v_target_account text;
  v_journal jsonb;
  v_receipt public.reevizit_receipts;
  v_receipt_number text;
begin
  if p_exception_id is null
    or p_status not in ('resolved','dismissed')
    or length(btrim(coalesce(p_note,''))) not between 5 and 2000
    or p_actor_user_id is null then
    raise exception 'A valid exception, resolution status, reason and administrator are required'
      using errcode='22023';
  end if;

  select * into v_exception
  from public.reevizit_payment_exceptions
  where id=p_exception_id
  for update;

  if not found then
    raise exception 'Payment exception not found' using errcode='P0002';
  end if;

  if v_exception.status in ('resolved','dismissed') then
    if v_exception.status<>p_status then
      raise exception 'Payment exception has already been closed with a different outcome'
        using errcode='23514';
    end if;
    return jsonb_build_object('exception',to_jsonb(v_exception),'reused',true);
  end if;

  if v_exception.payment_id is not null and p_status='resolved' then
    select * into v_payment
    from public.reevizit_payments
    where id=v_exception.payment_id
    for update;

    if found and v_payment.status='exception_review' and v_payment.amount_applied=0 then
      v_unapplied_account:=case when v_payment.currency='NGN' then '2010' else '7010' end;

      -- An invoice underpayment can be accepted as a partial instalment.
      if v_exception.exception_type='underpayment' and v_payment.invoice_id is not null
        and v_payment.currency in ('NGN','USD') then
        select * into v_invoice
        from public.reevizit_invoices
        where id=v_payment.invoice_id
        for update;

        if found and v_invoice.currency=v_payment.currency
          and v_invoice.status in ('issued','partially_paid','overdue')
          and v_payment.amount_received<=v_invoice.total-v_invoice.amount_paid then
          v_amount:=v_payment.amount_received;
          v_target_account:=case when v_payment.currency='NGN' then '1030' else '6030' end;

          v_journal:=public.reevizit_post_journal(
            'payment_exception',v_exception.id,'exception_funds_allocated',
            'Allocate reviewed invoice underpayment to invoice '||v_invoice.invoice_number,
            v_payment.currency,
            jsonb_build_array(
              jsonb_build_object('account_code',v_unapplied_account,'debit',v_amount,'credit',0,
                'memo','Release unapplied client funds'),
              jsonb_build_object('account_code',v_target_account,'debit',0,'credit',v_amount,
                'memo','Apply reviewed partial payment to accounts receivable')
            ),
            coalesce(v_payment.received_at,now()),p_actor_user_id,
            jsonb_build_object('exception_id',v_exception.id,'payment_id',v_payment.id,
              'invoice_id',v_invoice.id,'amount_allocated',v_amount,'reason',btrim(p_note))
          );

          update public.reevizit_invoices
          set amount_paid=amount_paid+v_amount,
              status=case when amount_paid+v_amount>=total then 'paid' else 'partially_paid' end,
              updated_at=now()
          where id=v_invoice.id;

          if not exists(select 1 from public.reevizit_receipts where payment_id=v_payment.id) then
            v_receipt_number:='RCT-'||to_char(coalesce(v_payment.received_at,now()),'YYYY')||'-'||
              lpad(nextval('public.reevizit_receipt_ref_seq')::text,6,'0');
            insert into public.reevizit_receipts(
              receipt_number,payment_id,invoice_id,consultation_id,currency,amount,issued_by
            ) values(
              v_receipt_number,v_payment.id,v_invoice.id,null,v_payment.currency,v_amount,p_actor_user_id
            ) returning * into v_receipt;
          end if;
        end if;
      end if;

      -- An overpaid consultation commitment is allocated only up to the agreed
      -- commitment amount. Excess funds remain in the unapplied-funds liability.
      if v_exception.exception_type='overpayment' and v_payment.consultation_id is not null
        and v_payment.currency='NGN' then
        select * into v_consultation
        from public.reevizit_consultations
        where id=v_payment.consultation_id
        for update;

        if found and v_consultation.payment_status='review_required'
          and v_consultation.credit_status='pending'
          and v_payment.amount_received>=v_consultation.commitment_fee_ngn then
          v_amount:=v_consultation.commitment_fee_ngn;

          v_journal:=public.reevizit_post_journal(
            'payment_exception',v_exception.id,'exception_funds_allocated',
            'Allocate consultation commitment from reviewed overpayment '||v_consultation.reference,
            'NGN',
            jsonb_build_array(
              jsonb_build_object('account_code','2010','debit',v_amount,'credit',0,
                'memo','Release unapplied client funds'),
              jsonb_build_object('account_code','2000','debit',0,'credit',v_amount,
                'memo','Recognize non-refundable consultation commitment liability')
            ),
            coalesce(v_payment.received_at,now()),p_actor_user_id,
            jsonb_build_object('exception_id',v_exception.id,'payment_id',v_payment.id,
              'consultation_id',v_consultation.id,'amount_allocated',v_amount,
              'amount_remaining_unapplied',v_payment.amount_received-v_amount,
              'reason',btrim(p_note),'refund_policy','strictly_non_refundable')
          );

          update public.reevizit_consultations
          set payment_status='paid',credit_status='available',
              paid_at=coalesce(v_payment.received_at,now()),updated_at=now()
          where id=v_consultation.id;

          if not exists(select 1 from public.reevizit_receipts where payment_id=v_payment.id) then
            v_receipt_number:='RCT-'||to_char(coalesce(v_payment.received_at,now()),'YYYY')||'-'||
              lpad(nextval('public.reevizit_receipt_ref_seq')::text,6,'0');
            insert into public.reevizit_receipts(
              receipt_number,payment_id,invoice_id,consultation_id,currency,amount,issued_by
            ) values(
              v_receipt_number,v_payment.id,null,v_consultation.id,'NGN',v_amount,p_actor_user_id
            ) returning * into v_receipt;
          end if;
        end if;
      end if;
    end if;
  end if;

  update public.reevizit_payment_exceptions
  set status=p_status,
      note=left(coalesce(note,'')||E'\n'||btrim(p_note),4000),
      resolved_by=p_actor_user_id,
      resolved_at=now()
  where id=p_exception_id
  returning * into v_exception;

  insert into public.reevizit_financial_activity(
    entity_type,entity_id,event_type,metadata,actor_user_id
  ) values(
    'payment_exception',v_exception.id,'exception_'||p_status,
    jsonb_build_object('payment_id',v_exception.payment_id,'exception_type',v_exception.exception_type,
      'note',btrim(p_note),'allocation_journal',v_journal,
      'receipt_number',v_receipt_number),
    p_actor_user_id
  );

  insert into public.reevizit_audit_log(
    action,entity_type,entity_id,metadata,actor_user_id
  ) values(
    'payment_exception_'||p_status,'payment_exception',v_exception.id::text,
    jsonb_build_object('payment_id',v_exception.payment_id,'exception_type',v_exception.exception_type,
      'note',btrim(p_note),'allocation_journal',v_journal,'receipt_number',v_receipt_number),
    p_actor_user_id
  );

  return jsonb_build_object('exception',to_jsonb(v_exception),'allocation_journal',v_journal,
    'receipt',case when v_receipt.id is null then null else to_jsonb(v_receipt) end,
    'reused',false);
end
$$;

revoke all on function public.reevizit_admin_resolve_payment_exception(uuid,text,text,uuid)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_resolve_payment_exception(uuid,text,text,uuid)
  to service_role;
