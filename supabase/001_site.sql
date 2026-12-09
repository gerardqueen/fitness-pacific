-- ============================================================
-- Fitness Pacific website: content, enquiries, photos, admins
-- Self-contained: everything is prefixed fp_ / fp-, and admin access is its own list
-- (fp_admins), so this can live in a shared Supabase project without Fitness Pacific admins seeing
-- any other site's data (or the other way round). Works the same in a project of its own.
-- Supabase → SQL Editor → New query → paste → Run. Safe to run more than once.
-- ============================================================

-- ---------- Admins ----------
create table if not exists public.fp_admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text,
  created_at timestamptz not null default now()
);
-- Someone who created an account but isn't an admin yet (shows on the Admins tab).
create table if not exists public.fp_access_requests (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text,
  created_at timestamptz not null default now()
);
-- Emails an admin has added in advance. When that person creates an account and confirms
-- the email, they become an admin straight away.
create table if not exists public.fp_admin_invites (
  email      text primary key check (email = lower(email) and char_length(email) between 3 and 320),
  created_at timestamptz not null default now()
);

create or replace function public.fp_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.fp_admins where user_id = auth.uid());
$$;

-- Called when a signed-in non-admin opens the admin page: invited (and confirmed) emails
-- become admins, everyone else is listed as asking for access.
create or replace function public.fp_request_access() returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  my_email text;
  confirmed timestamptz;
begin
  if me is null or public.fp_is_admin() then return; end if;
  select lower(email), email_confirmed_at into my_email, confirmed from auth.users where id = me;
  if confirmed is not null and exists (select 1 from public.fp_admin_invites where email = my_email) then
    insert into public.fp_admins (user_id, email) values (me, my_email) on conflict (user_id) do nothing;
    delete from public.fp_admin_invites where email = my_email;
    delete from public.fp_access_requests where user_id = me;
  else
    insert into public.fp_access_requests (user_id, email) values (me, my_email) on conflict (user_id) do nothing;
  end if;
end $$;

