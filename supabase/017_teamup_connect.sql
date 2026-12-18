-- 017: members connect their own TeamUp account ("Connect TeamUp" on the Account tab).
-- TeamUp lets only the member themselves join or leave a waitlist, so the site keeps a TeamUp sign-in
-- for each member who connects, and uses it for those actions. The member signs in on TeamUp's own
-- page (OAuth with PKCE); the site never sees their TeamUp password.
--
-- All three tables have row level security on and NO policies: only the fp-teamup function (service
-- role) can read or write them. Members never see the tokens, not even their own.
-- Rows go when the member's account is deleted (on delete cascade). Safe to run more than once.

-- A member's TeamUp sign-in. TeamUp replaces the refresh token every time it is used.
create table if not exists public.fp_teamup_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  customer_id text,
  teamup_email text,
  access_token text,
  access_expires_at timestamptz,
  refresh_token text not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.fp_teamup_links enable row level security;

-- Sign-ins in progress: the one-off state and PKCE verifier, kept for 15 minutes at most.
create table if not exists public.fp_teamup_oauth (
  state text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  verifier text not null,
  created_at timestamptz not null default now()
);
alter table public.fp_teamup_oauth enable row level security;

-- Waitlists joined through the site. TeamUp's business API does not list waitlist places, so the
-- site remembers the ones it made, to show "On the waitlist". A booking in TeamUp takes priority.
create table if not exists public.fp_teamup_waitlist (
  user_id uuid not null references auth.users (id) on delete cascade,
  event_id text not null,
  event_day date,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);
alter table public.fp_teamup_waitlist enable row level security;

-- Belt and braces: the signed-in and public roles get no access at all.
revoke all on public.fp_teamup_links, public.fp_teamup_oauth, public.fp_teamup_waitlist from anon, authenticated;

select tablename, rowsecurity,
  (select count(*) from pg_policies p where p.tablename = t.tablename) as policies
from pg_tables t where schemaname = 'public' and tablename in ('fp_teamup_links', 'fp_teamup_oauth', 'fp_teamup_waitlist');
