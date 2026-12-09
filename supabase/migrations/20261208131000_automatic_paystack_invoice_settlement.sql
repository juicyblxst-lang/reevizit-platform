-- Verified Paystack charge events settle invoice payments automatically.
-- The payment INSERT trigger posts the corresponding accounting journal in the same transaction.
-- Only genuine exceptions (duplicates, mismatched amounts/currency, expired/cancelled invoices)
-- remain in review; ordinary owner approval is not part of the payment lifecycle.

do $migration$
declare
  v_definition text;
  v_updated text;
  v_start integer;
  v_end integer;
begin
  select pg_get_functiondef(
    'public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamptz,boolean)'::regprocedure
  ) into v_definition;

  v_start := position(' if v_attempt.consultation_id is null then' in v_definition);
  v_end := position(' if v_attempt.consultation_id is not null then' in v_definition);

  if v_start = 0 or v_end <= v_start
     or position('A confirming row is created only inside the owner-confirmation RPC below.' in v_definition) = 0 then
    raise exception 'Expected invoice owner-confirmation deferral block was not found; refusing to change function';
  end if;

  v_updated := overlay(v_definition placing '' from v_start for v_end - v_start);
  execute v_updated;
end
$migration$;

comment on function public.reevizit_process_paystack_event(text,text,text,text,text,numeric,text,timestamptz,boolean)
is 'Automatically processes verified Paystack charge events. Invoice and consultation payments settle without manual owner approval; duplicates, underpayments, overpayments and invalid states remain held for review. Journal posting is performed transactionally by the payment insert trigger.';
