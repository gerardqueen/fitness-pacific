-- ============================================================================
-- Fitness Pacific: team workouts on the leaderboard (run after 002; safe to run again)
--   A coach can mark a workout as a team workout (pairs, threes, teams). Members then say who they
--   worked with when they log the score ("with Jenny and Mark"), as plain text: nobody is tagged or
--   notified, and each person logs their own score. Any score can also carry a short comment, which
--   shows on the leaderboard with it.
-- ============================================================================
alter table public.fp_workouts add column if not exists team boolean not null default false;
alter table public.fp_scores add column if not exists partners text;
alter table public.fp_scores drop constraint if exists fp_scores_partners_check;
alter table public.fp_scores add constraint fp_scores_partners_check check (partners is null or char_length(partners) <= 120);

-- The leaderboard, as in 002, plus who they worked with.
drop function if exists public.fp_leaderboard(uuid);
create or replace function public.fp_leaderboard(p_workout uuid)
returns table (score_id uuid, name text, value numeric, rx boolean, note text, is_public boolean, is_me boolean, fives integer, i_fived boolean, partners text)
language sql stable security definer set search_path = public as $$
  select s.id, coalesce(p.name, 'Member'), s.value, s.rx, s.note, s.public, s.user_id = auth.uid(),
    (select count(*)::int from public.fp_fives f where f.score_id = s.id),
    exists (select 1 from public.fp_fives f where f.score_id = s.id and f.user_id = auth.uid()),
    s.partners
  from public.fp_scores s
  join public.fp_workouts w on w.id = s.workout_id
  left join public.fp_profiles p on p.user_id = s.user_id
  where s.workout_id = p_workout
    and (public.fp_is_staff() or (w.published and public.fp_can_view_track(w.track_id)
      and (public.fp_revealed(w.track_id, w.day) or (w.day = public.fp_today() and s.user_id = auth.uid()))))
    and (s.public or s.user_id = auth.uid());
$$;

-- Today's secret workouts, as in 002, plus whether each is a team workout (so the score box can ask).
drop function if exists public.fp_board_today();
create or replace function public.fp_board_today()
returns table (id uuid, track_id uuid, day date, tracked boolean, score_type text, part integer, team boolean)
language sql stable security definer set search_path = public as $$
  select w.id, w.track_id, w.day, w.tracked, w.score_type,
    (row_number() over (partition by w.track_id order by w.created_at))::int, w.team
  from public.fp_workouts w
  where w.day = public.fp_today() and w.published
    and public.fp_can_view_track(w.track_id) and not public.fp_revealed(w.track_id, w.day);
$$;

revoke execute on function public.fp_leaderboard(uuid), public.fp_board_today() from public, anon;
grant execute on function public.fp_leaderboard(uuid), public.fp_board_today() to authenticated;

-- Check: select column_name from information_schema.columns where table_name = 'fp_scores' and column_name = 'partners';
