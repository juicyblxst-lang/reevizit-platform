-- Remove refund-policy terminology from commitment forfeiture accounting.
-- Forfeiture records the accounting treatment of an unused commitment; it is not a refund path.
do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef(
    'public.reevizit_admin_forfeit_consultation_commitment(uuid,text,uuid)'::regprocedure
  );
  v_definition:=replace(v_definition,'Non-refundable consultation commitment forfeited: ','Consultation commitment forfeited: ');
  v_definition:=replace(v_definition,'Release non-refundable client commitment liability','Release client commitment liability');
  v_definition:=replace(v_definition,',''policy'',''strictly_non_refundable''','');
  if position('refund' in lower(v_definition))>0 then
    raise exception 'Commitment forfeiture still contains refund-policy language';
  end if;
  execute v_definition;
end
$$;
