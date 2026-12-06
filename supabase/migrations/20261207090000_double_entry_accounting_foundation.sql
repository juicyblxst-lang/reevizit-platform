-- Reevizit double-entry accounting foundation.
-- This migration is intentionally additive. Existing financial records are not backfilled:
-- historical opening balances require an audited, approved opening-balance journal.

create table if not exists public.reevizit_accounts (
  id uuid primary key default gen_random_uuid(),
  account_code text not null unique,
  account_name text not null,
  account_type text not null check (account_type in ('asset','liability','equity','revenue','expense')),
  normal_balance text not null check (normal_balance in ('debit','credit')),
  currency text not null check (currency in ('NGN','USD')),
  is_control_account boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint reevizit_accounts_code_format check (account_code ~ '^[0-9]{4,6}$')
);

create table if not exists public.reevizit_journal_entries (
  id uuid primary key default gen_random_uuid(),
  entry_number text not null unique,
  source_type text not null,
  source_id uuid,
  source_event text not null,
  description text not null check (length(btrim(description)) between 3 and 500),
  currency text not null check (currency in ('NGN','USD')),
  status text not null default 'draft' check (status in ('draft','posted','reversed')),
  effective_at timestamptz not null default now(),
  posted_at timestamptz,
  posted_by uuid,
  reversal_of uuid references public.reevizit_journal_entries(id),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  created_by uuid,
  constraint reevizit_journal_entries_reversal_unique unique (reversal_of),
  constraint reevizit_journal_entries_posting_state check (
    (status='draft' and posted_at is null) or
    (status in ('posted','reversed') and posted_at is not null)
  )
);

create unique index if not exists reevizit_journal_source_event_unique
  on public.reevizit_journal_entries(source_type, source_id, source_event)
  where source_id is not null;

create table if not exists public.reevizit_journal_lines (
  id uuid primary key default gen_random_uuid(),
  journal_entry_id uuid not null references public.reevizit_journal_entries(id) on delete restrict,
  line_number integer not null check (line_number > 0),
  account_id uuid not null references public.reevizit_accounts(id) on delete restrict,
  currency text not null check (currency in ('NGN','USD')),
  debit numeric(20,2) not null default 0 check (debit >= 0),
  credit numeric(20,2) not null default 0 check (credit >= 0),
  memo text,
  created_at timestamptz not null default now(),
  constraint reevizit_journal_line_one_side check (
    (debit > 0 and credit = 0) or (credit > 0 and debit = 0)
  ),
  constraint reevizit_journal_line_number_unique unique (journal_entry_id,line_number)
);

create index if not exists reevizit_journal_entries_effective_idx
  on public.reevizit_journal_entries(effective_at,status,currency);
create index if not exists reevizit_journal_lines_account_idx
  on public.reevizit_journal_lines(account_id,journal_entry_id);

insert into public.reevizit_accounts(account_code,account_name,account_type,normal_balance,currency,is_control_account)
values
 ('1000','Cash on hand','asset','debit','NGN',true),
 ('1010','Bank - NGN','asset','debit','NGN',true),
 ('1020','Paystack clearing - NGN','asset','debit','NGN',true),
 ('1030','Accounts receivable - NGN','asset','debit','NGN',true),
 ('1040','Other receivables - NGN','asset','debit','NGN',false),
 ('2000','Client commitments held - NGN','liability','credit','NGN',true),
 ('2010','Client deposits / unapplied receipts - NGN','liability','credit','NGN',true),
 ('2020','Accounts payable - NGN','liability','credit','NGN',true),
 ('2030','Paystack fees payable - NGN','liability','credit','NGN',false),
 ('2050','FX conversion clearing payable - NGN','liability','credit','NGN',false),
 ('3000','Owner capital - NGN','equity','credit','NGN',false),
 ('3010','Retained earnings - NGN','equity','credit','NGN',false),
 ('4000','Service revenue - NGN','revenue','credit','NGN',false),
 ('4010','Other operating income - NGN','revenue','credit','NGN',false),
 ('4020','Sales returns and allowances - NGN','revenue','debit','NGN',false),
 ('5000','Operating expenses - NGN','expense','debit','NGN',false),
 ('5010','Payment processing fees - NGN','expense','debit','NGN',false),
 ('5020','Foreign exchange loss - NGN','expense','debit','NGN',false),
 ('6000','Cash on hand - USD','asset','debit','USD',true),
 ('6010','Bank - USD','asset','debit','USD',true),
 ('6020','Paystack clearing - USD','asset','debit','USD',true),
 ('6030','Accounts receivable - USD','asset','debit','USD',true),
 ('6040','Other receivables - USD','asset','debit','USD',false),
 ('6050','FX conversion clearing receivable - USD','asset','debit','USD',false),
 ('7000','Client commitments held - USD','liability','credit','USD',true),
 ('7010','Client deposits / unapplied receipts - USD','liability','credit','USD',true),
 ('7020','Accounts payable - USD','liability','credit','USD',true),
 ('7030','Payment fees payable - USD','liability','credit','USD',false),
 ('8000','Owner capital - USD','equity','credit','USD',false),
 ('8010','Retained earnings - USD','equity','credit','USD',false),
 ('9000','Service revenue - USD','revenue','credit','USD',false),
 ('9010','Other operating income - USD','revenue','credit','USD',false),
 ('9020','Sales returns and allowances - USD','revenue','debit','USD',false),
 ('9100','Operating expenses - USD','expense','debit','USD',false),
 ('9110','Payment processing fees - USD','expense','debit','USD',false),
 ('9120','Foreign exchange loss - USD','expense','debit','USD',false)
