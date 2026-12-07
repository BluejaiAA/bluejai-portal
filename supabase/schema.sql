-- =====================================================================
-- Bluejai Client Portal: database, security rules and storage
-- Run this once in Supabase: SQL Editor > New query > paste > Run
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Core tables
-- ---------------------------------------------------------------------
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  logo_path text,                -- path in the 'logos' bucket
  brand_colour text default '#5D287A',
  ref_prefix text,               -- e.g. 1CAR, used for document references
  slug text unique,              -- short name for the client's sign-in link, e.g. 1st-choice
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.clients add column if not exists slug text unique;

create table if not exists public.sites (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null,
  address text,
  ref_code text,                 -- e.g. YV, added to references for this site
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  job_title text,
  role text not null default 'client' check (role in ('adviser','client')),
  client_id uuid references public.clients(id) on delete cascade,
  access text not null default 'download' check (access in ('admin','download','view')),
  site_ids uuid[],               -- null = all sites of the client
  access_expires date,           -- e.g. temporary insurer access
  created_at timestamptz not null default now()
);

create table if not exists public.folders (
  id text primary key,
  name text not null,
  short_name text not null,
  description text,
  sort int not null default 0
);

insert into public.folders (id, name, short_name, description, sort) values
 ('pol','H&S management system','H&S management system','The signed statement of intent, who is responsible for what, the arrangements that say how each topic is managed, and step-by-step procedures.',1),
 ('off','Office risk assessments','Office RAs','Risk assessments for reception, offices and admin work.',2),
 ('wks','Workshop risk assessments','Workshop RAs','Risk assessments for the workshop floor.',3),
 ('act','Work activity risk assessments','Work activity','Assessments for tasks rather than places, such as road testing and collecting vehicles.',4),
 ('fra','Fire risk assessment','Fire','Your fire risk assessment, emergency plan and fire safety records.',5),
 ('eqp','Work equipment','Work equipment','Statutory inspections and the register of work equipment.',6),
 ('fa','First aid','First aid','First aid needs assessment, first aiders and kit checks.',7),
 ('trn','Transport and driving','Transport & driving','Yard and vehicle movement safety, and driving for work.',8),
 ('hs','Health surveillance','Health surveillance','Health surveillance programme and exposure assessments.',9),
 ('bld','Building file','Building file','Everything about the building: asbestos, legionella and water, electrics, gas, fire alarm servicing and doors.',10),
 ('hse','HSE and inspection visits','HSE visits','Be ready for HSE, the fire authority or your insurer.',11),
 ('up','Shared with Amie','Shared with Amie','Documents and photos you have sent to Amie.',12)
on conflict (id) do update set name = excluded.name, short_name = excluded.short_name, description = excluded.description, sort = excluded.sort;

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,   -- null = all sites
  folder_id text not null references public.folders(id),
  sub_group text check (sub_group in ('Policy','Arrangements','Procedures')),
  title text not null,
  ref text,
  version text default '1.0',
  summary text,
  issued_on date default current_date,
  review_on date,
  kind text not null default 'document' check (kind in ('document','log','draft')),
  storage_path text,             -- path in the 'documents' bucket
  file_name text,
  file_type text,                -- pdf, docx, xlsx, jpg, png
  size_kb int,
  source text not null default 'adviser' check (source in ('adviser','client')),
  upload_status text check (upload_status in ('new','filed')),   -- for client uploads
  ask_id uuid,                   -- set when the upload answers a request from Amie
  uploaded_by uuid references public.profiles(id) on delete set null,
  hidden boolean not null default false,                         -- removed but kept in archive
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists documents_client_idx on public.documents(client_id, folder_id);

create table if not exists public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  version text,
  storage_path text,
  file_name text,
  issued_on date,
  created_at timestamptz not null default now()
);

create table if not exists public.acknowledgements (
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  acknowledged_at timestamptz not null default now(),
  primary key (document_id, user_id)
);

