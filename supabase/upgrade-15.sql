-- Upgrade 15: responder flags (first aiders, fire wardens, spill responders, mental health first aiders)
-- and job role packs (the risk assessments and training each job needs). Safe to run more than once.

-- flags and job roles on each person in the training matrix (portal users have a matrix row too, matched by email)
alter table public.staff add column if not exists responder text[] not null default '{}';   -- faw, efaw, fire, spill, mhfa
alter table public.staff add column if not exists job_roles uuid[] not null default '{}';

-- which matrix courses back each flag, set once per client: {"faw":[course ids], "efaw":[...], "fire":[...], "spill":[...], "mhfa":[...]}
alter table public.clients add column if not exists responder_courses jsonb not null default '{}'::jsonb;

-- job role packs
create table if not exists public.job_roles (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null,
  description text,
  docs uuid[] not null default '{}',            -- documents to read and sign
  courses text[] not null default '{}',         -- Bluejai online course codes
  matrix_courses uuid[] not null default '{}',  -- training matrix courses needed
  status text not null default 'draft' check (status in ('draft', 'live')),
  sort int not null default 0,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists job_roles_client on public.job_roles (client_id);
alter table public.job_roles enable row level security;
grant select, insert, update, delete on public.job_roles to authenticated;
drop policy if exists jr_read on public.job_roles;
create policy jr_read on public.job_roles for select to authenticated using (
  public.mfa_ok() and (public.is_adviser() or (client_id = public.my_client() and public.my_access() in ('admin', 'download'))));
drop policy if exists jr_write on public.job_roles;
create policy jr_write on public.job_roles for all to authenticated
  using (public.can_manage(client_id)) with check (public.can_manage(client_id));

-- Level 2, Level 3 and Amie can set responder flags (staff rows are otherwise Level 3 and Amie only)
create or replace function public.set_responder(s uuid, flags text[]) returns void
language plpgsql security definer set search_path = public as $$
declare c uuid;
begin
  select client_id into c from public.staff where id = s;
  if c is null then raise exception 'Person not found'; end if;
  if not public.mfa_ok() or not (public.is_adviser() or (c = public.my_client() and public.my_access() in ('admin', 'download'))) then
    raise exception 'Not allowed'; end if;
  update public.staff set responder = coalesce((select array_agg(distinct f) from unnest(flags) f where f in ('faw', 'efaw', 'fire', 'spill', 'mhfa')), '{}') where id = s;
end $$;
grant execute on function public.set_responder(uuid, text[]) to authenticated;

-- Level 3 and Amie set which certificates back each flag
create or replace function public.set_responder_courses(c uuid, m jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.mfa_ok() or not public.can_manage(c) then raise exception 'Not allowed'; end if;
  update public.clients set responder_courses = coalesce(m, '{}'::jsonb) where id = c;
end $$;
grant execute on function public.set_responder_courses(uuid, jsonb) to authenticated;

-- everyone at the client (Level 1 included) can see who the responders are and whether their certificate is in date
create or replace function public.responders(c uuid)
returns table (staff_id uuid, name text, site_id uuid, job_role text, flag text, course text, expires_on date, recorded boolean)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.site_id, s.job_role, f.flag, best.course, best.expires_on, best.course is not null
  from public.staff s
  cross join lateral unnest(s.responder) as f(flag)
  left join lateral (
    select co.name as course, t.expires_on
    from public.training t join public.courses co on co.id = t.course_id
    where t.staff_id = s.id and t.course_id::text in (
      select jsonb_array_elements_text(coalesce((select responder_courses -> f.flag from public.clients where id = c), '[]'::jsonb)))
    order by t.expires_on desc nulls first limit 1) best on true
  where s.client_id = c and s.active and public.mfa_ok() and public.can_see_any(c, null)
$$;
grant execute on function public.responders(uuid) to authenticated;
