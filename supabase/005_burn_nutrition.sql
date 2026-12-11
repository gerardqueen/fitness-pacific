-- ============================================================================
-- Fitness Pacific: nutrition for The Burn (run after 001 to 004; safe to run again)
--   Coach-set targets (calories for the week, protein/carbs/fat per day), a food log with barcode and
--   search results from Open Food Facts, coach meal plans, and the numbers behind the
--   green / amber / red Burn dashboard for coaches.
--
-- Who sees it: only active members who are on a programme with "nutrition" switched on
-- (The Burn), plus coaches and admins. Everyone else gets nothing back from these tables,
-- whatever they try. Health and food data: only the member and staff can read it.
-- ============================================================================

-- Programmes with nutrition switched on. The Burn has it from the start.
alter table public.fp_tracks add column if not exists nutrition boolean not null default false;
update public.fp_tracks set nutrition = true where name = 'The Burn' and audience = 'selected' and not nutrition;

-- Whether someone gets the nutrition features: active, and on a nutrition programme.
create or replace function public.fp_has_nutrition(p_user uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.fp_track_access a
    join public.fp_tracks k on k.id = a.track_id
    join public.fp_profiles p on p.user_id = a.user_id
    where a.user_id = p_user and k.nutrition and p.status = 'active');
$$;

-- ---------- Targets, set by a coach. The newest one starting on or before a week applies. ----------
-- Calories are a budget for the week (Monday to Sunday), so a bigger Saturday can be balanced
-- across the week. Protein, carbs and fat are per day. starts_on is always a Monday.
create table if not exists public.fp_targets (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  starts_on  date not null check (extract(isodow from starts_on) = 1),
  kcal_week  integer not null check (kcal_week between 5600 and 42000),
  protein    integer not null check (protein between 0 and 500),
  carbs      integer not null check (carbs between 0 and 1000),
  fat        integer not null check (fat between 0 and 400),
  note       text check (note is null or char_length(note) <= 300),
  set_by     uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, starts_on)
);

