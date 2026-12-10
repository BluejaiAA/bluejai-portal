-- =====================================================================
-- Bluejai portal upgrade 9: online training courses.
-- Amie's course library, Core and add-on courses per client, courses
-- ticked onto each login (by Amie or a client admin), module progress,
-- server-marked final tests and certificates. A pass fills in the
-- training matrix. Safe to run more than once. Run after upgrade-8.sql.
-- Every level (1, 2 and 3) can be given courses and see their own certificates.
-- =====================================================================

-- The course library (one row per course; a new version replaces the content)
create table if not exists public.elearning (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                 -- e.g. MH-PILOT
  title text not null,
  topic text,
  summary text,
  tier text not null default 'core' check (tier in ('core','addon')),  -- core = every client gets it
  sectors text[] not null default '{}',      -- for add-ons: suggested sectors
  version text not null default '1.0',
  duration_minutes int,
  pass_mark int not null default 0,
  question_count int not null default 0,
  module_count int not null default 0,
  refresher_months int not null default 12,
  matrix_name text,                          -- the column name in the training matrix
  status text not null default 'draft' check (status in ('draft','published')),
  files_path text,                           -- folder in the 'training' bucket, e.g. MH-PILOT/3.0
  content jsonb not null default '{}'::jsonb, -- modules, games and test questions (no answers)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.elearning add column if not exists module_count int not null default 0;

-- Test answers live apart from the course so learners can never read them
create table if not exists public.elearning_keys (
  course_id uuid primary key references public.elearning(id) on delete cascade,
  version text not null,
  answers jsonb not null                     -- [{ "a": 2, "e": "explanation" }, ...]
);

-- Add-on courses switched on for a client (Core courses need no row)
create table if not exists public.client_elearning (
  client_id uuid not null references public.clients(id) on delete cascade,
  course_id uuid not null references public.elearning(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (client_id, course_id)
);

-- Courses ticked onto a login
create table if not exists public.elearning_assignments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.elearning(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  due_on date,
  created_at timestamptz not null default now(),
  unique (user_id, course_id)
);

-- Each learner's progress through the modules: { "0": { "watched": true, "game": true }, ... }
create table if not exists public.elearning_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.elearning(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  version text,
  modules jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, course_id)
);

-- Every final test attempt (written only by the server)
create table if not exists public.elearning_attempts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.elearning(id) on delete cascade,
  version text,
  score int not null,
  total int not null,
  passed boolean not null,
  created_at timestamptz not null default now()
);

