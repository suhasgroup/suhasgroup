-- SUHAS Net: enable Realtime delivery for recommendation badge updates.
-- RLS is already enabled and policies restrict visibility to visible, authored, or received recommendations.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'sn_recommendations'
     ) then
    alter publication supabase_realtime add table public.sn_recommendations;
  end if;
end
$$;
