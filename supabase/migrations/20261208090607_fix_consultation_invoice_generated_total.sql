-- The invoice total is a generated column: subtotal - discount - consultation_credit_applied.
-- Rebuild the existing checkout RPC from its current definition, changing only the invoice
-- insert column/value list so PostgreSQL computes total. This preserves the eight-argument
-- terms-acceptance version of the function and its existing grants/security configuration.
do $repair$
declare
  v_definition text;
  v_signature regprocedure := 'public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text)'::regprocedure;
begin
  v_definition := pg_get_functiondef(v_signature);

  if position('subtotal,discount,total,status,issued_at' in v_definition) > 0 then
    v_definition := replace(
      v_definition,
      'subtotal,discount,total,status,issued_at,',
      'subtotal,discount,status,issued_at,'
    );
    v_definition := replace(
      v_definition,
      'v_project.id,''NGN'',v_fee_ngn,0,v_fee_ngn,''issued'',now(),',
      'v_project.id,''NGN'',v_fee_ngn,0,''issued'',now(),'
    );
    if position('subtotal,discount,total,status,issued_at' in v_definition) > 0 then
      raise exception 'Generated total column still appears in consultation invoice insert';
    end if;
    execute v_definition;
  elsif position('subtotal,discount,status,issued_at' in v_definition) = 0 then
    raise exception 'Unexpected consultation checkout invoice insert; manual review required';
  end if;
end
$repair$;

notify pgrst, 'reload schema';
