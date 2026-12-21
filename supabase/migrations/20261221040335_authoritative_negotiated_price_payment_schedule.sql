-- Authoritative negotiated-price payment rule.
-- The accepted invoice gross value is the final commercial price. The exact
-- verified consultation credit remains unchanged and is counted toward the
-- initial 50% tranche. Only the remaining amount is scheduled for collection.
-- No historical payment, receipt, journal entry, or invoice is rewritten.

begin;

create or replace function public.reevizit_ensure_project_payment_schedule(p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.reevizit_invoices;
  v_project public.reevizit_projects;
  v_total_kobo bigint;
  v_gross_kobo bigint;
  v_upfront_kobo bigint;
  v_upfront numeric(20,2);
  v_completion numeric(20,2);
begin
  select * into v_invoice
  from public.reevizit_invoices
  where id=p_invoice_id
  for update;

  if not found or v_invoice.status<>'issued' then
    return;
  end if;

  select * into v_project
  from public.reevizit_projects
  where id=v_invoice.project_id;

  if not found then
    raise exception 'Project invoice has no matching project' using errcode='23503';
  end if;

  if v_invoice.currency<>'NGN' then
    raise exception 'New Reevizit project payment plans are NGN-only in V1' using errcode='23514';
  end if;

  if v_invoice.total is null or v_invoice.total<=0
    or v_invoice.total<>round(v_invoice.total,2) then
    raise exception 'Project invoice total must be a positive NGN amount with two-decimal precision' using errcode='23514';
  end if;

  if v_invoice.consultation_credit_applied is null
    or v_invoice.consultation_credit_applied<0
    or v_invoice.consultation_credit_applied<>round(v_invoice.consultation_credit_applied,2) then
    raise exception 'Applied consultation credit must be a valid non-negative NGN amount' using errcode='23514';
  end if;

  if v_invoice.consultation_credit_applied=0 then
    -- Preserve legacy projects that have no consultation commitment.
    if v_project.consultation_id is not null then
      raise exception 'A verified consultation commitment credit must be applied before creating the project instalment schedule' using errcode='23514';
    end if;
    return;
  end if;

  v_total_kobo:=round(v_invoice.total*100)::bigint;
  v_gross_kobo:=round((v_invoice.total+v_invoice.consultation_credit_applied)*100)::bigint;

  if v_total_kobo<=0 or v_gross_kobo<=v_total_kobo
    or v_gross_kobo<=0 then
    raise exception 'Remaining invoice balance and accepted project value must be positive' using errcode='23514';
  end if;

  -- The consultation credit is the exact amount actually received, not a
  -- percentage to be recalculated against the subsequently negotiated price.
  -- The additional commencement payment brings total upfront funding
  -- (historical credit + new payment) to 50% of the accepted project value.
  v_upfront_kobo:=round(v_gross_kobo::numeric*0.50)::bigint
    - round(v_invoice.consultation_credit_applied*100)::bigint;

  if v_upfront_kobo<=0 then
    raise exception 'Verified consultation credit already satisfies the initial 50 percent tranche; administrative schedule review is required' using errcode='23514';
  end if;

  v_upfront:=v_upfront_kobo::numeric/100;
  v_completion:=(v_total_kobo-v_upfront_kobo)::numeric/100;

  if v_completion<=0 then
    raise exception 'Project balance is too small to produce a positive completion instalment' using errcode='23514';
  end if;

  if exists(
    select 1 from public.reevizit_project_payment_instalments
    where invoice_id=v_invoice.id
  ) then
    return;
  end if;

  insert into public.reevizit_project_payment_instalments(
    invoice_id,project_id,instalment_type,amount,currency
  ) values
    (v_invoice.id,v_project.id,'commencement',v_upfront,'NGN'),
    (v_invoice.id,v_project.id,'completion',v_completion,'NGN');
end
$$;

-- Keep the existing invoice-issued trigger, payment-attempt pipeline, exact
-- payment matching, idempotency, receipt posting, and ledger triggers intact.
revoke all on function public.reevizit_ensure_project_payment_schedule(uuid) from public,anon,authenticated;
grant execute on function public.reevizit_ensure_project_payment_schedule(uuid) to service_role;

notify pgrst,'reload schema';
commit;
