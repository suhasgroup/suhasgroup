-- Durable SUHAS Messenger call invitations for background Web Push wake-up.
create table if not exists public.suhas_call_invites (
  call_id uuid primary key,
  caller_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid null references public.suhas_conversations(id) on delete set null,
  is_video boolean not null default false,
  status text not null default 'ringing'
    check (status in ('ringing','accepted','rejected','busy','cancelled','expired','completed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '45 seconds'),
  updated_at timestamptz not null default now(),
  constraint suhas_call_invites_distinct_users check (caller_id <> recipient_id)
);

create index if not exists suhas_call_invites_recipient_pending_idx
  on public.suhas_call_invites (recipient_id, status, expires_at desc);

alter table public.suhas_call_invites enable row level security;
grant select on public.suhas_call_invites to authenticated;
grant insert (call_id, caller_id, recipient_id, conversation_id, is_video, status)
  on public.suhas_call_invites to authenticated;
grant update (status, updated_at) on public.suhas_call_invites to authenticated;

drop policy if exists "Participants read their call invites" on public.suhas_call_invites;
create policy "Participants read their call invites"
  on public.suhas_call_invites for select to authenticated
  using (auth.uid() = caller_id or auth.uid() = recipient_id);

drop policy if exists "Conversation members create call invites" on public.suhas_call_invites;
create policy "Conversation members create call invites"
  on public.suhas_call_invites for insert to authenticated
  with check (
    auth.uid() = caller_id
    and caller_id <> recipient_id
    and conversation_id is not null
    and exists (
      select 1
      from public.suhas_conversation_members a
      join public.suhas_conversation_members b
        on b.conversation_id = a.conversation_id
      where a.conversation_id = suhas_call_invites.conversation_id
        and a.user_id = auth.uid()
        and b.user_id = suhas_call_invites.recipient_id
    )
  );

drop policy if exists "Participants update call status" on public.suhas_call_invites;
create policy "Participants update call status"
  on public.suhas_call_invites for update to authenticated
  using (auth.uid() = caller_id or auth.uid() = recipient_id)
  with check (auth.uid() = caller_id or auth.uid() = recipient_id);
