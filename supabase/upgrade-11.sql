-- Upgrade 11: Amie can add, rename and remove folders (folders are shared by every client).
-- Safe to run more than once.
drop policy if exists folders_adviser on public.folders;
create policy folders_adviser on public.folders for all to authenticated
  using (public.is_adviser()) with check (public.is_adviser());
grant insert, update, delete on public.folders to authenticated;
