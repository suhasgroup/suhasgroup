grant select on table public.o5_factory_directory to authenticated;
drop policy if exists o5_factory_authenticated_read on public.o5_factory_directory;
create policy o5_factory_authenticated_read on public.o5_factory_directory for select to authenticated using (true);
create index if not exists o5_factory_directory_factory_name_idx on public.o5_factory_directory (factory_name);
