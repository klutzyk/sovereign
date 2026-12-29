-- S2E: narrow civic reads for the Town and the public register.
create function private.civic_identity(p_citizen bigint,p_viewer bigint)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',c.id,'name',p.display_name,'x_handle',case when s.public_x_provider_id is not null
    then (select x.handle from private.s1_x_identity(c.user_id,s.public_x_provider_id) x) end,
    'avatar',jsonb_build_object('skin',p.skin_tone,'hair',p.hairstyle,'hairColour',p.hair_colour,
      'facial',p.facial_appearance,'outfit',p.outfit,'background',p.background,'accessory',p.accessory))
  from public.citizens c join public.citizen_profiles p on p.citizen_id=c.id
    left join private.s1_profile_settings s on s.citizen_id=c.id
  where c.id=p_citizen and c.status='active' and private.s1_visible(p_viewer,c.id)
$$;

create function private.civic_candidate_json(p_candidate public.candidates,p_election public.elections,p_viewer bigint)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'id',p_candidate.id,'citizen_id',p_candidate.citizen_id,'citizen',identity.profile,
    'slogan',case when identity.profile is not null and identity.published then nullif(p_candidate.slogan,'') end,
    'manifesto',case when identity.profile is not null and identity.published then p_candidate.statement end,
    'party',case when identity.profile is not null then p_candidate.party_name end,
    'discussion_id',case when identity.profile is not null then (select id from public.public_statements
      where id=p_candidate.discussion_id and status='published') end,
    'priorities',case when identity.profile is not null then p_candidate.priorities else '{}'::text[] end,
    'votes',case when p_election.status='closed' then private.candidate_vote_count(p_candidate.id) end,
    'eligible',exists(select 1 from public.citizens c where c.id=p_candidate.citizen_id and c.status='active'),
    'endorsements',case when identity.profile is not null then (select count(*) from private.civic_endorsements s
      where s.candidate_id=p_candidate.id and private.s1_visible(p_viewer,s.citizen_id)) end,
    'party_endorsements',case when identity.profile is not null then array(select p.name::text
      from public.party_endorsements e join public.political_parties p on p.id=e.party_id
      where e.candidate_id=p_candidate.id order by p.id) else '{}'::text[] end
  ) from (select private.civic_identity(p_candidate.citizen_id,p_viewer) profile,
      p_election.voting_starts_at is null or exists(select 1 from public.public_statements
        where id=p_candidate.discussion_id and status='published') as published) identity
$$;

create function private.civic_election_json(p_election public.elections,p_viewer bigint,p_candidates boolean)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'id',p_election.id,'title',p_election.title,'nation',n.name,'world',w.name,'status',p_election.status,
    'starts_at',p_election.starts_at,'voting_starts_at',p_election.voting_starts_at,'ends_at',p_election.ends_at,
    'quorum',p_election.quorum,'outcome',p_election.outcome,'certified_at',p_election.certified_at,
    'winner_candidate_id',p_election.winner_candidate_id,'eligible_count',p_election.eligible_count,
    'winner',private.civic_identity(winner.citizen_id,p_viewer),
    'turnout',case when p_election.status='closed' then (select count(*) from public.ballots b where b.election_id=p_election.id) end,
    'candidates',case when p_candidates then coalesce((select jsonb_agg(private.civic_candidate_json(c,p_election,p_viewer) order by c.id)
      from public.candidates c where c.election_id=p_election.id),'[]'::jsonb) else '[]'::jsonb end)
  from public.nations n join public.worlds w on w.id=n.world_id
    left join public.candidates winner on winner.id=p_election.winner_candidate_id
  where n.id=p_election.nation_id
$$;

