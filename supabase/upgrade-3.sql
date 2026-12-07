-- =====================================================================
-- Bluejai portal upgrade 3: more risk assessment sub-folders (manual
-- handling, COSHH, HAVS), folders switched on per client, and the
-- template library. Safe to run more than once. Run after upgrade-2.sql.
-- =====================================================================

-- New risk assessment sub-folders
insert into public.folders (id, name, short_name, description, sort) values
 ('mh','Manual handling risk assessments','Manual handling','Assessments for lifting, carrying, pushing and pulling.',5),
 ('coshh','COSHH assessments','COSHH','Assessments for hazardous substances, with their safety data sheets.',6),
 ('havs','HAVS assessments','HAVS','Hand-arm vibration: tool exposure and controls.',7)
on conflict (id) do update set name = excluded.name, short_name = excluded.short_name, description = excluded.description, sort = excluded.sort;
update public.folders set sort = v.s from (values ('pol',1),('off',2),('wks',3),('act',4),('mh',5),('coshh',6),('havs',7),('fra',8),('eqp',9),('fa',10),('trn',11),('hs',12),('bld',13),('hse',14),('up',15)) as v(id,s) where folders.id = v.id;

-- Folders a client doesn't use are hidden from their file (HAVS is off unless switched on)
alter table public.clients add column if not exists hidden_folders text[] not null default '{havs}';
update public.clients set hidden_folders = array_remove(hidden_folders, 'havs') where slug = '1st-choice';

-- Template library: Amie's templates, optionally shared with clients to download
create table if not exists public.library (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'Other',
  description text,
  file_path text,
  file_name text,
  file_type text,
  version text default '1.0',
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.library enable row level security;
drop policy if exists lib_read on public.library;
drop policy if exists lib_write on public.library;
create policy lib_read on public.library for select to authenticated
  using (public.is_adviser() or (public.mfa_ok() and shared and public.my_client() is not null));
create policy lib_write on public.library for all to authenticated using (public.is_adviser()) with check (public.is_adviser());
grant select, insert, update, delete on public.library to authenticated;

-- Private file store for the templates
insert into storage.buckets (id, name, public, file_size_limit)
values ('library','library', false, 52428800)
on conflict (id) do update set public = false;
drop policy if exists "library read" on storage.objects;
drop policy if exists "library adviser" on storage.objects;
create policy "library read" on storage.objects for select to authenticated
  using (bucket_id = 'library' and (public.is_adviser() or (public.mfa_ok() and public.my_client() is not null
         and exists (select 1 from public.library l where l.file_path = storage.objects.name and l.shared))));
create policy "library adviser" on storage.objects for all to authenticated
  using (bucket_id = 'library' and public.is_adviser())
  with check (bucket_id = 'library' and public.is_adviser());
