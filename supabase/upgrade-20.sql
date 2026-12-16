-- Upgrade 20: machine pre-use checks (optional, off by default) and My profile.
-- Machines are the equipment register. Each has a checklist, linked documents, job roles, alert contacts and a QR code
-- that opens #m/<equipment id>. Checks are once per shift (or per day with no shifts). Safe to run more than once.

-- switches
alter table public.clients add column if not exists checks_on boolean not null default false;     -- Amie turns it on per client
alter table public.clients add column if not exists label_size text not null default '75x50';    -- QR label size in mm
alter table public.profiles add column if not exists checks_on boolean not null default false;    -- per person, Amie or Level 3

-- machine details on the equipment register
alter table public.equipment add column if not exists checklist jsonb not null default '[]';      -- [{id, text}]
alter table public.equipment add column if not exists doc_ids uuid[] not null default '{}';        -- its own documents
alter table public.equipment add column if not exists job_roles uuid[] not null default '{}';      -- roles that use it
alter table public.equipment add column if not exists contacts uuid[] not null default '{}';       -- Level 2/3 users alerted on a fail
alter table public.equipment add column if not exists records_hold boolean not null default false; -- keep records (e.g. after an accident)

-- Level 2 can add machines too (Level 3 and Amie already can)
drop policy if exists eq_insert_l2 on public.equipment;
create policy eq_insert_l2 on public.equipment for insert to authenticated with check (public.can_contribute(client_id));

-- shifts: client-wide (site_id null) or for one site; none = once per calendar day
create table if not exists public.shifts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete cascade,
  name text not null,
  starts time not null,
  ends time not null,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.shifts enable row level security;
drop policy if exists sh_read on public.shifts;
drop policy if exists sh_write on public.shifts;
create policy sh_read on public.shifts for select to authenticated using (public.can_see_any(client_id, null));
create policy sh_write on public.shifts for all to authenticated using (public.can_contribute(client_id)) with check (public.can_contribute(client_id));

-- the checks
create table if not exists public.prechecks (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  equipment_id uuid not null references public.equipment(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  user_name text not null,
  shift_name text not null,
  window_start timestamptz not null,
  window_end timestamptz not null,
  checked_at timestamptz not null default now(),
  result text not null check (result in ('pass','fail')),
  answers jsonb not null,          -- [{id, text, ok, note, photo}]
  photos_purged boolean not null default false
);
create index if not exists prechecks_eq on public.prechecks (equipment_id, checked_at desc);
create index if not exists prechecks_client on public.prechecks (client_id, checked_at desc);
alter table public.prechecks enable row level security;
drop policy if exists pc_read on public.prechecks;
create policy pc_read on public.prechecks for select to authenticated using (public.can_contribute(client_id));
-- no insert/update/delete policies: checks are saved through submit_precheck only

-- checklist suggestions from operators, approved by Level 2/3
create table if not exists public.check_suggestions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  equipment_id uuid not null references public.equipment(id) on delete cascade,
  text text not null,
  by_user uuid references public.profiles(id) on delete set null,
  by_name text,
  status text not null default 'new' check (status in ('new','added','declined')),
  created_at timestamptz not null default now()
);
alter table public.check_suggestions enable row level security;
drop policy if exists cs_read on public.check_suggestions;
drop policy if exists cs_write on public.check_suggestions;
create policy cs_read on public.check_suggestions for select to authenticated using (public.can_contribute(client_id));
create policy cs_write on public.check_suggestions for update to authenticated using (public.can_contribute(client_id)) with check (public.can_contribute(client_id));