-- ---------- Meal plans, written by coaches for each client and date. ----------
create table if not exists public.fp_meal_plans (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  day        date not null,
  meal       text not null check (meal in ('breakfast','lunch','dinner','snacks')),
  title      text not null check (char_length(title) between 1 and 120),
  details    text check (details is null or char_length(details) <= 600),
  kcal       numeric(7,1) check (kcal is null or kcal between 0 and 5000),
  protein    numeric(6,1) check (protein is null or protein between 0 and 500),
  carbs      numeric(6,1) check (carbs is null or carbs between 0 and 1000),
  fat        numeric(6,1) check (fat is null or fat between 0 and 500),
  sort       integer not null default 0,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists fp_meal_plans_user_day on public.fp_meal_plans (user_id, day);

-- ---------- What the member ate. Values are for the portion logged. ----------
create table if not exists public.fp_food_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day        date not null,
  meal       text not null check (meal in ('breakfast','lunch','dinner','snacks')),
  name       text not null check (char_length(name) between 1 and 120),
  brand      text check (brand is null or char_length(brand) <= 80),
  barcode    text check (barcode is null or barcode ~ '^[0-9]{6,14}$'),
  grams      numeric(7,1) check (grams is null or grams between 0 and 5000),
  kcal       numeric(7,1) not null check (kcal between 0 and 10000),
  protein    numeric(6,1) not null default 0 check (protein between 0 and 1000),
  carbs      numeric(6,1) not null default 0 check (carbs between 0 and 1000),
  fat        numeric(6,1) not null default 0 check (fat between 0 and 1000),
  per100     jsonb,        -- {kcal, protein, carbs, fat} per 100 g, so the portion can be changed later
  plan_id    uuid references public.fp_meal_plans(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists fp_food_log_user_day on public.fp_food_log (user_id, day);

-- ---------- Where green turns amber and amber turns red on the coach dashboard. ----------
create table if not exists public.fp_burn_config (
  id              integer primary key default 1 check (id = 1),
  kcal_green      integer not null default 10,  -- calories: average a day within this % of the weekly budget ÷ 7
  kcal_amber      integer not null default 20,
  protein_green   integer not null default 90,  -- average protein at least this % of target
  protein_amber   integer not null default 75,
  days_green      integer not null default 6,   -- days with food logged, out of 7
  days_amber      integer not null default 4,
  sessions_green  integer not null default 100, -- % of the week's tracked Burn sessions logged
  sessions_amber  integer not null default 75,
  updated_at      timestamptz not null default now()
);
insert into public.fp_burn_config (id) values (1) on conflict do nothing;

-- ---------- Access rules ----------
alter table public.fp_targets enable row level security;
alter table public.fp_meal_plans enable row level security;
alter table public.fp_food_log enable row level security;
alter table public.fp_burn_config enable row level security;

drop policy if exists "fp_targets read" on public.fp_targets;
create policy "fp_targets read" on public.fp_targets for select
  using (public.fp_is_staff() or (user_id = auth.uid() and public.fp_has_nutrition()));
drop policy if exists "fp_targets staff write" on public.fp_targets;
create policy "fp_targets staff write" on public.fp_targets for all
  using (public.fp_is_staff()) with check (public.fp_is_staff());

drop policy if exists "fp_meal_plans read" on public.fp_meal_plans;
create policy "fp_meal_plans read" on public.fp_meal_plans for select
  using (public.fp_is_staff() or (user_id = auth.uid() and public.fp_has_nutrition()));
drop policy if exists "fp_meal_plans staff write" on public.fp_meal_plans;
create policy "fp_meal_plans staff write" on public.fp_meal_plans for all
  using (public.fp_is_staff()) with check (public.fp_is_staff());

drop policy if exists "fp_food_log read" on public.fp_food_log;
create policy "fp_food_log read" on public.fp_food_log for select
  using (public.fp_is_staff() or (user_id = auth.uid() and public.fp_has_nutrition()));
drop policy if exists "fp_food_log own write" on public.fp_food_log;
create policy "fp_food_log own write" on public.fp_food_log for insert
  with check (user_id = auth.uid() and public.fp_has_nutrition());
drop policy if exists "fp_food_log own update" on public.fp_food_log;
create policy "fp_food_log own update" on public.fp_food_log for update
  using (user_id = auth.uid() and public.fp_has_nutrition()) with check (user_id = auth.uid() and public.fp_has_nutrition());
drop policy if exists "fp_food_log own delete" on public.fp_food_log;
create policy "fp_food_log own delete" on public.fp_food_log for delete
  using (user_id = auth.uid() and public.fp_has_nutrition());

drop policy if exists "fp_burn_config staff read" on public.fp_burn_config;
create policy "fp_burn_config staff read" on public.fp_burn_config for select using (public.fp_is_staff());
drop policy if exists "fp_burn_config admin write" on public.fp_burn_config;
create policy "fp_burn_config admin write" on public.fp_burn_config for update using (public.fp_is_admin()) with check (public.fp_is_admin());

grant select, insert, update, delete on public.fp_targets, public.fp_meal_plans, public.fp_food_log to authenticated;
grant select, update on public.fp_burn_config to authenticated;

-- ---------- The coach dashboard: one row per client on a nutrition programme ----------
-- For one week (Monday p_from to Sunday p_to): their targets, calories eaten that week, how many
-- days they logged food, their average calories and protein on logged days, and how many of the
-- programme's tracked sessions that week they logged a score for. Staff only.
drop function if exists public.fp_burn_summary(date, date);
create or replace function public.fp_burn_summary(p_from date, p_to date)
returns table (user_id uuid, name text, email text, avatar_url text, programmes text,
               kcal_week integer, protein_target integer, carbs_target integer, fat_target integer,
               week_kcal numeric, days_logged integer, avg_kcal numeric, avg_protein numeric, avg_carbs numeric, avg_fat numeric,
               sessions_set integer, sessions_done integer, last_logged date)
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
    (select max(f.day) from public.fp_food_log f where f.user_id = c.user_id)
  from clients c
  left join lateral (select x.kcal_week, x.protein, x.carbs, x.fat from public.fp_targets x
                     where x.user_id = c.user_id and x.starts_on <= p_from order by x.starts_on desc limit 1) t on true
  left join sess se on se.user_id = c.user_id
  order by c.name nulls last, c.email;
end $$;

revoke execute on function public.fp_has_nutrition(uuid), public.fp_burn_summary(date, date) from public, anon;
grant execute on function public.fp_has_nutrition(uuid), public.fp_burn_summary(date, date) to authenticated;

-- Check: select name, nutrition from public.fp_tracks order by sort;
