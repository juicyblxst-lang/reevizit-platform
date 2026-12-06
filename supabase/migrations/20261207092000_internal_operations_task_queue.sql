-- Internal operating task queue. This supports follow-up and finance operations only;
-- it deliberately does not impose a client-facing project delivery workflow.

create table if not exists public.reevizit_operations_tasks (
  id uuid primary key default gen_random_uuid(),
  task_reference text not null unique,
  title text not null check (length(btrim(title)) between 3 and 180),
  description text,
  task_type text not null check (task_type in ('consultation_followup','payment_followup','refund_review','reconciliation','expense_review','admin','other')),
  status text not null default 'open' check (status in ('open','in_progress','waiting','completed','cancelled')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  due_at timestamptz,
  assigned_to uuid,
  linked_entity_type text check (linked_entity_type in ('inquiry','consultation','payment','refund','invoice','expense')),
  linked_entity_id uuid,
  created_by uuid,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reevizit_operations_task_link_pair check (
    (linked_entity_type is null and linked_entity_id is null) or
    (linked_entity_type is not null and linked_entity_id is not null)
  )
);

create table if not exists public.reevizit_operations_task_activity (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.reevizit_operations_tasks(id) on delete restrict,
  event_type text not null,
  note text,
  metadata jsonb not null default '{}'::jsonb,
  actor_user_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists reevizit_operations_tasks_work_queue_idx
 on public.reevizit_operations_tasks(status,priority,due_at);
create index if not exists reevizit_operations_tasks_assignee_idx
 on public.reevizit_operations_tasks(assigned_to,status,due_at);
create index if not exists reevizit_operations_tasks_link_idx
 on public.reevizit_operations_tasks(linked_entity_type,linked_entity_id);
create index if not exists reevizit_operations_task_activity_idx
 on public.reevizit_operations_task_activity(task_id,created_at desc);

create or replace function public.reevizit_reject_task_activity_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Task activity is immutable' using errcode='55000';
end $$;

drop trigger if exists reevizit_operations_task_activity_immutable on public.reevizit_operations_task_activity;
create trigger reevizit_operations_task_activity_immutable
before update or delete on public.reevizit_operations_task_activity
for each row execute function public.reevizit_reject_task_activity_mutation();

create sequence if not exists public.reevizit_operations_task_ref_seq;

create or replace function public.reevizit_admin_create_operations_task(
  p_title text,p_description text,p_task_type text,p_priority text,p_due_at timestamptz,
  p_assigned_to uuid,p_linked_entity_type text,p_linked_entity_id uuid,p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_task public.reevizit_operations_tasks;
begin
  if length(btrim(coalesce(p_title,''))) not between 3 and 180
    or (p_description is not null and length(p_description)>4000)
    or p_task_type not in ('consultation_followup','payment_followup','refund_review','reconciliation','expense_review','admin','other')
    or p_priority not in ('low','normal','high','urgent')
    or ((p_linked_entity_type is null)<>(p_linked_entity_id is null))
    or (p_linked_entity_type is not null and p_linked_entity_type not in ('inquiry','consultation','payment','refund','invoice','expense')) then
    raise exception 'Invalid operations task details' using errcode='22023';
  end if;
  insert into public.reevizit_operations_tasks(
    task_reference,title,description,task_type,priority,due_at,assigned_to,
    linked_entity_type,linked_entity_id,created_by
  ) values (
    'TASK-'||to_char(now(),'YYYY')||'-'||lpad(nextval('public.reevizit_operations_task_ref_seq')::text,6,'0'),
    btrim(p_title),nullif(btrim(p_description),''),p_task_type,p_priority,p_due_at,p_assigned_to,
    p_linked_entity_type,p_linked_entity_id,p_actor_user_id
  ) returning * into v_task;
  insert into public.reevizit_operations_task_activity(task_id,event_type,note,metadata,actor_user_id)
  values(v_task.id,'task_created',v_task.description,jsonb_build_object('status',v_task.status,'priority',v_task.priority,'assigned_to',v_task.assigned_to),p_actor_user_id);
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('operations_task_created','operations_task',v_task.id::text,jsonb_build_object('task_reference',v_task.task_reference,'task_type',v_task.task_type),p_actor_user_id);
  return to_jsonb(v_task);
end $$;

create or replace function public.reevizit_admin_update_operations_task(
  p_task_id uuid,p_status text,p_priority text,p_due_at timestamptz,
  p_assigned_to uuid,p_note text,p_actor_user_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_task public.reevizit_operations_tasks; v_previous_status text;
begin
  if p_status is not null and p_status not in ('open','in_progress','waiting','completed','cancelled')
    or p_priority is not null and p_priority not in ('low','normal','high','urgent')
    or (p_note is not null and length(p_note)>2000) then
    raise exception 'Invalid task update' using errcode='22023';
  end if;
  select * into v_task from public.reevizit_operations_tasks where id=p_task_id for update;
  if not found then raise exception 'Task not found' using errcode='P0002'; end if;
  v_previous_status:=v_task.status;
  update public.reevizit_operations_tasks set
    status=coalesce(p_status,status),priority=coalesce(p_priority,priority),
    due_at=case when p_due_at is not null then p_due_at else due_at end,
    assigned_to=case when p_assigned_to is not null then p_assigned_to else assigned_to end,
    completed_at=case when p_status='completed' then coalesce(completed_at,now())
                      when p_status in ('open','in_progress','waiting') then null else completed_at end,
    updated_at=now()
  where id=p_task_id returning * into v_task;
  insert into public.reevizit_operations_task_activity(task_id,event_type,note,metadata,actor_user_id)
  values(v_task.id,'task_updated',nullif(btrim(p_note),''),jsonb_build_object(
    'previous_status',v_previous_status,'status',v_task.status,'priority',v_task.priority,
    'assigned_to',v_task.assigned_to,'due_at',v_task.due_at
  ),p_actor_user_id);
  insert into public.reevizit_audit_log(action,entity_type,entity_id,metadata,actor_user_id)
  values('operations_task_updated','operations_task',v_task.id::text,
    jsonb_build_object('previous_status',v_previous_status,'status',v_task.status,'priority',v_task.priority),p_actor_user_id);
  return to_jsonb(v_task);
end $$;

alter table public.reevizit_operations_tasks enable row level security;
alter table public.reevizit_operations_task_activity enable row level security;
revoke all on public.reevizit_operations_tasks,public.reevizit_operations_task_activity from anon,authenticated;
grant all on public.reevizit_operations_tasks,public.reevizit_operations_task_activity to service_role;
revoke all on function public.reevizit_admin_create_operations_task(text,text,text,text,timestamptz,uuid,text,uuid,uuid) from public,anon,authenticated;
revoke all on function public.reevizit_admin_update_operations_task(uuid,text,text,timestamptz,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.reevizit_admin_create_operations_task(text,text,text,text,timestamptz,uuid,text,uuid,uuid) to service_role;
grant execute on function public.reevizit_admin_update_operations_task(uuid,text,text,timestamptz,uuid,text,uuid) to service_role;
grant usage,select on sequence public.reevizit_operations_task_ref_seq to service_role;
