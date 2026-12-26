-- Give clients an authoritative UTC reference for countdown presentation.
create or replace function public.get_server_time()
returns timestamptz language sql stable set search_path='' as $$ select now() $$;
revoke execute on function public.get_server_time() from public,anon;
grant execute on function public.get_server_time() to authenticated;
