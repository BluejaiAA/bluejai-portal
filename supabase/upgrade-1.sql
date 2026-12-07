-- =====================================================================
-- Bluejai portal upgrade 1: inspections, equipment register,
-- emergency information, incident references and action priorities.
-- Safe to run more than once. Run after schema.sql.
-- =====================================================================

-- Inspection types chosen for each client (e.g. fire doors, EICR)
create table if not exists public.inspection_types (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null,
  description text,
  interval_days int not null default 365,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- Each inspection recorded against a type
create table if not exists public.inspections (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  type_id uuid not null references public.inspection_types(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  inspected_on date not null default current_date,
  result text not null default 'pass' check (result in ('pass','advisory','fail')),
  done_by text,
  notes text,
  file_path text,                -- certificate or report in the 'documents' bucket
  file_name text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists inspections_type_idx on public.inspections(type_id, inspected_on desc);

-- Equipment register
create table if not exists public.equipment (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  category text not null default 'Other equipment',
  name text not null,
  ref text,
  serial text,
  location text,
  interval_days int not null default 365,
  last_inspected date,
  next_due date,
  in_service boolean not null default true,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.equipment_checks (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  equipment_id uuid not null references public.equipment(id) on delete cascade,
  checked_on date not null default current_date,
  result text not null default 'pass' check (result in ('pass','advisory','fail')),
  done_by text,
  notes text,
  file_path text,
  file_name text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Emergency information, one per site
create table if not exists public.emergency_info (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid not null unique references public.sites(id) on delete cascade,
  address_999 text,
  what3words text,
  muster_point text,
  water_off text,
  electric_off text,
  gas_off text,
  first_aid text,
  fire_panel text,
  nearest_ae text,
  notes text,
  plan_path text,                -- site plan picture in the 'documents' bucket
  updated_at timestamptz not null default now()
);

create table if not exists public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete cascade,
  role text not null,
  name text not null,
  phone text,
  email text,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- Incident references and severity; action priority
alter table public.incidents add column if not exists ref text;
alter table public.incidents add column if not exists severity text default 'Low';
alter table public.actions add column if not exists priority text default 'Medium';

-- Number any existing incidents
with n as (
  select id, row_number() over (partition by client_id order by created_at) as rn
  from public.incidents where ref is null
)
update public.incidents i set ref = 'INC-' || lpad(n.rn::text, 4, '0') from n where n.id = i.id;


-- Automatic references: INC-0001 for incidents, <prefix>-EQ-001 for equipment
create or replace function public.set_incident_ref() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.ref is null then
    select coalesce(max(nullif(regexp_replace(ref, '\D', '', 'g'), '')::int), 0) + 1 into n
      from public.incidents where client_id = new.client_id;
    new.ref := 'INC-' || lpad(n::text, 4, '0');
  end if;
  return new;
end $$;
drop trigger if exists incidents_ref on public.incidents;
create trigger incidents_ref before insert on public.incidents for each row execute function public.set_incident_ref();

create or replace function public.set_equipment_ref() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; pre text;
begin
  if new.ref is null or new.ref = '' then
    select coalesce(ref_prefix, 'EQ') into pre from public.clients where id = new.client_id;
    select count(*) + 1 into n from public.equipment where client_id = new.client_id;
    new.ref := pre || '-EQ-' || lpad(n::text, 3, '0');
  end if;
  return new;
end $$;
drop trigger if exists equipment_ref on public.equipment;
create trigger equipment_ref before insert on public.equipment for each row execute function public.set_equipment_ref();

-- ---------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------
alter table public.inspection_types enable row level security;
alter table public.inspections enable row level security;
alter table public.equipment enable row level security;
alter table public.equipment_checks enable row level security;
alter table public.emergency_info enable row level security;
alter table public.emergency_contacts enable row level security;

drop policy if exists itypes_read on public.inspection_types;
drop policy if exists itypes_write on public.inspection_types;
drop policy if exists insp_read on public.inspections;
drop policy if exists insp_insert on public.inspections;
drop policy if exists insp_write on public.inspections;
drop policy if exists eq_read on public.equipment;
drop policy if exists eq_write on public.equipment;
drop policy if exists eq_check_update on public.equipment;
drop policy if exists eqc_read on public.equipment_checks;
drop policy if exists eqc_insert on public.equipment_checks;
drop policy if exists eqc_write on public.equipment_checks;
drop policy if exists em_read on public.emergency_info;
drop policy if exists em_write on public.emergency_info;
drop policy if exists emc_read on public.emergency_contacts;
drop policy if exists emc_write on public.emergency_contacts;

-- everyone at the client reads; adviser and client admins set things up;
-- anyone except view-only users can record an inspection or check
create policy itypes_read on public.inspection_types for select to authenticated using (public.can_see(client_id, null));
create policy itypes_write on public.inspection_types for all to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));

create policy insp_read on public.inspections for select to authenticated using (public.can_see(client_id, site_id));
create policy insp_insert on public.inspections for insert to authenticated with check (public.can_contribute(client_id) and (public.is_adviser() or created_by = auth.uid()));
create policy insp_write on public.inspections for all to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));

create policy eq_read on public.equipment for select to authenticated using (public.can_see(client_id, site_id));
create policy eq_write on public.equipment for all to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));
create policy eq_check_update on public.equipment for update to authenticated using (public.can_contribute(client_id)) with check (public.can_contribute(client_id));

create policy eqc_read on public.equipment_checks for select to authenticated using (public.can_see(client_id, null));
create policy eqc_insert on public.equipment_checks for insert to authenticated with check (public.can_contribute(client_id) and (public.is_adviser() or created_by = auth.uid()));
create policy eqc_write on public.equipment_checks for all to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));

create policy em_read on public.emergency_info for select to authenticated using (public.can_see(client_id, site_id));
create policy em_write on public.emergency_info for all to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));

create policy emc_read on public.emergency_contacts for select to authenticated using (public.can_see(client_id, site_id));
create policy emc_write on public.emergency_contacts for all to authenticated using (public.can_manage(client_id)) with check (public.can_manage(client_id));

grant select, insert, update, delete on public.inspection_types, public.inspections, public.equipment,
  public.equipment_checks, public.emergency_info, public.emergency_contacts to authenticated;