create function private.civic_decision_json(p_policy public.policy_proposals,p_viewer bigint)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'id',p_policy.id,'title',p_policy.title,'summary',case when private.s1_visible(p_viewer,p_policy.proposer_citizen_id) then p_policy.summary end,
    'policy_type',p_policy.policy_type,'proposed_value',p_policy.proposed_value,'status',p_policy.status,'closes_at',p_policy.closes_at,
    'proposer',private.civic_identity(p_policy.proposer_citizen_id,p_viewer),'world',w.name,'nation',n.name,
    'previous_value',d.previous_value,'voting_starts_at',d.voting_starts_at,'quorum',d.quorum,'eligible_count',d.eligible_count,
    'statement_id',case when private.s1_visible(p_viewer,p_policy.proposer_citizen_id) then d.statement_id end,
    'project_id',d.project_id,'project_name',pr.name,'project_type',pr.project_type,'region',r.name,
    'reserved_cents',d.reserved_cents,'settlement_id',d.settlement_id,'decided_at',d.decided_at,'outcome',d.outcome,
    'yes_votes',case when p_policy.status in ('enacted','rejected') then private.policy_vote_count(p_policy.id,true) end,
    'no_votes',case when p_policy.status in ('enacted','rejected') then private.policy_vote_count(p_policy.id,false) end
  ) from public.nations n join public.worlds w on w.id=n.world_id
    left join private.civic_decisions d on d.proposal_id=p_policy.id
    left join public.public_projects pr on pr.id=d.project_id left join public.regions r on r.id=pr.region_id
  where n.id=p_policy.nation_id
$$;

create function public.get_s2_election(p_id bigint)
returns jsonb language sql stable security definer set search_path='' as $$
  select private.civic_election_json(e,private.current_citizen_id(),true) from public.elections e where e.id=p_id
$$;
create function public.get_s2_campaign(p_id bigint)
returns jsonb language sql stable security definer set search_path='' as $$
  select private.civic_candidate_json(c,e,private.current_citizen_id())||
    jsonb_build_object('election',private.civic_election_json(e,private.current_citizen_id(),false))
  from public.candidates c join public.elections e on e.id=c.election_id
  where c.id=p_id and private.civic_identity(c.citizen_id,private.current_citizen_id()) is not null
$$;
create function public.get_s2_decision(p_id bigint)
returns jsonb language sql stable security definer set search_path='' as $$
  select private.civic_decision_json(p,private.current_citizen_id()) from public.policy_proposals p where p.id=p_id
$$;

alter function public.get_geography_state() rename to get_geography_state_before_s2;
alter function public.get_geography_state_before_s2() set schema private;
revoke all on function private.get_geography_state_before_s2() from public,anon,authenticated;
create function public.get_geography_state()
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_set(base.data,'{projects}',coalesce((
    select jsonb_agg(project.value||jsonb_build_object('appropriation_pending',exists(
      select 1 from private.civic_decisions d where d.project_id=(project.value->>'id')::bigint and d.decided_at is null))
      order by project.ordinality)
    from jsonb_array_elements(base.data->'projects') with ordinality as project(value,ordinality)
  ),'[]'::jsonb))
  from (select private.get_geography_state_before_s2() data) base
$$;
revoke all on function public.get_geography_state() from public,anon,authenticated;
grant execute on function public.get_geography_state() to authenticated;

