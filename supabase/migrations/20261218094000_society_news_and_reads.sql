-- Public political news and subsidy-aware read models.

alter table public.world_events drop constraint world_events_category_check;
alter table public.world_events add constraint world_events_category_check check (category in ('economy','government','politics','society','world'));

do $migration$
declare function_definition text;
begin
  select pg_get_functiondef('public.get_world_state()'::regprocedure) into function_definition;
  function_definition:=replace(function_definition,'mt.tax_cents,mt.created_at','mt.tax_cents,mt.subsidy_cents,mt.created_at');
  if function_definition not like '%mt.subsidy_cents%' then raise exception 'get_world_state subsidy projection rewrite did not match'; end if;
  execute function_definition;
end;
$migration$;

create or replace function public.declare_candidacy(p_election_id bigint,p_party_name text,p_statement text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; v_citizen_id bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; election_row public.elections%rowtype; candidate_id bigint; result jsonb;
begin
  action:=private.start_action('declare_candidacy',p_idempotency_key,5); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if char_length(trim(p_party_name))<2 or char_length(trim(p_statement))<12 or p_party_name ~ '[<>]' or p_statement ~ '[<>]' then raise exception 'party and plain-text campaign statement are required'; end if;
  select * into election_row from public.elections e where e.id=p_election_id for update;
  if election_row.id is null or election_row.status<>'open' or now() not between election_row.starts_at and election_row.ends_at then raise exception 'election is not open'; end if;
  select * into citizen from public.citizens where id=v_citizen_id;
  insert into public.candidates(election_id,citizen_id,party_name,statement) values(p_election_id,v_citizen_id,trim(p_party_name),trim(p_statement)) returning id into candidate_id;
  update public.citizen_profiles cp set campaign_statement=trim(p_statement) where cp.citizen_id=v_citizen_id;
  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata)
  select citizen.world_id,citizen.nation_id,'presidential_candidacy','politics',cp.username||' enters the presidential race',cp.username||' declared a candidacy for '||trim(p_party_name)||'.',jsonb_build_object('citizen_id',v_citizen_id,'candidate_id',candidate_id,'election_id',p_election_id)
  from public.citizen_profiles cp where cp.citizen_id=v_citizen_id;
  result:=jsonb_build_object('candidate_id',candidate_id,'election_id',p_election_id); return private.finish_action(request_id,result);
end $$;

revoke execute on function public.declare_candidacy(bigint,text,text,text) from public,anon;
grant execute on function public.declare_candidacy(bigint,text,text,text) to authenticated;
