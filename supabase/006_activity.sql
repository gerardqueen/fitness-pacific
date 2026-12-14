-- ============================================================================
-- Fitness Pacific: activity from Apple Health for The Burn (run after 005; safe to run again)
--   The iPhone app reads each day's steps, active calories and workouts from Apple Health (only with
--   the member's permission) and saves one row per day here. Coaches can set a daily step target
--   next to the nutrition targets, and the Burn dashboard gets a steps colour.
--
-- Who sees it: the member themselves and coaches/admins, and only for members on a programme with
-- nutrition switched on (The Burn), the same as the food log. Members can delete their own rows.
-- ============================================================================

-- A daily step target, optional, set with the other targets.
alter table public.fp_targets add column if not exists steps integer;
alter table public.fp_targets drop constraint if exists fp_targets_steps_check;
alter table public.fp_targets add constraint fp_targets_steps_check check (steps is null or steps between 1000 and 50000);

-- Steps colour on the dashboard: average a day (finished days only) at least this % of the target.
alter table public.fp_burn_config add column if not exists steps_green integer not null default 100;
alter table public.fp_burn_config add column if not exists steps_amber integer not null default 75;

-- One row per member per day, overwritten each time the app syncs.
create table if not exists public.fp_activity (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day          date not null,
  steps        integer not null default 0 check (steps between 0 and 200000),
  active_kcal  numeric(7,1) not null default 0 check (active_kcal between 0 and 20000),
  workouts     integer not null default 0 check (workouts between 0 and 50),
  workout_min  integer not null default 0 check (workout_min between 0 and 1440),
  source       text not null default 'apple_health' check (source in ('apple_health')),
  updated_at   timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.fp_activity enable row level security;
drop policy if exists "fp_activity read" on public.fp_activity;
create policy "fp_activity read" on public.fp_activity for select
  using (public.fp_is_staff() or (user_id = auth.uid() and public.fp_has_nutrition()));
drop policy if exists "fp_activity own insert" on public.fp_activity;
create policy "fp_activity own insert" on public.fp_activity for insert
  with check (user_id = auth.uid() and public.fp_has_nutrition());
drop policy if exists "fp_activity own update" on public.fp_activity;
create policy "fp_activity own update" on public.fp_activity for update
  using (user_id = auth.uid() and public.fp_has_nutrition()) with check (user_id = auth.uid() and public.fp_has_nutrition());
drop policy if exists "fp_activity own delete" on public.fp_activity;
create policy "fp_activity own delete" on public.fp_activity for delete using (user_id = auth.uid());
grant select, insert, update, delete on public.fp_activity to authenticated;

-- ---------- The coach dashboard, now with steps ----------
-- Same as in 005, plus: the step target, the average steps and active calories a day over the
-- week's finished days that have synced (today is left out, as it isn't over), and the last sync.
drop function if exists public.fp_burn_summary(date, date);
create or replace function public.fp_burn_summary(p_from date, p_to date)
returns table (user_id uuid, name text, email text, avatar_url text, programmes text,
               kcal_week integer, protein_target integer, carbs_target integer, fat_target integer,
               week_kcal numeric, days_logged integer, avg_kcal numeric, avg_protein numeric, avg_carbs numeric, avg_fat numeric,
               sessions_set integer, sessions_done integer, last_logged date,
               steps_target integer, avg_steps numeric, avg_active_kcal numeric, days_synced integer, last_synced date)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.fp_is_staff() then raise exception 'Only coaches and admins can see the Burn dashboard'; end if;
  return query
  with clients as (
    select p.user_id, p.name, p.email, p.avatar_url, string_agg(distinct k.name, ', ') as programmes
    from public.fp_profiles p
    join public.fp_track_access a on a.user_id = p.user_id
    join public.fp_tracks k on k.id = a.track_id and k.nutrition
    where p.status = 'active'
    group by p.user_id, p.name, p.email, p.avatar_url
  ), days as (
    select f.user_id, f.day, sum(f.kcal) as kcal, sum(f.protein) as protein, sum(f.carbs) as carbs, sum(f.fat) as fat
    from public.fp_food_log f
    where f.day between p_from and p_to and f.user_id in (select c.user_id from clients c)
    group by f.user_id, f.day
  ), sess as (
    select a.user_id, count(distinct w.id)::int as set_n,
           count(distinct s.workout_id)::int as done_n
    from public.fp_track_access a
    join public.fp_tracks k on k.id = a.track_id and k.nutrition
    join public.fp_workouts w on w.track_id = k.id and w.tracked and w.published and w.day between p_from and p_to
    left join public.fp_scores s on s.workout_id = w.id and s.user_id = a.user_id
    group by a.user_id
  ), act as (
    select x.user_id, round(avg(x.steps), 0) as steps, round(avg(x.active_kcal), 0) as active, count(*)::int as n
    from public.fp_activity x
    where x.day between p_from and least(p_to, public.fp_today() - 1)
      and x.user_id in (select c.user_id from clients c)
    group by x.user_id
  )
  select c.user_id, c.name, c.email, c.avatar_url, c.programmes,
    t.kcal_week, t.protein, t.carbs, t.fat,
    coalesce((select sum(d.kcal) from days d where d.user_id = c.user_id), 0),
    coalesce((select count(*) from days d where d.user_id = c.user_id), 0)::int,
    (select round(avg(d.kcal), 0) from days d where d.user_id = c.user_id),
    (select round(avg(d.protein), 0) from days d where d.user_id = c.user_id),
    (select round(avg(d.carbs), 0) from days d where d.user_id = c.user_id),
    (select round(avg(d.fat), 0) from days d where d.user_id = c.user_id),
    coalesce(se.set_n, 0), coalesce(se.done_n, 0),
    (select max(f.day) from public.fp_food_log f where f.user_id = c.user_id),
    t.steps, ac.steps, ac.active, coalesce(ac.n, 0),
    (select max(x.day) from public.fp_activity x where x.user_id = c.user_id)
  from clients c
  left join lateral (select x.kcal_week, x.protein, x.carbs, x.fat, x.steps from public.fp_targets x
                     where x.user_id = c.user_id and x.starts_on <= p_from order by x.starts_on desc limit 1) t on true
  left join sess se on se.user_id = c.user_id
  left join act ac on ac.user_id = c.user_id
  order by c.name nulls last, c.email;
end $$;

revoke execute on function public.fp_burn_summary(date, date) from public, anon;
grant execute on function public.fp_burn_summary(date, date) to authenticated;

-- Check: select column_name from information_schema.columns where table_name = 'fp_activity' order by ordinal_position;
