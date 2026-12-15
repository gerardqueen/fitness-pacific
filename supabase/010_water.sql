-- ============================================================================
-- Fitness Pacific: water for The Burn (run after 005; safe to run again)
--   Members tap glasses on the Nutrition tab (a glass is about 250 ml); one row a day.
--   Coaches see the count next to each day of food. Same access rules as the food log.
-- ============================================================================
create table if not exists public.fp_water (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day        date not null,
  glasses    smallint not null default 0 check (glasses between 0 and 20),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.fp_water enable row level security;
drop policy if exists "fp_water read" on public.fp_water;
create policy "fp_water read" on public.fp_water for select
  using (public.fp_is_staff() or (user_id = auth.uid() and public.fp_has_nutrition()));
drop policy if exists "fp_water own insert" on public.fp_water;
create policy "fp_water own insert" on public.fp_water for insert
  with check (user_id = auth.uid() and public.fp_has_nutrition());
drop policy if exists "fp_water own update" on public.fp_water;
create policy "fp_water own update" on public.fp_water for update
  using (user_id = auth.uid() and public.fp_has_nutrition()) with check (user_id = auth.uid() and public.fp_has_nutrition());
drop policy if exists "fp_water own delete" on public.fp_water;
create policy "fp_water own delete" on public.fp_water for delete using (user_id = auth.uid());
grant select, insert, update, delete on public.fp_water to authenticated;

-- Check: select day, glasses from public.fp_water order by day desc limit 7;
