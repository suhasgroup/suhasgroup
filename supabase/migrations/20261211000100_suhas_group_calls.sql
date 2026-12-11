
-- SUHAS Messenger group audio/video calls (mesh WebRTC, max 8 participants).
create table if not exists public.suhas_group_calls (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  is_video boolean not null default false,
  status text not null default 'ringing' check (status in ('ringing','active','ended')),
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists suhas_group_calls_created_at_idx on public.suhas_group_calls(created_at desc);
create table if not exists public.suhas_group_call_participants (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.suhas_group_calls(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'invited' check (status in ('invited','accepted','declined','left')),
  joined_at timestamptz,
  updated_at timestamptz not null default now(),
  unique(call_id,user_id)
);
create index if not exists suhas_group_call_participants_user_idx on public.suhas_group_call_participants(user_id,status);
create index if not exists suhas_group_call_participants_call_idx on public.suhas_group_call_participants(call_id,status);

create or replace function public.enforce_suhas_group_call_limit()
returns trigger language plpgsql security definer set search_path=public
as $$
declare participant_count integer;
begin
  perform 1 from public.suhas_group_calls where id=new.call_id for update;
  select count(*) into participant_count from public.suhas_group_call_participants
    where call_id=new.call_id and status <> 'declined';
  if participant_count >= 8 then
    raise exception 'A SUHAS group call supports up to 8 participants including the host';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_suhas_group_call_limit() from public, anon, authenticated;
drop trigger if exists suhas_group_call_limit on public.suhas_group_call_participants;
create trigger suhas_group_call_limit before insert on public.suhas_group_call_participants
for each row execute function public.enforce_suhas_group_call_limit();

create or replace function private.is_suhas_group_call_participant(p_call_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.suhas_group_call_participants p where p.call_id=p_call_id and p.user_id=auth.uid()) $$;
create or replace function private.is_suhas_group_call_creator(p_call_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.suhas_group_calls c where c.id=p_call_id and c.created_by=auth.uid()) $$;
revoke all on function private.is_suhas_group_call_participant(uuid) from public, anon;
revoke all on function private.is_suhas_group_call_creator(uuid) from public, anon;
grant execute on function private.is_suhas_group_call_participant(uuid) to authenticated, service_role;
grant execute on function private.is_suhas_group_call_creator(uuid) to authenticated, service_role;

alter table public.suhas_group_calls enable row level security;
alter table public.suhas_group_call_participants enable row level security;
drop policy if exists "Group call participants can read their calls" on public.suhas_group_calls;
create policy "Group call participants can read their calls" on public.suhas_group_calls
for select to authenticated using (private.is_suhas_group_call_participant(id));
drop policy if exists "Authenticated users create group calls" on public.suhas_group_calls;
create policy "Authenticated users create group calls" on public.suhas_group_calls
for insert to authenticated with check (created_by=auth.uid());
drop policy if exists "Group call creator or participant ends call" on public.suhas_group_calls;
create policy "Group call creator or participant ends call" on public.suhas_group_calls
for update to authenticated using (created_by=auth.uid() or private.is_suhas_group_call_participant(id))
with check (created_by=auth.uid() or private.is_suhas_group_call_participant(id));
drop policy if exists "Group call members can view participants" on public.suhas_group_call_participants;
create policy "Group call members can view participants" on public.suhas_group_call_participants
for select to authenticated using (user_id=auth.uid() or private.is_suhas_group_call_participant(call_id));
drop policy if exists "Call creator adds participants" on public.suhas_group_call_participants;
create policy "Call creator adds participants" on public.suhas_group_call_participants
for insert to authenticated with check (private.is_suhas_group_call_creator(call_id));
drop policy if exists "Participants update own status or creator manages" on public.suhas_group_call_participants;
create policy "Participants update own status or creator manages" on public.suhas_group_call_participants
for update to authenticated using (user_id=auth.uid() or private.is_suhas_group_call_creator(call_id))
with check (user_id=auth.uid() or private.is_suhas_group_call_creator(call_id));

do $$
begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='suhas_group_call_participants') then
    alter publication supabase_realtime add table public.suhas_group_call_participants;
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='suhas_group_calls') then
    alter publication supabase_realtime add table public.suhas_group_calls;
  end if;
end $$;
