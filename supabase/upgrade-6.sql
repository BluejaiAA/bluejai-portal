-- Optional reminder emails: Amie switches them on per client, and each user can opt out.
-- Safe to run more than once.
alter table public.clients  add column if not exists reminders boolean not null default false;
alter table public.profiles add column if not exists email_reminders boolean not null default true;
