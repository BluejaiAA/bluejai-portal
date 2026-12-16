-- Upgrade 19: Safety MOT in every client file.
-- Amie carries out the audit as a private draft. Nobody at the client can see it, or its photos, until she sends it.
-- Sending files the PDF report, adds the actions to the client's action tracker and locks the audit, all in one step.
-- Safe to run more than once.

-- 1. the audits
create table if not exists public.safety_mots (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  visit_id uuid references public.visits(id) on delete set null,
  status text not null default 'draft' check (status in ('draft','sent')),
  mot_date date not null default current_date,
  ref text,
  data jsonb not null default '{}'::jsonb,          -- details, answers, notes, photo paths, observations and actions
  rev int not null default 1,                       -- goes up by one at every save, so two devices can't overwrite each other
  answered int not null default 0,
  score int,
  document_id uuid references public.documents(id) on delete set null,
  sent_at timestamptz,
  emailed_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists safety_mots_client on public.safety_mots(client_id);
alter table public.safety_mots enable row level security;
grant select, insert, update, delete on public.safety_mots to authenticated;
drop policy if exists mot_adviser on public.safety_mots;
create policy mot_adviser on public.safety_mots for all to authenticated using (public.is_adviser()) with check (public.is_adviser());
drop policy if exists mot_read_sent on public.safety_mots;
create policy mot_read_sent on public.safety_mots for select to authenticated
  using (status = 'sent' and public.can_see(client_id, site_id));
drop trigger if exists safety_mots_touch on public.safety_mots;
create trigger safety_mots_touch before update on public.safety_mots for each row execute function public.touch_updated();

-- 2. Amie's question set and report wording (hers only)
create table if not exists public.mot_setup (
  id int primary key default 1 check (id = 1),
  sections jsonb not null default '[]'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.mot_setup enable row level security;
grant select, insert, update on public.mot_setup to authenticated;
drop policy if exists mot_setup_adviser on public.mot_setup;
create policy mot_setup_adviser on public.mot_setup for all to authenticated using (public.is_adviser()) with check (public.is_adviser());

-- 3. which Safety MOT an action came from
alter table public.actions add column if not exists mot_id uuid references public.safety_mots(id) on delete set null;
create index if not exists actions_mot on public.actions(mot_id);

-- 4. photos taken during the audit: a private store only Amie can open (the report holds the client's copy)
insert into storage.buckets (id, name, public, file_size_limit) values ('mot', 'mot', false, 20971520)
on conflict (id) do update set public = false;
drop policy if exists "mot adviser" on storage.objects;
create policy "mot adviser" on storage.objects for all to authenticated
  using (bucket_id = 'mot' and public.is_adviser()) with check (bucket_id = 'mot' and public.is_adviser());

-- 5. send it: all of this happens, or none of it
create or replace function public.send_safety_mot(m uuid, r int, doc jsonb, acts jsonb, visit_done boolean default false) returns uuid
language plpgsql set search_path = public as $$
declare x public.safety_mots; did uuid := (doc->>'id')::uuid;
begin
  if not public.is_adviser() then raise exception 'Not allowed'; end if;
  select * into x from public.safety_mots where id = m for update;
  if not found then raise exception 'That Safety MOT could not be found'; end if;
  if x.status <> 'draft' then raise exception 'This Safety MOT has already been sent'; end if;
  if x.rev <> r then raise exception 'This Safety MOT was changed on another device. Open it again before sending'; end if;

  insert into public.documents (id, client_id, site_id, folder_id, title, ref, version, summary, issued_on, kind, storage_path, file_name, file_type, size_kb, source, uploaded_by)
  values (did, x.client_id, x.site_id, 'hse', doc->>'title', x.ref, '1.0', doc->>'summary', x.mot_date, 'document',
          doc->>'storage_path', doc->>'file_name', 'pdf', (doc->>'size_kb')::int, 'adviser', auth.uid());

  insert into public.actions (client_id, site_id, visit_id, mot_id, title, owner, assignees, due_on, source, priority, status, created_by)
  select x.client_id, x.site_id, x.visit_id, x.id, a->>'title', nullif(a->>'owner', ''), coalesce(a->'assignees', '[]'::jsonb),
         nullif(a->>'due_on', '')::date, a->>'source', coalesce(nullif(a->>'priority', ''), 'Medium'), 'open', auth.uid()
  from jsonb_array_elements(coalesce(acts, '[]'::jsonb)) a;

  update public.safety_mots set status = 'sent', sent_at = now(), document_id = did where id = m;
  if visit_done and x.visit_id is not null then
    update public.visits set status = 'done', report_document_id = did where id = x.visit_id and client_id = x.client_id;
  end if;
  return did;
end $$;
revoke all on function public.send_safety_mot(uuid, int, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.send_safety_mot(uuid, int, jsonb, jsonb, boolean) to authenticated;
