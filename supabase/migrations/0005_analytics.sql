-- Read-only analytics used by the dashboard and the AI tools.
-- All SECURITY INVOKER: they run with the caller's session, so RLS still applies,
-- and each one also refuses non-owners explicitly.
--
-- Filter object f (all keys optional):
--   state_id, district_id, taluk_village (exact, case-insensitive), taluk_contains,
--   qualifications (array of enum text), service_type, gender, age_min, age_max,
--   since (timestamptz), search (name or register number contains), is_demo (bool)

create or replace function private.like_escape(s text) returns text
language sql immutable set search_path = '' as $$
  select replace(replace(replace(s, '\', '\\'), '%', '\%'), '_', '\_')
$$;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.like_escape(text) to authenticated;

create or replace function public.reg_filter(f jsonb default '{}'::jsonb)
returns setof public.registrations
language sql stable security invoker set search_path = '' as $$
  select r.*
  from public.registrations r
  where public.is_owner()
    and (f ->> 'state_id' is null or r.state_id = (f ->> 'state_id')::smallint)
    and (f ->> 'district_id' is null or r.district_id = (f ->> 'district_id')::int)
    and (f ->> 'taluk_village' is null or lower(r.taluk_village) = lower(f ->> 'taluk_village'))
    and (f ->> 'taluk_contains' is null
         or r.taluk_village ilike '%' || private.like_escape(f ->> 'taluk_contains') || '%')
    and (jsonb_typeof(f -> 'qualifications') is distinct from 'array'
         or r.qualification::text in (select jsonb_array_elements_text(f -> 'qualifications')))
    and (f ->> 'service_type' is null or r.service_type::text = f ->> 'service_type')
    and (f ->> 'gender' is null or r.gender::text = f ->> 'gender')
    and (f ->> 'age_min' is null or public.current_age(r.age, r.age_recorded_on) >= (f ->> 'age_min')::int)
    and (f ->> 'age_max' is null or public.current_age(r.age, r.age_recorded_on) <= (f ->> 'age_max')::int)
    and (f ->> 'since' is null or r.created_at >= (f ->> 'since')::timestamptz)
    and (f ->> 'is_demo' is null or r.is_demo = (f ->> 'is_demo')::boolean)
    and (f ->> 'search' is null
         or r.full_name ilike '%' || private.like_escape(f ->> 'search') || '%'
         or r.register_number ilike '%' || private.like_escape(upper(f ->> 'search')) || '%')
$$;

create or replace function public.count_by(dim text, f jsonb default '{}'::jsonb)
returns table (key text, label text, n bigint)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not public.is_owner() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if dim = 'state' then
    return query select s.id::text, s.name, count(*)
      from public.reg_filter(f) r join public.states s on s.id = r.state_id
      group by s.id, s.name order by 3 desc, 2;
  elsif dim = 'district' then
    return query select d.id::text, d.name, count(*)
      from public.reg_filter(f) r join public.districts d on d.id = r.district_id
      group by d.id, d.name order by 3 desc, 2;
  elsif dim = 'district_qualification' then
    return query select d.id::text || '|' || r.qualification::text, d.name, count(*)
      from public.reg_filter(f) r join public.districts d on d.id = r.district_id
      group by d.id, d.name, r.qualification order by 2;
  elsif dim = 'taluk' then
    return query select lower(r.taluk_village), min(r.taluk_village), count(*)
      from public.reg_filter(f) r
      group by lower(r.taluk_village) order by 3 desc, 2;
  elsif dim = 'qualification' then
    return query select r.qualification::text, r.qualification::text, count(*)
      from public.reg_filter(f) r group by r.qualification order by 3 desc;
  elsif dim = 'service_type' then
    return query select r.service_type::text, r.service_type::text, count(*)
      from public.reg_filter(f) r group by r.service_type order by 3 desc;
  elsif dim = 'gender' then
    return query select r.gender::text, r.gender::text, count(*)
      from public.reg_filter(f) r group by r.gender order by 3 desc;
  elsif dim = 'age_group' then
    return query
      with g as (
        select case
          when a < 25 then '18-24' when a < 35 then '25-34' when a < 45 then '35-44'
          when a < 55 then '45-54' else '55+' end as grp
        from (select public.current_age(r.age, r.age_recorded_on) as a from public.reg_filter(f) r) x
      )
      select grp, grp, count(*) from g group by grp order by 1;
  elsif dim = 'day' then
    return query select to_char((r.created_at at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD') as k,
        to_char((r.created_at at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD'), count(*)
      from public.reg_filter(f) r group by 1 order by 1;
  else
    raise exception 'unknown dimension' using errcode = '22023';
  end if;
end $$;

-- Totals for KPI cards. "Today" is the calendar day in India (IST).
create or replace function public.reg_summary(f jsonb default '{}'::jsonb)
returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  today_start timestamptz := ((now() at time zone 'Asia/Kolkata')::date)::timestamp at time zone 'Asia/Kolkata';
  result jsonb;
begin
  if not public.is_owner() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'total', count(*),
    'today', count(*) filter (where r.created_at >= today_start),
    'last_7_days', count(*) filter (where r.created_at >= today_start - interval '6 days'),
    'states', count(distinct r.state_id),
    'districts', count(distinct r.district_id),
    'demo', count(*) filter (where r.is_demo)
  ) into result
  from public.reg_filter(f) r;
  return result;
end $$;

revoke all on function public.reg_filter(jsonb) from public, anon;
revoke all on function public.count_by(text, jsonb) from public, anon;
revoke all on function public.reg_summary(jsonb) from public, anon;
grant execute on function public.reg_filter(jsonb) to authenticated;
grant execute on function public.count_by(text, jsonb) to authenticated;
grant execute on function public.reg_summary(jsonb) to authenticated;
