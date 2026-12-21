-- A02/A03/A05: verify expired-payment reconciliation and safe retry contracts.
begin;

do $test$
declare
  v_resolve regprocedure;
  v_retry regprocedure;
  v_resolve_definition text;
  v_retry_definition text;
  v_claim regprocedure;
  v_claim_definition text;
begin
  v_resolve:=to_regprocedure('public.reevizit_admin_resolve_expired_paystack_attempt(uuid,text,text,text)');
  v_retry:=to_regprocedure('public.reevizit_admin_create_consultation_retry_attempt(uuid,text,text)');
  if v_resolve is null or v_retry is null then
    raise exception 'A02/A05 payment expiry and retry RPCs are missing';
  end if;

  if has_function_privilege('anon',v_resolve,'EXECUTE')
    or has_function_privilege('authenticated',v_resolve,'EXECUTE')
    or not has_function_privilege('service_role',v_resolve,'EXECUTE') then
    raise exception 'A02 expiry reconciliation RPC does not have least-privilege grants';
  end if;
  if has_function_privilege('anon',v_retry,'EXECUTE')
    or has_function_privilege('authenticated',v_retry,'EXECUTE')
    or not has_function_privilege('service_role',v_retry,'EXECUTE') then
    raise exception 'A05 retry RPC does not have least-privilege grants';
  end if;

  v_claim:=to_regprocedure('public.reevizit_admin_claim_paystack_attempt_initialization(uuid)');
  if v_claim is null then raise exception 'A03 initialization claim RPC is missing'; end if;
  v_claim_definition:=pg_get_functiondef(v_claim);
  if position('v_attempt.expires_at>now()' in v_claim_definition)=0 then
    raise exception 'A03 must prevent the database from returning an expired checkout URL';
  end if;

  v_resolve_definition:=pg_get_functiondef(v_resolve);
  if position('for update' in lower(v_resolve_definition))=0
    or position('reevizit_payments' in v_resolve_definition)=0
    or position('reevizit_payment_links' in v_resolve_definition)=0
    or position('reevizit_audit_log' in v_resolve_definition)=0 then
    raise exception 'A02 expiry reconciliation must lock the attempt, protect confirmed payments, expire links and audit the transition';
  end if;

  v_retry_definition:=pg_get_functiondef(v_retry);
  if position('v_previous.status not in (''expired'',''failed'')' in v_retry_definition)=0
    or position('reevizit_payments' in v_retry_definition)=0
    or position('reevizit_consultations' in v_retry_definition)=0
    or position('reevizit_audit_log' in v_retry_definition)=0
    or position('now()+interval ''24 hours''' in v_retry_definition)=0 then
    raise exception 'A05 retry must require definitive failure/expiry, preserve the consultation, reject ambiguous/successful payments and audit the new attempt';
  end if;
end
$test$;

rollback;