-- Certificates (written only by the server)
create table if not exists public.elearning_certificates (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,                  -- e.g. MH-20261210-7KQ2
  client_id uuid not null references public.clients(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.elearning(id) on delete cascade,
  course_title text not null,
  course_code text not null,
  version text,
  learner_name text not null,
  client_name text,
  score int not null,
  total int not null,
  pass_mark int not null,
  passed_on date not null default current_date,
  refresher_on date,
  created_at timestamptz not null default now()
);

create index if not exists elearning_assign_client on public.elearning_assignments (client_id);
create index if not exists elearning_progress_client on public.elearning_progress (client_id);
create index if not exists elearning_certs_client on public.elearning_certificates (client_id);
create index if not exists elearning_attempts_user on public.elearning_attempts (user_id, course_id);

drop trigger if exists elearning_touch on public.elearning;
create trigger elearning_touch before update on public.elearning for each row execute function public.touch_updated();
drop trigger if exists elearning_progress_touch on public.elearning_progress;
create trigger elearning_progress_touch before update on public.elearning_progress for each row execute function public.touch_updated();

-- Can this client use this course? (published, and Core or switched on)
create or replace function public.course_ok(c uuid, k uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.elearning e where e.id = k and e.status = 'published'
                 and (e.tier = 'core' or exists (select 1 from public.client_elearning ce where ce.client_id = c and ce.course_id = k)))
$$;

-- ---------------------------------------------------------------------
-- Security rules
-- ---------------------------------------------------------------------
alter table public.elearning enable row level security;
alter table public.elearning_keys enable row level security;
alter table public.client_elearning enable row level security;
alter table public.elearning_assignments enable row level security;
alter table public.elearning_progress enable row level security;
alter table public.elearning_attempts enable row level security;
alter table public.elearning_certificates enable row level security;

drop policy if exists el_read on public.elearning;
drop policy if exists el_write on public.elearning;
create policy el_read on public.elearning for select to authenticated
  using (public.is_adviser() or (public.mfa_ok() and public.my_client() is not null and status = 'published'));
create policy el_write on public.elearning for all to authenticated using (public.is_adviser()) with check (public.is_adviser());

drop policy if exists elk_adviser on public.elearning_keys;
create policy elk_adviser on public.elearning_keys for all to authenticated using (public.is_adviser()) with check (public.is_adviser());

drop policy if exists cel_read on public.client_elearning;
drop policy if exists cel_write on public.client_elearning;
create policy cel_read on public.client_elearning for select to authenticated using (public.can_see(client_id, null));
create policy cel_write on public.client_elearning for all to authenticated using (public.is_adviser()) with check (public.is_adviser());

drop policy if exists ela_read on public.elearning_assignments;
drop policy if exists ela_write on public.elearning_assignments;
create policy ela_read on public.elearning_assignments for select to authenticated
  using (public.can_manage(client_id) or (public.mfa_ok() and user_id = auth.uid()));
create policy ela_write on public.elearning_assignments for all to authenticated
  using (public.can_manage(client_id))
  with check (public.can_manage(client_id) and public.course_ok(client_id, course_id)
              and exists (select 1 from public.profiles p where p.id = user_id and p.client_id = elearning_assignments.client_id));

drop policy if exists elp_read on public.elearning_progress;
drop policy if exists elp_self on public.elearning_progress;
drop policy if exists elp_self_upd on public.elearning_progress;
create policy elp_read on public.elearning_progress for select to authenticated
  using (public.can_manage(client_id) or (public.mfa_ok() and user_id = auth.uid()));
create policy elp_self on public.elearning_progress for insert to authenticated
  with check (public.mfa_ok() and user_id = auth.uid() and client_id = public.my_client());
create policy elp_self_upd on public.elearning_progress for update to authenticated
  using (public.mfa_ok() and user_id = auth.uid()) with check (public.mfa_ok() and user_id = auth.uid() and client_id = public.my_client());

drop policy if exists elt_read on public.elearning_attempts;
create policy elt_read on public.elearning_attempts for select to authenticated
  using (public.can_manage(client_id) or (public.mfa_ok() and user_id = auth.uid()));

drop policy if exists elc_read on public.elearning_certificates;
create policy elc_read on public.elearning_certificates for select to authenticated
  using (public.can_see_any(client_id, null) and (public.can_manage(client_id) or user_id = auth.uid()));

grant select, insert, update, delete on public.elearning, public.elearning_keys, public.client_elearning,
  public.elearning_assignments, public.elearning_progress to authenticated;
grant select on public.elearning_attempts, public.elearning_certificates to authenticated;
grant all on public.elearning, public.elearning_keys, public.client_elearning, public.elearning_assignments,
  public.elearning_progress, public.elearning_attempts, public.elearning_certificates to service_role;

-- ---------------------------------------------------------------------
-- Private file store for course videos, captions and pictures.
-- Files are stored as <course code>/<version>/<file name>.
-- Any signed-in client user can stream them (they hold no client data).
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('training','training', false, 52428800)
on conflict (id) do update set public = false;
drop policy if exists "training read" on storage.objects;
drop policy if exists "training adviser" on storage.objects;
create policy "training read" on storage.objects for select to authenticated
  using (bucket_id = 'training' and (public.is_adviser() or (public.mfa_ok() and public.my_client() is not null)));
create policy "training adviser" on storage.objects for all to authenticated
  using (bucket_id = 'training' and public.is_adviser())
  with check (bucket_id = 'training' and public.is_adviser());
