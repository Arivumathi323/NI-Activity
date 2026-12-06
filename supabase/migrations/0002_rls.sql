-- Row Level Security and grants. Deny by default.

-- Supabase grants broad default privileges to anon/authenticated on new objects.
-- Strip them, then grant only what is needed.
revoke all on public.states, public.districts, public.registrations, public.owners, public.audit_log
  from public, anon, authenticated;
revoke all on sequence public.audit_log_id_seq from public, anon, authenticated;

alter table public.states enable row level security;
alter table public.districts enable row level security;
alter table public.registrations enable row level security;
alter table public.owners enable row level security;
alter table public.audit_log enable row level security;

-- (Not FORCE RLS: submit_registration() runs as the table owner and must insert.)

-- Owner check. Requires BOTH a row in owners AND a session that passed TOTP (aal2),
-- so a stolen password alone can never read data, even straight from the API.
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.owners o where o.user_id = auth.uid())
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;

-- Lets the login page tell a non-owner "Access denied" before asking for TOTP.
-- Reveals only the caller's own status.
create or replace function public.owner_status() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.owners o where o.user_id = auth.uid())
$$;

revoke all on function public.is_owner() from public, anon;
revoke all on function public.owner_status() from public, anon;
grant execute on function public.is_owner() to authenticated;
grant execute on function public.owner_status() to authenticated;
revoke all on function public.current_age(smallint, date) from public, anon;
grant execute on function public.current_age(smallint, date) to authenticated;

-- states / districts: public reference data
grant select on public.states, public.districts to anon, authenticated;
drop policy if exists states_read on public.states;
create policy states_read on public.states for select to anon, authenticated using (true);
drop policy if exists districts_read on public.districts;
create policy districts_read on public.districts for select to anon, authenticated using (true);

-- registrations: owners only, read only. No insert/update/delete policy for anyone;
-- the public site inserts only through submit_registration() (0003).
grant select on public.registrations to authenticated;
drop policy if exists registrations_owner_read on public.registrations;
create policy registrations_owner_read on public.registrations
  for select to authenticated using (public.is_owner());

-- owners: read your own row only. Rows are added manually in the SQL editor.
grant select on public.owners to authenticated;
drop policy if exists owners_self_read on public.owners;
create policy owners_self_read on public.owners
  for select to authenticated using (user_id = auth.uid());

-- audit_log: owners insert their own rows and read; nobody updates or deletes.
grant select, insert on public.audit_log to authenticated;
grant usage on sequence public.audit_log_id_seq to authenticated;
drop policy if exists audit_owner_read on public.audit_log;
create policy audit_owner_read on public.audit_log
  for select to authenticated using (public.is_owner());
drop policy if exists audit_owner_insert on public.audit_log;
-- login events are written right after TOTP, so aal2 is already present.
create policy audit_owner_insert on public.audit_log
  for insert to authenticated with check (actor = auth.uid() and public.is_owner());
