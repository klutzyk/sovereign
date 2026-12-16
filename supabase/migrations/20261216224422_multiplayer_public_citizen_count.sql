create or replace function private.active_citizen_count(p_nation_id bigint)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select count(*) from public.citizens
  where nation_id = p_nation_id and status = 'active'
$$;

revoke all on function private.active_citizen_count(bigint) from public, anon, authenticated;
grant execute on function private.active_citizen_count(bigint) to authenticated;

do $migration$
declare
  function_definition text;
begin
  select pg_get_functiondef('public.get_world_state()'::regprocedure)
  into function_definition;

  function_definition := replace(function_definition,
    '''citizen_count'',(select count(*) from public.citizens where nation_id=citizen_row.nation_id and status=''active'')',
    '''citizen_count'',private.active_citizen_count(citizen_row.nation_id)');

  if function_definition not like '%private.active_citizen_count(citizen_row.nation_id)%' then
    raise exception 'get_world_state citizen count rewrite did not match the expected definition';
  end if;

  execute function_definition;
end;
$migration$;
