-- Upgrade 8: Levels 1, 2 and 3.
--   Level 3 (stored as 'admin')    directors: everything, the contract, manages users
--   Level 2 (stored as 'download') supervisors and managers: everything except the contract
--                                  and the folders Amie restricts for that client (health
--                                  surveillance by default, as it holds staff medical data)
--   Level 1 (stored as 'level1')   chosen folders only, hazard and accident reports (upgrade 7)
-- Adds contract information (agreement, fees, renewal dates, invoices) for Level 3 only.
-- Safe to run more than once.

-- 1. folders Level 2 users can't see, per client
alter table public.clients add column if not exists level2_hidden text[] not null default '{hs}';

create or replace function public.folder_ok(c uuid, f text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when public.is_adviser() then true
    when public.is_level1() then exists (select 1 from public.clients where id = c and f = any(level1_folders))
    when public.my_access() = 'download' then not exists (select 1 from public.clients where id = c and f = any(level2_hidden))
    else true end
$$;

-- documents: folder check now also applies to Level 2
drop policy if exists docs_read on public.documents;
create policy docs_read on public.documents for select to authenticated
  using (public.can_see_any(client_id, site_id) and public.folder_ok(client_id, folder_id) and (not hidden or public.is_adviser()));

-- 2. contract information
create table if not exists public.contracts (
  client_id uuid primary key references public.clients(id) on delete cascade,
  service text,              -- what Bluejai provides, in a line or two
  fee text,                  -- e.g. "£250 a month" or "£1,800 a year, paid quarterly"
  starts_on date,
  ends_on date,
  renews_on date,
  notice text,               -- e.g. "3 months' notice"
  notes text,
  agreement_path text, agreement_name text,
  updated_at timestamptz not null default now()
);
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  number text,
  issued_on date not null default current_date,
  due_on date,
  amount numeric(10,2),
  status text not null default 'unpaid' check (status in ('unpaid','paid','cancelled')),
  paid_on date,
  file_path text, file_name text,
  created_at timestamptz not null default now()
);
alter table public.contracts enable row level security;
alter table public.invoices enable row level security;

create or replace function public.sees_contract(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_adviser() or (public.can_see(c, null) and public.my_access() = 'admin')
$$;

drop policy if exists contract_read on public.contracts;
create policy contract_read on public.contracts for select to authenticated using (public.sees_contract(client_id));
drop policy if exists contract_write on public.contracts;
create policy contract_write on public.contracts for all to authenticated using (public.is_adviser()) with check (public.is_adviser());
drop policy if exists inv_read on public.invoices;
create policy inv_read on public.invoices for select to authenticated using (public.sees_contract(client_id));
drop policy if exists inv_write on public.invoices;
create policy inv_write on public.invoices for all to authenticated using (public.is_adviser()) with check (public.is_adviser());
grant all on public.contracts, public.invoices to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on public.contracts, public.invoices to service_role;
  end if;
end $$;

-- 3. files: one rule for everything in the documents bucket
--   <client>/contract/...        Level 3 and Amie only
--   <client>/<document id>/...   only if that document's folder is open to you
--   <client>/hazards|incidents/  everyone at the client (Level 1: only their own photos)
--   anything else                everyone at the client except Level 1
drop policy if exists "docs read" on storage.objects;
create policy "docs read" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and public.can_see_any(((storage.foldername(name))[1])::uuid, null) and (
    public.is_adviser()
    or ((storage.foldername(name))[2] = 'contract' and public.sees_contract(((storage.foldername(name))[1])::uuid))
    or exists (select 1 from public.documents d where d.client_id = ((storage.foldername(name))[1])::uuid
                 and d.id::text = (storage.foldername(name))[2] and not d.hidden
                 and public.can_see_any(d.client_id, d.site_id) and public.folder_ok(d.client_id, d.folder_id))
    or ((storage.foldername(name))[2] in ('hazards','incidents') and (not public.is_level1() or owner_id = auth.uid()::text))
    or ((storage.foldername(name))[2] not in ('contract','hazards','incidents')
        and (storage.foldername(name))[2] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and not public.is_level1())
  ));

-- clients can't upload into the contract folder
drop policy if exists "docs client upload" on storage.objects;
create policy "docs client upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.can_contribute(((storage.foldername(name))[1])::uuid)
              and (storage.foldername(name))[2] <> 'contract');

-- 4. anyone still on the old "View only" moves to Level 2
update public.profiles set access = 'download' where access = 'view' and role = 'client';