create function public.get_s2_government()
returns jsonb language sql stable security definer set search_path='' as $$
  with viewer as (select id,nation_id from public.citizens where id=private.current_citizen_id()),
  state as (
    select v.id as viewer_id,v.nation_id,n.name as nation,c.election_minimum,c.minister_minimum,c.treasury_floor_cents,c.spending_cap_cents,
      c.activated_at,c.campaign_window,c.ballot_window,c.retry_window,g.presidential_term_days,
      g.market_tax_bps,g.income_tax_bps,g.corporate_tax_bps,g.food_subsidy_bps,g.welfare_payment_cents,
      t.id as term_id,t.citizen_id as president_id,t.ends_at as term_ends_at,private.civic_minister(t.id) as minister_id,
      a.appointed_at,a.resigned_at,
      (select count(*) from private.civic_population(v.nation_id,now())) as population,
      (select a.id from public.accounts a where a.nation_id=v.nation_id and a.account_type='treasury') as treasury_id
    from viewer v join private.civic_charters c on c.nation_id=v.nation_id join public.nations n on n.id=v.nation_id
    join public.government_institutions g on g.nation_id=v.nation_id
    left join lateral private.civic_current_term(v.nation_id,now()) t on true
    left join private.civic_appointments a on a.term_id=t.id
  )
  select jsonb_build_object(
    'nation',s.nation,'server_now',now(),'population',s.population,'election_minimum',s.election_minimum,'minister_minimum',s.minister_minimum,
    'rates',jsonb_build_object('market_tax',s.market_tax_bps,'income_tax',s.income_tax_bps,'corporate_tax',s.corporate_tax_bps,
       'food_subsidy',s.food_subsidy_bps,'welfare_payment',s.welfare_payment_cents),
    'founding',s.activated_at is null and s.president_id is null,'term_ends_at',s.term_ends_at,'term_days',s.presidential_term_days,
    'president',private.civic_identity(s.president_id,s.viewer_id),'minister',private.civic_identity(s.minister_id,s.viewer_id),
    'minister_seated',s.minister_id is not null,
    'can_propose_policy',s.viewer_id=s.president_id,'can_propose_project',s.viewer_id=private.civic_project_lead(s.term_id,now()),
    'can_appoint',s.viewer_id=s.president_id and s.appointed_at is null and s.population>=s.minister_minimum,
    'is_minister',s.viewer_id=s.minister_id,
    'can_volunteer',s.population>=s.minister_minimum and s.appointed_at is null and s.term_id is not null
      and s.viewer_id<>s.president_id and exists(select 1 from private.civic_population(s.nation_id,now()) p where p.citizen_id=s.viewer_id),
    'volunteered',exists(select 1 from private.civic_volunteers where citizen_id=s.viewer_id and available_until>now()),
    'volunteers',case when s.viewer_id=s.president_id and s.appointed_at is null and s.population>=s.minister_minimum then
      coalesce((select jsonb_agg(q.profile) from (
        select private.civic_identity(v.citizen_id,s.viewer_id) profile from private.civic_volunteers v
        join private.civic_population(s.nation_id,now()) p on p.citizen_id=v.citizen_id
        where v.available_until>now() and v.citizen_id<>s.viewer_id and private.s1_visible(s.viewer_id,v.citizen_id)
        order by v.available_until,v.citizen_id limit 40) q),'[]'::jsonb) else '[]'::jsonb end,
    'next_campaign_at',case when s.population>=s.election_minimum and e.id is null
      then greatest(now(),s.term_ends_at-s.campaign_window-s.ballot_window,
        (select er.certified_at+s.retry_window from public.elections er where er.nation_id=s.nation_id
          and er.status='closed' and er.outcome in ('tie','no_candidates','no_quorum') order by er.id desc limit 1)) end,
    'election',case when e.id is not null then private.civic_election_json(e,s.viewer_id,true)||
      jsonb_build_object('can_vote',exists(select 1 from private.civic_election_roll where election_id=e.id and citizen_id=s.viewer_id),
        'has_voted',exists(select 1 from public.ballots where election_id=e.id and citizen_id=s.viewer_id),
        'my_candidate_id',(select id from public.candidates where election_id=e.id and citizen_id=s.viewer_id),
        'endorsed_candidate_id',(select candidate_id from private.civic_endorsements where election_id=e.id and citizen_id=s.viewer_id)) end,
    'elections',coalesce((select jsonb_agg(private.civic_election_json(er,s.viewer_id,false) order by er.id desc) from (
      select * from public.elections where nation_id=s.nation_id and status in ('closed','cancelled') order by id desc limit 8) er),'[]'::jsonb),
    'decisions',coalesce((select jsonb_agg(private.civic_decision_json(p,s.viewer_id)||jsonb_build_object(
        'can_vote',exists(select 1 from private.civic_decision_roll where proposal_id=p.id and citizen_id=s.viewer_id),
        'has_voted',exists(select 1 from public.policy_votes where proposal_id=p.id and citizen_id=s.viewer_id))
        order by p.created_at desc,p.id desc)
      from (select * from public.policy_proposals where nation_id=s.nation_id
        order by (status='voting') desc,created_at desc,id desc limit 12) p),'[]'::jsonb),
    'terms',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'president',private.civic_identity(t.citizen_id,s.viewer_id),
       'minister',private.civic_identity(a.citizen_id,s.viewer_id),'starts_at',t.starts_at,'ends_at',t.ends_at,
       'concluded_at',t.concluded_at,'election_id',t.election_id,'minister_resigned_at',a.resigned_at)
       order by t.ends_at desc) from (select * from private.civic_terms where nation_id=s.nation_id order by ends_at desc limit 8) t
       left join private.civic_appointments a on a.term_id=t.id),'[]'::jsonb),
    'budget',jsonb_build_object('available_cents',(select balance_cents from public.accounts where id=s.treasury_id),
      'floor_cents',s.treasury_floor_cents,'cap_cents',s.spending_cap_cents,
      'legacy_pledges_cents',coalesce((select sum(p.citizen_funding_cents-p.civic_pledges_cents) from public.public_projects p
        join public.regions r on r.id=p.region_id where r.nation_id=s.nation_id and p.status='funding'
          and not exists(select 1 from private.civic_decisions d where d.project_id=p.id and d.decided_at is null)),0),
      'held_cents',coalesce((select sum(d.reserved_cents) from private.civic_decisions d join public.policy_proposals p on p.id=d.proposal_id
        where p.nation_id=s.nation_id and d.decided_at is null),0),
      'recent_revenue_cents',coalesce((select sum(le.amount_cents) from public.ledger_entries le join public.ledger_transactions lt on lt.id=le.transaction_id
        where le.account_id=s.treasury_id and le.amount_cents>0 and le.created_at>=now()-interval '7 days'
          and lt.transaction_type not in ('public_project_release','public_project_contribution','initial_funding')),0)),
    'projects',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'region',r.name,'type',p.project_type,
         'gap_cents',p.target_cents-p.citizen_funding_cents-p.government_funding_cents,
         'reserve_cents',p.target_cents-p.government_funding_cents-p.civic_pledges_cents,
         'available',not exists(select 1 from private.civic_decisions d where d.project_id=p.id and d.decided_at is null))
         order by p.id) from public.public_projects p join public.regions r on r.id=p.region_id
        where r.nation_id=s.nation_id and p.status='funding' and p.project_type in ('transport','park','market_hall','community_centre')),'[]'::jsonb),
    'capacity',case when s.term_id is not null then 3-(select count(*) from private.civic_decisions d where d.term_id=s.term_id) else 0 end
  ) from state s left join public.elections e on e.nation_id=s.nation_id and e.voting_starts_at is not null and e.status='open'
