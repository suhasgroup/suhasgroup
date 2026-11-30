-- Deliver incoming call invites instantly via Realtime (RLS still limits rows to caller/recipient).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='suhas_call_invites') then
    alter publication supabase_realtime add table public.suhas_call_invites;
  end if;
end $$;
alter table public.suhas_call_invites replica identity full;