-- is pre-use checking switched on for me at this client?
create or replace function public.checks_for_me(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_adviser() or (public.mfa_ok() and public.my_client() = c
    and exists (select 1 from public.clients where id = c and checks_on)
    and exists (select 1 from public.profiles where id = auth.uid() and checks_on))
$$;

-- the shift window a moment falls in, in UK time; no shifts (or a gap between shifts) = that calendar day
create or replace function public.shift_window(c uuid, s uuid, t timestamptz default now())
returns table (name text, w_start timestamptz, w_end timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare lt timestamp := t at time zone 'Europe/London'; r record; d date; st timestamp; en timestamp; any_site boolean;
begin
  any_site := s is not null and exists (select 1 from public.shifts where client_id = c and site_id = s);
  for r in select * from public.shifts where client_id = c and (case when any_site then site_id = s else site_id is null end) order by sort, starts loop
    for d in select unnest(array[lt::date - 1, lt::date]) loop
      st := d + r.starts; en := d + r.ends; if en <= st then en := en + interval '1 day'; end if;
      if lt >= st and lt < en then
        name := r.name; w_start := st at time zone 'Europe/London'; w_end := en at time zone 'Europe/London'; return next; return;
      end if;
    end loop;
  end loop;
  name := 'Today'; w_start := (lt::date)::timestamp at time zone 'Europe/London'; w_end := (lt::date + 1)::timestamp at time zone 'Europe/London'; return next;
end $$;

-- everything the machine page needs, for anyone at the client (the page itself says if checks aren't on for them)
create or replace function public.machine_page(e uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m record; w record; last record; cur record; meok boolean; mine text;
begin
  select eq.*, si.name site_name, cl.checks_on client_on, cl.name client_name into m
    from public.equipment eq join public.clients cl on cl.id = eq.client_id left join public.sites si on si.id = eq.site_id where eq.id = e;
  if m.id is null or not public.can_see_any(m.client_id, null) then raise exception 'Machine not found'; end if;
  meok := public.checks_for_me(m.client_id);
  select coalesce(nullif(full_name, ''), email) into mine from public.profiles where id = auth.uid();
  select * into w from public.shift_window(m.client_id, m.site_id);
  select id, user_name, checked_at, result into last from public.prechecks where equipment_id = e order by checked_at desc limit 1;
  select id, user_name, checked_at, result into cur from public.prechecks where equipment_id = e and checked_at >= w.w_start and checked_at < w.w_end order by checked_at desc limit 1;
  return jsonb_build_object(
    'id', m.id, 'name', m.name, 'ref', m.ref, 'location', m.location, 'site', m.site_name, 'site_id', m.site_id, 'client_id', m.client_id,
    'client_on', m.client_on, 'me_on', meok, 'me', mine,
    'checklist', case when meok then m.checklist else '[]'::jsonb end,
    'shift', jsonb_build_object('name', w.name, 'start', w.w_start, 'end', w.w_end),
    'last', case when last.id is null then null else jsonb_build_object('who', last.user_name, 'at', last.checked_at, 'result', last.result) end,
    'current', case when cur.id is null then null else jsonb_build_object('who', cur.user_name, 'at', cur.checked_at, 'result', cur.result) end,
    'docs', case when meok then coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'folder', d.folder_id) order by d.title)
              from public.documents d where d.id = any(m.doc_ids) and d.client_id = m.client_id and not d.hidden and d.kind <> 'draft'), '[]') else '[]' end,
    'roles', case when meok then coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name) order by r.name)
              from public.job_roles r where r.id = any(m.job_roles) and r.status = 'live'), '[]') else '[]' end);
end $$;

