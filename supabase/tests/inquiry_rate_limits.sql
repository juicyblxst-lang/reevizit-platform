-- Run after the 20261207* migrations in an isolated PostgreSQL/Supabase-compatible database.
do $$
declare
  v_key text := repeat('a', 64);
  v_allowed boolean;
  v_attempt integer;
begin
  delete from public.reevizit_inquiry_rate_limits where email_hash = v_key;

  for v_attempt in 1..5 loop
    v_allowed := public.reevizit_consume_inquiry_rate_limit(v_key);
    if not v_allowed then
      raise exception 'Inquiry rate limiter rejected an allowed attempt: %', v_attempt;
    end if;
  end loop;

  v_allowed := public.reevizit_consume_inquiry_rate_limit(v_key);
  if v_allowed then
    raise exception 'Inquiry rate limiter did not reject attempt six';
  end if;

  for v_attempt in 7..20 loop
    v_allowed := public.reevizit_consume_inquiry_rate_limit(v_key);
    if v_allowed then
      raise exception 'Inquiry rate limiter allowed an attempt after the limit';
    end if;
  end loop;

  if (select cardinality(attempts) from public.reevizit_inquiry_rate_limits where email_hash = v_key) <> 6 then
    raise exception 'Inquiry rate limiter did not cap stored attempts at six';
  end if;

  update public.reevizit_inquiry_rate_limits
    set attempts = array[clock_timestamp() - interval '16 minutes']
    where email_hash = v_key;
  v_allowed := public.reevizit_consume_inquiry_rate_limit(v_key);
  if not v_allowed then
    raise exception 'Inquiry rate limiter did not expire attempts outside the rolling window';
  end if;

  if has_table_privilege('anon', 'public.reevizit_inquiry_rate_limits', 'select')
     or has_table_privilege('authenticated', 'public.reevizit_inquiry_rate_limits', 'select')
     or has_table_privilege('service_role', 'public.reevizit_inquiry_rate_limits', 'select') then
    raise exception 'Inquiry rate-limit table is directly readable by an API/client role';
  end if;

  if has_function_privilege('anon', 'public.reevizit_consume_inquiry_rate_limit(text)', 'execute')
     or has_function_privilege('authenticated', 'public.reevizit_consume_inquiry_rate_limit(text)', 'execute')
     or not has_function_privilege('service_role', 'public.reevizit_consume_inquiry_rate_limit(text)', 'execute') then
    raise exception 'Inquiry rate-limit RPC grants are incorrect';
  end if;

  begin
    perform public.reevizit_consume_inquiry_rate_limit('not-a-hash');
    raise exception 'Inquiry rate limiter accepted a malformed key';
  exception when sqlstate '22023' then
    null;
  end;
end;
$$;