on conflict (account_code) do nothing;

create sequence if not exists public.reevizit_journal_entry_ref_seq;

create or replace function public.reevizit_reject_posted_journal_mutation()
returns trigger language plpgsql set search_path = '' as $$
declare v_status text;
begin
  if tg_table_name='reevizit_journal_entries' then
    if tg_op='DELETE' then
      if old.status in ('posted','reversed') then
        raise exception 'Posted journal entries are immutable; create a reversal.' using errcode='55000';
      end if;
      return old;
    end if;
    if old.status in ('posted','reversed') then
      if old.status='posted' and new.status='reversed'
         and (to_jsonb(new)-'status')=(to_jsonb(old)-'status') then
        return new;
      end if;
      raise exception 'Posted journal entries are immutable; create a reversal.' using errcode='55000';
    end if;
    return new;
  end if;
  select status into v_status from public.reevizit_journal_entries where id=coalesce(old.journal_entry_id,new.journal_entry_id);
  if v_status in ('posted','reversed') then
    raise exception 'Posted journal lines are immutable; create a reversal.' using errcode='55000';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists reevizit_journal_entries_immutable on public.reevizit_journal_entries;
create trigger reevizit_journal_entries_immutable before update or delete on public.reevizit_journal_entries
for each row execute function public.reevizit_reject_posted_journal_mutation();

drop trigger if exists reevizit_journal_lines_immutable on public.reevizit_journal_lines;
create trigger reevizit_journal_lines_immutable before update or delete on public.reevizit_journal_lines
for each row execute function public.reevizit_reject_posted_journal_mutation();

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
  v_entry public.reevizit_journal_entries;
  v_existing public.reevizit_journal_entries;
  v_line jsonb;
  v_account public.reevizit_accounts;
  v_line_no integer := 0;
  v_debits numeric(20,2) := 0;
  v_credits numeric(20,2) := 0;
  v_debit numeric(20,2);
  v_credit numeric(20,2);
  v_total integer;
