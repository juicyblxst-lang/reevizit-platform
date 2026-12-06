-- Complete accrual posting for invoice issuance and consultation credit application.
-- Commitment credits are recognized only when attached to a final invoice. USD projects
-- release the NGN-held commitment through explicit cross-currency clearing accounts.

create or replace function public.reevizit_account_for_invoice_issue()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_ar text;
  v_revenue text;
begin
  if new.status<>'issued' or old.status='issued' then return new; end if;
  if new.total is null or new.total<=0 then
    raise exception 'Issued invoice must have a positive total before accounting post' using errcode='23514';
  end if;
  v_ar:=case when new.currency='NGN' then '1030' else '6030' end;
  v_revenue:=case when new.currency='NGN' then '4000' else '9000' end;
  perform public.reevizit_post_journal(
    'invoice',new.id,'invoice_issued',
    'Revenue recognized for invoice '||new.invoice_number,new.currency,
    jsonb_build_array(
      jsonb_build_object('account_code',v_ar,'debit',new.total,'credit',0,'memo','Accounts receivable'),
      jsonb_build_object('account_code',v_revenue,'debit',0,'credit',new.total,'memo','Service revenue')
    ),
    coalesce(new.issued_at,now()),new.created_by,
    jsonb_build_object('invoice_number',new.invoice_number,'project_id',new.project_id,
      'subtotal',new.subtotal,'discount',new.discount,'consultation_credit_applied',new.consultation_credit_applied)
  );
  return new;
end $$;

drop trigger if exists reevizit_invoice_issue_accounting_post on public.reevizit_invoices;
create trigger reevizit_invoice_issue_accounting_post
after update of status on public.reevizit_invoices
for each row execute function public.reevizit_account_for_invoice_issue();

create or replace function public.reevizit_account_for_consultation_credit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_project public.reevizit_projects;
  v_consultation public.reevizit_consultations;
  v_liability text;
  v_revenue text;
  v_clearing text;
  v_fx_gain_loss numeric(20,2);
  v_lines jsonb;
begin
  if coalesce(old.consultation_credit_applied,0)>0
    or coalesce(new.consultation_credit_applied,0)<=0 then
    return new;
  end if;
  select * into v_project from public.reevizit_projects where id=new.project_id;
  if not found or v_project.consultation_id is null then
    raise exception 'Consultation credit invoice is missing its linked consultation' using errcode='23514';
  end if;
  select * into v_consultation from public.reevizit_consultations where id=v_project.consultation_id;
  if not found or v_consultation.credit_status<>'applied' then
    raise exception 'Consultation credit must be applied before invoice accounting' using errcode='23514';
  end if;

  if new.currency='NGN' then
    v_liability:='2000';
    v_revenue:='4000';
    v_fx_gain_loss:=new.consultation_credit_applied-v_consultation.commitment_fee_ngn;
    v_lines:=jsonb_build_array(
      jsonb_build_object('account_code',v_liability,'debit',v_consultation.commitment_fee_ngn,'credit',0,'memo','Release consultation commitment liability'),
      jsonb_build_object('account_code',v_revenue,'debit',0,'credit',new.consultation_credit_applied,'memo','Recognize applied consultation credit')
    );
    if v_fx_gain_loss>0 then
      v_lines:=v_lines||jsonb_build_array(jsonb_build_object('account_code','5020','debit',v_fx_gain_loss,'credit',0,'memo','FX loss on commitment conversion'));
    elsif v_fx_gain_loss<0 then
      v_lines:=v_lines||jsonb_build_array(jsonb_build_object('account_code','4010','debit',0,'credit',abs(v_fx_gain_loss),'memo','FX gain on commitment conversion'));
    end if;
    perform public.reevizit_post_journal(
      'invoice',new.id,'consultation_credit_release',
      'Recognize consultation commitment credit for invoice '||new.invoice_number,
      'NGN',v_lines,now(),new.created_by,
      jsonb_build_object('consultation_id',v_consultation.id,'amount_credited_project_currency',new.consultation_credit_applied,
        'liability_released_ngn',v_consultation.commitment_fee_ngn)
    );
  else
    -- The original commitment was received in NGN; keep its conversion legs visible in
    -- separate currency books until an actual FX conversion/settlement is recorded.
    perform public.reevizit_post_journal(
      'invoice',new.id,'consultation_credit_release_ngn',
      'Release NGN consultation commitment for USD invoice '||new.invoice_number,
      'NGN',jsonb_build_array(
        jsonb_build_object('account_code','2000','debit',v_consultation.commitment_fee_ngn,'credit',0,'memo','Release NGN commitment liability'),
        jsonb_build_object('account_code','2050','debit',0,'credit',v_consultation.commitment_fee_ngn,'memo','FX conversion clearing payable')
      ),now(),new.created_by,
      jsonb_build_object('consultation_id',v_consultation.id,'invoice_id',new.id,
        'amount_received_ngn',v_consultation.commitment_fee_ngn,'amount_credited_usd',new.consultation_credit_applied,
        'fx_rate',v_consultation.fx_rate_value)
    );
    perform public.reevizit_post_journal(
      'invoice',new.id,'consultation_credit_recognition_usd',
      'Recognize USD consultation credit for invoice '||new.invoice_number,
      'USD',jsonb_build_array(
        jsonb_build_object('account_code','6050','debit',new.consultation_credit_applied,'credit',0,'memo','FX conversion clearing receivable'),
        jsonb_build_object('account_code','9000','debit',0,'credit',new.consultation_credit_applied,'memo','Recognize applied consultation credit')
      ),now(),new.created_by,
      jsonb_build_object('consultation_id',v_consultation.id,'invoice_id',new.id,
        'amount_received_ngn',v_consultation.commitment_fee_ngn,'amount_credited_usd',new.consultation_credit_applied,
        'fx_rate',v_consultation.fx_rate_value)
    );
  end if;
  return new;
end $$;

drop trigger if exists reevizit_invoice_consultation_credit_accounting_post on public.reevizit_invoices;
create trigger reevizit_invoice_consultation_credit_accounting_post
after update of consultation_credit_applied on public.reevizit_invoices
for each row execute function public.reevizit_account_for_consultation_credit();
