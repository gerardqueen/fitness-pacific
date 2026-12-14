-- ============================================================================
-- Fitness Pacific: calories back to a daily target for The Burn (run after 006; safe to run again)
--   Coaches now set calories a day, like protein, carbs and fat. kcal_week stays in the table and is
--   kept equal to 7 x the daily figure by a trigger, so an older app build that still sends or reads
--   the weekly figure keeps working. Existing targets become their weekly figure / 7, rounded.
-- ============================================================================

alter table public.fp_targets add column if not exists kcal integer;
update public.fp_targets set kcal = round(kcal_week / 7.0) where kcal is null;
alter table public.fp_targets alter column kcal set not null;
alter table public.fp_targets drop constraint if exists fp_targets_kcal_check;
alter table public.fp_targets add constraint fp_targets_kcal_check check (kcal between 800 and 6000);

-- Whichever of the two the app sent wins; the other follows. The daily figure wins if both changed.
create or replace function public.fp_targets_kcal_sync() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.kcal is not null then new.kcal_week := new.kcal * 7;
    elsif new.kcal_week is not null then new.kcal := round(new.kcal_week / 7.0); end if;
  else
    if new.kcal is distinct from old.kcal then new.kcal_week := new.kcal * 7;
    elsif new.kcal_week is distinct from old.kcal_week then new.kcal := round(new.kcal_week / 7.0); end if;
  end if;
  return new;
end $$;
drop trigger if exists fp_targets_kcal_sync on public.fp_targets;
create trigger fp_targets_kcal_sync before insert or update on public.fp_targets
  for each row execute function public.fp_targets_kcal_sync();

-- ---------- The coach dashboard: as in 006, plus the daily calorie target ----------
drop function if exists public.fp_burn_summary(date, date);
create or replace function public.fp_burn_summary(p_from date, p_to date)
returns table (user_id uuid, name text, email text, avatar_url text, programmes text,
               kcal_week integer, protein_target integer, carbs_target integer, fat_target integer,
               week_kcal numeric, days_logged integer, avg_kcal numeric, avg_protein numeric, avg_carbs numeric, avg_fat numeric,
               sessions_set integer, sessions_done integer, last_logged date,
               steps_target integer, avg_steps numeric, avg_active_kcal numeric, days_synced integer, last_synced date,
               kcal_target integer)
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
    (select max(x.day) from public.fp_activity x where x.user_id = c.user_id),
    t.kcal
  from clients c
  left join lateral (select x.kcal_week, x.kcal, x.protein, x.carbs, x.fat, x.steps from public.fp_targets x
                     where x.user_id = c.user_id and x.starts_on <= p_from order by x.starts_on desc limit 1) t on true
  left join sess se on se.user_id = c.user_id
  left join act ac on ac.user_id = c.user_id
  order by c.name nulls last, c.email;
end $$;

revoke execute on function public.fp_burn_summary(date, date) from public, anon;
grant execute on function public.fp_burn_summary(date, date) to authenticated;

-- Check: select kcal, kcal_week, protein from public.fp_targets order by starts_on desc limit 5;
