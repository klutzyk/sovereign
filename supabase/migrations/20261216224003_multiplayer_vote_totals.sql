-- Keep individual ballots private while exposing public aggregate totals.

create or replace function private.candidate_vote_count(p_candidate_id bigint)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select count(*) from public.ballots where candidate_id = p_candidate_id
$$;

create or replace function private.policy_vote_count(p_proposal_id bigint, p_support boolean)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select count(*) from public.policy_votes
  where proposal_id = p_proposal_id and support = p_support
$$;

revoke all on function private.candidate_vote_count(bigint), private.policy_vote_count(bigint,boolean) from public, anon, authenticated;
grant execute on function private.candidate_vote_count(bigint), private.policy_vote_count(bigint,boolean) to authenticated;

create or replace function public.get_world_state()
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare citizen_id bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype; result jsonb;
begin
  if citizen_id is null then raise exception 'complete citizen onboarding first'; end if;
  select * into citizen_row from public.citizens where id=citizen_id;
  select jsonb_build_object(
    'citizen_count',(select count(*) from public.citizens where nation_id=citizen_row.nation_id and status='active'),
    'profiles',(select coalesce(jsonb_agg(jsonb_build_object('citizen_id',p.citizen_id,'username',p.username,'title',p.title,'district',p.district,'biography',p.biography,'campaign_statement',p.campaign_statement) order by p.citizen_id),'[]'::jsonb) from public.citizen_profiles p join public.citizens c on c.id=p.citizen_id where c.nation_id=citizen_row.nation_id and c.status='active'),
    'resources',(select jsonb_agg(to_jsonb(r) order by r.id) from public.resources r),
    'plots',(select coalesce(jsonb_agg(jsonb_build_object('id',lp.id,'plot_key',lp.plot_key,'name',lp.name,'terrain',lp.terrain,'resource_id',lp.resource_id,'yield_index',lp.yield_index,'price_cents',lp.price_cents,'owner_citizen_id',lp.owner_citizen_id,'public_trust',lp.public_trust) order by lp.id),'[]'::jsonb) from public.land_plots lp where lp.world_id=citizen_row.world_id),
    'businesses',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'business_type',b.business_type,'owner_citizen_id',b.owner_citizen_id,'owner_username',p.username,'is_system_operated',b.is_system_operated,'job_slots',b.job_slots,'wage_cents',b.wage_cents,'status',b.status,'employee_count',(select count(*) from public.employment_contracts ec where ec.business_id=b.id and ec.status='active')) order by b.id),'[]'::jsonb) from public.businesses b left join public.citizen_profiles p on p.citizen_id=b.owner_citizen_id where b.nation_id=citizen_row.nation_id),
    'market_orders',(select coalesce(jsonb_agg(jsonb_build_object('id',mo.id,'resource_id',mo.resource_id,'resource_code',r.code,'resource_name',r.name,'seller_citizen_id',mo.seller_citizen_id,'seller_business_id',mo.seller_business_id,'seller_name',coalesce(cp.username::text,b.name::text),'system_operated',coalesce(b.is_system_operated,false),'remaining_quantity',mo.remaining_quantity,'unit_price_cents',mo.unit_price_cents,'created_at',mo.created_at) order by mo.unit_price_cents,mo.created_at,mo.id),'[]'::jsonb) from public.market_orders mo join public.resources r on r.id=mo.resource_id left join public.citizen_profiles cp on cp.citizen_id=mo.seller_citizen_id left join public.businesses b on b.id=mo.seller_business_id where mo.nation_id=citizen_row.nation_id and mo.status='open'),
    'recent_trades',(select coalesce(jsonb_agg(row_data order by created_at desc,id desc),'[]'::jsonb) from (select mt.id,mt.resource_id,r.code as resource_code,mt.quantity,mt.unit_price_cents,mt.gross_cents,mt.tax_cents,mt.created_at from public.market_trades mt join public.resources r on r.id=mt.resource_id join public.market_orders mo on mo.id=mt.order_id where mo.nation_id=citizen_row.nation_id order by mt.created_at desc,mt.id desc limit 30) row_data),
    'government',(select jsonb_build_object('id',g.id,'president_citizen_id',g.president_citizen_id,'president_username',p.username,'income_tax_bps',g.income_tax_bps,'corporate_tax_bps',g.corporate_tax_bps,'market_tax_bps',g.market_tax_bps,'presidential_term_days',g.presidential_term_days,'president_term_ends_at',g.president_term_ends_at,'treasury_balance_cents',(select balance_cents from public.accounts where nation_id=g.nation_id and account_type='treasury')) from public.government_institutions g left join public.citizen_profiles p on p.citizen_id=g.president_citizen_id where g.nation_id=citizen_row.nation_id),
    'election',(select jsonb_build_object('id',e.id,'title',e.title,'status',e.status,'starts_at',e.starts_at,'ends_at',e.ends_at,'winner_candidate_id',e.winner_candidate_id,'has_voted',exists(select 1 from public.ballots own_b where own_b.election_id=e.id and own_b.citizen_id=citizen_id),'candidates',(select coalesce(jsonb_agg(jsonb_build_object('id',ca.id,'citizen_id',ca.citizen_id,'username',cp.username,'party_name',ca.party_name,'statement',ca.statement,'votes',private.candidate_vote_count(ca.id)) order by ca.id),'[]'::jsonb) from public.candidates ca join public.citizen_profiles cp on cp.citizen_id=ca.citizen_id where ca.election_id=e.id)) from public.elections e where e.nation_id=citizen_row.nation_id and e.status in('scheduled','open') order by e.starts_at limit 1),
    'proposals',(select coalesce(jsonb_agg(jsonb_build_object('id',pp.id,'proposer_citizen_id',pp.proposer_citizen_id,'proposer_username',cp.username,'title',pp.title,'summary',pp.summary,'policy_type',pp.policy_type,'proposed_value',pp.proposed_value,'status',pp.status,'opens_at',pp.opens_at,'closes_at',pp.closes_at,'has_voted',exists(select 1 from public.policy_votes own_pv where own_pv.proposal_id=pp.id and own_pv.citizen_id=citizen_id),'yes_votes',private.policy_vote_count(pp.id,true),'no_votes',private.policy_vote_count(pp.id,false)) order by pp.created_at desc),'[]'::jsonb) from public.policy_proposals pp join public.citizen_profiles cp on cp.citizen_id=pp.proposer_citizen_id where pp.nation_id=citizen_row.nation_id),
    'events',(select coalesce(jsonb_agg(row_data order by created_at desc,id desc),'[]'::jsonb) from (select id,event_type,category,headline,body,metadata,created_at from public.world_events where world_id=citizen_row.world_id and visibility='public' order by created_at desc,id desc limit 50) row_data),
    'ticks',(select coalesce(jsonb_agg(row_data order by scheduled_for desc),'[]'::jsonb) from (select id,tick_type,scheduled_for,status,processed_count,completed_at from public.simulation_ticks where world_id=citizen_row.world_id order by scheduled_for desc limit 20) row_data)
  ) into result;
  return result;
end;
$$;

revoke execute on function public.get_world_state() from public, anon;
grant execute on function public.get_world_state() to authenticated;
