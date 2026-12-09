-- ============================================================
-- Fitness Pacific: member and coach portal (app.html)
-- People and roles, programmes, workouts, scores, leaderboard, PBs, bookings.
-- Run after 001_site.sql. Safe to run more than once.
-- In the Supabase editor choose "Run without RLS" if it asks: this file
-- switches row level security on for everything it creates.
-- ============================================================

-- ---------- People ----------
-- One row per signed-in person. role: member or coach. Admins are the fp_admins list.
-- status: pending (signed up, waiting), active, blocked.
create table if not exists public.fp_profiles (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  email          text,
  name           text check (char_length(name) <= 80),
  role           text not null default 'member' check (role in ('member','coach')),
  status         text not null default 'pending' check (status in ('pending','active','blocked')),
  board_default  boolean not null default false,
  teamup_id      text,
  teamup_plan    text,
  teamup_status  text,
  teamup_checked_at timestamptz,
  created_at     timestamptz not null default now()
);
alter table public.fp_profiles enable row level security;

create or replace function public.fp_is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.fp_is_admin() or exists (
    select 1 from public.fp_profiles where user_id = auth.uid() and role = 'coach' and status = 'active');
$$;
create or replace function public.fp_is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select public.fp_is_staff() or exists (
    select 1 from public.fp_profiles where user_id = auth.uid() and status = 'active');
$$;

-- ---------- Programmes ----------
-- audience: members = every active member, selected = only people an admin picks (The Burn), coaches = staff only.
-- reveal: published = members see a session as soon as it is published; next_day = a session stays
--   secret on its own day (members can still log a score for it) and goes live, with its
--   leaderboard, the following day. Dates are UK dates.
-- starts_on and weeks: a block with a set length, such as a 6 week Burn. Both empty = ongoing.
create table if not exists public.fp_tracks (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 60),
  audience   text not null default 'members' check (audience in ('members','selected','coaches')),
  reveal     text not null default 'published' check (reveal in ('published','next_day')),
  starts_on  date,
  weeks      smallint check (weeks is null or weeks between 1 and 52),
  sort       integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.fp_tracks enable row level security;
create table if not exists public.fp_track_access (
  track_id uuid not null references public.fp_tracks(id) on delete cascade,
  user_id  uuid not null references auth.users(id) on delete cascade,
  primary key (track_id, user_id)
);
alter table public.fp_track_access enable row level security;

create or replace function public.fp_can_view_track(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.fp_is_staff() or (public.fp_is_active() and exists (
    select 1 from public.fp_tracks k where k.id = t and (
      k.audience = 'members'
      or (k.audience = 'selected' and exists (
        select 1 from public.fp_track_access a where a.track_id = t and a.user_id = auth.uid())))));
$$;

-- Today in the UK, whatever time zone the database runs in.
create or replace function public.fp_today() returns date
language sql stable set search_path = public as $$ select (now() at time zone 'Europe/London')::date; $$;

-- Whether members can see a session on a given day yet. A next_day programme keeps each
-- session secret until the day after it was done.
create or replace function public.fp_revealed(p_track uuid, p_day date) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select k.reveal from public.fp_tracks k where k.id = p_track), 'published') <> 'next_day'
      or p_day < public.fp_today();
$$;