create table if not exists public.requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  about text not null,
  document_id uuid references public.documents(id) on delete set null,
  message text not null,
  status text not null default 'new' check (status in ('new','progress','done')),
  reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.asks (                         -- documents Amie has asked the client for
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  title text not null,
  reason text,
  due_on date,
  status text not null default 'open' check (status in ('open','received')),
  document_id uuid references public.documents(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  visit_type text not null default 'Safety MOT',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  location text,
  agenda jsonb not null default '[]'::jsonb,       -- [{"item":"...","who":"..."}]
  did jsonb not null default '[]'::jsonb,          -- ["what we did", ...]
  status text not null default 'planned' check (status in ('planned','done','cancelled')),
  report_document_id uuid references public.documents(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.actions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  visit_id uuid references public.visits(id) on delete set null,
  title text not null,
  owner text,
  due_on date,
  source text,
  status text not null default 'open' check (status in ('open','progress','done')),
  done_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.staff (                         -- people at the client (need not have logins)
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  name text not null,
  job_role text,
  email text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.signoffs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  sent_by uuid references public.profiles(id) on delete set null,
  sent_at timestamptz not null default now()
);

create table if not exists public.signoff_people (
  id uuid primary key default gen_random_uuid(),
  signoff_id uuid not null references public.signoffs(id) on delete cascade,
  staff_id uuid references public.staff(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  name text not null,
  token text not null unique default encode(gen_random_bytes(18), 'hex'),
  signed_at timestamptz,
  reminded_at timestamptz
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete cascade, -- null = standard course list
  name text not null,
  sort int default 0
);

create table if not exists public.training (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  staff_id uuid not null references public.staff(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  completed_on date,
  expires_on date,               -- null with completed_on = does not expire
  certificate_document_id uuid references public.documents(id) on delete set null,
  unique (staff_id, course_id)
);

create table if not exists public.key_dates (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  title text not null,
  category text,
  due_on date not null,
  reminders boolean not null default true,
  last_reminded date,
  document_id uuid references public.documents(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  incident_type text not null check (incident_type in ('Near miss','First aid','Lost time','Dangerous occurrence','Ill health')),
  occurred_on date not null default current_date,
  location text,
  injury text,
  description text not null,
  riddor boolean not null default false,
  status text not null default 'Reported' check (status in ('Reported','Investigated','Closed')),
  reported_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.coshh (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  product text not null,
  used_for text,
  hazards text[] not null default '{}',
  controls text,
  assessment_ref text,
  sds_document_id uuid references public.documents(id) on delete set null,
  review_on date,
  created_at timestamptz not null default now()
);

create table if not exists public.contractors (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  name text not null,
  work text,
  email text,
  rams_document_id uuid references public.documents(id) on delete set null,
  rams_ok boolean not null default false,
  insurance_expires date,
  inducted boolean not null default false,
  on_site boolean not null default false,
  last_signed_in timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.activity (
  id bigint generated always as identity primary key,
  client_id uuid references public.clients(id) on delete cascade,
  actor uuid references public.profiles(id) on delete set null,
  actor_name text,
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists activity_client_idx on public.activity(client_id, created_at desc);

create table if not exists public.settings (                      -- adviser-wide settings (one row)
  id int primary key default 1 check (id = 1),
  adviser_name text default 'Amie',
  adviser_email text default 'amie@bluejai.co.uk',
  adviser_phone text default '07823 884736',
  portal_url text default 'https://portal.bluejai.co.uk'
);
insert into public.settings (id) values (1) on conflict do nothing;

-- standard course list
insert into public.courses (client_id, name, sort)
select null, n, s from (values ('Induction',1),('Isocyanates and RPE',2),('Face-fit test',3),('IMI EV Level 3',4),('First Aid at Work',5),('Manual handling',6),('Fire warden',7),('Abrasive wheels',8)) v(n,s)
where not exists (select 1 from public.courses where client_id is null);

-- ---------------------------------------------------------------------
-- Helper functions used by the security rules
-- ---------------------------------------------------------------------
create or replace function public.mfa_ok() returns boolean
language sql stable as $$ select coalesce(auth.jwt()->>'aal','') = 'aal2' $$;

create or replace function public.is_adviser() returns boolean
language sql stable security definer set search_path = public as $$
  select public.mfa_ok() and exists (select 1 from public.profiles where id = auth.uid() and role = 'adviser')
$$;

create or replace function public.my_client() returns uuid
language sql stable security definer set search_path = public as $$
  select client_id from public.profiles
  where id = auth.uid() and role = 'client' and (access_expires is null or access_expires >= current_date)
$$;

create or replace function public.my_access() returns text
language sql stable security definer set search_path = public as $$
  select access from public.profiles where id = auth.uid()
$$;

-- can the current user see rows for this client and site?
create or replace function public.can_see(c uuid, s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.mfa_ok() and (
    public.is_adviser()
    or exists (select 1 from public.profiles p
               where p.id = auth.uid() and p.role = 'client' and p.client_id = c
                 and (p.access_expires is null or p.access_expires >= current_date)
                 and (p.site_ids is null or s is null or s = any(p.site_ids)))
  )
$$;

-- can the current user change day-to-day records for this client? (adviser, or client admin)
create or replace function public.can_manage(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_adviser() or (public.mfa_ok() and public.my_client() = c and public.my_access() = 'admin')
$$;

-- can the current user add everyday records (requests, reports, uploads)? any client user except view-only
create or replace function public.can_contribute(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_adviser() or (public.mfa_ok() and public.my_client() = c and public.my_access() in ('admin','download'))
$$;

create or replace function public.touch_updated() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists documents_touch on public.documents;
create trigger documents_touch before update on public.documents for each row execute function public.touch_updated();
drop trigger if exists requests_touch on public.requests;
create trigger requests_touch before update on public.requests for each row execute function public.touch_updated();

-- clients may only change limited columns on rows they manage
create or replace function public.guard_client_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_adviser() then return new; end if;   -- SQL editor / server, or Amie
  if tg_table_name = 'requests' then
    if new.status is distinct from old.status or new.reply is distinct from old.reply or new.client_id <> old.client_id then
      raise exception 'Only Amie can change the status of a request';
    end if;
  elsif tg_table_name = 'documents' then
    raise exception 'Only Amie can change documents';
  elsif tg_table_name = 'asks' then
    if new.title <> old.title or new.client_id <> old.client_id then raise exception 'Not allowed'; end if;
  end if;
  return new;
end $$;
drop trigger if exists requests_guard on public.requests;
create trigger requests_guard before update on public.requests for each row execute function public.guard_client_update();
drop trigger if exists documents_guard on public.documents;
create trigger documents_guard before update on public.documents for each row execute function public.guard_client_update();
drop trigger if exists asks_guard on public.asks;
create trigger asks_guard before update on public.asks for each row execute function public.guard_client_update();

-- a client's own profile row can't be used to raise their own access
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_adviser() then return new; end if;   -- SQL editor / server, or Amie
  if new.role <> old.role or new.client_id is distinct from old.client_id or new.access <> old.access
     or new.site_ids is distinct from old.site_ids or new.access_expires is distinct from old.access_expires then
    raise exception 'Only Amie can change access';
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles for each row execute function public.guard_profile();

-- staff can sign a document through their emailed link (no login), handled by this function
create or replace function public.sign_by_token(t text) returns json
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select sp.id, sp.name, sp.signed_at, d.title, c.name as client
    into r
    from public.signoff_people sp
    join public.signoffs s on s.id = sp.signoff_id
    join public.documents d on d.id = s.document_id
    join public.clients c on c.id = s.client_id
   where sp.token = t;
  if not found then return json_build_object('ok', false); end if;
  if r.signed_at is null then
    update public.signoff_people set signed_at = now() where id = r.id;
  end if;
  return json_build_object('ok', true, 'name', r.name, 'title', r.title, 'client', r.client);
end $$;
revoke all on function public.sign_by_token(text) from public;
grant execute on function public.sign_by_token(text) to anon, authenticated;

-- sign-in page branding for a client's own link (name, logo and colour only)
create or replace function public.branding(s text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('name', name, 'logo_path', logo_path, 'colour', brand_colour)
  from public.clients where slug = s and active
$$;
revoke all on function public.branding(text) from public;
grant execute on function public.branding(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------
alter table public.clients enable row level security;
alter table public.sites enable row level security;
alter table public.profiles enable row level security;
alter table public.folders enable row level security;
alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.acknowledgements enable row level security;
alter table public.requests enable row level security;
alter table public.asks enable row level security;
alter table public.visits enable row level security;
alter table public.actions enable row level security;
alter table public.staff enable row level security;
alter table public.signoffs enable row level security;
alter table public.signoff_people enable row level security;
alter table public.courses enable row level security;
alter table public.training enable row level security;
alter table public.key_dates enable row level security;
alter table public.incidents enable row level security;
alter table public.coshh enable row level security;
alter table public.contractors enable row level security;
alter table public.activity enable row level security;
alter table public.settings enable row level security;

-- drop old policies so this script can be run again safely
do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- folders and settings: readable by any signed-in user
create policy folders_read on public.folders for select to authenticated using (true);
create policy settings_read on public.settings for select to authenticated using (true);
create policy settings_write on public.settings for update to authenticated using (public.is_adviser()) with check (public.is_adviser());

-- clients and sites
create policy clients_read on public.clients for select to authenticated using (public.can_see(id, null));
create policy clients_write on public.clients for all to authenticated using (public.is_adviser()) with check (public.is_adviser());
create policy sites_read on public.sites for select to authenticated using (public.can_see(client_id, id));
create policy sites_write on public.sites for all to authenticated using (public.is_adviser()) with check (public.is_adviser());

-- profiles: everyone can read their own; client admins see their colleagues; adviser sees all
create policy profiles_self on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_read on public.profiles for select to authenticated using (public.is_adviser() or (public.mfa_ok() and client_id = public.my_client()));
create policy profiles_self_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_adviser on public.profiles for all to authenticated using (public.is_adviser()) with check (public.is_adviser());

-- documents
create policy docs_read on public.documents for select to authenticated
  using (public.can_see(client_id, site_id) and (not hidden or public.is_adviser()));
create policy docs_adviser on public.documents for all to authenticated using (public.is_adviser()) with check (public.is_adviser());
create policy docs_client_upload on public.documents for insert to authenticated
  with check (public.can_contribute(client_id) and source = 'client' and folder_id = 'up' and upload_status = 'new' and uploaded_by = auth.uid());

create policy versions_read on public.document_versions for select to authenticated
  using (exists (select 1 from public.documents d where d.id = document_id and public.can_see(d.client_id, d.site_id)));
create policy versions_adviser on public.document_versions for all to authenticated using (public.is_adviser()) with check (public.is_adviser());

create policy ack_read on public.acknowledgements for select to authenticated
  using (exists (select 1 from public.documents d where d.id = document_id and public.can_see(d.client_id, d.site_id)));
create policy ack_insert on public.acknowledgements for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.documents d where d.id = document_id and public.can_see(d.client_id, d.site_id)));

-- requests: client users create; Amie replies and sets status
create policy req_read on public.requests for select to authenticated using (public.can_see(client_id, null));
create policy req_insert on public.requests for insert to authenticated
  with check (public.is_adviser() or (public.mfa_ok() and client_id = public.my_client() and created_by = auth.uid() and status = 'new'));
create policy req_update on public.requests for update to authenticated using (public.is_adviser()) with check (public.is_adviser());

-- asks
create policy asks_read on public.asks for select to authenticated using (public.can_see(client_id, null));
create policy asks_adviser on public.asks for all to authenticated using (public.is_adviser()) with check (public.is_adviser());
create policy asks_fulfil on public.asks for update to authenticated using (public.can_contribute(client_id)) with check (public.can_contribute(client_id));

-- visits
create policy visits_read on public.visits for select to authenticated using (public.can_see(client_id, site_id));
create policy visits_adviser on public.visits for all to authenticated using (public.is_adviser()) with check (public.is_adviser());

-- day-to-day records: everyone at the client reads; adviser and client admins change
create policy actions_read on public.actions for select to authenticated using (public.can_see(client_id, site_id));
create policy actions_write on public.actions for all to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));
create policy actions_done on public.actions for update to authenticated using (public.can_contribute(client_id)) with check (public.can_contribute(client_id));

create policy staff_read on public.staff for select to authenticated using (public.can_see(client_id, site_id));
create policy staff_write on public.staff for all to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));

create policy signoffs_read on public.signoffs for select to authenticated using (public.can_see(client_id, null));
create policy signoffs_write on public.signoffs for all to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));
create policy signp_read on public.signoff_people for select to authenticated
  using (exists (select 1 from public.signoffs s where s.id = signoff_id and public.can_see(s.client_id, null)));
create policy signp_write on public.signoff_people for all to authenticated
  using (exists (select 1 from public.signoffs s where s.id = signoff_id and public.can_manage(s.client_id)))
  with check (exists (select 1 from public.signoffs s where s.id = signoff_id and public.can_manage(s.client_id)));
create policy signp_self on public.signoff_people for update to authenticated
  using (user_id = auth.uid() and public.mfa_ok()) with check (user_id = auth.uid());

create policy courses_read on public.courses for select to authenticated using (client_id is null or public.can_see(client_id, null));
create policy courses_write on public.courses for all to authenticated
  using (public.is_adviser() or (client_id is not null and public.can_manage(client_id)))
  with check (public.is_adviser() or (client_id is not null and public.can_manage(client_id)));

create policy training_read on public.training for select to authenticated using (public.can_see(client_id, null));
create policy training_write on public.training for all to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));

create policy kd_read on public.key_dates for select to authenticated using (public.can_see(client_id, site_id));
create policy kd_write on public.key_dates for all to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));

create policy inc_read on public.incidents for select to authenticated using (public.can_see(client_id, site_id));
create policy inc_insert on public.incidents for insert to authenticated
  with check (public.can_contribute(client_id) and (public.is_adviser() or reported_by = auth.uid()));
create policy inc_update on public.incidents for update to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));
create policy inc_delete on public.incidents for delete to authenticated using (public.is_adviser());

