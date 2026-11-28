-- Allow social crawlers to read ONLY public SUHAS NET posts for Open Graph previews.
-- Authenticated audience rules remain unchanged for signed-in users.
grant select on table public.suhas_posts to anon;
drop policy if exists "Anonymous share previews read public posts" on public.suhas_posts;
create policy "Anonymous share previews read public posts"
on public.suhas_posts
for select
to anon
using (audience = 'public');
