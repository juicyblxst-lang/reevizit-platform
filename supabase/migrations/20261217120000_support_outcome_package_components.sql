-- Treat package components as internal delivery records, not separately published catalogue items.
-- Package-level prices remain authoritative for consultation checkout and inquiry snapshots.
begin;

do $migration$
declare
  v_checkout text;
  v_inquiry text;
  v_old text;
begin
  v_checkout := pg_get_functiondef(
    'public.reevizit_public_create_consultation_checkout(text,text,text,uuid[],uuid[],text,boolean,text)'::regprocedure
  );

  v_old := $old$
  if exists (
    select 1
    from public.reevizit_catalogue_package_services ps
    join public.reevizit_catalogue_services s on s.id=ps.service_id
    where ps.package_id=any(v_packages)
      and (s.status<>'published' or s.published_at>now())
  ) then
    raise exception 'A selected package contains an unavailable service' using errcode='22023';
  end if;
$old$;

  if position(v_old in v_checkout)=0 then
    raise exception 'Expected package-component availability guard was not found; migration stopped safely.';
  end if;

  v_checkout := replace(v_checkout, v_old, $new$
  if exists (
    select 1
    from public.reevizit_catalogue_package_services ps
    left join public.reevizit_catalogue_services s on s.id=ps.service_id
    where ps.package_id=any(v_packages) and s.id is null
  ) then
    raise exception 'A selected package references a missing delivery component' using errcode='22023';
  end if;
$new$);

  execute v_checkout;

  v_inquiry := pg_get_functiondef(
    'public.reevizit_submit_inquiry(text,text,text,text,uuid[],uuid[])'::regprocedure
  );

  v_old := $old$    where s.id = any(p_service_ids) and s.status = 'published' and s.published_at <= now();$old$;
  if position(v_old in v_inquiry)=0 then
    raise exception 'Expected inquiry service validation was not found; migration stopped safely.';
  end if;
  v_inquiry := replace(v_inquiry, v_old, $new$    where s.id = any(p_service_ids)
      and not exists (
        select 1
        from public.reevizit_catalogue_package_services ps
        where ps.package_id = any(coalesce(p_package_ids, '{}'::uuid[]))
          and ps.service_id = s.id
      )
      and s.status = 'published' and s.published_at <= now();$new$);

  v_old := $old$      when count(ps.service_id) > 0
       and count(s.indicative_price_min) = count(ps.service_id)
       and count(s.indicative_price_max) = count(ps.service_id)
       and count(distinct s.indicative_price_currency) = 1
      then round(sum(s.indicative_price_min) * (1 - coalesce(p.discount_percent, 0) / 100), 2)
      else p.indicative_price_min
    end,$old$;
  if position(v_old in v_inquiry)=0 then
    raise exception 'Expected package price snapshot expression was not found; migration stopped safely.';
  end if;
  v_inquiry := replace(v_inquiry, v_old, $new$      when p.indicative_price_min is not null then p.indicative_price_min
      when count(ps.service_id) > 0
       and count(s.indicative_price_min) = count(ps.service_id)
       and count(s.indicative_price_max) = count(ps.service_id)
       and count(distinct s.indicative_price_currency) = 1
      then round(sum(s.indicative_price_min) * (1 - coalesce(p.discount_percent, 0) / 100), 2)
      else null
    end,$new$);

  v_old := $old$      when count(ps.service_id) > 0
       and count(s.indicative_price_min) = count(ps.service_id)
       and count(s.indicative_price_max) = count(ps.service_id)
       and count(distinct s.indicative_price_currency) = 1
      then min(s.indicative_price_currency)
      else p.indicative_price_currency
    end$old$;
  if position(v_old in v_inquiry)=0 then
    raise exception 'Expected package currency snapshot expression was not found; migration stopped safely.';
  end if;
  v_inquiry := replace(v_inquiry, v_old, $new$      when p.indicative_price_min is not null then p.indicative_price_currency
      when count(ps.service_id) > 0
       and count(s.indicative_price_min) = count(ps.service_id)
       and count(s.indicative_price_max) = count(ps.service_id)
       and count(distinct s.indicative_price_currency) = 1
      then min(s.indicative_price_currency)
      else null
    end$new$);

  execute v_inquiry;
end
$migration$;

commit;
