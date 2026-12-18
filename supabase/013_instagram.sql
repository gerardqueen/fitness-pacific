-- Fitness Pacific: the Instagram strip on the homepage.
-- One row holds the gym's Instagram token and the latest posts. The token never leaves the server:
-- this table has row level security on and no policies, so only the fp-instagram function
-- (which uses the service role) can read or write it. The website asks that function for the posts.
create table if not exists public.fp_instagram (
  id                 int primary key default 1 check (id = 1),
  token              text,
  username           text,
  connected_at       timestamptz,
  token_refreshed_at timestamptz,
  posts              jsonb not null default '[]'::jsonb,
  fetched_at         timestamptz,
  error              text
);
alter table public.fp_instagram enable row level security;
revoke all on public.fp_instagram from anon, authenticated;
insert into public.fp_instagram (id) values (1) on conflict (id) do nothing;
