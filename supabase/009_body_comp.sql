-- ============================================================================
-- Fitness Pacific: weigh-ins and caliper tests for The Burn (run after 007; safe to run again)
--   Weigh-ins: the member or a coach logs a weight for a day (one a day).
--   Caliper tests: coaches and admins only, one at the start and one at the end of each Burn block.
--   The coach picks the method per test: Jackson-Pollock 3 sites, Jackson-Pollock 7 sites or
--   Durnin-Womersley 4 sites. The database works out body fat % from the skinfolds, age and sex
--   (body density from the method's equation, then Siri: % fat = 495 / density - 450), so the app
--   and the dashboard always agree.
--
-- Who sees it: the member themselves and coaches/admins, and only for members on The Burn.
-- ============================================================================

-- ---------- Weigh-ins ----------
create table if not exists public.fp_weighins (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day        date not null,
  weight_kg  numeric(5,1) not null check (weight_kg between 25 and 350),
  entered_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (user_id, day)
);
alter table public.fp_weighins enable row level security;
drop policy if exists "fp_weighins read" on public.fp_weighins;
create policy "fp_weighins read" on public.fp_weighins for select
  using (public.fp_is_staff() or (user_id = auth.uid() and public.fp_has_nutrition()));
drop policy if exists "fp_weighins insert" on public.fp_weighins;
create policy "fp_weighins insert" on public.fp_weighins for insert
  with check (public.fp_is_staff() or (user_id = auth.uid() and public.fp_has_nutrition()));
drop policy if exists "fp_weighins update" on public.fp_weighins;
create policy "fp_weighins update" on public.fp_weighins for update
  using (public.fp_is_staff() or (user_id = auth.uid() and public.fp_has_nutrition()))
  with check (public.fp_is_staff() or (user_id = auth.uid() and public.fp_has_nutrition()));
drop policy if exists "fp_weighins delete" on public.fp_weighins;
create policy "fp_weighins delete" on public.fp_weighins for delete
  using (public.fp_is_staff() or user_id = auth.uid());
grant select, insert, update, delete on public.fp_weighins to authenticated;

-- ---------- Body fat from skinfolds ----------
-- sites: millimetres by site name. Which sites each method needs:
--   jp3 men: chest, abdomen, thigh;  jp3 women: triceps, suprailiac, thigh
--   jp7: chest, midaxillary, triceps, subscapular, abdomen, suprailiac, thigh
--   dw4: biceps, triceps, subscapular, suprailiac
create or replace function public.fp_skinfold_sites(p_protocol text, p_sex text) returns text[]
language sql immutable as $$
  select case p_protocol
    when 'jp3' then case when p_sex = 'male' then array['chest','abdomen','thigh'] else array['triceps','suprailiac','thigh'] end
    when 'jp7' then array['chest','midaxillary','triceps','subscapular','abdomen','suprailiac','thigh']
    when 'dw4' then array['biceps','triceps','subscapular','suprailiac']
  end
$$;

create or replace function public.fp_body_fat(p_protocol text, p_sex text, p_age integer, p_sites jsonb) returns numeric
language plpgsql immutable as $$
declare s numeric := 0; site text; v numeric; bd numeric; c numeric; m numeric;
begin
  foreach site in array public.fp_skinfold_sites(p_protocol, p_sex) loop
    v := (p_sites ->> site)::numeric;
    if v is null or v <= 0 or v > 100 then raise exception 'Enter the % skinfold in mm (between 1 and 100)', site; end if;
    s := s + v;
  end loop;
  if p_protocol = 'jp7' then
    bd := case when p_sex = 'male' then 1.112 - 0.00043499 * s + 0.00000055 * s * s - 0.00028826 * p_age
                                   else 1.097 - 0.00046971 * s + 0.00000056 * s * s - 0.00012828 * p_age end;
  elsif p_protocol = 'jp3' then
    bd := case when p_sex = 'male' then 1.10938 - 0.0008267 * s + 0.0000016 * s * s - 0.0002574 * p_age
                                   else 1.0994921 - 0.0009929 * s + 0.0000023 * s * s - 0.0001392 * p_age end;
  else -- Durnin & Womersley (1974), by age band
    if p_sex = 'male' then
      select x.c, x.m into c, m from (values (16, 1.1533, 0.0643), (17, 1.1620, 0.0630), (20, 1.1631, 0.0632), (30, 1.1422, 0.0544), (40, 1.1620, 0.0700), (50, 1.1715, 0.0779)) as x(a, c, m)
        where x.a <= greatest(p_age, 16) order by x.a desc limit 1;
    else
      select x.c, x.m into c, m from (values (16, 1.1369, 0.0598), (17, 1.1549, 0.0678), (20, 1.1599, 0.0717), (30, 1.1423, 0.0632), (40, 1.1333, 0.0612), (50, 1.1339, 0.0645)) as x(a, c, m)
        where x.a <= greatest(p_age, 16) order by x.a desc limit 1;
    end if;
    bd := c - m * log(10, s);
  end if;
  return round(495 / bd - 450, 1);
end $$;

-- ---------- Caliper tests (coaches only), start and end of each block ----------
create table if not exists public.fp_skinfolds (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  stage       text not null check (stage in ('start', 'end')),
  block_start date not null,             -- the Burn block it belongs to (the programme's start date)
  tested_on   date not null,
  protocol    text not null check (protocol in ('jp3', 'jp7', 'dw4')),
  sex         text not null check (sex in ('male', 'female')),
  age         integer not null check (age between 16 and 90),
  weight_kg   numeric(5,1) check (weight_kg is null or weight_kg between 25 and 350),
  sites       jsonb not null,
  body_fat    numeric(4,1),              -- set by the trigger below
  note        text check (note is null or char_length(note) <= 300),
  entered_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, block_start, stage)
);
create or replace function public.fp_skinfolds_calc() returns trigger language plpgsql as $$
begin
  new.body_fat := public.fp_body_fat(new.protocol, new.sex, new.age, new.sites);
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists fp_skinfolds_calc on public.fp_skinfolds;
create trigger fp_skinfolds_calc before insert or update on public.fp_skinfolds
  for each row execute function public.fp_skinfolds_calc();

alter table public.fp_skinfolds enable row level security;
drop policy if exists "fp_skinfolds read" on public.fp_skinfolds;
create policy "fp_skinfolds read" on public.fp_skinfolds for select
  using (public.fp_is_staff() or (user_id = auth.uid() and public.fp_has_nutrition()));
drop policy if exists "fp_skinfolds staff write" on public.fp_skinfolds;
create policy "fp_skinfolds staff write" on public.fp_skinfolds for all
  using (public.fp_is_staff()) with check (public.fp_is_staff());
grant select, insert, update, delete on public.fp_skinfolds to authenticated;

-- ---------- The coach dashboard: as in 007, plus the block, weight change and body fat ----------
drop function if exists public.fp_burn_summary(date, date);
create or replace function public.fp_burn_summary(p_from date, p_to date)
returns table (user_id uuid, name text, email text, avatar_url text, programmes text,
               kcal_week integer, protein_target integer, carbs_target integer, fat_target integer,
               week_kcal numeric, days_logged integer, avg_kcal numeric, avg_protein numeric, avg_carbs numeric, avg_fat numeric,
               sessions_set integer, sessions_done integer, last_logged date,
               steps_target integer, avg_steps numeric, avg_active_kcal numeric, days_synced integer, last_synced date,
               kcal_target integer,
               block_start date, block_weeks integer, weight_start numeric, weight_now numeric, bf_start numeric, bf_end numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.fp_is_staff() then raise exception 'Only coaches and admins can see the Burn dashboard'; end if;
  return query
  with clients as (
    select p.user_id, p.name, p.email, p.avatar_url, string_agg(distinct k.name, ', ') as programmes,
           max(k.starts_on) as block_start, max(k.weeks)::int as block_weeks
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
    (select max(x.day) from public.fp_activity x where x.user_id = c.user_id),
    t.kcal,
    c.block_start, c.block_weeks,
    -- First weigh-in of this block (from its start, or the last 12 weeks if it has no start date), and the latest up to p_to.
    (select w.weight_kg from public.fp_weighins w where w.user_id = c.user_id and w.day >= coalesce(c.block_start, p_from - 84) and w.day <= p_to order by w.day limit 1),
    (select w.weight_kg from public.fp_weighins w where w.user_id = c.user_id and w.day <= p_to order by w.day desc limit 1),
    (select f.body_fat from public.fp_skinfolds f where f.user_id = c.user_id and f.stage = 'start' order by f.block_start desc limit 1),
    (select f.body_fat from public.fp_skinfolds f where f.user_id = c.user_id and f.stage = 'end' order by f.block_start desc limit 1)
  from clients c
  left join lateral (select x.kcal_week, x.kcal, x.protein, x.carbs, x.fat, x.steps from public.fp_targets x
                     where x.user_id = c.user_id and x.starts_on <= p_from order by x.starts_on desc limit 1) t on true
  left join sess se on se.user_id = c.user_id
  left join act ac on ac.user_id = c.user_id
  order by c.name nulls last, c.email;
end $$;

revoke execute on function public.fp_burn_summary(date, date) from public, anon;
grant execute on function public.fp_burn_summary(date, date) to authenticated;

-- Check: select public.fp_body_fat('jp7','male',35,'{"chest":12,"midaxillary":15,"triceps":11,"subscapular":16,"abdomen":25,"suprailiac":18,"thigh":14}');
