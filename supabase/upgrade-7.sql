-- Upgrade 7: "Level 1 access" — for people (such as shop volunteers) who should only see
-- the folders Amie chooses for that client, report hazards and accidents, and see
-- emergency information. Enforced here in the database, not just hidden on screen.
-- Safe to run more than once.

-- 1. the new access level
do $$ declare c text; begin
  for c in select conname from pg_constraint
           where conrelid = 'public.profiles'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%access%'
  loop execute format('alter table public.profiles drop constraint %I', c); end loop;
end $$;
alter table public.profiles add constraint profiles_access_check check (access in ('admin','download','view','level1'));

-- 2. which folders Level 1 users can see, per client (e.g. {off,act,mh,coshh,trn})
alter table public.clients add column if not exists level1_folders text[] not null default '{}';

-- 3. helpers
create or replace function public.is_level1() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'client' and access = 'level1')
$$;

-- the original "can see" check, which includes Level 1 users
create or replace function public.can_see_any(c uuid, s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.mfa_ok() and (
    public.is_adviser()
    or exists (select 1 from public.profiles p
               where p.id = auth.uid() and p.role = 'client' and p.client_id = c
                 and (p.access_expires is null or p.access_expires >= current_date)
                 and (p.site_ids is null or s is null or s = any(p.site_ids)))
  )
$$;

-- "can see" for everything else: Level 1 users are left out
create or replace function public.can_see(c uuid, s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_see_any(c, s) and not public.is_level1()
$$;

-- is this folder open to the current user? (always yes, except Level 1 users)
create or replace function public.folder_ok(c uuid, f text) returns boolean
language sql stable security definer set search_path = public as $$
  select not public.is_level1() or exists (select 1 from public.clients where id = c and f = any(level1_folders))
$$;

-- can the current user report hazards and accidents? (contributors, and Level 1)
create or replace function public.can_report(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_contribute(c) or (public.mfa_ok() and public.my_client() = c and public.is_level1())
$$;

-- 4. what Level 1 users may see
drop policy if exists clients_read on public.clients;
create policy clients_read on public.clients for select to authenticated using (public.can_see_any(id, null));
drop policy if exists sites_read on public.sites;
create policy sites_read on public.sites for select to authenticated using (public.can_see_any(client_id, id));

drop policy if exists docs_read on public.documents;
create policy docs_read on public.documents for select to authenticated
  using (public.can_see_any(client_id, site_id) and public.folder_ok(client_id, folder_id) and (not hidden or public.is_adviser()));
drop policy if exists versions_read on public.document_versions;
create policy versions_read on public.document_versions for select to authenticated
  using (exists (select 1 from public.documents d where d.id = document_id
                 and public.can_see_any(d.client_id, d.site_id) and public.folder_ok(d.client_id, d.folder_id)));
drop policy if exists ack_read on public.acknowledgements;
create policy ack_read on public.acknowledgements for select to authenticated
  using (exists (select 1 from public.documents d where d.id = document_id
                 and public.can_see_any(d.client_id, d.site_id) and public.folder_ok(d.client_id, d.folder_id)));
drop policy if exists ack_insert on public.acknowledgements;
create policy ack_insert on public.acknowledgements for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.documents d where d.id = document_id
                 and public.can_see_any(d.client_id, d.site_id) and public.folder_ok(d.client_id, d.folder_id)));

drop policy if exists em_read on public.emergency_info;
create policy em_read on public.emergency_info for select to authenticated using (public.can_see_any(client_id, site_id));
drop policy if exists emc_read on public.emergency_contacts;
create policy emc_read on public.emergency_contacts for select to authenticated using (public.can_see_any(client_id, site_id));

-- hazards and accidents: Level 1 users can report, and see only their own reports
drop policy if exists inc_insert on public.incidents;
create policy inc_insert on public.incidents for insert to authenticated
  with check (public.can_report(client_id) and (public.is_adviser() or reported_by = auth.uid()));
drop policy if exists inc_read_own on public.incidents;
create policy inc_read_own on public.incidents for select to authenticated
  using (reported_by = auth.uid() and public.can_see_any(client_id, site_id));
-- the automatic "Make safe" action raised with a hazard report
drop policy if exists actions_raise on public.actions;
create policy actions_raise on public.actions for insert to authenticated
  with check (public.can_report(client_id) and created_by = auth.uid());

-- colleagues' names and emails: not for Level 1 users
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (public.is_adviser() or (public.mfa_ok() and client_id = public.my_client() and not public.is_level1()));

-- template library: not for Level 1 users
drop policy if exists lib_read on public.library;
create policy lib_read on public.library for select to authenticated
  using (public.is_adviser() or (public.mfa_ok() and shared and public.my_client() is not null and not public.is_level1()));

-- 5. files: Level 1 users can open files only from documents in their folders,
--    and upload only hazard and accident photos
drop policy if exists "docs read" on storage.objects;
create policy "docs read" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (
    public.can_see(((storage.foldername(name))[1])::uuid, null)
    or (public.is_level1() and public.can_see_any(((storage.foldername(name))[1])::uuid, null) and (
          exists (select 1 from public.documents d where d.client_id = ((storage.foldername(name))[1])::uuid
                    and d.id::text = (storage.foldername(name))[2] and not d.hidden
                    and public.can_see_any(d.client_id, d.site_id) and public.folder_ok(d.client_id, d.folder_id))
          or ((storage.foldername(name))[2] in ('hazards','incidents') and owner_id = auth.uid()::text)))
  ));
drop policy if exists "docs level1 photos" on storage.objects;
create policy "docs level1 photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.is_level1()
              and public.can_report(((storage.foldername(name))[1])::uuid)
              and (storage.foldername(name))[2] in ('hazards','incidents'));

-- 6. requests to Amie: not for Level 1 users (they speak to their manager)
drop policy if exists req_insert on public.requests;
create policy req_insert on public.requests for insert to authenticated
  with check (public.is_adviser() or (public.mfa_ok() and client_id = public.my_client() and not public.is_level1()
              and created_by = auth.uid() and status = 'new'));
