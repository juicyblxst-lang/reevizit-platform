-- Deduplicate statement rows across repeated imports when the bank supplies a stable
-- external transaction identifier. Rows without one are retained for manual review.

alter table public.reevizit_bank_statement_lines
  add column if not exists account_code text;

update public.reevizit_bank_statement_lines l
set account_code=i.account_code
from public.reevizit_bank_statement_imports i
where i.id=l.import_id and l.account_code is distinct from i.account_code;

alter table public.reevizit_bank_statement_lines
  alter column account_code set not null;

create or replace function public.reevizit_set_statement_line_account()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_account_code text;
begin
  select account_code into v_account_code
  from public.reevizit_bank_statement_imports
  where id=new.import_id;

  if v_account_code is null then
    raise exception 'Statement import account was not found' using errcode='23503';
  end if;
  new.account_code:=v_account_code;
  return new;
end
$$;

drop trigger if exists reevizit_statement_line_account on public.reevizit_bank_statement_lines;
create trigger reevizit_statement_line_account
before insert or update of import_id on public.reevizit_bank_statement_lines
for each row execute function public.reevizit_set_statement_line_account();

create unique index if not exists reevizit_statement_external_tx_account_unique
on public.reevizit_bank_statement_lines(account_code,external_transaction_id)
where external_transaction_id is not null;

create or replace function public.reevizit_admin_import_bank_statement(
  p_account_code text,
  p_currency text,
  p_statement_from date,
  p_statement_to date,
  p_source_filename text,
  p_lines jsonb,
  p_actor_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_import public.reevizit_bank_statement_imports;
  v_line jsonb;
  v_inserted integer:=0;
  v_skipped integer:=0;
  v_row_number integer:=0;
  v_rows_affected integer;
  v_amount numeric(20,2);
  v_date timestamptz;
begin
  if p_currency not in ('NGN','USD') or jsonb_typeof(p_lines)<>'array'
    or jsonb_array_length(p_lines)<1 or jsonb_array_length(p_lines)>10000
    or (p_source_filename is not null and length(p_source_filename)>255)
    or (p_statement_from is not null and p_statement_to is not null and p_statement_to<p_statement_from) then
    raise exception 'Invalid bank statement import' using errcode='22023';
  end if;
  if not exists(
    select 1 from public.reevizit_accounts
    where account_code=p_account_code and currency=p_currency and account_type='asset'
  ) then
    raise exception 'Statement account code does not match currency or an asset account'
      using errcode='22023';
  end if;

  insert into public.reevizit_bank_statement_imports(
    import_reference,account_code,currency,statement_from,statement_to,source_filename,imported_by,row_count
  ) values (
    'STMT-'||to_char(now(),'YYYY')||'-'||replace(gen_random_uuid()::text,'-',''),
    p_account_code,p_currency,p_statement_from,p_statement_to,p_source_filename,p_actor_user_id,
    jsonb_array_length(p_lines)
  ) returning * into v_import;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_row_number:=v_row_number+1;
    v_amount:=(v_line->>'amount')::numeric;
    v_date:=(v_line->>'transaction_date')::timestamptz;

    if v_amount is null or v_amount<=0 or v_amount<>round(v_amount,2)
      or v_date is null or v_line->>'direction' not in ('credit','debit')
      or (v_line->>'reference' is not null and length(v_line->>'reference')>200)
      or (v_line->>'description' is not null and length(v_line->>'description')>1000)
      or (v_line->>'external_transaction_id' is not null and length(v_line->>'external_transaction_id')>200) then
      raise exception 'Invalid bank statement line at row %',v_row_number using errcode='22023';
    end if;

    insert into public.reevizit_bank_statement_lines(
      import_id,transaction_date,currency,direction,amount,reference,description,external_transaction_id
    ) values (
      v_import.id,v_date,p_currency,v_line->>'direction',v_amount,
      nullif(btrim(v_line->>'reference'),''),nullif(btrim(v_line->>'description'),''),
      nullif(btrim(v_line->>'external_transaction_id'),'')
    )
    on conflict do nothing;

    get diagnostics v_rows_affected = row_count;
    if v_rows_affected=1 then
      v_inserted:=v_inserted+1;
    else
      v_skipped:=v_skipped+1;
    end if;
  end loop;

  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values(
    'bank_statement_imported','bank_statement_import',v_import.id::text,
    jsonb_build_object('account_code',p_account_code,'currency',p_currency,
      'input_rows',v_row_number,'inserted_lines',v_inserted,'skipped_duplicates',v_skipped,
      'source_filename',p_source_filename),
    p_actor_user_id
  );

  return jsonb_build_object(
    'import',to_jsonb(v_import),
    'input_lines',v_row_number,
    'inserted_lines',v_inserted,
    'skipped_duplicates',v_skipped
  );
end
$$;

revoke all on function public.reevizit_admin_import_bank_statement(text,text,date,date,text,jsonb,uuid)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_import_bank_statement(text,text,date,date,text,jsonb,uuid)
  to service_role;