create policy coshh_read on public.coshh for select to authenticated using (public.can_see(client_id, site_id));
create policy coshh_write on public.coshh for all to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));

create policy con_read on public.contractors for select to authenticated using (public.can_see(client_id, site_id));
create policy con_write on public.contractors for all to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));
create policy con_signin on public.contractors for update to authenticated using (public.can_contribute(client_id)) with check (public.can_contribute(client_id));

create policy act_read on public.activity for select to authenticated using (public.can_see(client_id, null));
create policy act_insert on public.activity for insert to authenticated
  with check (public.can_see(client_id, null) and (actor = auth.uid()));

-- ---------------------------------------------------------------------
-- File storage: private 'documents' bucket, 'logos' bucket
-- Files are stored as <client_id>/<document_id>/<file name>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents','documents', false, 52428800)
on conflict (id) do update set public = false;
insert into storage.buckets (id, name, public, file_size_limit)
values ('logos','logos', true, 5242880)            -- logos are shown on sign-in pages, so they are public
on conflict (id) do update set public = true;

drop policy if exists "docs read" on storage.objects;
drop policy if exists "docs adviser" on storage.objects;
drop policy if exists "docs client upload" on storage.objects;
drop policy if exists "logos read" on storage.objects;
drop policy if exists "logos adviser" on storage.objects;

create policy "docs read" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and public.can_see(((storage.foldername(name))[1])::uuid, null));
create policy "docs adviser" on storage.objects for all to authenticated
  using (bucket_id = 'documents' and public.is_adviser())
  with check (bucket_id = 'documents' and public.is_adviser());
create policy "docs client upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.can_contribute(((storage.foldername(name))[1])::uuid));
create policy "logos adviser" on storage.objects for all to authenticated
  using (bucket_id = 'logos' and public.is_adviser())
  with check (bucket_id = 'logos' and public.is_adviser());

-- ---------------------------------------------------------------------
-- New users: create a profile row automatically with no access.
-- The invite function (run by the server) then sets the client and access.
-- Nothing a user sends when signing up can give them access.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role, client_id, access)
  values (new.id, new.email, split_part(new.email,'@',1), 'client', null, 'view')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Permissions for signed-in users (row-level security still applies)
-- ---------------------------------------------------------------------
grant usage on schema public to authenticated, anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on all tables in schema public from anon;
