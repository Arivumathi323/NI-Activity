-- Removes every demo registration. Run in the Supabase SQL editor BEFORE the real launch.
-- Demo rows have no stored photos (photo_path = 'demo/placeholder'), so nothing to delete in Storage.
begin;
  select count(*) as demo_rows_to_delete from public.registrations where is_demo = true;
  delete from public.registrations where is_demo = true;
  select count(*) as demo_rows_left from public.registrations where is_demo = true;
commit;
