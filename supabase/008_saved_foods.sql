-- ============================================================================
-- Fitness Pacific: favourite foods and saved meals for The Burn (run after 005; safe to run again)
--   A favourite is one food at the amount they usually have; a saved meal is a few foods added
--   together in one tap ("My usual breakfast"). Both live here, one row each, with the foods in
--   `items` exactly as they go into fp_food_log (name, brand, barcode, grams, kcal, protein,
--   carbs, fat, per100). `meal` is where a saved meal was saved from, so the app can offer it there.
--
-- Who sees it: only the member, and only while they're on a programme with nutrition (The Burn).
-- ============================================================================

create table if not exists public.fp_saved_foods (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('food', 'meal')),
  name       text not null check (char_length(name) between 1 and 120),
  meal       text check (meal is null or meal in ('breakfast','lunch','dinner','snacks')),
  items      jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  created_at timestamptz not null default now(),
  last_used  timestamptz
);
create index if not exists fp_saved_foods_user on public.fp_saved_foods (user_id, kind);

alter table public.fp_saved_foods enable row level security;
drop policy if exists "fp_saved_foods own read" on public.fp_saved_foods;
create policy "fp_saved_foods own read" on public.fp_saved_foods for select
  using (user_id = auth.uid() and public.fp_has_nutrition());
drop policy if exists "fp_saved_foods own insert" on public.fp_saved_foods;
create policy "fp_saved_foods own insert" on public.fp_saved_foods for insert
  with check (user_id = auth.uid() and public.fp_has_nutrition());
drop policy if exists "fp_saved_foods own update" on public.fp_saved_foods;
create policy "fp_saved_foods own update" on public.fp_saved_foods for update
  using (user_id = auth.uid() and public.fp_has_nutrition()) with check (user_id = auth.uid() and public.fp_has_nutrition());
drop policy if exists "fp_saved_foods own delete" on public.fp_saved_foods;
create policy "fp_saved_foods own delete" on public.fp_saved_foods for delete using (user_id = auth.uid());
grant select, insert, update, delete on public.fp_saved_foods to authenticated;

-- Check: select kind, name, jsonb_array_length(items) from public.fp_saved_foods order by created_at desc limit 5;
