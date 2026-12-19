-- 018: testimonials on the homepage ("What members say"): people who have done The Burn, a
-- transformation, or just love the classes. Added in the website admin (Testimonials tab). The section
-- stays hidden on the homepage until at least one is published. Safe to run more than once.
create table if not exists public.fp_testimonials (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 80),     -- as they want it shown, e.g. "Sarah M."
  label      text check (char_length(label) <= 60),                        -- e.g. "The Burn · 6 weeks", "Member since 2021"
  quote      text not null check (char_length(quote) between 1 and 700),
  result     text check (char_length(result) <= 60),                       -- optional highlight, e.g. "Down 8kg"
  photo_url  text,
  published  boolean not null default false,                               -- hidden until ticked
  sort       integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.fp_testimonials enable row level security;
drop policy if exists "fp_testimonials public read" on public.fp_testimonials;
create policy "fp_testimonials public read" on public.fp_testimonials for select using (published or public.fp_is_admin());
drop policy if exists "fp_testimonials admin write" on public.fp_testimonials;
create policy "fp_testimonials admin write" on public.fp_testimonials
  for all using (public.fp_is_admin()) with check (public.fp_is_admin());

select count(*) as testimonials, (select count(*) from pg_policies where tablename = 'fp_testimonials') as policies from public.fp_testimonials;
