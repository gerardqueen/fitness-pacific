-- Fitness Pacific: beta feedback from the members area.
-- Members send one bug or one suggestion at a time (with an optional screenshot); admins track them on
-- the Feedback tab, set a status and can reply, and the member sees the status and reply under
-- "Your reports". Each new report is emailed to Ged by the fp-feedback-alert function.
create table if not exists public.fp_feedback (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text,
  email       text,
  kind        text not null check (kind in ('bug','idea')),
  area        text not null check (char_length(area) between 1 and 60),
  severity    text check (severity in ('blocker','annoying','minor')),
  body        text not null check (char_length(body) between 3 and 4000),
  screenshot  text check (char_length(screenshot) <= 300),
  context     jsonb not null default '{}'::jsonb,
  status      text not null default 'new' check (status in ('new','looking','planned','fixed','wontfix')),
  reply       text check (char_length(reply) <= 2000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz,
  emailed_at  timestamptz
);
create index if not exists fp_feedback_created on public.fp_feedback (created_at desc);
create index if not exists fp_feedback_user on public.fp_feedback (user_id);
alter table public.fp_feedback enable row level security;

-- Who sent it comes from their account, not from what the browser says; a new report always starts as
-- "new" with no reply. A bug keeps its severity, a suggestion has none.
create or replace function public.fp_feedback_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    select p.name, coalesce(p.email, u.email) into new.name, new.email
      from auth.users u left join public.fp_profiles p on p.user_id = u.id where u.id = auth.uid();
    new.status := 'new'; new.reply := null; new.emailed_at := null; new.updated_at := null; new.created_at := now();
    if new.kind = 'idea' then new.severity := null; end if;
    if new.screenshot is not null and new.screenshot not like auth.uid()::text || '/%' then new.screenshot := null; end if;
    if pg_column_size(new.context) > 4000 then new.context := '{}'::jsonb; end if;
  else
    -- Admins only change the status and the reply.
    new.user_id := old.user_id; new.name := old.name; new.email := old.email; new.kind := old.kind;
    new.area := old.area; new.severity := old.severity; new.body := old.body; new.screenshot := old.screenshot;
    new.context := old.context; new.created_at := old.created_at;
    if new.status is distinct from old.status or new.reply is distinct from old.reply then new.updated_at := now(); end if;
  end if;
  return new;
end $$;
drop trigger if exists fp_feedback_stamp on public.fp_feedback;
create trigger fp_feedback_stamp before insert or update on public.fp_feedback
  for each row execute function public.fp_feedback_stamp();

drop policy if exists "fp feedback send" on public.fp_feedback;
create policy "fp feedback send" on public.fp_feedback for insert to authenticated with check (auth.uid() is not null);
drop policy if exists "fp feedback read" on public.fp_feedback;
create policy "fp feedback read" on public.fp_feedback for select to authenticated using (user_id = auth.uid() or public.fp_is_admin());
drop policy if exists "fp feedback triage" on public.fp_feedback;
create policy "fp feedback triage" on public.fp_feedback for update to authenticated using (public.fp_is_admin()) with check (public.fp_is_admin());
drop policy if exists "fp feedback delete" on public.fp_feedback;
create policy "fp feedback delete" on public.fp_feedback for delete to authenticated using (public.fp_is_admin());
grant select, insert, update, delete on public.fp_feedback to authenticated;
revoke all on public.fp_feedback from anon;

-- Screenshots: a private bucket. Each member uploads only into fp-feedback/<their user id>/;
-- they can see their own, admins can see all (the admin tab uses short-lived signed links).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fp-feedback', 'fp-feedback', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];
drop policy if exists "fp feedback shot upload" on storage.objects;
create policy "fp feedback shot upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'fp-feedback' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fp feedback shot read" on storage.objects;
create policy "fp feedback shot read" on storage.objects for select to authenticated
  using (bucket_id = 'fp-feedback' and ((storage.foldername(name))[1] = auth.uid()::text or public.fp_is_admin()));
drop policy if exists "fp feedback shot delete" on storage.objects;
create policy "fp feedback shot delete" on storage.objects for delete to authenticated
  using (bucket_id = 'fp-feedback' and public.fp_is_admin());

-- Check: select count(*) from public.fp_feedback; select id, public from storage.buckets where id = 'fp-feedback';
