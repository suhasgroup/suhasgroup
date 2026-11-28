-- Suhas Net (LinkedIn-style) additive features. No existing data is changed or dropped.
alter table public.suhas_public_profiles
  add column if not exists headline text check (headline is null or char_length(headline)<=220),
  add column if not exists open_to_work boolean not null default false,
  add column if not exists open_to_roles text check (open_to_roles is null or char_length(open_to_roles)<=300),
  add column if not exists website text check (website is null or char_length(website)<=300),
  add column if not exists industry text check (industry is null or char_length(industry)<=120);

-- Owner-managed profile sections -------------------------------------------------
create table if not exists public.sn_experiences(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  company text not null check (char_length(company) between 1 and 160),
  location text check (location is null or char_length(location)<=160),
  start_date date, end_date date,
  description text check (description is null or char_length(description)<=3000),
  created_at timestamptz not null default now());
create table if not exists public.sn_educations(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  school text not null check (char_length(school) between 1 and 160),
  degree text check (degree is null or char_length(degree)<=160),
  field text check (field is null or char_length(field)<=160),
  start_year int, end_year int,
  created_at timestamptz not null default now());
create table if not exists public.sn_certifications(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  issuer text check (issuer is null or char_length(issuer)<=160),
  year int, url text check (url is null or char_length(url)<=400),
  created_at timestamptz not null default now());
create table if not exists public.sn_endorsements(
  id bigint generated always as identity primary key,
  profile_id uuid not null references auth.users(id) on delete cascade,
  endorser_id uuid not null references auth.users(id) on delete cascade,
  skill text not null check (char_length(skill) between 1 and 80),
  created_at timestamptz not null default now(),
  unique(profile_id,endorser_id,skill), check (profile_id<>endorser_id));
create table if not exists public.sn_recommendations(
  id bigint generated always as identity primary key,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  relationship text check (relationship is null or char_length(relationship)<=120),
  body text not null check (char_length(body) between 10 and 3000),
  status text not null default 'pending' check (status in ('pending','visible','hidden')),
  created_at timestamptz not null default now(),
  check (recipient_id<>author_id));
-- Companies, jobs, applications ---------------------------------------------------
create table if not exists public.sn_companies(
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  tagline text check (tagline is null or char_length(tagline)<=220),
  about text check (about is null or char_length(about)<=5000),
  industry text check (industry is null or char_length(industry)<=120),
  size text check (size is null or char_length(size)<=40),
  website text check (website is null or char_length(website)<=300),
  location text check (location is null or char_length(location)<=160),
  logo_url text, created_at timestamptz not null default now());
create table if not exists public.sn_company_follows(
  company_id bigint not null references public.sn_companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(company_id,user_id));
create table if not exists public.sn_jobs(
  id bigint generated always as identity primary key,
  posted_by uuid not null references auth.users(id) on delete cascade,
  company_id bigint references public.sn_companies(id) on delete set null,
  title text not null check (char_length(title) between 3 and 160),
  company_name text not null check (char_length(company_name) between 2 and 160),
  location text check (location is null or char_length(location)<=160),
  job_type text check (job_type is null or char_length(job_type)<=40),
  work_mode text check (work_mode is null or char_length(work_mode)<=40),
  salary text check (salary is null or char_length(salary)<=80),
  description text check (description is null or char_length(description)<=8000),
  apply_url text check (apply_url is null or char_length(apply_url)<=500),
  status text not null default 'published' check (status in ('published','closed')),
  created_at timestamptz not null default now());
create table if not exists public.sn_job_applications(
  id bigint generated always as identity primary key,
  job_id bigint not null references public.sn_jobs(id) on delete cascade,
  applicant_id uuid not null references auth.users(id) on delete cascade,
  cover_note text check (cover_note is null or char_length(cover_note)<=3000),
  status text not null default 'submitted' check (status in ('submitted','viewed','shortlisted','rejected')),
  created_at timestamptz not null default now(), unique(job_id,applicant_id));
-- Engagement ------------------------------------------------------------------------
create table if not exists public.sn_post_reactions(
  post_id bigint not null references public.suhas_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('like','celebrate','support','love','insightful','funny')),
  created_at timestamptz not null default now(), primary key(post_id,user_id));
create table if not exists public.sn_poll_votes(
  post_id bigint not null references public.suhas_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  option_idx int not null check (option_idx between 0 and 5),
  created_at timestamptz not null default now(), primary key(post_id,user_id));
create table if not exists public.sn_profile_views(
  id bigint generated always as identity primary key,
  profile_id uuid not null references auth.users(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), check (profile_id<>viewer_id));
create index if not exists sn_profile_views_profile_idx on public.sn_profile_views(profile_id,created_at desc);
create table if not exists public.sn_events(
  id bigint generated always as identity primary key,
  organizer_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 160),
  description text check (description is null or char_length(description)<=4000),
  starts_at timestamptz not null, location text check (location is null or char_length(location)<=200),
  online_url text check (online_url is null or char_length(online_url)<=400),
  created_at timestamptz not null default now());
create table if not exists public.sn_event_attendees(
  event_id bigint not null references public.sn_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(event_id,user_id));
create table if not exists public.sn_job_alerts(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  keywords text not null check (char_length(keywords) between 2 and 120),
  location text check (location is null or char_length(location)<=120),
  created_at timestamptz not null default now());

