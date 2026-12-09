-- Run after the Reevizit sequence privilege migration on an isolated database.
do $$
declare
  v_sequence text;
  v_sequences text[] := array[
    'reevizit_expense_ref_seq',
    'reevizit_inquiry_ref_seq',
    'reevizit_receipt_ref_seq'
  ];
begin
  foreach v_sequence in array v_sequences loop
    if has_sequence_privilege('anon', 'public.' || v_sequence, 'USAGE')
       or has_sequence_privilege('anon', 'public.' || v_sequence, 'SELECT')
       or has_sequence_privilege('anon', 'public.' || v_sequence, 'UPDATE') then
      raise exception 'anon retains privileges on %', v_sequence;
    end if;
    if has_sequence_privilege('authenticated', 'public.' || v_sequence, 'USAGE')
       or has_sequence_privilege('authenticated', 'public.' || v_sequence, 'SELECT')
       or has_sequence_privilege('authenticated', 'public.' || v_sequence, 'UPDATE') then
      raise exception 'authenticated retains privileges on %', v_sequence;
    end if;
    if not has_sequence_privilege('service_role', 'public.' || v_sequence, 'USAGE')
       or not has_sequence_privilege('service_role', 'public.' || v_sequence, 'SELECT')
       or not has_sequence_privilege('service_role', 'public.' || v_sequence, 'UPDATE') then
      raise exception 'service_role is missing required privileges on %', v_sequence;
    end if;
  end loop;
end;
$$;
