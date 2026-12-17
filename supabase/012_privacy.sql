-- ============================================================================
-- Fitness Pacific: going live, privacy (run after 011; safe to run again)
--
-- 1. Consent for The Burn's health data. Food logs, weight, body fat and Apple Health activity
--    are health data under UK GDPR, so a Burn member agrees before any of it is collected.
--    The Nutrition tab asks once and records when they agreed.
-- 2. "Delete my account" on the Account tab. Deleting the login removes everything tied to it
--    (every fp_* table references auth.users with on delete cascade). The photo is removed by
--    the app first, through storage.
--
-- Demo content is kept: the demo Burn member is marked as having agreed, so the demo still
-- opens straight onto the Nutrition tab.
-- ============================================================================

alter table public.fp_profiles add column if not exists health_consent_at timestamptz;

create or replace function public.fp_my_health_consent()
returns timestamptz
language sql stable security definer set search_path = public as $$
  select health_consent_at from public.fp_profiles where user_id = auth.uid();
$$;

create or replace function public.fp_give_health_consent()
returns timestamptz
language sql security definer set search_path = public as $$
  update public.fp_profiles set health_consent_at = coalesce(health_consent_at, now())
  where user_id = auth.uid()
  returning health_consent_at;
$$;

-- Coaches see who has agreed on The Burn tab.
create or replace function public.fp_health_consents()
returns table (user_id uuid, health_consent_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.user_id, p.health_consent_at from public.fp_profiles p where public.fp_is_staff();
$$;

create or replace function public.fp_delete_my_account()
returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if public.fp_is_admin() then
    raise exception 'Website admins can''t delete their own account here. Ask another admin to take you off the admin list first.';
  end if;
  delete from auth.users where id = me;
end $$;

revoke execute on function public.fp_my_health_consent(), public.fp_give_health_consent(),
  public.fp_health_consents(), public.fp_delete_my_account() from public, anon;
grant execute on function public.fp_my_health_consent(), public.fp_give_health_consent(),
  public.fp_health_consents(), public.fp_delete_my_account() to authenticated;

-- Keep the demo Burn member working as before.
update public.fp_profiles set health_consent_at = coalesce(health_consent_at, now())
where email = 'burn.demo@example.com';

-- Check: select column_name from information_schema.columns where table_name = 'fp_profiles' and column_name = 'health_consent_at';
