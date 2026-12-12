-- Upgrade 9: responsible people on actions, the 7-day RIDDOR check, toolbox talks and
-- calendar subscriptions. Safe to run more than once.

-- 1. responsible people: flag people on the staff list, and tick them on each action
alter table public.staff add column if not exists responsible boolean not null default false;
alter table public.actions add column if not exists assignees jsonb not null default '[]';   -- [{t:'s'|'u', id, name, email}]

-- 2. the 7-day RIDDOR check on injury reports
alter table public.incidents add column if not exists riddor_check text check (riddor_check in ('yes','no','unsure'));
alter table public.incidents add column if not exists riddor_checked_at timestamptz;
alter table public.incidents add column if not exists riddor_checked_by uuid references public.profiles(id) on delete set null;
alter table public.incidents add column if not exists riddor_nudged_at timestamptz;

-- the person who reported it (any level) or a manager can answer; nothing else on the report changes
create or replace function public.answer_riddor(inc uuid, answer text) returns void
language plpgsql security definer set search_path = public as $$
declare i public.incidents;
begin
  if answer not in ('yes','no','unsure') then raise exception 'Answer yes, no or unsure'; end if;
  select * into i from public.incidents where id = inc;
  if i.id is null then raise exception 'Report not found'; end if;
  if not (public.is_adviser() or (public.mfa_ok() and (i.reported_by = auth.uid() or public.can_contribute(i.client_id)))) then
    raise exception 'Not allowed';
  end if;
  update public.incidents set riddor_check = answer, riddor_checked_at = now(), riddor_checked_by = auth.uid(),
         riddor = riddor or answer = 'yes'
   where id = inc;
end $$;
revoke all on function public.answer_riddor(uuid, text) from public;
grant execute on function public.answer_riddor(uuid, text) to authenticated;

-- 3. toolbox talks
create table if not exists public.toolbox_talks (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  title text not null,
  given_on date not null default current_date,
  given_by text,
  notes text,
  document_id uuid references public.documents(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.toolbox_attendees (
  id uuid primary key default gen_random_uuid(),
  talk_id uuid not null references public.toolbox_talks(id) on delete cascade,
  staff_id uuid references public.staff(id) on delete set null,
  name text not null,
  signature text,            -- signature drawn on screen, as a small PNG data URL
  signed_at timestamptz
);
alter table public.toolbox_talks enable row level security;
alter table public.toolbox_attendees enable row level security;

drop policy if exists tbt_read on public.toolbox_talks;
create policy tbt_read on public.toolbox_talks for select to authenticated using (public.can_see(client_id, site_id));
drop policy if exists tbt_write on public.toolbox_talks;
create policy tbt_write on public.toolbox_talks for all to authenticated
  using (public.is_adviser() or public.can_contribute(client_id)) with check (public.is_adviser() or public.can_contribute(client_id));
drop policy if exists tba_read on public.toolbox_attendees;
create policy tba_read on public.toolbox_attendees for select to authenticated
  using (exists (select 1 from public.toolbox_talks t where t.id = talk_id and public.can_see(t.client_id, t.site_id)));
drop policy if exists tba_write on public.toolbox_attendees;
create policy tba_write on public.toolbox_attendees for all to authenticated
  using (exists (select 1 from public.toolbox_talks t where t.id = talk_id and (public.is_adviser() or public.can_contribute(t.client_id))))
  with check (exists (select 1 from public.toolbox_talks t where t.id = talk_id and (public.is_adviser() or public.can_contribute(t.client_id))));
grant all on public.toolbox_talks, public.toolbox_attendees to authenticated;

-- 4. calendar subscriptions: each person gets a private feed link
alter table public.profiles add column if not exists cal_token text;
create unique index if not exists profiles_cal_token on public.profiles(cal_token) where cal_token is not null;
create or replace function public.my_calendar_token(reset boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if auth.uid() is null or not public.mfa_ok() then raise exception 'Not allowed'; end if;
  select cal_token into t from public.profiles where id = auth.uid();
  if t is null or reset then
    t := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    update public.profiles set cal_token = t where id = auth.uid();
  end if;
  return t;
end $$;
revoke all on function public.my_calendar_token(boolean) from public;
grant execute on function public.my_calendar_token(boolean) to authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on public.toolbox_talks, public.toolbox_attendees to service_role;
  end if;
end $$;

-- 5. reminder emails: weekly (Monday) or monthly (1st), never daily
alter table public.clients add column if not exists reminder_frequency text not null default 'off'
  check (reminder_frequency in ('off','weekly','monthly'));
update public.clients set reminder_frequency = 'weekly' where reminders and reminder_frequency = 'off';
