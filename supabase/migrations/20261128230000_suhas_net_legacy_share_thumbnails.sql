-- Backfill share-preview thumbnails for older public SUHAS NET video posts.
-- Thumbnails are stored in the existing public media bucket under the uploader's own folder.
create table if not exists public.suhas_net_share_previews (
  post_id bigint primary key references public.suhas_posts(id) on delete cascade,
  thumbnail_path text not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint suhas_net_share_preview_path_owner
    check (split_part(thumbnail_path, '/', 1) = created_by::text)
);

alter table public.suhas_net_share_previews enable row level security;

grant select on table public.suhas_net_share_previews to anon, authenticated;
grant insert on table public.suhas_net_share_previews to authenticated;

drop policy if exists "Public posts share thumbnails are readable" on public.suhas_net_share_previews;
create policy "Public posts share thumbnails are readable"
on public.suhas_net_share_previews
for select
to anon, authenticated
using (
  exists (
    select 1 from public.suhas_posts p
    where p.id = post_id and p.audience = 'public'
  )
);

drop policy if exists "Members attach thumbnails to public posts" on public.suhas_net_share_previews;
create policy "Members attach thumbnails to public posts"
on public.suhas_net_share_previews
for insert
to authenticated
with check (
  created_by = (select auth.uid())
  and exists (
    select 1 from public.suhas_posts p
    where p.id = post_id and p.audience = 'public'
  )
);