$$;

create or replace function public.endorse_candidate(p_candidate_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  request jsonb:=private.civic_action('endorse_candidate',p_idempotency_key,6);
  me bigint:=private.current_citizen_id();
  membership public.party_memberships%rowtype;
  election public.elections%rowtype;
  instant timestamptz;
begin
  if (request->>'replay')::boolean then return request->'result'; end if;
  select * into membership from public.party_memberships where citizen_id=me and status='active' and role in('founder','officer') for share;
  if not found then raise exception 'only a party founder or officer may endorse'; end if;
  select e.* into election from public.elections e join public.candidates c on c.election_id=e.id where c.id=p_candidate_id for share of e;
  instant:=clock_timestamp();
  if election.status is distinct from 'open' or election.voting_starts_at is null
    or instant<election.starts_at or instant>=election.voting_starts_at
    or not exists(select 1 from private.civic_election_roll where election_id=election.id and citizen_id=me)
    then raise exception 'eligible party officers may endorse during the campaign'; end if;
  perform 1 from public.political_parties where id=membership.party_id and nation_id=election.nation_id and status='active' for update;
  if not found then raise exception 'party is unavailable'; end if;
  -- Retain previous races as part of the public record.
  delete from public.party_endorsements e using public.candidates c where e.candidate_id=c.id
    and e.party_id=membership.party_id and c.election_id=election.id and e.candidate_id<>p_candidate_id;
  insert into public.party_endorsements(party_id,candidate_id,endorsed_by_citizen_id) values(membership.party_id,p_candidate_id,me)
    on conflict(party_id,candidate_id) do update set endorsed_by_citizen_id=excluded.endorsed_by_citizen_id,created_at=now();
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object('party_id',membership.party_id,'candidate_id',p_candidate_id));
end $$;

