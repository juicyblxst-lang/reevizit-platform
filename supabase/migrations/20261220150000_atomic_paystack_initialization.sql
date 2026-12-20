-- Atomic provider-initialization claim prevents concurrent Paystack sessions
-- from being created for the same payment attempt.
begin;

alter table public.reevizit_payment_attempts
  add column if not exists provider_initialization_state text not null default 'pending',
  add column if not exists provider_initialization_started_at timestamptz,
  add column if not exists provider_initialization_lease_until timestamptz;

do $constraint$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='reevizit_payment_attempts_initialization_state_check'
      and conrelid='public.reevizit_payment_attempts'::regclass
  ) then
    alter table public.reevizit_payment_attempts
      add constraint reevizit_payment_attempts_initialization_state_check
      check (provider_initialization_state in ('pending','in_progress','completed','failed','review_required'));
  end if;
end
$constraint$;

create or replace function public.reevizit_admin_claim_paystack_attempt_initialization(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_attempt public.reevizit_payment_attempts;
begin
  select * into v_attempt
  from public.reevizit_payment_attempts
  where id=p_attempt_id
  for update;
  if not found or v_attempt.provider<>'paystack' then
    raise exception 'Paystack payment attempt not found' using errcode='P0002';
  end if;

  if v_attempt.checkout_url is not null and v_attempt.status='pending' then
    return jsonb_build_object('claimed',false,'completed',true,'checkout_url',v_attempt.checkout_url,'attempt',to_jsonb(v_attempt));
  end if;
  if v_attempt.status<>'created' or v_attempt.expires_at<=now() then
    return jsonb_build_object('claimed',false,'completed',false,'status',v_attempt.status,'state',v_attempt.provider_initialization_state);
  end if;

  if v_attempt.provider_initialization_state='in_progress'
    and v_attempt.provider_initialization_lease_until>now() then
    return jsonb_build_object('claimed',false,'completed',false,'state','in_progress');
  end if;

  if v_attempt.provider_initialization_state='in_progress'
    and coalesce(v_attempt.provider_initialization_lease_until,'-infinity'::timestamptz)<=now() then
    update public.reevizit_payment_attempts
    set provider_initialization_state='review_required',
        status='review_required',
        provider_initialization_lease_until=null,
        provider_payload=coalesce(provider_payload,'{}'::jsonb)||jsonb_build_object(
          'initialization_review_required_at',now(),
          'initialization_review_reason','Provider initialization lease expired; provider outcome is unknown.'
        ),
        updated_at=now()
    where id=p_attempt_id;
    return jsonb_build_object('claimed',false,'completed',false,'state','review_required');
  end if;

  if v_attempt.provider_initialization_state in ('failed','review_required') then
    return jsonb_build_object('claimed',false,'completed',false,'state',v_attempt.provider_initialization_state);
  end if;

  update public.reevizit_payment_attempts
  set provider_initialization_state='in_progress',
      provider_initialization_started_at=now(),
      provider_initialization_lease_until=now()+interval '2 minutes',
      updated_at=now()
  where id=p_attempt_id
  returning * into v_attempt;

  return jsonb_build_object('claimed',true,'completed',false,'attempt',to_jsonb(v_attempt));
end
$function$;

create or replace function public.reevizit_admin_finalize_paystack_attempt(p_attempt_id uuid,p_checkout_url text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_attempt public.reevizit_payment_attempts;
begin
  select * into v_attempt
  from public.reevizit_payment_attempts
  where id=p_attempt_id
  for update;
  if not found or v_attempt.provider<>'paystack'
    or v_attempt.status<>'created'
    or v_attempt.provider_initialization_state<>'in_progress'
    or v_attempt.provider_initialization_lease_until<=now()
    or v_attempt.expires_at<=now()
    or p_checkout_url !~ '^https://checkout\.paystack\.com/[A-Za-z0-9]+' then
    raise exception 'Payment attempt cannot be finalized' using errcode='23514';
  end if;

  update public.reevizit_payment_attempts
  set status='pending',checkout_url=p_checkout_url,
      provider_initialization_state='completed',
      provider_initialization_lease_until=null,updated_at=now()
  where id=p_attempt_id returning * into v_attempt;

  insert into public.reevizit_payment_links(invoice_id,consultation_id,attempt_id,provider,currency,amount,status,expires_at)
  values(v_attempt.invoice_id,v_attempt.consultation_id,v_attempt.id,'paystack','NGN',v_attempt.amount,'active',v_attempt.expires_at)
  on conflict (attempt_id) do update set status='active',expires_at=excluded.expires_at;

  return to_jsonb(v_attempt);
end
$function$;

create or replace function public.reevizit_admin_fail_paystack_attempt(p_attempt_id uuid,p_reason text)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  update public.reevizit_payment_attempts
  set status='failed',
      provider_initialization_state='failed',
      provider_initialization_lease_until=null,
      provider_payload=jsonb_build_object('initialization_error',left(coalesce(p_reason,'Provider initialization failed'),300)),
      updated_at=now()
  where id=p_attempt_id and status='created'
    and provider_initialization_state='in_progress';

  update public.reevizit_consultations c
  set payment_status='failed',updated_at=now()
  from public.reevizit_payment_attempts a
  where a.id=p_attempt_id and a.consultation_id=c.id and c.payment_status='pending'
    and a.status='failed';
end
$function$;

revoke all on function public.reevizit_admin_claim_paystack_attempt_initialization(uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_claim_paystack_attempt_initialization(uuid) to service_role;
revoke all on function public.reevizit_admin_finalize_paystack_attempt(uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_finalize_paystack_attempt(uuid,text) to service_role;
revoke all on function public.reevizit_admin_fail_paystack_attempt(uuid,text) from public,anon,authenticated;
grant execute on function public.reevizit_admin_fail_paystack_attempt(uuid,text) to service_role;

notify pgrst,'reload schema';
commit;
