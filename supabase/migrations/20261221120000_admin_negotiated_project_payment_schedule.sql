-- Reevizit V1: project instalments are negotiated and entered by an administrator.
-- Invoice issuance must not infer a 40/50 split or create payment requests automatically.
begin;

drop trigger if exists reevizit_project_invoice_instalments_on_issue on public.reevizit_invoices;

create or replace function public.reevizit_admin_set_project_payment_schedule(
  p_invoice_id uuid,
  p_commencement_amount numeric,
  p_completion_amount numeric,
  p_actor_user_id uuid,
  p_environment text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.reevizit_invoices;
  v_project public.reevizit_projects;
  v_existing_count integer;
  v_total numeric(20,2);
begin
  if p_invoice_id is null or p_actor_user_id is null
    or p_environment not in ('test','live')
    or p_commencement_amount is null or p_completion_amount is null
    or p_commencement_amount <= 0 or p_completion_amount <= 0
    or p_commencement_amount <> round(p_commencement_amount,2)
    or p_completion_amount <> round(p_completion_amount,2) then
    raise exception 'Enter valid positive NGN commencement and completion amounts' using errcode='22023';
  end if;

  select * into v_invoice
  from public.reevizit_invoices
  where id=p_invoice_id
  for update;

  if not found or v_invoice.status <> 'issued' then
    raise exception 'An issued invoice is required to configure its payment schedule' using errcode='P0002';
  end if;

  if v_invoice.currency <> 'NGN' then
    raise exception 'Project payment schedules are NGN-only in Version One' using errcode='23514';
  end if;

  select * into v_project
  from public.reevizit_projects
  where id=v_invoice.project_id
  for update;

  if not found or v_project.environment is distinct from p_environment then
    raise exception 'Project not found in the requested payment environment' using errcode='P0002';
  end if;

  v_total := p_commencement_amount + p_completion_amount;
  if v_total <> v_invoice.total then
    raise exception 'Commencement and completion amounts must equal the authoritative invoice total' using errcode='23514';
  end if;

  select count(*) into v_existing_count
  from public.reevizit_project_payment_instalments
  where invoice_id=v_invoice.id;

  if v_existing_count > 0 then
    raise exception 'A payment schedule already exists. Existing payment history must not be overwritten.' using errcode='23505';
  end if;

  insert into public.reevizit_project_payment_instalments(
    invoice_id, project_id, instalment_type, amount, currency
  ) values
    (v_invoice.id, v_project.id, 'commencement', p_commencement_amount, 'NGN'),
    (v_invoice.id, v_project.id, 'completion', p_completion_amount, 'NGN');

  insert into public.reevizit_project_activity(project_id,event_type,note,metadata,actor_user_id)
  values(
    v_project.id,
    'payment_schedule_configured',
    'Administrator recorded the negotiated commencement and completion amounts.',
    jsonb_build_object(
      'invoice_id',v_invoice.id,
      'commencement_amount',p_commencement_amount,
      'completion_amount',p_completion_amount,
      'currency','NGN',
      'environment',p_environment
    ),
    p_actor_user_id
  );

  return jsonb_build_object(
    'invoice_id',v_invoice.id,
    'commencement_amount',p_commencement_amount,
    'completion_amount',p_completion_amount,
    'currency','NGN'
  );
end
$$;

revoke all on function public.reevizit_admin_set_project_payment_schedule(uuid,numeric,numeric,uuid,text)
  from public,anon,authenticated;
grant execute on function public.reevizit_admin_set_project_payment_schedule(uuid,numeric,numeric,uuid,text)
  to service_role;

notify pgrst,'reload schema';
commit;
