-- 015: a button on each membership card that goes to TeamUp (or the enquiry form), plus an £8 drop-in.
-- Safe to run more than once.
alter table public.fp_memberships add column if not exists link text;
alter table public.fp_memberships add column if not exists button text;
alter table public.fp_memberships drop constraint if exists fp_memberships_link_ok;
alter table public.fp_memberships add constraint fp_memberships_link_ok
  check (link is null or link = '' or (char_length(link) <= 300 and (link ~ '^https://' or link ~ '^#[a-z-]+$')));
alter table public.fp_memberships drop constraint if exists fp_memberships_button_ok;
alter table public.fp_memberships add constraint fp_memberships_button_ok check (button is null or char_length(button) <= 30);

-- TeamUp's own buy pages (checked 18 Dec 2026). Only fills in cards that have no link yet.
update public.fp_memberships set link = 'https://goteamup.com/p/88113-fitness-pacific/memberships/108119/buy/', button = coalesce(button, 'Book your free class')
  where name ilike '%free%' and coalesce(link, '') = '';
update public.fp_memberships set link = 'https://goteamup.com/p/88113-fitness-pacific/memberships/plans/140716/buy/', button = coalesce(button, 'Join')
  where name ilike '%unlimited%' and coalesce(link, '') = '';
update public.fp_memberships set link = 'https://goteamup.com/p/88113-fitness-pacific/memberships/plans/140717/buy/', button = coalesce(button, 'Join')
  where name ilike '%three%' and coalesce(link, '') = '';
update public.fp_memberships set link = 'https://goteamup.com/p/88113-fitness-pacific/memberships/plans/140718/buy/', button = coalesce(button, 'Join')
  where name ilike '%two%' and coalesce(link, '') = '';
update public.fp_memberships set link = '#enquire', button = coalesce(button, 'Ask about The Burn')
  where name ilike '%burn%' and coalesce(link, '') = '';

-- The £8 drop-in, after "Two a week". TeamUp has no drop-in pass yet, so it goes to the TeamUp
-- schedule (pick a class, TeamUp asks for payment) until one is made; then paste its buy link here.
do $$
declare s int;
begin
  if not exists (select 1 from public.fp_memberships where name ilike '%drop%in%') then
    select coalesce(max(sort), 0) + 1 into s from public.fp_memberships where name ilike '%two%' or name ilike '%three%' or name ilike '%unlimited%' or name ilike '%free%';
    update public.fp_memberships set sort = sort + 1 where sort >= s;
    insert into public.fp_memberships (name, price, period, description, highlight, published, sort, link, button)
    values ('Drop in', '£8', 'per class', 'One class, no membership needed. Pay on TeamUp with your saved card.', false, true, s,
            'https://goteamup.com/p/88113-fitness-pacific/', 'Book a drop-in');
  end if;
end $$;

select name, price, period, button, link, sort from public.fp_memberships order by sort;
