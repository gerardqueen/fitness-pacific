-- ============================================================================
-- Fitness Pacific: demo content, so the gym can look round before launch (safe to run again)
--   - Classes for last week and this week, and The Burn sessions (4 a week) for both weeks,
--     with fixed ids so they can be removed in one go (see the bottom of this file).
--   - The Burn set to a 6 week block that started Monday 7 December 2026.
--   - If the account burn.demo@example.com exists: makes it an active member on The Burn with
--     weekly targets, a meal plan for this week, food logged for last week and today, scores
--     on last week's sessions and a few PBs. Once 006_activity.sql has been run, also a 10,000
--     step target and a week of steps as if synced from Apple Health.
-- Create that account first in Supabase: Authentication → Users → Add user → Create new user,
-- email burn.demo@example.com, any password, "Auto confirm user" ticked. Then run this.
-- ============================================================================
do $$
declare
  cls uuid := (select id from public.fp_tracks where name = 'Classes' order by sort limit 1);
  brn uuid := (select id from public.fp_tracks where name = 'The Burn' order by sort limit 1);
  demo uuid := (select id from auth.users where lower(email) = 'burn.demo@example.com');
  wk1 date := date '2026-12-07';   -- last week (Burn week 1)
  wk2 date := date '2026-12-14';   -- this week (Burn week 2)
  i int; d date;
