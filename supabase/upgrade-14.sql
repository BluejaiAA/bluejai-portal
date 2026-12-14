-- Upgrade 14: choose who gets each visit invite, and keep extra email contacts per site.
-- Safe to run more than once.
alter table public.sites add column if not exists contacts jsonb not null default '[]'::jsonb;   -- [{"name":"...","email":"..."}]
alter table public.visits add column if not exists invitees jsonb;                               -- null = every client user (as before)
