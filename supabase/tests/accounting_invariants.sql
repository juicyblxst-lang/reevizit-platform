-- Run after applying 20261207090000_double_entry_accounting_foundation.sql.
-- All fixtures are rolled back. This validates balanced posting, rejection of unbalanced
-- entries, immutable posted lines, and reversal netting without changing business data.
begin;

do $$
declare
  v_source uuid:=gen_random_uuid();
  v_posted jsonb;
  v_entry_id uuid;
  v_reversal jsonb;
  v_balance numeric(20,2);
  v_rejected boolean:=false;
begin
  v_posted:=public.reevizit_post_journal(
    'accounting_test',v_source,'balanced_test','Accounting invariant test','NGN',
    jsonb_build_array(
      jsonb_build_object('account_code','1000','debit',1250,'credit',0,'memo','test debit'),
      jsonb_build_object('account_code','4000','debit',0,'credit',1250,'memo','test credit')
    ),now(),null,'{"test":true}'::jsonb
  );
  v_entry_id:=(v_posted->'entry'->>'id')::uuid;
  if (v_posted->>'debits')::numeric<>(v_posted->>'credits')::numeric then
    raise exception 'Balanced journal totals differ';
  end if;

  begin
    perform public.reevizit_post_journal(
      'accounting_test',gen_random_uuid(),'unbalanced_test','Unbalanced journal must fail','NGN',
      jsonb_build_array(
        jsonb_build_object('account_code','1000','debit',100,'credit',0),
        jsonb_build_object('account_code','4000','debit',0,'credit',90)
      ),now(),null,'{"test":true}'::jsonb
    );
  exception when check_violation then
    v_rejected:=true;
  end;
  if not v_rejected then raise exception 'Unbalanced journal was not rejected'; end if;

  begin
    update public.reevizit_journal_lines set memo='tampered' where journal_entry_id=v_entry_id;
    raise exception 'Posted journal lines were mutable';
  exception when sqlstate '55000' then
    null;
  end;

  v_reversal:=public.reevizit_reverse_journal(v_entry_id,'Automated invariant test',null);
  select sum(l.debit-l.credit) into v_balance
  from public.reevizit_journal_lines l
  join public.reevizit_journal_entries j on j.id=l.journal_entry_id
  where j.status in ('posted','reversed') and l.currency='NGN'
    and l.account_id=(select id from public.reevizit_accounts where account_code='1000');
  if coalesce(v_balance,0)<>0 then
    raise exception 'Reversal did not net the account to zero: %',v_balance;
  end if;
end $$;

rollback;
