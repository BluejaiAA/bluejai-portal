-- =====================================================================
-- Bluejai portal upgrade 2: photos on reports, hazard reports,
-- action close-out evidence and inspection checklists.
-- Safe to run more than once. Run after upgrade-1.sql.
-- =====================================================================

-- Photos on accident, near-miss and hazard reports
alter table public.incidents add column if not exists photo_paths text[] not null default '{}';

-- Hazard reports sit alongside accidents and near misses
alter table public.incidents drop constraint if exists incidents_incident_type_check;
alter table public.incidents add constraint incidents_incident_type_check
  check (incident_type in ('Near miss','First aid','Lost time','Dangerous occurrence','Ill health','Hazard'));

-- Proof that an action was done
alter table public.actions add column if not exists evidence_path text;
alter table public.actions add column if not exists done_note text;

-- Checklists: the questions for each inspection, and the answers given
alter table public.inspection_types add column if not exists questions jsonb not null default '[]'::jsonb;
alter table public.inspections add column if not exists answers jsonb not null default '[]'::jsonb;

-- Anyone who can report (not view-only users) can raise an action,
-- for example from a hazard report or a failed inspection
drop policy if exists actions_raise on public.actions;
create policy actions_raise on public.actions for insert to authenticated
  with check (public.can_contribute(client_id) and (public.is_adviser() or created_by = auth.uid()));