-- The People directory displays the latest endorsement for each party.
create or replace function public.get_society_state()
returns jsonb language plpgsql security definer set search_path='' stable as $$
declare me bigint:=private.current_citizen_id(); nation bigint; result jsonb;
begin
  select c.nation_id into nation from public.citizens c where c.id=me;
  select jsonb_build_object(
    'citizens',(select coalesce(jsonb_agg(row_data order by username),'[]'::jsonb) from (
      select c.id,cp.username,cp.title,cp.district,cp.biography,c.created_at,
        (select jsonb_build_object('id',b.id,'name',b.name) from public.businesses b where b.owner_citizen_id=c.id and b.status='active' order by b.id limit 1) business,
        (select jsonb_build_object('id',pm.party_id,'name',pp.name,'colour',pp.colour) from public.party_memberships pm join public.political_parties pp on pp.id=pm.party_id where pm.citizen_id=c.id and pm.status='active') party,
        (select jsonb_build_object('business_name',b.name,'title',initcap(replace(b.business_type,'_',' '))) from public.employment_contracts ec join public.businesses b on b.id=ec.business_id where ec.citizen_id=c.id and ec.status='active') occupation,
        (select coalesce(jsonb_agg(jsonb_build_object('title',ca.title,'description',ca.description,'awarded_at',ca.awarded_at) order by ca.awarded_at desc),'[]'::jsonb) from public.citizen_achievements ca where ca.citizen_id=c.id) achievements
      from public.citizens c join public.citizen_profiles cp on cp.citizen_id=c.id where c.nation_id=nation and c.status='active'
    ) row_data),
    'parties',(select coalesce(jsonb_agg(row_data order by member_count desc,name),'[]'::jsonb) from (
      select pp.id,pp.name,pp.slug,pp.description,pp.manifesto,pp.colour,pp.founder_citizen_id,cp.username founder_username,pp.created_at,
        count(pm.id) filter(where pm.status='active') member_count,
        bool_or(pm.citizen_id=me and pm.status='active') is_member,
        bool_or(pm.citizen_id=me and pm.status='active' and pm.role in('founder','officer')) can_manage,
        (select pe.candidate_id from public.party_endorsements pe where pe.party_id=pp.id order by pe.created_at desc,pe.candidate_id desc limit 1) endorsed_candidate_id,
        (select ecp.username from public.party_endorsements pe join public.candidates ca on ca.id=pe.candidate_id join public.citizen_profiles ecp on ecp.citizen_id=ca.citizen_id where pe.party_id=pp.id order by pe.created_at desc,pe.candidate_id desc limit 1) endorsed_candidate_username
      from public.political_parties pp join public.citizen_profiles cp on cp.citizen_id=pp.founder_citizen_id left join public.party_memberships pm on pm.party_id=pp.id
      where pp.nation_id=nation and pp.status='active' group by pp.id,cp.username
    ) row_data),
    'statements',(select coalesce(jsonb_agg(row_data order by created_at desc,id desc),'[]'::jsonb) from (
      select ps.id,ps.author_citizen_id,cp.username author_username,ps.party_id,pp.name party_name,pp.colour party_colour,ps.proposal_id,ps.statement_type,ps.body,ps.created_at,
        (select count(*) from public.statement_reactions sr where sr.statement_id=ps.id and sr.reaction='support') support_count,
        (select count(*) from public.statement_reactions sr where sr.statement_id=ps.id and sr.reaction='oppose') oppose_count,
        (select sr.reaction from public.statement_reactions sr where sr.statement_id=ps.id and sr.citizen_id=me) my_reaction,
        (select coalesce(jsonb_agg(jsonb_build_object('id',sc.id,'author_citizen_id',sc.author_citizen_id,'author_username',scp.username,'body',sc.body,'created_at',sc.created_at) order by sc.created_at),'[]'::jsonb) from public.statement_comments sc join public.citizen_profiles scp on scp.citizen_id=sc.author_citizen_id where sc.statement_id=ps.id and sc.status='published' and not exists(select 1 from public.citizen_blocks cb where cb.blocker_citizen_id=me and cb.blocked_citizen_id=sc.author_citizen_id)) comments
      from public.public_statements ps join public.citizen_profiles cp on cp.citizen_id=ps.author_citizen_id left join public.political_parties pp on pp.id=ps.party_id
      where ps.nation_id=nation and ps.status='published' and not exists(select 1 from public.citizen_blocks cb where cb.blocker_citizen_id=me and cb.blocked_citizen_id=ps.author_citizen_id)
      order by ps.created_at desc limit 50
    ) row_data),
    'my_party_id',(select pm.party_id from public.party_memberships pm where pm.citizen_id=me and pm.status='active')
  ) into result;
  return result;