-- ---------- Workouts ----------
-- tracked = members can log a score. published = members can see it.
create table if not exists public.fp_workouts (
  id         uuid primary key default gen_random_uuid(),
  track_id   uuid not null references public.fp_tracks(id) on delete cascade,
  day        date not null,
  title      text not null check (char_length(title) between 1 and 100),
  body       text not null default '' check (char_length(body) <= 4000),
  tracked    boolean not null default false,
  score_type text not null default 'time' check (score_type in ('time','rounds_reps','reps','load','distance')),
  published  boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.fp_workouts enable row level security;
create index if not exists fp_workouts_day on public.fp_workouts (day);
-- Coach notes sit apart so members can never read them.
create table if not exists public.fp_workout_notes (
  workout_id uuid primary key references public.fp_workouts(id) on delete cascade,
  notes      text not null default '' check (char_length(notes) <= 3000)
);
alter table public.fp_workout_notes enable row level security;

-- ---------- Scores, leaderboard, high fives ----------
-- value: seconds, reps, kg or metres. For rounds and reps: rounds * 1000 + reps.
-- public = the member chose to show this score on the leaderboard.
create table if not exists public.fp_scores (
  id         uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.fp_workouts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  value      numeric not null check (value >= 0 and value < 100000000),
  rx         boolean not null default true,
  note       text check (char_length(note) <= 200),
  public     boolean not null default false,
  created_at timestamptz not null default now(),
  unique (workout_id, user_id)
);
alter table public.fp_scores enable row level security;
create table if not exists public.fp_fives (
  score_id uuid not null references public.fp_scores(id) on delete cascade,
  user_id  uuid not null references auth.users(id) on delete cascade,
  primary key (score_id, user_id)
);
alter table public.fp_fives enable row level security;

-- ---------- Personal bests ----------
create table if not exists public.fp_benchmarks (
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  value      numeric not null check (value > 0 and value < 1000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, name)
);
alter table public.fp_benchmarks enable row level security;

-- ---------- Bookings ----------
-- status: preview (TeamUp not linked yet, nothing sent), booked (confirmed by TeamUp), failed.
create table if not exists public.fp_bookings (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  class_id   uuid not null references public.fp_classes(id) on delete cascade,
  day        date not null,
  status     text not null default 'preview' check (status in ('preview','booked','failed')),
  teamup_ref text,
  detail     text,
  created_at timestamptz not null default now(),
  unique (user_id, class_id, day)
);
alter table public.fp_bookings enable row level security;

-- Whether the signed-in person can log a score for a session: it must be tracked, and either
-- visible to them, or a secret next_day session on today's date (logged from the board in the gym).
create or replace function public.fp_can_score(p_workout uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.fp_workouts w where w.id = p_workout and w.tracked and (
    public.fp_is_staff() or (w.published and public.fp_can_view_track(w.track_id)
      and (public.fp_revealed(w.track_id, w.day) or w.day = public.fp_today()))));
$$;

-- ---------- Things people do through functions ----------
-- An email an admin added in advance becomes an admin the first time that person signs in
-- with a confirmed address, whichever page they sign in on.
create or replace function public.fp_claim_invite() returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); my_email text; confirmed timestamptz;
begin
  if me is null then return false; end if;
  if public.fp_is_admin() then return true; end if;
  select lower(u.email), u.email_confirmed_at into my_email, confirmed from auth.users u where u.id = me;
  if confirmed is not null and exists (select 1 from public.fp_admin_invites i where i.email = my_email) then
    insert into public.fp_admins (user_id, email) values (me, my_email) on conflict on constraint fp_admins_pkey do nothing;
    delete from public.fp_admin_invites i where i.email = my_email;
    delete from public.fp_access_requests r where r.user_id = me;
    return true;
  end if;
  return false;
end $$;

-- Makes sure the signed-in person has a profile, and returns it with their role.
-- (004_register_avatars.sql adds avatar_url to what it returns, so drop it first to allow re-running this file.)
drop function if exists public.fp_me(text);
create or replace function public.fp_me(p_name text default null)
returns table (user_id uuid, email text, name text, role text, status text, board_default boolean,
               teamup_plan text, teamup_status text, teamup_checked_at timestamptz, is_admin boolean)
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); my_email text; adm boolean;
begin
  if me is null then return; end if;
  select lower(u.email) into my_email from auth.users u where u.id = me;
  adm := public.fp_claim_invite();
  insert into public.fp_profiles (user_id, email, name, status)
  values (me, my_email, nullif(trim(coalesce(p_name, '')), ''), case when adm then 'active' else 'pending' end)
  on conflict on constraint fp_profiles_pkey do nothing;
  if adm then update public.fp_profiles p set status = 'active' where p.user_id = me and p.status = 'pending'; end if;
  return query select p.user_id, p.email, p.name,
    case when adm then 'admin' else p.role end, p.status, p.board_default,
    p.teamup_plan, p.teamup_status, p.teamup_checked_at, adm
  from public.fp_profiles p where p.user_id = me;
end $$;

