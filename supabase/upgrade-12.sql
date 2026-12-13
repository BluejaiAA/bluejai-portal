-- Upgrade 12: directors allocate training courses and read-and-sign documents (e.g. to new starters).
-- Safe to run more than once.

-- courses allocated to a person, with a due date
create table if not exists public.course_assignments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  course_code text not null,
  due_on date,
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, course_code)
);
create index if not exists course_assignments_client on public.course_assignments (client_id);
alter table public.course_assignments enable row level security;
grant select, insert, update, delete on public.course_assignments to authenticated;
drop policy if exists ca_read on public.course_assignments;
create policy ca_read on public.course_assignments for select to authenticated using (
  public.mfa_ok() and (user_id = auth.uid() or public.is_adviser()
    or (client_id = public.my_client() and public.my_access() in ('admin', 'download'))));
drop policy if exists ca_write on public.course_assignments;
create policy ca_write on public.course_assignments for all to authenticated
  using (public.can_manage(client_id)) with check (public.can_manage(client_id) and public.can_see_any(client_id, null));

-- anyone asked to read and sign can see their own request (Level 1 included), so it shows on their home page
create or replace function public.my_signoff(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.signoff_people p where p.signoff_id = s and p.user_id = auth.uid())
$$;
grant execute on function public.my_signoff(uuid) to authenticated;
drop policy if exists signoffs_self_read on public.signoffs;
create policy signoffs_self_read on public.signoffs for select to authenticated using (public.mfa_ok() and public.my_signoff(id));
drop policy if exists signp_self_read on public.signoff_people;
create policy signp_self_read on public.signoff_people for select to authenticated using (user_id = auth.uid());