end $$;

alter function public.get_s1_citizen(bigint,integer) rename to get_s1_citizen_before_s2;
alter function public.get_s1_citizen_before_s2(bigint,integer) set schema private;
revoke all on function private.get_s1_citizen_before_s2(bigint,integer) from public,anon,authenticated;
create function public.get_s1_citizen(p_citizen bigint,p_offset integer default 0)
returns jsonb language sql stable security definer set search_path='' as $$
  select profile.data||jsonb_build_object('office',case when term.citizen_id=p_citizen then 'President'
    when private.civic_minister(term.id)=p_citizen then 'Treasury minister' end)
  from (select private.get_s1_citizen_before_s2(p_citizen,p_offset) as data) profile
    left join public.citizens c on c.id=p_citizen
    left join lateral private.civic_current_term(c.nation_id,now()) term on true
  where profile.data is not null
$$;

alter function public.get_s1_edition() rename to get_s1_edition_before_s2;
alter function public.get_s1_edition_before_s2() set schema private;
revoke all on function private.get_s1_edition_before_s2() from public,anon,authenticated;
create function public.get_s1_edition()
returns jsonb language sql stable security definer set search_path='' as $$
  with original as (select private.get_s1_edition_before_s2() data), civic as (
    select jsonb_build_object('key','civic-'||e.id,'category','politics','title',e.headline,'detail',e.body,
      'published_at',e.created_at,'election_id',e.metadata->>'election_id','candidate_id',e.metadata->>'candidate_id',
      'proposal_id',e.metadata->>'proposal_id') as story
    from public.world_events e join public.citizens c on c.nation_id=e.nation_id and c.id=private.current_citizen_id()
    where e.event_type in ('election_announced','campaign_launched','president_elected','election_closed','decision_opened','decision_certified','treasury_appointment')
      and e.created_at>=now()-interval '7 days' and (e.event_type<>'campaign_launched' or exists(
        select 1 from public.candidates ca where ca.id=(e.metadata->>'candidate_id')::bigint
          and private.s1_visible(c.id,ca.citizen_id)))
    order by e.created_at desc,e.id desc limit 2
  )
  select jsonb_set(data,'{headlines}',coalesce((select jsonb_agg(story order by story->>'published_at' desc) from (
    select jsonb_array_elements(data->'headlines') as story union all select story from civic
  ) combined),'[]'::jsonb))
  from original where data is not null
$$;