-- A person can change their own name and leaderboard preference, nothing else.
create or replace function public.fp_update_me(p_name text, p_board_default boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.fp_profiles set name = nullif(left(trim(coalesce(p_name, '')), 80), ''), board_default = coalesce(p_board_default, false)
  where user_id = auth.uid();
end $$;

-- Admins set role, status and which selected-only programmes a person can see.
create or replace function public.fp_set_person(p_user uuid, p_role text, p_status text, p_tracks uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.fp_is_admin() then raise exception 'Only admins can change people'; end if;
  update public.fp_profiles set role = p_role, status = p_status where user_id = p_user;
  delete from public.fp_track_access where user_id = p_user;
  insert into public.fp_track_access (track_id, user_id)
  select t, p_user from unnest(coalesce(p_tracks, '{}')) t where exists (select 1 from public.fp_tracks k where k.id = t);
end $$;

-- The leaderboard for one workout: public scores, plus your own even if private.
create or replace function public.fp_leaderboard(p_workout uuid)
returns table (score_id uuid, name text, value numeric, rx boolean, note text, is_public boolean, is_me boolean, fives integer, i_fived boolean)
language sql stable security definer set search_path = public as $$
  select s.id, coalesce(p.name, 'Member'), s.value, s.rx, s.note, s.public, s.user_id = auth.uid(),
    (select count(*)::int from public.fp_fives f where f.score_id = s.id),
    exists (select 1 from public.fp_fives f where f.score_id = s.id and f.user_id = auth.uid())
  from public.fp_scores s
  join public.fp_workouts w on w.id = s.workout_id
  left join public.fp_profiles p on p.user_id = s.user_id
  where s.workout_id = p_workout
    and (public.fp_is_staff() or (w.published and public.fp_can_view_track(w.track_id)
      and (public.fp_revealed(w.track_id, w.day) or (w.day = public.fp_today() and s.user_id = auth.uid()))))
    and (s.public or s.user_id = auth.uid());
$$;

create or replace function public.fp_toggle_five(p_score uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (
    select 1 from public.fp_scores s join public.fp_workouts w on w.id = s.workout_id
    where s.id = p_score and s.public and s.user_id <> me
      and (public.fp_is_staff() or (w.published and public.fp_can_view_track(w.track_id) and public.fp_revealed(w.track_id, w.day)))
  ) then return; end if;
  if exists (select 1 from public.fp_fives where score_id = p_score and user_id = me) then
    delete from public.fp_fives where score_id = p_score and user_id = me;
  else
    insert into public.fp_fives (score_id, user_id) values (p_score, me);
  end if;
end $$;

-- Admins pick who is on a selected-only programme, such as this round of The Burn.
create or replace function public.fp_set_track_members(p_track uuid, p_users uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.fp_is_admin() then raise exception 'Only admins can choose who is on a programme'; end if;
  delete from public.fp_track_access where track_id = p_track;
  insert into public.fp_track_access (track_id, user_id)
  select p_track, u from unnest(coalesce(p_users, '{}')) u
  where exists (select 1 from public.fp_profiles p where p.user_id = u)
  on conflict do nothing;
end $$;

-- Today's secret sessions for the signed-in member: what they need to log a score from the board
-- in the gym, and nothing that gives the workout away (no title, no text).
create or replace function public.fp_board_today()
returns table (id uuid, track_id uuid, day date, tracked boolean, score_type text, part integer)
language sql stable security definer set search_path = public as $$
  select w.id, w.track_id, w.day, w.tracked, w.score_type,
    (row_number() over (partition by w.track_id order by w.created_at))::int
  from public.fp_workouts w
  where w.day = public.fp_today() and w.published
    and public.fp_can_view_track(w.track_id) and not public.fp_revealed(w.track_id, w.day);
$$;

-- ---------- Who can do what ----------
drop policy if exists "fp_profiles read" on public.fp_profiles;
create policy "fp_profiles read" on public.fp_profiles for select using (user_id = auth.uid() or public.fp_is_admin());
drop policy if exists "fp_profiles admin write" on public.fp_profiles;
create policy "fp_profiles admin write" on public.fp_profiles for all using (public.fp_is_admin()) with check (public.fp_is_admin());

drop policy if exists "fp_tracks read" on public.fp_tracks;
create policy "fp_tracks read" on public.fp_tracks for select using (public.fp_can_view_track(id));
drop policy if exists "fp_tracks admin write" on public.fp_tracks;
create policy "fp_tracks admin write" on public.fp_tracks for all using (public.fp_is_admin()) with check (public.fp_is_admin());

drop policy if exists "fp_track_access read" on public.fp_track_access;
create policy "fp_track_access read" on public.fp_track_access for select using (user_id = auth.uid() or public.fp_is_admin());
drop policy if exists "fp_track_access admin write" on public.fp_track_access;
create policy "fp_track_access admin write" on public.fp_track_access for all using (public.fp_is_admin()) with check (public.fp_is_admin());

drop policy if exists "fp_workouts read" on public.fp_workouts;
create policy "fp_workouts read" on public.fp_workouts for select
  using (public.fp_is_staff() or (published and public.fp_can_view_track(track_id) and public.fp_revealed(track_id, day)));
drop policy if exists "fp_workouts staff write" on public.fp_workouts;
create policy "fp_workouts staff write" on public.fp_workouts for all using (public.fp_is_staff()) with check (public.fp_is_staff());

drop policy if exists "fp_workout_notes staff" on public.fp_workout_notes;
create policy "fp_workout_notes staff" on public.fp_workout_notes for all using (public.fp_is_staff()) with check (public.fp_is_staff());

drop policy if exists "fp_scores own read" on public.fp_scores;
create policy "fp_scores own read" on public.fp_scores for select using (user_id = auth.uid());
drop policy if exists "fp_scores own insert" on public.fp_scores;
create policy "fp_scores own insert" on public.fp_scores for insert with check (
  user_id = auth.uid() and public.fp_can_score(workout_id));
drop policy if exists "fp_scores own update" on public.fp_scores;
create policy "fp_scores own update" on public.fp_scores for update using (user_id = auth.uid()) with check (
  user_id = auth.uid() and public.fp_can_score(workout_id));
drop policy if exists "fp_scores own delete" on public.fp_scores;
create policy "fp_scores own delete" on public.fp_scores for delete using (user_id = auth.uid());

drop policy if exists "fp_benchmarks own" on public.fp_benchmarks;
create policy "fp_benchmarks own" on public.fp_benchmarks for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "fp_bookings own read" on public.fp_bookings;
create policy "fp_bookings own read" on public.fp_bookings for select using (user_id = auth.uid() or public.fp_is_admin());
drop policy if exists "fp_bookings own preview" on public.fp_bookings;
create policy "fp_bookings own preview" on public.fp_bookings for insert
  with check (user_id = auth.uid() and status = 'preview' and teamup_ref is null and public.fp_is_active());
drop policy if exists "fp_bookings own delete" on public.fp_bookings;
create policy "fp_bookings own delete" on public.fp_bookings for delete using (user_id = auth.uid() and status <> 'booked');

revoke all on public.fp_profiles, public.fp_tracks, public.fp_track_access, public.fp_workouts, public.fp_workout_notes,
  public.fp_scores, public.fp_fives, public.fp_benchmarks, public.fp_bookings from anon;
grant select, insert, update, delete on public.fp_profiles, public.fp_tracks, public.fp_track_access, public.fp_workouts,
  public.fp_workout_notes, public.fp_scores, public.fp_benchmarks, public.fp_bookings to authenticated;
revoke execute on function public.fp_claim_invite() from public, anon;
grant execute on function public.fp_claim_invite() to authenticated;
revoke execute on function public.fp_revealed(uuid, date), public.fp_can_score(uuid), public.fp_set_track_members(uuid, uuid[]),
  public.fp_board_today() from public, anon;
grant execute on function public.fp_today(), public.fp_revealed(uuid, date), public.fp_can_score(uuid),
  public.fp_set_track_members(uuid, uuid[]), public.fp_board_today() to authenticated;
revoke execute on function public.fp_is_staff(), public.fp_is_active(), public.fp_can_view_track(uuid), public.fp_me(text),
  public.fp_update_me(text, boolean), public.fp_set_person(uuid, text, text, uuid[]), public.fp_leaderboard(uuid),
  public.fp_toggle_five(uuid) from public, anon;
grant execute on function public.fp_is_staff(), public.fp_is_active(), public.fp_can_view_track(uuid), public.fp_me(text),
  public.fp_update_me(text, boolean), public.fp_set_person(uuid, text, text, uuid[]), public.fp_leaderboard(uuid),
  public.fp_toggle_five(uuid) to authenticated;

-- ---------- Starting content ----------
-- Classes: every active member, each session secret until the next day.
-- The Burn: only the people an admin picks on the Programmes tab; a 6 week block (set the start date there).
insert into public.fp_tracks (name, audience, reveal, weeks, sort)
select * from (values ('Classes', 'members', 'next_day', null::smallint, 1), ('The Burn', 'selected', 'published', 6::smallint, 2),
  ('Coaches only', 'coaches', 'published', null::smallint, 3)) v
where not exists (select 1 from public.fp_tracks);
