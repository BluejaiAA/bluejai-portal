-- Upgrade 21: the yearly pre-use check pack runs from the date checks were switched on for a client.
-- Safe to run more than once.
alter table public.clients add column if not exists checks_since date;

create or replace function public.checks_since_set() returns trigger language plpgsql as $$
begin
  if new.checks_on and not coalesce(old.checks_on, false) and new.checks_since is null then new.checks_since := current_date; end if;
  return new;
end $$;
drop trigger if exists clients_checks_since on public.clients;
create trigger clients_checks_since before insert or update of checks_on on public.clients
  for each row execute function public.checks_since_set();

-- clients already switched on (the Window Wizards demo) start today
update public.clients set checks_since = current_date where checks_on and checks_since is null;
