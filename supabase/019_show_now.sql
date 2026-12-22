-- ============================================================================
-- Fitness Pacific: "Show members now" on a session (run after 011; safe to run again)
--   Programmes set to "live the next day" keep each session secret on its own day. A coach can now
--   tick "Show members now" on one session to let members see it (and its leaderboard) straight away.
-- ============================================================================
alter table public.fp_workouts add column if not exists show_now boolean not null default false;

-- Whether members can see this session yet: shown early by a coach, or its programme's normal rule.
create or replace function public.fp_w_open(p_track uuid, p_day date, p_show boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_show, false) or public.fp_revealed(p_track, p_day);
$$;

create or replace function public.fp_can_score(p_workout uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.fp_workouts w where w.id = p_workout and w.tracked and (
    public.fp_is_staff() or (w.published and public.fp_can_view_track(w.track_id)
      and (public.fp_w_open(w.track_id, w.day, w.show_now) or w.day = public.fp_today()))));
$$;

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
      and (public.fp_w_open(w.track_id, w.day, w.show_now) or (w.day = public.fp_today() and s.user_id = auth.uid()))))
    and (s.public or s.user_id = auth.uid());
$$;

create or replace function public.fp_toggle_five(p_score uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (
    select 1 from public.fp_scores s join public.fp_workouts w on w.id = s.workout_id
    where s.id = p_score and s.public and s.user_id <> me
      and (public.fp_is_staff() or (w.published and public.fp_can_view_track(w.track_id) and public.fp_w_open(w.track_id, w.day, w.show_now)))
  ) then return; end if;
  if exists (select 1 from public.fp_fives where score_id = p_score and user_id = me) then
    delete from public.fp_fives where score_id = p_score and user_id = me;
  else
    insert into public.fp_fives (score_id, user_id) values (p_score, me);
  end if;
end $$;

create or replace function public.fp_board_today()
returns table (id uuid, track_id uuid, day date, tracked boolean, score_type text, part integer, team boolean)
language sql stable security definer set search_path = public as $$
  select w.id, w.track_id, w.day, w.tracked, w.score_type,
    (row_number() over (partition by w.track_id order by w.created_at))::int, w.team
  from public.fp_workouts w
  where w.day = public.fp_today() and w.published
    and public.fp_can_view_track(w.track_id) and not public.fp_w_open(w.track_id, w.day, w.show_now);
$$;

drop policy if exists "fp_workouts read" on public.fp_workouts;
create policy "fp_workouts read" on public.fp_workouts for select
  using (public.fp_is_staff() or (published and public.fp_can_view_track(track_id) and public.fp_w_open(track_id, day, show_now)));

revoke execute on function public.fp_w_open(uuid, date, boolean) from public, anon;
grant execute on function public.fp_w_open(uuid, date, boolean) to authenticated;
revoke execute on function public.fp_leaderboard(uuid), public.fp_board_today() from public, anon;
grant execute on function public.fp_leaderboard(uuid), public.fp_board_today() to authenticated;

-- Check: select column_name from information_schema.columns where table_name = 'fp_workouts' and column_name = 'show_now';