create or replace function public.fp_approve_admin(target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.fp_is_admin() then raise exception 'Only admins can approve admins'; end if;
  insert into public.fp_admins (user_id, email)
  select id, email from auth.users where id = target
  on conflict (user_id) do nothing;
  delete from public.fp_access_requests where user_id = target;
end $$;

create or replace function public.fp_remove_admin(target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.fp_is_admin() then raise exception 'Only admins can remove admins'; end if;
  if target = auth.uid() then raise exception 'You can''t remove yourself'; end if;
  delete from public.fp_admins where user_id = target;
end $$;

create or replace function public.fp_list_admins() returns table (user_id uuid, email text)
language sql stable security definer set search_path = public as $$
  select a.user_id, coalesce(a.email, u.email::text) from public.fp_admins a
  left join auth.users u on u.id = a.user_id
  where public.fp_is_admin() order by a.created_at;
$$;

-- ---------- Content ----------
-- Site details (headline, contact email, links, section text) as one JSON value.
create table if not exists public.fp_content (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.fp_coaches (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 80),
  role       text check (char_length(role) <= 60),
  blurb      text check (char_length(blurb) <= 500),
  photo_url  text,
  published  boolean not null default true,
  sort       integer not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.fp_classes (
  id         uuid primary key default gen_random_uuid(),
  day        smallint not null check (day between 1 and 7),          -- 1 = Monday
  start_time text not null check (start_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  duration   integer not null default 60,
  name       text not null check (char_length(name) between 1 and 60),
  coach      text check (char_length(coach) <= 120),
  note       text check (char_length(note) <= 40),
  created_at timestamptz not null default now()
);
create table if not exists public.fp_memberships (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  price       text not null check (char_length(price) <= 20),
  period      text check (char_length(period) <= 30),
  description text check (char_length(description) <= 300),
  highlight   boolean not null default false,
  published   boolean not null default true,
  sort        integer not null default 0,
  created_at  timestamptz not null default now()
);
create table if not exists public.fp_programming (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('pillar','week','principle')),
  label      text check (char_length(label) <= 12),
  title      text not null check (char_length(title) between 1 and 80),
  body       text not null check (char_length(body) <= 700),
  sort       integer not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- Enquiries from the website form ----------
create table if not exists public.fp_enquiries (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 200),
  email       text not null check (char_length(email) between 3 and 320),
  phone       text check (char_length(phone) <= 40),
  interest    text check (char_length(interest) <= 100),
  message     text check (char_length(message) <= 4000),
  page        text check (char_length(page) <= 200),
  handled     boolean not null default false,
  notified_at timestamptz,
  created_at  timestamptz not null default now()
);

-- ---------- Row Level Security ----------
alter table public.fp_admins          enable row level security;
alter table public.fp_access_requests enable row level security;
alter table public.fp_admin_invites   enable row level security;
alter table public.fp_content         enable row level security;
alter table public.fp_coaches         enable row level security;
alter table public.fp_classes         enable row level security;
alter table public.fp_memberships     enable row level security;
alter table public.fp_programming     enable row level security;
alter table public.fp_enquiries       enable row level security;

drop policy if exists "fp_admins admin read" on public.fp_admins;
create policy "fp_admins admin read" on public.fp_admins for select using (public.fp_is_admin());
drop policy if exists "fp_requests admin manage" on public.fp_access_requests;
create policy "fp_requests admin manage" on public.fp_access_requests
  for all using (public.fp_is_admin()) with check (public.fp_is_admin());
drop policy if exists "fp_invites admin manage" on public.fp_admin_invites;
create policy "fp_invites admin manage" on public.fp_admin_invites
  for all using (public.fp_is_admin()) with check (public.fp_is_admin());

-- Website content: anyone can read what is published; only admins can change it.
drop policy if exists "fp_content public read" on public.fp_content;
create policy "fp_content public read" on public.fp_content for select using (true);
drop policy if exists "fp_content admin write" on public.fp_content;
create policy "fp_content admin write" on public.fp_content
  for all using (public.fp_is_admin()) with check (public.fp_is_admin());

drop policy if exists "fp_coaches public read" on public.fp_coaches;
create policy "fp_coaches public read" on public.fp_coaches for select using (published or public.fp_is_admin());
drop policy if exists "fp_coaches admin write" on public.fp_coaches;
create policy "fp_coaches admin write" on public.fp_coaches
  for all using (public.fp_is_admin()) with check (public.fp_is_admin());

drop policy if exists "fp_classes public read" on public.fp_classes;
create policy "fp_classes public read" on public.fp_classes for select using (true);
drop policy if exists "fp_classes admin write" on public.fp_classes;
create policy "fp_classes admin write" on public.fp_classes
  for all using (public.fp_is_admin()) with check (public.fp_is_admin());

drop policy if exists "fp_memberships public read" on public.fp_memberships;
create policy "fp_memberships public read" on public.fp_memberships for select using (published or public.fp_is_admin());
drop policy if exists "fp_memberships admin write" on public.fp_memberships;
create policy "fp_memberships admin write" on public.fp_memberships
  for all using (public.fp_is_admin()) with check (public.fp_is_admin());

drop policy if exists "fp_programming public read" on public.fp_programming;
create policy "fp_programming public read" on public.fp_programming for select using (true);
drop policy if exists "fp_programming admin write" on public.fp_programming;
create policy "fp_programming admin write" on public.fp_programming
  for all using (public.fp_is_admin()) with check (public.fp_is_admin());

-- Anyone can send an enquiry, but only a new, unhandled one; only admins can read them.
drop policy if exists "fp_enquiries public insert" on public.fp_enquiries;
create policy "fp_enquiries public insert" on public.fp_enquiries
  for insert with check (handled = false and notified_at is null);
drop policy if exists "fp_enquiries admin manage" on public.fp_enquiries;
create policy "fp_enquiries admin manage" on public.fp_enquiries
  for all using (public.fp_is_admin()) with check (public.fp_is_admin());

grant select on public.fp_content, public.fp_coaches, public.fp_classes, public.fp_memberships, public.fp_programming to anon, authenticated;
grant insert on public.fp_enquiries to anon, authenticated;
grant all on public.fp_content, public.fp_coaches, public.fp_classes, public.fp_memberships, public.fp_programming,
  public.fp_enquiries, public.fp_access_requests, public.fp_admin_invites to authenticated;
grant select on public.fp_admins to authenticated;
revoke execute on function public.fp_request_access(), public.fp_approve_admin(uuid), public.fp_remove_admin(uuid), public.fp_list_admins() from public, anon;
grant execute on function public.fp_is_admin(), public.fp_request_access(), public.fp_approve_admin(uuid),
  public.fp_remove_admin(uuid), public.fp_list_admins() to authenticated;
grant execute on function public.fp_is_admin() to anon;

-- ---------- Storage ----------
-- Coach and site photos: public read (they're on the website), admins upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fp-photos', 'fp-photos', true, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "fp photos public read" on storage.objects;
create policy "fp photos public read" on storage.objects
  for select using (bucket_id = 'fp-photos');
drop policy if exists "fp photos admin write" on storage.objects;
create policy "fp photos admin write" on storage.objects
  for insert with check (bucket_id = 'fp-photos' and public.fp_is_admin());
drop policy if exists "fp photos admin update" on storage.objects;
create policy "fp photos admin update" on storage.objects
  for update using (bucket_id = 'fp-photos' and public.fp_is_admin());
drop policy if exists "fp photos admin delete" on storage.objects;
create policy "fp photos admin delete" on storage.objects
  for delete using (bucket_id = 'fp-photos' and public.fp_is_admin());

-- ---------- Starting content ----------
-- Loaded once, only into empty tables, so running this file again never overwrites edits.
-- Generated from js/defaults.js with: node tools/seed.mjs
insert into public.fp_content (key, value) values ('settings', '{"name":"Fitness Pacific","hero_eyebrow":"Conditioning gym · Kirkcaldy","hero_headline":"You don''t need to get fit before joining a gym","hero_text":"Coached group fitness and conditioning for men and women at every level. Full of fun and hard work, with coaches on the floor every session and a community that wants to see you do well. Your first class is free.","hero_image":"","schedule_note":"Special events such as the FP Games, sim days, park workouts and workshops are added on TeamUp through the year. Check TeamUp for dates and spaces.","membership_note":"Memberships are bought and managed through TeamUp, and your first class is free. Not sure which one fits? Send us an enquiry.","programming_heading":"Classes, The Burn and Open Gym","programming_intro":"Every class follows the Fitness Pacific programme: conditioning-led sessions, coached start to finish and scaled for every level. The workout is on the board when you walk in, and it goes live in the app the next day with the leaderboard, so nobody knows what is coming until they turn up. The Burn runs alongside the classes for anyone who wants a block of extra support.","contact_email":"fitnesspacific@hotmail.co.uk","phone":"07841 230460","location":"Unit 2, Southerton Business Park, Myregormie Place, Mitchelston Industrial Estate, Kirkcaldy KY1 3NA","instagram":"https://www.instagram.com/fitnesspacific/","facebook":"https://www.facebook.com/fitnesspacific","teamup":"https://goteamup.com/p/88113-fitness-pacific/"}'::jsonb)
on conflict (key) do nothing;

insert into public.fp_coaches (name, role, blurb, photo_url, published, sort)
select * from (values
  ('Quinny Sanft', 'Head coach', '', '', true, 1),
  ('Julie Sanft', 'Coach', '', '', true, 2),
  ('Stuart Cameron', 'Coach', '', '', true, 3),
  ('Stevie Gilchrist', 'Coach', '', '', true, 4),
  ('Shannan Brown', 'Coach', '', '', true, 5),
  ('Laura MacArthur', 'Coach', '', '', true, 6),
  ('Jamie Ryan', 'Coach', '', '', true, 7)
) v
where not exists (select 1 from public.fp_coaches);

insert into public.fp_classes (day, start_time, duration, name, coach, note)
select * from (values
  (1, '06:00', 60, 'Fitness & Conditioning', 'Quinny Sanft, Julie Sanft', ''),
  (1, '07:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (1, '09:30', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (1, '10:30', 90, 'Open Gym', 'Quinny Sanft', ''),
  (1, '12:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (1, '17:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (1, '18:00', 60, 'Fitness & Conditioning', 'Quinny Sanft, Stevie Gilchrist', ''),
  (2, '06:00', 60, 'Fitness & Conditioning', 'Quinny Sanft, Julie Sanft', ''),
  (2, '07:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (2, '09:30', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (2, '10:30', 90, 'Open Gym', 'Quinny Sanft', ''),
  (2, '12:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (2, '17:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (2, '18:00', 60, 'Fitness & Conditioning', 'Quinny Sanft, Stuart Cameron', ''),
  (3, '06:00', 60, 'Fitness & Conditioning', 'Quinny Sanft, Julie Sanft', ''),
  (3, '07:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (3, '09:30', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (3, '10:30', 90, 'Open Gym', 'Quinny Sanft', ''),
  (3, '12:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (3, '17:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (3, '18:00', 60, 'Fitness & Conditioning', 'Quinny Sanft, Shannan Brown', ''),
  (4, '06:00', 60, 'Fitness & Conditioning', 'Quinny Sanft, Julie Sanft', ''),
  (4, '07:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (4, '09:30', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (4, '10:30', 90, 'Open Gym', 'Quinny Sanft', ''),
  (4, '12:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (4, '17:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (4, '18:00', 60, 'Fitness & Conditioning', 'Quinny Sanft, Stuart Cameron', ''),
  (5, '06:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (5, '07:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (5, '09:30', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (5, '10:30', 90, 'Open Gym', 'Quinny Sanft', ''),
  (5, '12:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', ''),
  (5, '17:00', 60, 'Fitness & Conditioning', 'Quinny Sanft, Stevie Gilchrist', ''),
  (6, '08:00', 60, 'Fitness & Conditioning', 'Quinny Sanft', '')
) v
where not exists (select 1 from public.fp_classes);

insert into public.fp_memberships (name, price, period, description, highlight, published, sort)
select * from (values
  ('First class free', '£0', '', 'Come and try a class before you join. Book it on TeamUp.', false, true, 1),
  ('Unlimited', '£80', 'per month', 'As many classes as you like, every week of the month.', true, true, 2),
  ('Three a week', '£70', 'per month', 'Up to three classes each week.', false, true, 3),
  ('Two a week', '£50', 'per month', 'Two classes each week.', false, true, 4),
  ('The Burn', 'Ask us', '', 'A coached block, usually six weeks: four workouts and one PT session a week, personalised calories and macros, a meal plan, body fat measurements at the start and finish, and app access. Book a free consultation.', false, true, 5)
) v
where not exists (select 1 from public.fp_memberships);

insert into public.fp_programming (kind, label, title, body, sort)
select * from (values
  ('pillar', '01', 'Fitness & Conditioning', 'Hour-long group classes through the week, built mainly around conditioning with strength work mixed in. Every workout has options, so a first-timer and a regular can train side by side and both get the right session.', 1),
  ('pillar', '02', 'The Burn', 'A block, usually six weeks, for people who want to lose body fat and get fitter with extra support: four workouts a week in the app, a weekly PT session, calories, macros and a meal plan, and measurements at the start and finish.', 2),
  ('pillar', '03', 'Open Gym', 'Weekday mornings from 10:30 to 12:00. Train on your own, catch up on a missed session or work on a skill, with a coach in the building.', 3),
  ('week', '1', 'On the board', 'The workout is written up in the gym. You find out what it is when you turn up, not the night before.', 4),
  ('week', '2', 'Log your score', 'After class, open the app and log your score for the day. You choose whether it goes on the leaderboard.', 5),
  ('week', '3', 'Live the next day', 'The workout and its leaderboard appear in the app the following day, so Tuesday''s session goes live on Wednesday.', 6),
  ('principle', '', 'Every level welcome', 'You are not expected to know what you are doing on day one. That is what the coaches are for.', 7),
  ('principle', '', 'Never on your own', 'You train alongside other people, with coaching all the way through the session.', 8),
  ('principle', '', 'Stronger, fitter, more confident', 'Turn up, do the work and track your PBs in the app. You will do things you did not think you could.', 9)
) v
where not exists (select 1 from public.fp_programming);


-- ---------- First admin ----------
-- Put your email below (lower case), un-comment the line and run it once. Then open
-- /admin.html, choose "New admin? Create an account" with that email (or just sign in, if you
-- already have a login from another site in this Supabase project) and you are in.
-- After that, add everyone else from the Admins tab.
insert into public.fp_admin_invites (email) values ('gerard.queen583@gmail.com') on conflict do nothing;
insert into public.fp_admin_invites (email) values ('quintan_s@hotmail.com') on conflict do nothing;
