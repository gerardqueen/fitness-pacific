-- 016: feedback replies become a thread, and a replied report is "Answered" (off the Open list).
-- Every reply an admin saves is added to `thread` with its time, so earlier replies are kept.
-- Saving a reply on a report that is New or Looking at it marks it Answered.
-- Safe to run more than once.
alter table public.fp_feedback add column if not exists thread jsonb not null default '[]'::jsonb;
alter table public.fp_feedback drop constraint if exists fp_feedback_status_check;
alter table public.fp_feedback add constraint fp_feedback_status_check
  check (status in ('new','looking','answered','planned','fixed','wontfix'));

create or replace function public.fp_feedback_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    select p.name, coalesce(p.email, u.email) into new.name, new.email
      from auth.users u left join public.fp_profiles p on p.user_id = u.id where u.id = auth.uid();
    new.status := 'new'; new.reply := null; new.thread := '[]'::jsonb; new.emailed_at := null; new.updated_at := null; new.created_at := now();
    if new.kind = 'idea' then new.severity := null; end if;
    if new.screenshot is not null and new.screenshot not like auth.uid()::text || '/%' then new.screenshot := null; end if;
    if pg_column_size(new.context) > 4000 then new.context := '{}'::jsonb; end if;
  else
    -- Admins only change the status and add replies.
    new.user_id := old.user_id; new.name := old.name; new.email := old.email; new.kind := old.kind;
    new.area := old.area; new.severity := old.severity; new.body := old.body; new.screenshot := old.screenshot;
    new.context := old.context; new.created_at := old.created_at; new.thread := old.thread;
    if nullif(btrim(new.reply), '') is not null and new.reply is distinct from old.reply then
      new.thread := coalesce(old.thread, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('from', 'gym', 'body', new.reply, 'at', now()));
      if new.status in ('new', 'looking') then new.status := 'answered'; end if;
    elsif nullif(btrim(new.reply), '') is null then
      new.reply := old.reply; -- an empty reply box never wipes what was said
    end if;
    if new.status is distinct from old.status or new.reply is distinct from old.reply then new.updated_at := now(); end if;
  end if;
  return new;
end $$;

-- Reports already replied to: start their thread with that reply, and mark them Answered.
-- (The trigger keeps threads as they are, so it is off for this one-off fill.)
alter table public.fp_feedback disable trigger fp_feedback_stamp;
update public.fp_feedback
  set thread = jsonb_build_array(jsonb_build_object('from', 'gym', 'body', reply, 'at', coalesce(updated_at, created_at)))
  where reply is not null and thread = '[]'::jsonb;
update public.fp_feedback set status = 'answered' where reply is not null and status in ('new', 'looking');
alter table public.fp_feedback enable trigger fp_feedback_stamp;

select kind, status, jsonb_array_length(thread) as replies, to_char(updated_at, 'DD Mon HH24:MI') as updated from public.fp_feedback order by created_at;
