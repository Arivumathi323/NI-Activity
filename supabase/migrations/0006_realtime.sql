-- Live feed. Realtime evaluates RLS per subscriber, so only owners (aal2) get events.
do $$ begin
  alter publication supabase_realtime add table public.registrations;
exception when duplicate_object then null; end $$;
