-- Live updates between devices rely on Realtime for every vault table; only
-- activity_log was enabled before. Safe to run more than once.
do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'documents', 'folders', 'kits'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
