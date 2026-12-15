-- Upgrade 16: drafts are for Amie only. Clients no longer see documents marked as drafts until they're published.
-- Safe to run more than once.
drop policy if exists docs_read on public.documents;
create policy docs_read on public.documents for select to authenticated
  using (public.can_see_any(client_id, site_id) and public.folder_ok(client_id, folder_id)
         and (not hidden or public.is_adviser()) and (kind <> 'draft' or public.is_adviser()));
