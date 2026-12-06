-- The ONLY write path for the public site.
-- Called by apps/register's server route with the anon key. It re-validates everything,
-- never returns existing data, and requires a gate secret that only the register
-- server knows, so the anon key alone (which is visible on the dashboard's login page)
-- cannot be used to bypass Turnstile and the rate limit.
--
-- Set the gate secret once (SQL editor), using the same value as REGISTER_GATE_SECRET:
--   insert into private.app_config (key, value)
--   values ('register_gate_sha256', encode(extensions.digest('<secret>', 'sha256'), 'hex'))
--   on conflict (key) do update set value = excluded.value;

create or replace function public.submit_registration(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_qual text := payload ->> 'qualification';
  v_title text := payload ->> 'title';
  v_gender text := payload ->> 'gender';
  v_service text := payload ->> 'service_type';
  v_service_other text;
  v_regno text;
  v_name text;
  v_age int;
  v_digits text;
  v_phone text;
  v_email text;
  v_state smallint;
  v_district int;
  v_taluk text;
  v_photo text := payload ->> 'photo_path';
  v_code text;
  v_constraint text;
begin
  if jsonb_typeof(payload) is distinct from 'object' then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', '_form');
  end if;

  -- gate: only the register server knows this secret
  if not exists (
    select 1 from private.app_config c
    where c.key = 'register_gate_sha256'
      and c.value = encode(extensions.digest(coalesce(payload ->> 'gate', ''), 'sha256'), 'hex')
  ) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;

  -- enums
  if v_qual is null or not (v_qual = any (enum_range(null::public.qualification_t)::text[])) then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'qualification');
  end if;
  if v_title is null or not (v_title = any (enum_range(null::public.title_t)::text[])) then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'title');
  end if;
  if v_gender is null or not (v_gender = any (enum_range(null::public.gender_t)::text[])) then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'gender');
  end if;

  -- service
  if v_qual in ('ug_student', 'pg_student', 'volunteer') then
    v_service := 'not_applicable';
    v_service_other := null;
  else
    if v_service is null or v_service not in ('state_govt', 'central_govt', 'others') then
      return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'service_type');
    end if;
    if v_service = 'others' then
      v_service_other := regexp_replace(btrim(coalesce(payload ->> 'service_other', '')), '\s+', ' ', 'g');
      if char_length(v_service_other) not between 3 and 100 then
        return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'service_other');
      end if;
    else
      v_service_other := null;
    end if;
  end if;

  -- register number
  v_regno := upper(regexp_replace(normalize(coalesce(payload ->> 'register_number', ''), NFC), '\s', '', 'g'));
  if v_regno !~ '^[A-Z0-9/-]{3,30}$' then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'register_number');
  end if;

  -- name
  v_name := regexp_replace(btrim(normalize(coalesce(payload ->> 'full_name', ''), NFC)), '\s+', ' ', 'g');
  if char_length(v_name) not between 2 and 100 or v_name ~ '[0-9<>{}@#$%^*=+\\|;:"!?_~`\[\]]' then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'full_name');
  end if;

  -- age: 18+ only (DPDP Act 2023; REVISIT before allowing minors)
  if coalesce(payload ->> 'age', '') !~ '^[0-9]{1,3}$' then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'age');
  end if;
  v_age := (payload ->> 'age')::int;
  if v_age < 18 or v_age > 90 then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'age');
  end if;

  -- phone -> E.164
  v_digits := regexp_replace(coalesce(payload ->> 'phone', ''), '\D', '', 'g');
  if char_length(v_digits) = 12 and left(v_digits, 2) = '91' then v_digits := substr(v_digits, 3); end if;
  if char_length(v_digits) = 11 and left(v_digits, 1) = '0' then v_digits := substr(v_digits, 2); end if;
  if v_digits !~ '^[6-9][0-9]{9}$' then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'phone');
  end if;
  v_phone := '+91' || v_digits;

  -- email
  v_email := lower(btrim(coalesce(payload ->> 'work_email', '')));
  if char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'work_email');
  end if;

  -- address: district must belong to state
  if coalesce(payload ->> 'state_id', '') !~ '^[0-9]{1,4}$' or coalesce(payload ->> 'district_id', '') !~ '^[0-9]{1,6}$' then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'district_id');
  end if;
  v_state := (payload ->> 'state_id')::smallint;
  v_district := (payload ->> 'district_id')::int;
  if not exists (select 1 from public.districts d where d.id = v_district and d.state_id = v_state) then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'district_id');
  end if;

  v_taluk := initcap(regexp_replace(btrim(normalize(coalesce(payload ->> 'taluk_village', ''), NFC)), '\s+', ' ', 'g'));
  if char_length(v_taluk) not between 2 and 80 or v_taluk ~ '[<>{}@#$%^*=+\\|;:"!?_~`\[\]]' then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'taluk_village');
  end if;

  -- consent
  if (payload -> 'consent_given') is distinct from 'true'::jsonb or payload ->> 'consent_version' is distinct from 'v1' then
    return jsonb_build_object('ok', false, 'code', 'VALIDATION', 'field', 'consent_given');
  end if;

  -- photo: our own path format, really uploaded in the last 30 min, not linked yet
  if coalesce(v_photo, '') !~ '^pending/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$' then
    return jsonb_build_object('ok', false, 'code', 'PHOTO');
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'profile-photos' and o.name = v_photo and o.created_at > now() - interval '30 minutes'
  ) then
    return jsonb_build_object('ok', false, 'code', 'PHOTO');
  end if;
  if exists (select 1 from public.registrations r where r.photo_path = v_photo) then
    return jsonb_build_object('ok', false, 'code', 'PHOTO');
  end if;

  -- duplicates: say which field, never reveal the existing record
  if exists (select 1 from public.registrations r where r.phone = v_phone) then
    return jsonb_build_object('ok', false, 'code', 'ALREADY_REGISTERED', 'field', 'phone');
  end if;
  if exists (select 1 from public.registrations r where r.work_email = v_email::extensions.citext) then
    return jsonb_build_object('ok', false, 'code', 'ALREADY_REGISTERED', 'field', 'email');
  end if;
  if exists (select 1 from public.registrations r where r.register_number = v_regno) then
    return jsonb_build_object('ok', false, 'code', 'ALREADY_REGISTERED', 'field', 'register_number');
  end if;

  for attempt in 1..5 loop
    v_code := private.gen_reg_code();
    begin
      insert into public.registrations (
        reg_code, register_number, full_name, age, phone, title, gender, qualification,
        work_email, service_type, service_other, state_id, district_id, taluk_village,
        photo_path, consent_given, consent_version, consent_at, is_demo
      ) values (
        v_code, v_regno, v_name, v_age, v_phone, v_title::public.title_t, v_gender::public.gender_t,
        v_qual::public.qualification_t, v_email, v_service::public.service_type_t, v_service_other,
        v_state, v_district, v_taluk, v_photo, true, 'v1', now(), false
      );
      return jsonb_build_object('ok', true, 'reg_code', v_code);
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint like '%reg_code%' then
        continue; -- extremely rare collision, try another code
      elsif v_constraint like '%phone%' then
        return jsonb_build_object('ok', false, 'code', 'ALREADY_REGISTERED', 'field', 'phone');
      elsif v_constraint like '%email%' then
        return jsonb_build_object('ok', false, 'code', 'ALREADY_REGISTERED', 'field', 'email');
      elsif v_constraint like '%register_number%' then
        return jsonb_build_object('ok', false, 'code', 'ALREADY_REGISTERED', 'field', 'register_number');
      else
        return jsonb_build_object('ok', false, 'code', 'PHOTO');
      end if;
    end;
  end loop;
  return jsonb_build_object('ok', false, 'code', 'SERVER');
end
$$;

revoke all on function public.submit_registration(jsonb) from public, authenticated;
grant execute on function public.submit_registration(jsonb) to anon;
