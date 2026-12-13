-- Lets documents use any section name: the H&S management system now has H&S forms and
-- risk assessment templates, and the building file has asbestos, legionella and so on.
-- Removes the old rule that only allowed Policy, Arrangements and Procedures. Safe to run again.
do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.documents'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%sub_group%'
  loop execute format('alter table public.documents drop constraint %I', c); end loop;
end $$;
