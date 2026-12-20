-- Verify the environment-scoped consultation top-up guard installed by
-- 20261220170000_duplicate_transaction_collision_guard.sql.

begin;

do $verify_consultation_topup_guard$
declare
  v_definition text;
begin
  v_definition:=pg_get_functiondef(
    'public.reevizit_admin_create_paystack_consultation_topup(uuid,text,uuid,text)'::regprocedure
  );
  if position('consultation-topup:' in v_definition)=0
    or position('review_required' in v_definition)=0
    or position('active_attempt_amount_mismatch' in v_definition)=0 then
    raise exception 'Environment-scoped consultation top-up guard is not installed correctly';
  end if;
end
$verify_consultation_topup_guard$;

commit;
