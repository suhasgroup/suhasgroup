create table if not exists public.suhas_android_push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  fcm_token text not null unique,
  platform text not null default 'android' check (platform = 'android'),
  app_id text not null default 'com.suhasgroup.app',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists suhas_android_push_tokens_user_id_idx
  on public.suhas_android_push_tokens(user_id);
alter table public.suhas_android_push_tokens enable row level security;
drop policy if exists "Users manage own Android push tokens" on public.suhas_android_push_tokens;
create policy "Users manage own Android push tokens"
  on public.suhas_android_push_tokens
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
grant select, insert, update, delete on public.suhas_android_push_tokens to authenticated;
