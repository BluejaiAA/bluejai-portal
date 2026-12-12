-- Upgrade 10: online training courses (Workshop Wise and later ones).
-- Course files live in a private storage bucket "courses", one folder per course code
-- (e.g. ISO/course.bluejai.json, ISO/thumb.jpg, ISO/ISO_module1_en-GB_v1.0.mp4).
-- Amie switches courses on per client. Anyone with a login at that client can take them.
-- A pass records a certificate number and goes on the client's training matrix.
-- Safe to run more than once.

alter table public.clients add column if not exists courses text[] not null default '{}';

create table if not exists public.course_results (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text,
  email text,
  course_code text not null,
  course_title text,
  version text,
  modules_done int not null default 0,
  score int,
  out_of int,
  attempts int not null default 0,
  passed boolean not null default false,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  expires_on date,
  cert_no text unique,
  updated_at timestamptz not null default now(),
  unique (user_id, course_code)
);
create index if not exists course_results_client on public.course_results (client_id);
alter table public.course_results enable row level security;
grant select on public.course_results to authenticated;

drop policy if exists cr_read on public.course_results;
create policy cr_read on public.course_results for select using (
  public.mfa_ok() and (
    user_id = auth.uid()
    or public.is_adviser()
    or (client_id = public.my_client() and public.my_access() in ('admin', 'download'))
  ));
-- no direct writes: progress and results go through the two functions below

create sequence if not exists public.course_cert_seq start 1001;

-- is this course switched on for my client?
create or replace function public.course_ok(code text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.mfa_ok() and (public.is_adviser() or exists (
    select 1 from public.clients c where c.id = public.my_client() and code = any (c.courses)))
$$;

-- save how far someone has got through a course
create or replace function public.course_progress(code text, title text, ver text, done int)
returns void language plpgsql security definer set search_path = public as $$
declare c uuid := public.my_client(); p record;
begin
  if c is null or not public.course_ok(code) then raise exception 'This course is not available to you'; end if;
  select full_name, email into p from public.profiles where id = auth.uid();
  insert into public.course_results (client_id, user_id, name, email, course_code, course_title, version, modules_done)
  values (c, auth.uid(), p.full_name, p.email, code, title, ver, greatest(done, 0))
  on conflict (user_id, course_code) do update
    set modules_done = greatest(public.course_results.modules_done, excluded.modules_done),
        course_title = excluded.course_title, version = excluded.version, updated_at = now();
end $$;

-- record a test result; on a pass, issue a certificate number and update the training matrix
create or replace function public.course_complete(code text, title text, ver text, got int, total int, pass_mark int,
                                                  matrix_name text, refresher_months int)
returns public.course_results language plpgsql security definer set search_path = public as $$
declare c uuid := public.my_client(); p record; r public.course_results; ok boolean; st uuid; cr uuid; exp date;
begin
  if c is null or not public.course_ok(code) then raise exception 'This course is not available to you'; end if;
  if got < 0 or total <= 0 or got > total then raise exception 'Invalid score'; end if;
  select full_name, email, job_title into p from public.profiles where id = auth.uid();
  ok := got >= pass_mark;
  exp := case when ok and coalesce(refresher_months, 0) > 0 then (current_date + make_interval(months => refresher_months))::date end;
  insert into public.course_results (client_id, user_id, name, email, course_code, course_title, version, modules_done, score, out_of, attempts, passed, completed_at, expires_on, cert_no)
  values (c, auth.uid(), p.full_name, p.email, code, title, ver, 5, got, total, 1, ok,
          case when ok then now() end, exp,
          case when ok then 'BJ-' || code || '-' || nextval('public.course_cert_seq') end)
  on conflict (user_id, course_code) do update set
    score = excluded.score, out_of = excluded.out_of, attempts = public.course_results.attempts + 1,
    modules_done = greatest(public.course_results.modules_done, excluded.modules_done),
    passed = public.course_results.passed or excluded.passed,
    completed_at = case when excluded.passed then now() else public.course_results.completed_at end,
    expires_on = case when excluded.passed then excluded.expires_on else public.course_results.expires_on end,
    cert_no = case when excluded.passed then excluded.cert_no else public.course_results.cert_no end,
    name = excluded.name, email = excluded.email, course_title = excluded.course_title, version = excluded.version, updated_at = now()
  returning * into r;

  if ok then
    -- the training matrix: find (or add) this person in the staff list, and the course in the course list
    select id into st from public.staff where client_id = c and active and lower(email) = lower(p.email) limit 1;
    if st is null then
      insert into public.staff (client_id, name, job_role, email) values (c, coalesce(p.full_name, p.email, 'Portal user'), p.job_title, p.email) returning id into st;
    end if;
    select id into cr from public.courses where client_id is null and name = coalesce(matrix_name, title) limit 1;
    if cr is null then
      insert into public.courses (client_id, name, sort) values (null, coalesce(matrix_name, title), 100) returning id into cr;
    end if;
    insert into public.training (client_id, staff_id, course_id, completed_on, expires_on)
    values (c, st, cr, current_date, exp)
    on conflict (staff_id, course_id) do update set completed_on = excluded.completed_on, expires_on = excluded.expires_on;
  end if;
  return r;
end $$;

grant execute on function public.course_ok(text) to authenticated;
grant execute on function public.course_progress(text, text, text, int) to authenticated;
grant execute on function public.course_complete(text, text, text, int, int, int, text, int) to authenticated;

-- private storage for the course files
insert into storage.buckets (id, name, public) values ('courses', 'courses', false) on conflict (id) do nothing;
drop policy if exists "courses read" on storage.objects;
create policy "courses read" on storage.objects for select to authenticated
  using (bucket_id = 'courses' and public.course_ok(split_part(name, '/', 1)));
drop policy if exists "courses adviser write" on storage.objects;
create policy "courses adviser write" on storage.objects for insert to authenticated
  with check (bucket_id = 'courses' and public.is_adviser());
drop policy if exists "courses adviser update" on storage.objects;
create policy "courses adviser update" on storage.objects for update to authenticated
  using (bucket_id = 'courses' and public.is_adviser());
drop policy if exists "courses adviser delete" on storage.objects;
create policy "courses adviser delete" on storage.objects for delete to authenticated
  using (bucket_id = 'courses' and public.is_adviser());