begin
  if cls is null or brn is null then raise exception 'Run 002 and 005 first: the Classes or The Burn programme is missing'; end if;
  update public.fp_tracks set starts_on = wk1, weeks = 6 where id = brn;

  -- ---------- Workouts (ids f0000000-...-0000000000NN) ----------
  insert into public.fp_workouts (id, track_id, day, title, body, tracked, score_type, published) values
  -- Classes, last week
  ('f0000000-0000-4000-8000-000000000101', cls, wk1 + 0, 'Monday grind', E'A. Back squat 5 x 5 @ {75% Back Squat}\nB. For time, 3 rounds: 500m row, 15 kettlebell swings, 12 burpees', true, 'time', true),
  ('f0000000-0000-4000-8000-000000000102', cls, wk1 + 1, 'Partner pain', E'In pairs, AMRAP 20: 20 cal row, 20 wall balls, 20 box jumps. One works, one rests.\nScore is total rounds and reps.', true, 'rounds_reps', true),
  ('f0000000-0000-4000-8000-000000000103', cls, wk1 + 2, 'Hump day', E'A. Deadlift 4 x 6 @ {70% Deadlift}\nB. EMOM 16: 12 cal ski, 10 dumbbell thrusters, 8 toes-to-bar, rest. Score is total reps.', true, 'reps', true),
  ('f0000000-0000-4000-8000-000000000104', cls, wk1 + 3, 'Thursday sweat', 'For time: 1000m row, 50 air squats, 40 sit-ups, 30 push-ups, 20 burpees, 1000m row', true, 'time', true),
  ('f0000000-0000-4000-8000-000000000105', cls, wk1 + 4, 'Friday finisher', E'A. Bench press 5 x 5 @ {72.5% Bench Press}\nB. 4 rounds: 400m run, 15 kettlebell swings, 10 dumbbell snatches', true, 'time', true),
  ('f0000000-0000-4000-8000-000000000106', cls, wk1 + 5, 'Saturday team WOD', 'Teams of three, 40 minutes: as many calories as you can on row, ski and bike, swapping every minute.', true, 'reps', true),
  -- Classes, this week (each stays secret until the day after)
  ('f0000000-0000-4000-8000-000000000111', cls, wk2 + 0, 'Engine room', E'A. Front squat 5 x 3 @ {80% Front Squat}\nB. 5 rounds for time: 15 cal bike, 12 goblet squats, 9 burpees over the bike', true, 'time', true),
  ('f0000000-0000-4000-8000-000000000112', cls, wk2 + 1, 'Twelve days of fitness', 'The Christmas classic: 1 to 12, building up, every round from the top. Coach has the list on the board.', true, 'time', true),
  ('f0000000-0000-4000-8000-000000000113', cls, wk2 + 2, 'Midweek mixer', E'A. Strict press 5 x 5 @ {70% Strict Press}\nB. AMRAP 15: 10 pull-ups, 15 kettlebell swings, 20 lunges. Score is rounds and reps.', true, 'rounds_reps', true),
  ('f0000000-0000-4000-8000-000000000114', cls, wk2 + 3, 'Row and grow', '10 x 250m row, 1 minute rest between. Score is your total time for the ten rows.', true, 'time', true),
  ('f0000000-0000-4000-8000-000000000115', cls, wk2 + 4, 'Festive Friday', 'Pairs, 30 minutes: as many rounds as possible of 20 wall balls, 15 box jumps, 10 burpees. Score is total reps.', true, 'reps', true),
  ('f0000000-0000-4000-8000-000000000116', cls, wk2 + 5, 'Saturday team WOD', 'Teams of three, 40 minutes on row, ski and bike, swapping every minute. Score is total calories.', true, 'reps', true),
  -- The Burn, week 1
  ('f0000000-0000-4000-8000-000000000201', brn, wk1 + 0, 'Burn week 1 · Day 1: full body', E'A. Goblet squat 4 x 12\nB. 3 rounds: 12 dumbbell rows, 10 push-ups, 30 second plank\nC. 10 minutes: 1 minute bike hard, 1 minute easy. Score is total calories.', true, 'reps', true),
  ('f0000000-0000-4000-8000-000000000202', brn, wk1 + 1, 'Burn week 1 · Day 2: conditioning', '30 minutes, as many rounds as you can: 500m row, 20 walking lunges, 15 sit-ups. Keep moving.', true, 'rounds_reps', true),
  ('f0000000-0000-4000-8000-000000000203', brn, wk1 + 3, 'Burn week 1 · Day 3: lower body', E'A. Romanian deadlift 4 x 10\nB. 4 x 400m run @ {85% 1k Run}, 90 seconds rest. Score is your total run time.', true, 'time', true),
  ('f0000000-0000-4000-8000-000000000204', brn, wk1 + 4, 'Burn week 1 · Day 4: finisher', 'For time: 100 cal row, with 10 burpees at the start of every 3 minutes.', true, 'time', true),
  -- The Burn, week 2
  ('f0000000-0000-4000-8000-000000000211', brn, wk2 + 0, 'Burn week 2 · Day 1: full body', E'A. Dumbbell split squat 4 x 10 each leg\nB. 3 rounds: 12 ring rows, 12 dumbbell presses, 40 second plank\nC. 12 minutes: 1 minute ski hard, 1 minute easy. Score is total calories.', true, 'reps', true),
  ('f0000000-0000-4000-8000-000000000212', brn, wk2 + 1, 'Burn week 2 · Day 2: conditioning', '35 minutes, as many rounds as you can: 15 cal bike, 15 kettlebell swings, 15 box step-ups.', true, 'rounds_reps', true),
  ('f0000000-0000-4000-8000-000000000213', brn, wk2 + 3, 'Burn week 2 · Day 3: lower body', E'A. Trap bar deadlift 4 x 8\nB. 5 x 400m run @ {85% 1k Run}, 90 seconds rest. Score is your total run time.', true, 'time', true),
  ('f0000000-0000-4000-8000-000000000214', brn, wk2 + 4, 'Burn week 2 · Day 4: finisher', 'For time: 50 cal row, 40 wall balls, 30 sit-ups, 20 burpees, 10 cal row.', true, 'time', true)
  on conflict (id) do nothing;

  insert into public.fp_workout_notes (workout_id, notes) values
  ('f0000000-0000-4000-8000-000000000111', 'Demo session. Scale burpees over the bike to step-overs for anyone new.'),
  ('f0000000-0000-4000-8000-000000000211', 'Demo session. Check split squat depth; elevate the back foot only if knees are happy.')
  on conflict (workout_id) do nothing;

  if demo is null then
    raise notice 'Workouts added. No burn.demo@example.com account yet, so no member data was added. Create it and run this again.';
    return;
  end if;

  -- ---------- The demo member ----------
  insert into public.fp_profiles (user_id, email, name, role, status, board_default)
  values (demo, 'burn.demo@example.com', 'Burn Demo', 'member', 'active', true)
  on conflict (user_id) do update set name = 'Burn Demo', status = 'active', role = 'member', board_default = true;
  insert into public.fp_track_access (track_id, user_id) values (brn, demo) on conflict do nothing;

  insert into public.fp_targets (user_id, starts_on, kcal_week, protein, carbs, fat, note) values
    (demo, wk1, 12600, 150, 170, 60, 'Weeks 1 and 2: hit 150g protein every day and keep the weekend inside the week.')
  on conflict (user_id, starts_on) do nothing;

  -- Meal plan for this week (4 meals a day), replaced on each run.
  delete from public.fp_meal_plans where user_id = demo and day between wk2 and wk2 + 6;
  for i in 0..6 loop
    d := wk2 + i;
    insert into public.fp_meal_plans (user_id, day, meal, title, details, kcal, protein, carbs, fat, sort) values
      (demo, d, 'breakfast', case when i % 2 = 0 then 'Overnight oats with berries' else 'Eggs on toast' end,
        case when i % 2 = 0 then '50g oats, 150ml semi-skimmed milk, 100g Greek yoghurt, handful of berries' else '3 eggs, 2 slices wholemeal toast, spinach' end,
        case when i % 2 = 0 then 420 else 390 end, case when i % 2 = 0 then 30 else 27 end, case when i % 2 = 0 then 55 else 32 end, case when i % 2 = 0 then 9 else 16 end, 1),
      (demo, d, 'lunch', case when i % 3 = 0 then 'Chicken and rice bowl' when i % 3 = 1 then 'Tuna salad wrap' else 'Turkey chilli (leftovers)' end,
        case when i % 3 = 0 then '150g chicken breast, 125g cooked rice, peppers, sweet chilli' when i % 3 = 1 then '1 tin tuna, light mayo, wholemeal wrap, salad' else '1 portion from last night' end,
        case when i % 3 = 0 then 520 when i % 3 = 1 then 430 else 480 end, case when i % 3 = 0 then 45 when i % 3 = 1 then 38 else 40 end, case when i % 3 = 0 then 60 when i % 3 = 1 then 40 else 45 end, case when i % 3 = 0 then 10 when i % 3 = 1 then 12 else 14 end, 2),
      (demo, d, 'dinner', case when i % 2 = 0 then 'Lean beef chilli with rice' else 'Salmon, potatoes and greens' end,
        case when i % 2 = 0 then '150g 5% beef mince, kidney beans, chopped tomatoes, 100g rice' else '1 salmon fillet, 200g new potatoes, broccoli' end,
        case when i % 2 = 0 then 610 else 590 end, case when i % 2 = 0 then 48 else 40 end, case when i % 2 = 0 then 62 else 45 end, case when i % 2 = 0 then 16 else 24 end, 3),
      (demo, d, 'snacks', 'Protein shake and an apple', '1 scoop whey with water, 1 apple', 220, 26, 24, 3, 4);
  end loop;

  -- Food logged: every day last week (a bit over at the weekend), and breakfast today. Replaced on each run.
  delete from public.fp_food_log where user_id = demo and day between wk1 and wk2 + 6;
  for i in 0..6 loop
    d := wk1 + i;
    insert into public.fp_food_log (user_id, day, meal, name, brand, grams, kcal, protein, carbs, fat, per100) values
      (demo, d, 'breakfast', 'Porridge oats', 'Scott''s', 50, 187, 5.5, 30, 4, '{"kcal":374,"protein":11,"carbs":60,"fat":8}'),
      (demo, d, 'breakfast', 'Greek style yoghurt 0%', 'Fage', 170, 92, 17, 5.1, 0.3, '{"kcal":54,"protein":10,"carbs":3,"fat":0.2}'),
      (demo, d, 'lunch', case when i % 2 = 0 then 'Chicken and rice bowl' else 'Tuna salad wrap' end, null, null, case when i % 2 = 0 then 520 else 430 end, case when i % 2 = 0 then 45 else 38 end, case when i % 2 = 0 then 60 else 40 end, case when i % 2 = 0 then 10 else 12 end, null),
      (demo, d, 'dinner', case when i >= 5 then 'Takeaway pizza (half)' when i % 2 = 0 then 'Lean beef chilli with rice' else 'Salmon, potatoes and greens' end, null, null,
        case when i >= 5 then 1050 when i % 2 = 0 then 610 else 590 end, case when i >= 5 then 42 when i % 2 = 0 then 48 else 40 end, case when i >= 5 then 120 when i % 2 = 0 then 62 else 45 end, case when i >= 5 then 40 when i % 2 = 0 then 16 else 24 end, null),
      (demo, d, 'snacks', 'Protein bar', 'Grenade', 60, 214, 20, 13, 8, '{"kcal":357,"protein":33,"carbs":22,"fat":13}');
    if i in (1, 3, 5) then
      insert into public.fp_food_log (user_id, day, meal, name, brand, grams, kcal, protein, carbs, fat, per100) values
        (demo, d, 'snacks', 'Banana', null, 120, 107, 1.3, 27, 0.4, '{"kcal":89,"protein":1.1,"carbs":23,"fat":0.3}');
    end if;
  end loop;
  insert into public.fp_food_log (user_id, day, meal, name, brand, grams, kcal, protein, carbs, fat, per100, plan_id)
  select demo, wk2, 'breakfast', p.title, null, null, p.kcal, p.protein, p.carbs, p.fat, null, p.id
  from public.fp_meal_plans p where p.user_id = demo and p.day = wk2 and p.meal = 'breakfast';

  -- Scores on last week's sessions (on the leaderboard), and today's Burn day 1.
  insert into public.fp_scores (workout_id, user_id, value, rx, public) values
    ('f0000000-0000-4000-8000-000000000101', demo, 812, true, true),
    ('f0000000-0000-4000-8000-000000000102', demo, 6014, true, true),
    ('f0000000-0000-4000-8000-000000000103', demo, 172, false, true),
    ('f0000000-0000-4000-8000-000000000105', demo, 905, true, true),
    ('f0000000-0000-4000-8000-000000000201', demo, 118, true, true),
    ('f0000000-0000-4000-8000-000000000202', demo, 5007, true, true),
    ('f0000000-0000-4000-8000-000000000203', demo, 418, true, true),
    ('f0000000-0000-4000-8000-000000000204', demo, 731, true, true)
  on conflict (workout_id, user_id) do nothing;

  -- Steps and activity as if synced from Apple Health (needs 006_activity.sql), with a 10,000 step target.
  if to_regclass('public.fp_activity') is not null then
    update public.fp_targets set steps = 10000 where user_id = demo and starts_on = wk1 and steps is null;
    insert into public.fp_activity (user_id, day, steps, active_kcal, workouts, workout_min)
    select demo, wk1 + v.i, v.steps, v.active, v.w, v.m
    from (values (0, 11240, 610, 1, 48), (1, 9420, 540, 1, 45), (2, 12860, 470, 0, 0), (3, 8130, 590, 1, 50),
                 (4, 10650, 430, 0, 0), (5, 14310, 720, 1, 55), (6, 6920, 260, 0, 0), (7, 4215, 185, 0, 0)) as v(i, steps, active, w, m)
    on conflict (user_id, day) do update set steps = excluded.steps, active_kcal = excluded.active_kcal,
      workouts = excluded.workouts, workout_min = excluded.workout_min, updated_at = now();
  end if;

  -- A few PBs, so the percentages in the programming fill in.
  if not exists (select 1 from public.fp_benchmark_log where user_id = demo) then
    insert into public.fp_benchmark_log (user_id, name, value, day) values
      (demo, 'Back Squat', 80, wk1 - 70), (demo, 'Back Squat', 90, wk1 - 10), (demo, 'Front Squat', 72.5, wk1 - 20),
      (demo, 'Deadlift', 110, wk1 - 60), (demo, 'Deadlift', 125, wk1 - 5), (demo, 'Bench Press', 60, wk1 - 30),
      (demo, 'Strict Press', 42.5, wk1 - 15), (demo, '1k Run', 268, wk1 - 40), (demo, '1k Run', 255, wk1 - 3), (demo, '2k Row', 488, wk1 - 25);
  end if;

  raise notice 'Demo content added, including the burn.demo@example.com member.';
end $$;

-- Check: select title, day from public.fp_workouts where id::text like 'f0000000-%' order by day;

-- ---------- To remove the demo content before launch (un-comment and run) ----------
-- delete from public.fp_workouts where id::text like 'f0000000-0000-4000-8000-%';
-- delete from auth.users where lower(email) = 'burn.demo@example.com';  -- removes the demo member and all their data
