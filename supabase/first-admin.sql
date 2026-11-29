-- Run after creating your login in Supabase > Authentication > Users.
-- Change the email below, then run this in the SQL Editor.
insert into public.staff (user_id, role)
select id, 'superadmin' from auth.users where lower(email) = lower('you@example.com')
on conflict (user_id) do update set role = 'superadmin';

insert into public.app_superadmins (email)
select email from auth.users where lower(email) = lower('you@example.com')
on conflict (email) do nothing;