-- Civic deadlines run independently of economic catch-up transactions.
create or replace function private.process_hourly_tick(p_scheduled_for timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare world_row public.worlds%rowtype; tick_id bigint; business_row record; business_account public.accounts%rowtype; treasury public.accounts%rowtype; input_inventory public.inventories%rowtype; output_inventory public.inventories%rowtype; transaction_id bigint; processed integer:=0;
begin
  if not pg_try_advisory_xact_lock(hashtext('sovereign_hourly_tick'),extract(epoch from date_trunc('hour',p_scheduled_for))::integer) then return jsonb_build_object('status','locked'); end if;
  select * into world_row from public.worlds where slug='aster';
  insert into public.simulation_ticks(world_id,tick_type,scheduled_for) values(world_row.id,'hourly',date_trunc('hour',p_scheduled_for)) on conflict do nothing returning id into tick_id;
  if tick_id is null then return jsonb_build_object('status','already_processed'); end if;
  for business_row in
    select b.*,br.output_resource_id,br.output_quantity,br.input_resource_id,br.input_quantity,br.operating_cost_cents
    from public.businesses b join public.business_recipes br on br.business_type=b.business_type
    where b.status='active' and b.owner_citizen_id is not null and (b.last_produced_at is null or b.last_produced_at<date_trunc('hour',p_scheduled_for))
    order by b.id for update of b skip locked limit 250
  loop
    select * into business_account from public.accounts where owner_business_id=business_row.id for update;
    select * into treasury from public.accounts where nation_id=business_row.nation_id and account_type='treasury' for update;
    if business_account.balance_cents<business_row.operating_cost_cents then continue; end if;
    if business_row.input_resource_id is not null then
      select * into input_inventory from public.inventories where owner_business_id=business_row.id and resource_id=business_row.input_resource_id for update;
      if input_inventory.quantity<business_row.input_quantity then continue; end if;
      update public.inventories set quantity=quantity-business_row.input_quantity where id=input_inventory.id;
      insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(input_inventory.id,'scheduled_production_input',-business_row.input_quantity,input_inventory.quantity-business_row.input_quantity,'simulation_tick',tick_id);
    end if;
    select * into output_inventory from public.inventories where owner_business_id=business_row.id and resource_id=business_row.output_resource_id for update;
    update public.inventories set quantity=quantity+business_row.output_quantity where id=output_inventory.id;
    insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(output_inventory.id,'scheduled_production_output',business_row.output_quantity,output_inventory.quantity+business_row.output_quantity,'simulation_tick',tick_id);
    update public.accounts set balance_cents=balance_cents-business_row.operating_cost_cents where id=business_account.id;
    update public.accounts set balance_cents=balance_cents+business_row.operating_cost_cents where id=treasury.id;
    update public.businesses set last_produced_at=date_trunc('hour',p_scheduled_for) where id=business_row.id;
    transaction_id:=private.new_ledger_transaction(world_row.id,business_row.nation_id,'operating_expense','Scheduled hourly operating expense','simulation_tick',tick_id,'tick:'||tick_id||':business:'||business_row.id);
    insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,business_account.id,-business_row.operating_cost_cents,business_account.balance_cents-business_row.operating_cost_cents),(transaction_id,treasury.id,business_row.operating_cost_cents,treasury.balance_cents+business_row.operating_cost_cents);
    processed:=processed+1;
  end loop;
  update public.worlds set simulation_time=greatest(simulation_time,p_scheduled_for) where id=world_row.id;
  update public.simulation_ticks set status='completed',processed_count=processed,completed_at=now() where id=tick_id;
  return jsonb_build_object('status','completed','tick_id',tick_id,'processed_count',processed);
exception when others then
  if tick_id is not null then update public.simulation_ticks set status='failed',error_message=sqlerrm,completed_at=now() where id=tick_id; end if;
  raise;
end;
$$;

select cron.schedule('sovereign-civic-windows','*/5 * * * *','select private.finalize_government_windows();')
where not exists(select 1 from cron.job where jobname='sovereign-civic-windows');

drop trigger s1_project_award on public.public_projects;
create function private.civic_completed_term() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.starts_at is not null and new.concluded_at>=new.ends_at and exists(
    select 1 from private.civic_decisions d join public.policy_proposals p on p.id=d.proposal_id
    where d.term_id=new.id and d.outcome='approved' and p.proposer_citizen_id=new.citizen_id
  ) then
    perform private.s1_award(new.citizen_id,'first_served_term','politics','Completed a presidential term',
      'Served a full elected term and brought a citizen-approved decision into effect.',new.ends_at,false);
  end if;
  return new;
end $$;
create trigger civic_completed_term after update of concluded_at on private.civic_terms for each row
  when (old.concluded_at is null and new.concluded_at is not null) execute function private.civic_completed_term();

revoke all on function private.civic_identity(bigint,bigint),private.civic_candidate_json(public.candidates,public.elections,bigint),
  private.civic_election_json(public.elections,bigint,boolean),private.civic_decision_json(public.policy_proposals,bigint),
  private.civic_completed_term() from public,anon,authenticated;
revoke all on function public.get_s2_election(bigint),public.get_s2_campaign(bigint),public.get_s2_decision(bigint),public.get_s2_government(),
  public.get_s1_citizen(bigint,integer),public.get_s1_edition() from public,anon,authenticated;
grant execute on function public.get_s2_election(bigint),public.get_s2_campaign(bigint),public.get_s2_decision(bigint),
  public.get_s1_citizen(bigint,integer) to anon,authenticated;
grant execute on function public.get_s2_government(),public.get_s1_edition() to authenticated;
