-- Lets the portal's server functions (invites, emails, reminders, signing) read and
-- write the portal's tables. Newer Supabase projects don't give the server role these
-- permissions automatically. Safe to run more than once.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
