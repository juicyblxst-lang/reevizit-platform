-- Reuse the consultation project when an accepted quote is converted.
do $migration$
declare
  v_definition text;
  v_pattern text := E'if exists\\s*\\(select 1 from public\\.reevizit_projects where quote_id=p_quote_id\\)\\s*then raise exception ''A project already exists for this quote'' using errcode=''23505''; end if;';
  v_replacement text := $replacement$
 select * into v_project from public.reevizit_projects where quote_id=p_quote_id for update;
 if found then
   return to_jsonb(v_project);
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
 $replacement$;
begin
 v_definition:=pg_get_functiondef(
   'public.reevizit_admin_create_project_from_quote(uuid,text,date,uuid)'::regprocedure
 );
 v_definition:=regexp_replace(v_definition,v_pattern,v_replacement,'i');
 if position('accepted_quote_attached' in v_definition)=0 then
   raise exception 'Quote-to-project lifecycle replacement failed; migration aborted';
 end if;
 execute v_definition;
end
$migration$;