begin
  if length(btrim(coalesce(p_source_type,''))) not between 2 and 60
     or length(btrim(coalesce(p_source_event,''))) not between 2 and 80
     or length(btrim(coalesce(p_description,''))) not between 3 and 500
     or p_currency not in ('NGN','USD')
     or jsonb_typeof(p_lines)<>'array'
     or jsonb_array_length(p_lines)<2
     or jsonb_array_length(p_lines)>100 then
    raise exception 'Invalid journal entry envelope' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    p_source_type||':'||coalesce(p_source_id::text,'manual')||':'||p_source_event,0));

  if p_source_id is not null then
    select * into v_existing from public.reevizit_journal_entries
    where source_type=p_source_type and source_id=p_source_id and source_event=p_source_event;
    if found then return jsonb_build_object('entry',to_jsonb(v_existing),'reused',true); end if;
  end if;

  insert into public.reevizit_journal_entries(
    entry_number,source_type,source_id,source_event,description,currency,status,effective_at,created_by,metadata
  ) values (
    'JE-'||to_char(coalesce(p_effective_at,now()),'YYYY')||'-'||
      lpad(nextval('public.reevizit_journal_entry_ref_seq')::text,6,'0'),
    p_source_type,p_source_id,p_source_event,btrim(p_description),p_currency,'draft',
    coalesce(p_effective_at,now()),p_actor_user_id,coalesce(p_metadata,'{}'::jsonb)
  ) returning * into v_entry;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_line_no:=v_line_no+1;
    if jsonb_typeof(v_line)<>'object' or (v_line->>'account_code') is null then
      raise exception 'Each journal line requires an account_code' using errcode='22023';
    end if;
    select * into v_account from public.reevizit_accounts
      where account_code=v_line->>'account_code' and currency=p_currency and is_active;
    if not found then
      raise exception 'Unknown or inactive account code for journal currency: %',v_line->>'account_code' using errcode='22023';
    end if;
    v_debit:=coalesce((v_line->>'debit')::numeric,0);
    v_credit:=coalesce((v_line->>'credit')::numeric,0);
    if v_debit<0 or v_credit<0 or (v_debit>0 and v_credit>0) or (v_debit=0 and v_credit=0)
       or v_debit<>round(v_debit,2) or v_credit<>round(v_credit,2) then
      raise exception 'Journal line must contain one positive two-decimal debit or credit' using errcode='22023';
    end if;
    v_debits:=v_debits+v_debit;
    v_credits:=v_credits+v_credit;
    insert into public.reevizit_journal_lines(
      journal_entry_id,line_number,account_id,currency,debit,credit,memo
    ) values (
      v_entry.id,v_line_no,v_account.id,p_currency,v_debit,v_credit,left(v_line->>'memo',500)
    );
  end loop;

  if abs(v_debits-v_credits)>0.00 or v_debits<=0 then
    raise exception 'Journal is not balanced: debits %, credits %',v_debits,v_credits using errcode='23514';
  end if;

  update public.reevizit_journal_entries
    set status='posted',posted_at=now(),posted_by=p_actor_user_id
    where id=v_entry.id returning * into v_entry;

  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('journal_posted','journal_entry',v_entry.id::text,
    jsonb_build_object('entry_number',v_entry.entry_number,'currency',p_currency,'debits',v_debits,'credits',v_credits,'source_type',p_source_type,'source_event',p_source_event),
    p_actor_user_id);

  return jsonb_build_object('entry',to_jsonb(v_entry),'debits',v_debits,'credits',v_credits,'reused',false);
end $$;

