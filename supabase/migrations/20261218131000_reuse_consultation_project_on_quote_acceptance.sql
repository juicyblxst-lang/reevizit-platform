-- Reuse the consultation project when an accepted quote is converted.
do $migration$
declare
  v_definition text;
  v_old text := $old$
 if exists(select 1 from public.reevizit_projects where quote_id=p_quote_id)
 then raise exception 'A project already exists for this quote' using errcode='23505'; end if;
 $old$;
  v_new text := $new$
 select * into v_project from public.reevizit_projects where quote_id=p_quote_id for update;
 if found then
   return to_jsonb(v_project);
 end if;
 if length(btrim(p_title)) not between 2 and 200 then
   raise exception 'Invalid project title' using errcode='22023';
 end if;
 select * into v_project from public.reevizit_projects
 where inquiry_id=v_quote.inquiry_id and consultation_id is not null
 for update;
 if found then
   update public.reevizit_projects
   set quote_id=p_quote_id,title=btrim(p_title),target_date=p_target_date,updated_at=now()
   where id=v_project.id returning * into v_project;
   insert into public.reevizit_project_activity(project_id,event_type,note)
   values(v_project.id,'accepted_quote_attached','Accepted quote attached to the existing consultation project.');
   return to_jsonb(v_project);
 end if;
 $new$;
begin
 v_definition:=pg_get_functiondef(
   'public.reevizit_admin_create_project_from_quote(uuid,text,date,uuid)'::regprocedure
 );
 if position(v_old in v_definition)=0 then
   raise exception 'Quote-to-project duplicate guard was not found; migration aborted';
 end if;
 v_definition:=replace(v_definition,v_old,v_new);
 execute v_definition;
end
$migration$;
