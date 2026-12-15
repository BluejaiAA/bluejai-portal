-- Upgrade 18: third-party training logged by clients, with certificates
-- Level 3 and Level 2 can log training for anyone on their matrix; Level 1 for themselves only.
-- Anyone logging can add a new course column. Certificates are seen by Amie, Level 2/3 and the person it belongs to.

alter table public.training add column if not exists provider text;
alter table public.training add column if not exists notes text;
alter table public.training add column if not exists cert_path text;      -- path in the 'certs' bucket: <client>/<staff>/<file>
alter table public.training add column if not exists logged_by uuid references auth.users(id) on delete set null;
alter table public.training add column if not exists logged_at timestamptz;

-- the current user's own row on the matrix (matched by email); Level 1 users are added if they have none
create or replace function public.my_staff_id(c uuid, make boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare em text; nm text; sid uuid;
begin
  select lower(p.email), coalesce(nullif(p.full_name, ''), p.email) into em, nm from public.profiles p
   where p.id = auth.uid() and p.role = 'client' and p.client_id = c and (p.access_expires is null or p.access_expires >= current_date);
  if em is null or not public.mfa_ok() then return null; end if;
  select id into sid from public.staff where client_id = c and lower(email) = em and active order by created_at limit 1;
  if sid is null and make then
    insert into public.staff (client_id, name, email) values (c, nm, em) returning id into sid;
  end if;
  return sid;
end $$;

-- log (or update) a training record; returns the training id
create or replace function public.log_training(c uuid, p_staff uuid, p_course uuid, p_course_name text,
  p_completed date, p_expires date, p_provider text, p_notes text, p_cert text) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid := p_staff; cid uuid := p_course; tid uuid; lvl1 boolean := false;
begin
  if public.can_contribute(c) then
    if sid is null then raise exception 'Choose the person'; end if;
    if not exists (select 1 from public.staff where id = sid and client_id = c) then raise exception 'That person is not on this matrix'; end if;
  elsif public.is_level1() and public.my_client() = c and public.mfa_ok() then
    lvl1 := true;
    sid := public.my_staff_id(c, true);
    if sid is null then raise exception 'Not allowed'; end if;
  else
    raise exception 'Not allowed';
  end if;
  if cid is null then
    if coalesce(trim(p_course_name), '') = '' then raise exception 'Name the course'; end if;
    select id into cid from public.courses where client_id = c and lower(name) = lower(trim(p_course_name)) limit 1;
    if cid is null then
      insert into public.courses (client_id, name, sort) values (c, trim(p_course_name), 50) returning id into cid;
    end if;
  elsif not exists (select 1 from public.courses where id = cid and (client_id = c or client_id is null)) then
    raise exception 'Unknown course';
  end if;
  if p_cert is not null and split_part(p_cert, '/', 1) <> c::text then raise exception 'Bad certificate path'; end if;
  insert into public.training as t (client_id, staff_id, course_id, completed_on, expires_on, provider, notes, cert_path, logged_by, logged_at)
  values (c, sid, cid, p_completed, p_expires, nullif(trim(p_provider), ''), nullif(trim(p_notes), ''), p_cert, auth.uid(), now())
  on conflict (staff_id, course_id) do update set completed_on = excluded.completed_on, expires_on = excluded.expires_on,
    provider = excluded.provider, notes = excluded.notes, cert_path = coalesce(excluded.cert_path, t.cert_path),
    logged_by = excluded.logged_by, logged_at = excluded.logged_at
  returning id into tid;
  return tid;
end $$;

-- a Level 1 user's own training records (they can't read the whole matrix)
create or replace function public.my_training(c uuid) returns table (id uuid, course_id uuid, course text, completed_on date,
  expires_on date, provider text, notes text, cert_path text)
language sql stable security definer set search_path = public as $$
  select t.id, t.course_id, co.name, t.completed_on, t.expires_on, t.provider, t.notes, t.cert_path
  from public.training t join public.courses co on co.id = t.course_id
  where t.client_id = c and t.staff_id = public.my_staff_id(c, false)
  order by co.name
$$;

-- course names a Level 1 user can pick from
create or replace function public.my_courses(c uuid) returns table (id uuid, name text)
language sql stable security definer set search_path = public as $$
  select co.id, co.name from public.courses co
  where (co.client_id = c or co.client_id is null) and public.can_see_any(c, null)
  order by co.sort, co.name
$$;

-- certificates bucket
insert into storage.buckets (id, name, public, file_size_limit) values ('certs', 'certs', false, 20971520) on conflict (id) do nothing;

create or replace function public.cert_ok(path text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare c uuid; s uuid;
begin
  begin c := split_part(path, '/', 1)::uuid; s := split_part(path, '/', 2)::uuid; exception when others then return false; end;
  return public.is_adviser()
    or (public.can_contribute(c))
    or (public.my_client() = c and public.my_staff_id(c, false) = s);
end $$;

drop policy if exists "certs read" on storage.objects;
create policy "certs read" on storage.objects for select to authenticated using (bucket_id = 'certs' and public.cert_ok(name));
drop policy if exists "certs upload" on storage.objects;
create policy "certs upload" on storage.objects for insert to authenticated with check (bucket_id = 'certs' and public.cert_ok(name));

grant execute on function public.log_training(uuid, uuid, uuid, text, date, date, text, text, text) to authenticated;
grant execute on function public.my_training(uuid) to authenticated;
grant execute on function public.my_courses(uuid) to authenticated;
grant execute on function public.my_staff_id(uuid, boolean) to authenticated;
