-- Durable identity and post mapping for the one-time Suhas Net -> shared SUHAS GROUP migration.
-- Source project remains intact; this table stores only IDs and a one-way email match key.
create schema if not exists private;

create table if not exists private.suhas_net_user_map (
  source_user_id uuid primary key,
  shared_user_id uuid not null references auth.users(id) on delete cascade,
  email_key text not null unique,
  linked_at timestamptz not null default now()
);

create table if not exists private.suhas_net_post_map (
  source_post_id uuid primary key,
  shared_post_id bigint not null references public.suhas_posts(id) on delete cascade,
  migrated_at timestamptz not null default now()
);

revoke all on private.suhas_net_user_map from anon, authenticated;
revoke all on private.suhas_net_post_map from anon, authenticated;
