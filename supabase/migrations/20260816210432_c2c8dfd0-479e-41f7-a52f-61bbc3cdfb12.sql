insert into public.user_roles (user_id, role)
select f.user_id, 'admin'::app_role from public.families f
where f.mobile = '7877422429' and f.user_id is not null
on conflict (user_id, role) do nothing;