-- RLS ---------------------------------------------------------------------------------
do $$ declare t text; begin
 foreach t in array array['sn_experiences','sn_educations','sn_certifications','sn_endorsements','sn_recommendations','sn_companies','sn_company_follows','sn_jobs','sn_job_applications','sn_post_reactions','sn_poll_votes','sn_profile_views','sn_events','sn_event_attendees','sn_job_alerts'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon',t);
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 end loop; end $$;

-- owner sections: everyone signed in can read, only owner writes
do $$ declare t text; begin
 foreach t in array array['sn_experiences','sn_educations','sn_certifications'] loop
  execute format('create policy "read %1$s" on public.%1$I for select to authenticated using (true)',t);
  execute format('create policy "own insert %1$s" on public.%1$I for insert to authenticated with check ((select auth.uid())=user_id)',t);
  execute format('create policy "own update %1$s" on public.%1$I for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id)',t);
  execute format('create policy "own delete %1$s" on public.%1$I for delete to authenticated using ((select auth.uid())=user_id)',t);
 end loop; end $$;

create policy "read endorsements" on public.sn_endorsements for select to authenticated using (true);
create policy "endorse as self" on public.sn_endorsements for insert to authenticated with check ((select auth.uid())=endorser_id);
create policy "remove own endorsement" on public.sn_endorsements for delete to authenticated using ((select auth.uid())=endorser_id);

create policy "read visible or own recommendations" on public.sn_recommendations for select to authenticated using (status='visible' or (select auth.uid()) in (recipient_id,author_id));
create policy "write recommendation as self" on public.sn_recommendations for insert to authenticated with check ((select auth.uid())=author_id and status='pending');
create policy "recipient moderates recommendation" on public.sn_recommendations for update to authenticated using ((select auth.uid())=recipient_id) with check ((select auth.uid())=recipient_id);
create policy "author or recipient deletes recommendation" on public.sn_recommendations for delete to authenticated using ((select auth.uid()) in (recipient_id,author_id));

create policy "read companies" on public.sn_companies for select to authenticated using (true);
create policy "create own company" on public.sn_companies for insert to authenticated with check ((select auth.uid())=owner_id);
create policy "update own company" on public.sn_companies for update to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create policy "delete own company" on public.sn_companies for delete to authenticated using ((select auth.uid())=owner_id);
create policy "read company follows" on public.sn_company_follows for select to authenticated using (true);
create policy "follow as self" on public.sn_company_follows for insert to authenticated with check ((select auth.uid())=user_id);
create policy "unfollow as self" on public.sn_company_follows for delete to authenticated using ((select auth.uid())=user_id);

create policy "read published or own jobs" on public.sn_jobs for select to authenticated using (status='published' or (select auth.uid())=posted_by);
create policy "post job as self" on public.sn_jobs for insert to authenticated with check ((select auth.uid())=posted_by);
create policy "update own job" on public.sn_jobs for update to authenticated using ((select auth.uid())=posted_by) with check ((select auth.uid())=posted_by);
create policy "delete own job" on public.sn_jobs for delete to authenticated using ((select auth.uid())=posted_by);

create policy "applicant or poster reads application" on public.sn_job_applications for select to authenticated using ((select auth.uid())=applicant_id or exists(select 1 from public.sn_jobs j where j.id=job_id and j.posted_by=(select auth.uid())));
create policy "apply as self" on public.sn_job_applications for insert to authenticated with check ((select auth.uid())=applicant_id and status='submitted' and exists(select 1 from public.sn_jobs j where j.id=job_id and j.status='published' and j.posted_by<>(select auth.uid())));
create policy "poster updates application status" on public.sn_job_applications for update to authenticated using (exists(select 1 from public.sn_jobs j where j.id=job_id and j.posted_by=(select auth.uid()))) with check (exists(select 1 from public.sn_jobs j where j.id=job_id and j.posted_by=(select auth.uid())));
create policy "applicant withdraws" on public.sn_job_applications for delete to authenticated using ((select auth.uid())=applicant_id);

create policy "read reactions" on public.sn_post_reactions for select to authenticated using (true);
create policy "react as self" on public.sn_post_reactions for insert to authenticated with check ((select auth.uid())=user_id);
create policy "change own reaction" on public.sn_post_reactions for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "remove own reaction" on public.sn_post_reactions for delete to authenticated using ((select auth.uid())=user_id);
create policy "read poll votes" on public.sn_poll_votes for select to authenticated using (true);
create policy "vote as self" on public.sn_poll_votes for insert to authenticated with check ((select auth.uid())=user_id);

create policy "owner reads profile views" on public.sn_profile_views for select to authenticated using ((select auth.uid())=profile_id);
create policy "record own view" on public.sn_profile_views for insert to authenticated with check ((select auth.uid())=viewer_id);

create policy "read events" on public.sn_events for select to authenticated using (true);
create policy "create event as self" on public.sn_events for insert to authenticated with check ((select auth.uid())=organizer_id);
create policy "update own event" on public.sn_events for update to authenticated using ((select auth.uid())=organizer_id) with check ((select auth.uid())=organizer_id);
create policy "delete own event" on public.sn_events for delete to authenticated using ((select auth.uid())=organizer_id);
create policy "read attendees" on public.sn_event_attendees for select to authenticated using (true);
create policy "attend as self" on public.sn_event_attendees for insert to authenticated with check ((select auth.uid())=user_id);
create policy "leave event as self" on public.sn_event_attendees for delete to authenticated using ((select auth.uid())=user_id);

create policy "own job alerts" on public.sn_job_alerts for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
