-- Capture statement opening/closing balances so the ledger can be reconciled to the bank's
-- reported closing balance, without inventing opening balance journal entries.

alter table public.reevizit_bank_statement_imports
  add column if not exists opening_balance numeric(20,2),
  add column if not exists closing_balance numeric(20,2);

create or replace function public.reevizit_admin_import_bank_statement(
  p_account_code text,
  p_currency text,
  p_statement_from date,
  p_statement_to date,
  p_source_filename text,
  p_opening_balance numeric,
  p_closing_balance numeric,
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
    or ((p_opening_balance is null)<>(p_closing_balance is null))
    or (p_opening_balance is not null and p_opening_balance<>round(p_opening_balance,2))
    or (p_closing_balance is not null and p_closing_balance<>round(p_closing_balance,2))
    or ((p_opening_balance is not null or p_closing_balance is not null) and p_statement_to is null)
    or (p_opening_balance is not null and p_statement_from is null)
    or (p_statement_from is not null and p_statement_to is not null and p_statement_to<p_statement_from) then
    raise exception 'Invalid bank statement import' using errcode='22023';
  end if;
  if not exists(
    select 1 from public.reevizit_accounts
    where account_code=p_account_code and currency=p_currency and account_type='asset'
      and account_code in ('1000','1010','1020','6000','6010','6020')
  ) then
    raise exception 'Statement account code does not match currency or an asset account'
      using errcode='22023';
  end if;

  insert into public.reevizit_bank_statement_imports(
    import_reference,account_code,currency,statement_from,statement_to,source_filename,
    opening_balance,closing_balance,imported_by,row_count
  ) values (
    'STMT-'||to_char(now(),'YYYY')||'-'||replace(gen_random_uuid()::text,'-',''),
    p_account_code,p_currency,p_statement_from,p_statement_to,p_source_filename,
    p_opening_balance,p_closing_balance,p_actor_user_id,jsonb_array_length(p_lines)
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
  from public,anon,authenticated,service_role;
revoke all on function public.reevizit_admin_import_bank_statement(text,text,date,date,text,numeric,numeric,jsonb,uuid)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_import_bank_statement(text,text,date,date,text,numeric,numeric,jsonb,uuid)
  to service_role;
