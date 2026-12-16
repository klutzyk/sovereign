-- The aggregate read migration introduced a local name that also exists on
-- ballot tables. Rewrite only those exact references while preserving the
-- reviewed world-state definition from the immediately preceding migration.
do $migration$
declare
  function_definition text;
begin
  select pg_get_functiondef('public.get_world_state()'::regprocedure)
  into function_definition;

  function_definition := replace(function_definition,
    'declare citizen_id bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype; result jsonb;',
    'declare v_citizen_id bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype; result jsonb;');
  function_definition := replace(function_definition, 'if citizen_id is null then', 'if v_citizen_id is null then');
  function_definition := replace(function_definition, 'where id=citizen_id;', 'where id=v_citizen_id;');
  function_definition := replace(function_definition, 'own_b.citizen_id=citizen_id', 'own_b.citizen_id=v_citizen_id');
  function_definition := replace(function_definition, 'own_pv.citizen_id=citizen_id', 'own_pv.citizen_id=v_citizen_id');

  if function_definition not like '%v_citizen_id%' or function_definition like '%own_b.citizen_id=citizen_id%' then
    raise exception 'get_world_state identity rewrite did not match the expected definition';
  end if;

  execute function_definition;
end;
$migration$;
