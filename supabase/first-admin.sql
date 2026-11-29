-- 1. In Supabase: Authentication > Users > Add user (your email and password).
-- 2. Put that email below and run this once.
insert into staff (user_id, role)
select id, 'superadmin' from auth.users where email = 'you@example.com';
-- Should show one row. If it is empty, the email did not match.
select * from staff;