create or replace function public.reevizit_reverse_journal(
  p_journal_entry_id uuid,
  p_reason text,
  p_actor_user_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_original public.reevizit_journal_entries;
  v_reversal public.reevizit_journal_entries;
  v_line record;
  v_no integer:=0;
  v_debits numeric(20,2):=0;
  v_credits numeric(20,2):=0;
begin
  if length(btrim(coalesce(p_reason,''))) not between 5 and 500 then
    raise exception 'A reversal reason between 5 and 500 characters is required' using errcode='22023';
  end if;
  select * into v_original from public.reevizit_journal_entries
    where id=p_journal_entry_id for update;
  if not found or v_original.status<>'posted' then
    raise exception 'Only a posted journal can be reversed' using errcode='23514';
  end if;
  if exists(select 1 from public.reevizit_journal_entries where reversal_of=v_original.id) then
    raise exception 'Journal entry has already been reversed' using errcode='23505';
  end if;

  insert into public.reevizit_journal_entries(
    entry_number,source_type,source_id,source_event,description,currency,status,
    effective_at,posted_at,posted_by,reversal_of,metadata,created_by
  ) values (
    'JE-'||to_char(now(),'YYYY')||'-'||lpad(nextval('public.reevizit_journal_entry_ref_seq')::text,6,'0'),
    'journal_reversal',v_original.id,'reversal',
    'Reversal of '||v_original.entry_number||': '||btrim(p_reason),
    v_original.currency,'draft',now(),null,null,v_original.id,
    jsonb_build_object('reason',btrim(p_reason),'reversal_of',v_original.id),p_actor_user_id
  ) returning * into v_reversal;

  for v_line in
    select l.*,a.account_code from public.reevizit_journal_lines l
    join public.reevizit_accounts a on a.id=l.account_id
    where l.journal_entry_id=v_original.id order by l.line_number
  loop
    v_no:=v_no+1;
    insert into public.reevizit_journal_lines(
      journal_entry_id,line_number,account_id,currency,debit,credit,memo
    ) values (
      v_reversal.id,v_no,v_line.account_id,v_original.currency,
      v_line.credit,v_line.debit,'Reversal: '||coalesce(v_line.memo,p_reason)
    );
    v_debits:=v_debits+v_line.credit;
    v_credits:=v_credits+v_line.debit;
  end loop;

  if v_debits<=0 or v_debits<>v_credits then
    raise exception 'Original journal lines are not balanced; reversal stopped' using errcode='23514';
  end if;
  update public.reevizit_journal_entries
    set status='posted',posted_at=now(),posted_by=p_actor_user_id
    where id=v_reversal.id returning * into v_reversal;
  update public.reevizit_journal_entries set status='reversed'
    where id=v_original.id;

  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('journal_reversed','journal_entry',v_original.id::text,
    jsonb_build_object('reversal_entry_id',v_reversal.id,'reason',btrim(p_reason)),p_actor_user_id);
  return jsonb_build_object('original_entry_id',v_original.id,'reversal_entry',to_jsonb(v_reversal));
end $$;

create or replace view public.reevizit_trial_balance as
select
  a.account_code,a.account_name,a.account_type,a.currency,
  sum(l.debit)::numeric(20,2) as debit_total,
  sum(l.credit)::numeric(20,2) as credit_total,
  case when a.normal_balance='debit'
    then sum(case when j.id is not null then l.debit-l.credit else 0 end)::numeric(20,2)
    else sum(case when j.id is not null then l.credit-l.debit else 0 end)::numeric(20,2) end as normal_balance_amount
from public.reevizit_accounts a
left join public.reevizit_journal_lines l on l.account_id=a.id
left join public.reevizit_journal_entries j on j.id=l.journal_entry_id and j.status in ('posted','reversed')
where a.is_active
group by a.id,a.account_code,a.account_name,a.account_type,a.currency,a.normal_balance;

create or replace view public.reevizit_profit_and_loss as
select a.currency,
  sum(case when account_type='revenue' then credit-debit else 0 end)::numeric(20,2) revenue,
  sum(case when account_type='expense' then debit-credit else 0 end)::numeric(20,2) expenses,
  sum(case when account_type='revenue' then credit-debit
           when account_type='expense' then credit-debit else 0 end)::numeric(20,2) net_income
from public.reevizit_journal_lines l
join public.reevizit_journal_entries j on j.id=l.journal_entry_id and j.status in ('posted','reversed')
join public.reevizit_accounts a on a.id=l.account_id
where a.account_type in ('revenue','expense')
group by a.currency;

comment on table public.reevizit_journal_entries is
'Immutable double-entry journal. Posted entries are corrected only through linked reversal entries.';
comment on table public.reevizit_journal_lines is
'Immutable debit/credit journal lines. Each entry is balanced within one currency before posting.';


-- Automatically recognize verified/applied receipts in the accounting ledger.
-- Paystack receipts first enter clearing; manual receipts enter the selected cash/bank control
-- account. Consultation commitments remain liabilities until credited to an invoice.
create or replace function public.reevizit_account_for_payment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_currency text:=new.currency;
  v_cash_account text;
  v_offset_account text;
  v_description text;
begin
  if new.status not in ('confirmed','exception_review') or new.amount_applied<=0 then
    return new;
  end if;
  if new.provider='paystack' then
    v_cash_account:=case when v_currency='NGN' then '1020' else '6020' end;
  elsif new.provider in ('manual_cash','cash') then
    v_cash_account:=case when v_currency='NGN' then '1000' else '6000' end;
  else
    v_cash_account:=case when v_currency='NGN' then '1010' else '6010' end;
  end if;
  if new.consultation_id is not null then
    v_offset_account:=case when v_currency='NGN' then '2000' else '7000' end;
    v_description:='Client consultation commitment received: '||new.provider_reference;
  elsif new.invoice_id is not null then
    v_offset_account:=case when v_currency='NGN' then '1030' else '6030' end;
    v_description:='Invoice payment received: '||new.provider_reference;
  else
    raise exception 'Applied payment must be linked to an invoice or consultation' using errcode='23514';
  end if;

  perform public.reevizit_post_journal(
    'payment',new.id,'payment_applied',v_description,v_currency,
    jsonb_build_array(
      jsonb_build_object('account_code',v_cash_account,'debit',new.amount_applied,'credit',0,'memo','Funds received'),
      jsonb_build_object('account_code',v_offset_account,'debit',0,'credit',new.amount_applied,'memo','Payment allocation')
    ),
    coalesce(new.confirmed_at,new.received_at,now()),null,
    jsonb_build_object('payment_id',new.id,'provider',new.provider,'provider_reference',new.provider_reference,
      'invoice_id',new.invoice_id,'consultation_id',new.consultation_id)
  );
  return new;
end $$;

drop trigger if exists reevizit_payments_accounting_post on public.reevizit_payments;
create trigger reevizit_payments_accounting_post
after insert on public.reevizit_payments
for each row execute function public.reevizit_account_for_payment();

-- Successful refunds reverse the original economic receipt. Consultation refunds reduce
-- the commitment liability; invoice refunds use a contra-revenue account pending final policy.
create or replace function public.reevizit_account_for_successful_refund()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_payment public.reevizit_payments;
  v_cash_account text;
  v_offset_account text;
begin
  if new.status<>'succeeded' or (tg_op='UPDATE' and old.status='succeeded') then
    return new;
  end if;
  select * into v_payment from public.reevizit_payments where id=new.payment_id;
  if not found then raise exception 'Refund payment record not found' using errcode='23503'; end if;
  if new.currency<>v_payment.currency then
    raise exception 'Refund currency must match original payment currency' using errcode='23514';
  end if;
  if v_payment.provider='paystack' then
    v_cash_account:=case when new.currency='NGN' then '1020' else '6020' end;
  elsif v_payment.provider in ('manual_cash','cash') then
    v_cash_account:=case when new.currency='NGN' then '1000' else '6000' end;
  else
    v_cash_account:=case when new.currency='NGN' then '1010' else '6010' end;
  end if;
  if v_payment.consultation_id is not null then
    v_offset_account:=case when new.currency='NGN' then '2000' else '7000' end;
  else
    v_offset_account:=case when new.currency='NGN' then '4020' else '9020' end;
  end if;

  perform public.reevizit_post_journal(
    'refund',new.id,'refund_succeeded','Refund completed: '||coalesce(new.reason,'No reason supplied'),
    new.currency,
    jsonb_build_array(
      jsonb_build_object('account_code',v_offset_account,'debit',new.amount,'credit',0,'memo','Refund / commitment liability release'),
      jsonb_build_object('account_code',v_cash_account,'debit',0,'credit',new.amount,'memo','Funds returned to client')
    ),
    coalesce(new.resolved_at,now()),new.resolved_by,
    jsonb_build_object('refund_id',new.id,'payment_id',new.payment_id,'provider_refund_id',new.provider_refund_id)
  );
  return new;
end $$;

drop trigger if exists reevizit_refunds_accounting_post on public.reevizit_refunds;
create trigger reevizit_refunds_accounting_post
after insert or update of status on public.reevizit_refunds
for each row execute function public.reevizit_account_for_successful_refund();



-- The API uses the Supabase service role for admin operations. Do not expose journal
-- posting primitives or financial statements to anonymous/authenticated client sessions.
alter table public.reevizit_accounts enable row level security;
alter table public.reevizit_journal_entries enable row level security;
alter table public.reevizit_journal_lines enable row level security;
revoke all on public.reevizit_accounts,public.reevizit_journal_entries,public.reevizit_journal_lines from anon,authenticated;
grant all on public.reevizit_accounts,public.reevizit_journal_entries,public.reevizit_journal_lines to service_role;
revoke all on public.reevizit_trial_balance,public.reevizit_profit_and_loss from anon,authenticated;
grant select on public.reevizit_trial_balance,public.reevizit_profit_and_loss to service_role;
revoke all on function public.reevizit_post_journal(text,uuid,text,text,text,jsonb,timestamptz,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.reevizit_reverse_journal(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_post_journal(text,uuid,text,text,text,jsonb,timestamptz,uuid,jsonb) to service_role;
grant execute on function public.reevizit_reverse_journal(uuid,text,uuid) to service_role;
grant usage,select on sequence public.reevizit_journal_entry_ref_seq to service_role;
