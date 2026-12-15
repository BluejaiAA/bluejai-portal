-- Upgrade 17: "New" on documents a person hasn't opened, and the "Start here" steps for new users.
-- Each person only sees and writes their own rows. Safe to run more than once.
create table if not exists public.doc_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, document_id));
alter table public.doc_reads enable row level security;
grant select, insert, update on public.doc_reads to authenticated;
drop policy if exists dr_own on public.doc_reads;
create policy dr_own on public.doc_reads for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.user_steps (
  user_id uuid not null references auth.users(id) on delete cascade,
  step text not null,
  done_at timestamptz not null default now(),
  primary key (user_id, step));
alter table public.user_steps enable row level security;
grant select, insert, update on public.user_steps to authenticated;
drop policy if exists us_own on public.user_steps;
create policy us_own on public.user_steps for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
