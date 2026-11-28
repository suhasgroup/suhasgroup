create table if not exists public.sn_saved_jobs(
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id bigint not null references public.sn_jobs(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(user_id,job_id));
alter table public.sn_saved_jobs enable row level security;
revoke all on public.sn_saved_jobs from anon;
grant select,insert,delete on public.sn_saved_jobs to authenticated;
create policy "own saved member jobs" on public.sn_saved_jobs for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
