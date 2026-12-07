-- =====================================================================
-- Run this AFTER schema.sql, and after you have created your own login in
-- Supabase (Authentication > Users > Add user > your email and a password).
-- It makes you the adviser and adds 1st Choice with its two sites.
-- =====================================================================

-- 1. Make your account the adviser
update public.profiles
   set role = 'adviser', full_name = 'Amie Angell', client_id = null, access = 'admin'
 where email = 'amie@bluejai.co.uk';

-- 2. Add 1st Choice and its sites (you can change these later in the portal)
with c as (
  insert into public.clients (name, address, slug, ref_prefix, brand_colour)
  values ('1st Choice Accident Repair Centre', 'Unit 10 Ipswich Road, Cardiff CF23 9AQ', '1st-choice', '1CAR', '#5D287A')
  returning id
)
insert into public.sites (client_id, name, ref_code)
select id, s.name, s.code from c, (values ('Cardiff','CF'), ('Yeovil','YV')) as s(name, code);

-- 3. Check: this should show your email with role 'adviser'
select email, role from public.profiles where role = 'adviser';