-- save a check. Every item must be answered; a fail needs a note and a photo. Returns the check id.
create or replace function public.submit_precheck(e uuid, ans jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare m record; w record; a jsonb; item jsonb; fail boolean := false; out jsonb := '[]'; nm text; pid uuid;
begin
  select * into m from public.equipment where id = e;
  if m.id is null or not public.checks_for_me(m.client_id) then raise exception 'Pre-use checks aren''t switched on for you. Ask your manager.'; end if;
  if jsonb_array_length(m.checklist) = 0 then raise exception 'This machine has no checklist yet'; end if;
  for item in select * from jsonb_array_elements(m.checklist) loop
    select x into a from jsonb_array_elements(ans) x where x->>'id' = item->>'id' limit 1;
    if a is null or a->>'ok' is null then raise exception 'Please answer every item: %', item->>'text'; end if;
    if not (a->>'ok')::boolean then
      fail := true;
      if coalesce(trim(a->>'note'), '') = '' then raise exception 'Add a note for: %', item->>'text'; end if;
      if coalesce(a->>'photo', '') = '' then raise exception 'Add a photo for: %', item->>'text'; end if;
      if split_part(a->>'photo', '/', 1) <> m.client_id::text or split_part(a->>'photo', '/', 2) <> e::text then raise exception 'Bad photo'; end if;
    end if;
    out := out || jsonb_build_array(jsonb_build_object('id', item->>'id', 'text', item->>'text', 'ok', (a->>'ok')::boolean,
             'note', nullif(trim(a->>'note'), ''), 'photo', case when (a->>'ok')::boolean then null else a->>'photo' end));
  end loop;
  select * into w from public.shift_window(m.client_id, m.site_id);
  select coalesce(nullif(full_name, ''), email) into nm from public.profiles where id = auth.uid();
  insert into public.prechecks (client_id, site_id, equipment_id, user_id, user_name, shift_name, window_start, window_end, result, answers)
  values (m.client_id, m.site_id, e, auth.uid(), coalesce(nm, 'Unknown'), w.name, w.w_start, w.w_end, case when fail then 'fail' else 'pass' end, out)
  returning id into pid;
  return pid;
end $$;

-- operators suggest a checklist item
create or replace function public.suggest_check_item(e uuid, t text) returns void
language plpgsql security definer set search_path = public as $$
declare c uuid; nm text;
begin
  select client_id into c from public.equipment where id = e;
  if c is null or not public.checks_for_me(c) then raise exception 'Not allowed'; end if;
  if coalesce(trim(t), '') = '' then raise exception 'Write the item first'; end if;
  select coalesce(nullif(full_name, ''), email) into nm from public.profiles where id = auth.uid();
  insert into public.check_suggestions (client_id, equipment_id, text, by_user, by_name) values (c, e, left(trim(t), 300), auth.uid(), nm);
end $$;

-- switch checks on or off for a person (Amie or that client's Level 3)
create or replace function public.set_checks_for(u uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c uuid;
begin
  select client_id into c from public.profiles where id = u and role = 'client';
  if c is null or not public.can_manage(c) then raise exception 'Not allowed'; end if;
  update public.profiles set checks_on = on_ where id = u;
end $$;

-- My profile: my job roles, their packs, my machines and my recent checks (any level)
create or replace function public.my_profile() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p record; sid uuid; roles uuid[];
begin
  select * into p from public.profiles where id = auth.uid();
  if p.id is null or not public.mfa_ok() then raise exception 'Not signed in'; end if;
  if p.role = 'client' then
    select id, coalesce(job_roles, '{}') into sid, roles from public.staff where client_id = p.client_id and lower(email) = lower(p.email) and active order by created_at limit 1;
  end if;
  return jsonb_build_object('name', p.full_name, 'email', p.email, 'access', p.access, 'checks_on', p.checks_on,
    'roles', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'description', r.description,
        'docs', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title) order by d.title) from public.documents d
                 where d.id = any(r.docs) and d.client_id = p.client_id and not d.hidden and d.kind <> 'draft'), '[]')) order by r.name)
      from public.job_roles r where r.id = any(roles) and r.status = 'live'), '[]'),
    'machines', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'ref', e.ref) order by e.name)
      from public.equipment e where e.client_id = p.client_id and e.job_roles && roles), '[]'),
    'checks', coalesce((select jsonb_agg(x order by x->>'at' desc) from (select jsonb_build_object('machine', e.name, 'at', c.checked_at, 'result', c.result) x
      from public.prechecks c join public.equipment e on e.id = c.equipment_id where c.user_id = p.id order by c.checked_at desc limit 20) z), '[]'));
end $$;

-- documents linked to a machine can be opened by anyone with checks switched on there (even outside their usual folders)
create or replace function public.machine_doc(c uuid, d uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.checks_for_me(c) and exists (select 1 from public.equipment e where e.client_id = c and d = any(e.doc_ids))
$$;
drop policy if exists docs_read on public.documents;
create policy docs_read on public.documents for select to authenticated
  using (public.can_see_any(client_id, site_id) and (public.folder_ok(client_id, folder_id) or public.machine_doc(client_id, id))
         and (not hidden or public.is_adviser()) and (kind <> 'draft' or public.is_adviser()));
drop policy if exists "docs machine read" on storage.objects;
create policy "docs machine read" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         and exists (select 1 from public.documents d where d.id::text = (storage.foldername(name))[2] and not d.hidden and d.kind <> 'draft'
                     and public.machine_doc(d.client_id, d.id)));

-- photos of fails: <client>/<equipment>/<file>; uploaded by people who can check, read by Amie, Level 2 and 3
insert into storage.buckets (id, name, public, file_size_limit) values ('prechecks', 'prechecks', false, 15728640) on conflict (id) do nothing;
drop policy if exists "prechecks upload" on storage.objects;
create policy "prechecks upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'prechecks' and public.checks_for_me(((storage.foldername(name))[1])::uuid));
drop policy if exists "prechecks read" on storage.objects;
create policy "prechecks read" on storage.objects for select to authenticated
  using (bucket_id = 'prechecks' and public.can_contribute(((storage.foldername(name))[1])::uuid));

grant execute on function public.machine_page(uuid) to authenticated;
grant execute on function public.submit_precheck(uuid, jsonb) to authenticated;
grant execute on function public.suggest_check_item(uuid, text) to authenticated;
grant execute on function public.set_checks_for(uuid, boolean) to authenticated;
grant execute on function public.my_profile() to authenticated;
grant execute on function public.shift_window(uuid, uuid, timestamptz) to authenticated;
grant select, insert, update, delete on public.shifts to authenticated;
grant select on public.prechecks to authenticated;
grant select, update on public.check_suggestions to authenticated;
