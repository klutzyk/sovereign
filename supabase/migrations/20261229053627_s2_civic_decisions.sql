-- S2C/D: deliberation, citizen approval, scoped Treasury appointments and public works.
alter table private.civic_charters
  add column discussion_window interval not null default interval '24 hours' check (discussion_window between interval '12 hours' and interval '72 hours'),
  add column decision_window interval not null default interval '24 hours' check (decision_window between interval '24 hours' and interval '72 hours'),
  add column spending_cap_cents integer not null default 250000 check (spending_cap_cents between 10000 and 1000000),
  add column treasury_floor_cents bigint not null default 1000000 check (treasury_floor_cents>=0);

alter table public.policy_proposals drop constraint policy_proposals_policy_type_check,drop constraint policy_proposals_value_limits;
alter table public.policy_proposals add constraint policy_proposals_value_limits check (
  (policy_type='market_tax' and proposed_value between 0 and 1000)
  or (policy_type in ('income_tax','corporate_tax','food_subsidy') and proposed_value between 0 and 5000)
  or (policy_type='welfare_payment' and proposed_value between 0 and 100000)
  or (policy_type='project_appropriation' and proposed_value between 1 and 1000000)
);
-- Leave all enacted programs and history in place. Open legacy votes are withdrawn under the new charter.
update public.policy_proposals set status='withdrawn' where status='voting';
create unique index civic_one_referendum_per_nation on public.policy_proposals(nation_id) where status='voting';

create table private.civic_volunteers (
  citizen_id bigint primary key references public.citizens(id),
  available_until timestamptz not null
);
create table private.civic_appointments (
  term_id bigint primary key references private.civic_terms(id),
  citizen_id bigint not null references public.citizens(id),
  appointed_at timestamptz not null default now(),
  resigned_at timestamptz
);
create index civic_appointments_citizen on private.civic_appointments(citizen_id);

create table private.civic_decisions (
  proposal_id bigint primary key references public.policy_proposals(id),
  term_id bigint not null references private.civic_terms(id),
  project_id bigint references public.public_projects(id),
  statement_id bigint not null references public.public_statements(id),
  voting_starts_at timestamptz not null,
  previous_value bigint,
  quorum integer not null check (quorum>=3),
  eligible_count integer not null check (eligible_count>=quorum),
  reserved_cents bigint not null default 0 check (reserved_cents>=0),
  settlement_id bigint unique references public.ledger_transactions(id),
  decided_at timestamptz,
  outcome text check(outcome in ('approved','rejected','tie','no_quorum')),
  check ((project_id is null)=(previous_value is not null))
);
create index civic_decisions_term on private.civic_decisions(term_id);
create index civic_decisions_statement on private.civic_decisions(statement_id);
create unique index civic_decisions_pending_project on private.civic_decisions(project_id)
  where project_id is not null and decided_at is null;
create table private.civic_decision_roll (
  proposal_id bigint not null references private.civic_decisions(proposal_id),
  citizen_id bigint not null references public.citizens(id),
  primary key(proposal_id,citizen_id)
);
create index civic_decision_roll_citizen on private.civic_decision_roll(citizen_id);
alter table private.civic_volunteers enable row level security;
alter table private.civic_appointments enable row level security;
alter table private.civic_decisions enable row level security;
alter table private.civic_decision_roll enable row level security;
revoke all on private.civic_volunteers,private.civic_appointments,private.civic_decisions,private.civic_decision_roll from public,anon,authenticated;

-- Reuse the ledger's escrow account type with one explicitly linked account per project.
-- Older pledges stay where their historical receipts placed them.
alter table public.public_projects
  add column civic_escrow_id bigint unique references public.accounts(id),
  add column civic_pledges_cents bigint not null default 0 check (civic_pledges_cents between 0 and citizen_funding_cents);

create function private.civic_current_term(p_nation bigint,p_at timestamptz)
returns private.civic_terms language sql stable set search_path='' as $$
  select t from private.civic_terms t join public.government_institutions g on g.nation_id=t.nation_id
    and g.president_citizen_id=t.citizen_id and g.president_term_ends_at=t.ends_at
  join public.citizens c on c.id=t.citizen_id and c.status='active'
  where t.nation_id=p_nation and t.concluded_at is null and t.ends_at>p_at
  order by t.id desc limit 1
$$;

create function private.civic_minister(p_term bigint)
returns bigint language sql stable set search_path='' as $$
  select a.citizen_id from private.civic_appointments a join public.citizens c on c.id=a.citizen_id and c.status='active'
  where a.term_id=p_term and a.resigned_at is null
$$;

create function private.civic_project_lead(p_term bigint,p_at timestamptz)
returns bigint language sql stable set search_path='' as $$
  select coalesce((
    select a.citizen_id from private.civic_appointments a join public.citizens c on c.id=a.citizen_id
    where a.term_id=t.id and a.resigned_at is null and c.status='active'
      and (a.appointed_at>p_at-interval '72 hours' or exists(select 1 from private.action_requests act
        where act.user_id=c.user_id and act.status='completed' and act.completed_at>p_at-interval '72 hours'))
  ),t.citizen_id)
  from private.civic_terms t where t.id=p_term
$$;

create function public.volunteer_for_treasury(p_available boolean,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  request jsonb:=private.civic_action('volunteer_for_treasury',p_idempotency_key,5);
  me bigint:=private.current_citizen_id();
  nation bigint;
  charter private.civic_charters%rowtype;
begin
  if (request->>'replay')::boolean then return request->'result'; end if;
  select nation_id into nation from public.citizens where id=me;
  select * into charter from private.civic_charters where nation_id=nation for update;
  if p_available then
    if (select count(*) from private.civic_population(nation,now()))<charter.minister_minimum
      or not exists(select 1 from private.civic_population(nation,now()) where citizen_id=me)
      then raise exception 'Treasury volunteers require an eligible citizen and a larger active population'; end if;
    insert into private.civic_volunteers(citizen_id,available_until) values(me,now()+interval '7 days')
    on conflict(citizen_id) do update set available_until=excluded.available_until;
  else
    delete from private.civic_volunteers where citizen_id=me;
  end if;
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object('available',coalesce(p_available,false)));
end $$;

create function public.appoint_treasury_minister(p_citizen_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  request jsonb:=private.civic_action('appoint_treasury_minister',p_idempotency_key,5);
  me bigint:=private.current_citizen_id();
  nation bigint;
  charter private.civic_charters%rowtype;
  term private.civic_terms%rowtype;
begin
  if (request->>'replay')::boolean then return request->'result'; end if;
  select nation_id into nation from public.citizens where id=me;
  select * into charter from private.civic_charters where nation_id=nation for update;
  term:=private.civic_current_term(nation,clock_timestamp());
  if term.citizen_id is distinct from me then raise exception 'only the serving president may appoint a minister'; end if;
  if (select count(*) from private.civic_population(nation,now()))<charter.minister_minimum
    then raise exception 'Treasury appointments require a larger active population'; end if;
  if not exists(select 1 from public.public_projects p join public.regions r on r.id=p.region_id
    where r.nation_id=nation and p.status='funding' and p.project_type in ('transport','park','market_hall','community_centre')
      and p.target_cents-p.citizen_funding_cents-p.government_funding_cents between 1 and charter.spending_cap_cents)
    then raise exception 'Treasury appointments require an eligible public project'; end if;
  if p_citizen_id=me or not exists(
    select 1 from private.civic_population(nation,now()) c
    join private.civic_volunteers v on v.citizen_id=c.citizen_id
    where v.citizen_id=p_citizen_id and v.available_until>now()
  ) then raise exception 'choose an eligible volunteer'; end if;
  if exists(select 1 from private.civic_appointments where term_id=term.id and resigned_at is null)
    then raise exception 'a Treasury minister already serves this term'; end if;
  insert into private.civic_appointments(term_id,citizen_id) values(term.id,p_citizen_id)
    on conflict (term_id) do nothing;
  if not found then raise exception 'Treasury duties return to the president until the next term'; end if;
  delete from private.civic_volunteers where citizen_id=p_citizen_id;
  perform private.civic_news(nation,'treasury_appointment','A Treasury minister takes office',
    'The minister can submit a public project for citizen approval.',jsonb_build_object('term_id',term.id,'citizen_id',p_citizen_id));
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object('term_id',term.id,'citizen_id',p_citizen_id));
end $$;

create function public.resign_treasury(p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  request jsonb:=private.civic_action('resign_treasury',p_idempotency_key,5);
  me bigint:=private.current_citizen_id();
  nation bigint;
  term private.civic_terms%rowtype;
begin
  if (request->>'replay')::boolean then return request->'result'; end if;
  select nation_id into nation from public.citizens where id=me;
  perform 1 from private.civic_charters where nation_id=nation for update;
  term:=private.civic_current_term(nation,clock_timestamp());
  update private.civic_appointments set resigned_at=now() where term_id=term.id and citizen_id=me and resigned_at is null;
  if not found then raise exception 'you do not currently hold Treasury office'; end if;
  perform private.civic_news(nation,'treasury_resignation','Treasury duties return to the president',
    'The Treasury minister resigned.',jsonb_build_object('term_id',term.id,'citizen_id',me));
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object('resigned',true));
end $$;

create function private.civic_project_escrow(p_project bigint,p_nation bigint)
returns bigint language plpgsql set search_path='' as $$
declare account_id bigint;
begin
  select civic_escrow_id into account_id from public.public_projects where id=p_project for update;
  if account_id is null then
    insert into public.accounts(nation_id,account_type) values(p_nation,'escrow') returning id into account_id;
    update public.public_projects set civic_escrow_id=account_id where id=p_project;
  end if;
  return account_id;
end $$;

create function private.civic_project_transfer(p_nation bigint,p_project bigint,p_source bigint,p_destination bigint,
  p_amount bigint,p_kind text,p_description text,p_reference text)
returns bigint language plpgsql set search_path='' as $$
declare
  receipt bigint;
  source_after bigint;
  destination_after bigint;
begin
  if p_amount<=0 or p_source is null or p_destination is null or p_source=p_destination
    then raise exception 'invalid civic account transfer'; end if;
  perform 1 from public.accounts where id in (p_source,p_destination) order by id for update;
  update public.accounts set balance_cents=balance_cents-p_amount where id=p_source and balance_cents>=p_amount
    returning balance_cents into source_after;
  if not found then raise exception 'insufficient funds for this project transfer'; end if;
  update public.accounts set balance_cents=balance_cents+p_amount where id=p_destination returning balance_cents into destination_after;
  receipt:=private.new_ledger_transaction((select world_id from public.nations where id=p_nation),
    p_nation,p_kind,p_description,'public_project',p_project,p_reference);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents)
    values(receipt,p_source,-p_amount,source_after),(receipt,p_destination,p_amount,destination_after);
  return receipt;
end $$;

create function private.civic_open_decision(p_title text,p_summary text,p_policy text,p_value bigint,p_project bigint,p_key text)
returns jsonb language plpgsql set search_path='' as $$
declare
  request jsonb:=private.civic_action('civic_open_decision',p_key,5);
  me bigint:=private.current_citizen_id();
  nation bigint;
  charter private.civic_charters%rowtype;
  gov public.government_institutions%rowtype;
  term private.civic_terms%rowtype;
  project public.public_projects%rowtype;
  proposal bigint;
  statement bigint;
  treasury bigint;
  escrow bigint;
  previous bigint;
  reservation bigint:=0;
  other_pledges bigint;
  price bigint:=p_value;
  electorate bigint[];
  population integer;
  instant timestamptz;
  voting_at timestamptz;
  closes timestamptz;
  title text:=trim(p_title);
begin
  if (request->>'replay')::boolean then return request->'result'; end if;
  select nation_id into nation from public.citizens where id=me;
  select * into charter from private.civic_charters where nation_id=nation for update;
  select * into gov from public.government_institutions where nation_id=nation for update;
  instant:=clock_timestamp();
  term:=private.civic_current_term(nation,instant);
  if p_project is not null then
    if me is distinct from private.civic_project_lead(term.id,instant)
      then raise exception 'only the serving Treasury lead can propose project funding'; end if;
  elsif term.citizen_id is distinct from me then
    raise exception 'only the serving president may introduce policy';
  end if;
  if p_summary is null or char_length(trim(p_summary)) not between 20 and 600 or p_summary ~ '[<>]'
    or coalesce(p_title,'') ~ '[<>]' then raise exception 'provide a plain-text rationale of 20 to 600 characters'; end if;
  if exists(select 1 from public.policy_proposals where nation_id=nation and status='voting')
    then raise exception 'one national decision can run at a time'; end if;
  if exists(select 1 from private.civic_decisions where term_id=term.id group by term_id having count(*)>=3)
    then raise exception 'this term has used its three national decisions'; end if;
  select array_agg(citizen_id order by citizen_id) into electorate from private.civic_population(nation,instant);
  population:=coalesce(cardinality(electorate),0);
  if population<3 then raise exception 'three eligible citizens are needed to open a referendum'; end if;
  voting_at:=instant+charter.discussion_window;
  closes:=voting_at+charter.decision_window;
  if p_project is not null then
    select p.* into project from public.public_projects p join public.regions r on r.id=p.region_id and r.nation_id=nation
    where p.id=p_project and p.status='funding' and p.project_type in ('transport','park','market_hall','community_centre') for update of p;
    if project.id is null then raise exception 'project is unavailable for a national appropriation'; end if;
    title:='Complete '||project.name;
    price:=project.target_cents-project.citizen_funding_cents-project.government_funding_cents;
    if price<1 or price>charter.spending_cap_cents or (p_value is not null and p_value<>price)
      then raise exception 'propose the current full funding gap within the project spending cap'; end if;
    reservation:=price+project.citizen_funding_cents-project.civic_pledges_cents;
    select id into treasury from public.accounts where nation_id=nation and account_type='treasury';
    escrow:=private.civic_project_escrow(project.id,nation);
    perform 1 from public.accounts where id in (treasury,escrow) order by id for update;
    select coalesce(sum(p.citizen_funding_cents-p.civic_pledges_cents),0) into other_pledges
    from public.public_projects p join public.regions r on r.id=p.region_id
    where r.nation_id=nation and p.status='funding' and p.id<>project.id;
    if (select balance_cents from public.accounts where id=treasury)<reservation+charter.treasury_floor_cents+other_pledges
      then raise exception 'available treasury funds are below the project cost plus the protected floor'; end if;
  else
    previous:=case p_policy when 'market_tax' then gov.market_tax_bps when 'income_tax' then gov.income_tax_bps
      when 'corporate_tax' then gov.corporate_tax_bps when 'food_subsidy' then gov.food_subsidy_bps
      when 'welfare_payment' then gov.welfare_payment_cents end;
    if previous is null or price is null or price=previous or not coalesce(case p_policy
      when 'market_tax' then price between 0 and 600 and abs(price-previous)<=200
      when 'income_tax' then price between 500 and 2500 and abs(price-previous)<=300
      when 'corporate_tax' then price between 500 and 3000 and abs(price-previous)<=300
      when 'food_subsidy' then price between 0 and 2500 and abs(price-previous)<=1000
      when 'welfare_payment' then price between 0 and 1000 and abs(price-previous)<=500 end,false)
      then raise exception 'choose a different policy value within the charter limits'; end if;
  end if;
  if term.ends_at<=clock_timestamp() then raise exception 'this term has ended'; end if;
  insert into public.policy_proposals(nation_id,proposer_citizen_id,title,summary,policy_type,proposed_value,opens_at,closes_at)
    values(nation,me,title,trim(p_summary),p_policy,price,instant,closes) returning id into proposal;
  insert into public.public_statements(nation_id,author_citizen_id,proposal_id,statement_type,body)
    values(nation,me,proposal,'policy',trim(p_summary)) returning id into statement;
  insert into private.civic_decisions(proposal_id,term_id,project_id,statement_id,voting_starts_at,previous_value,quorum,eligible_count,reserved_cents)
    values(proposal,term.id,p_project,statement,voting_at,previous,private.civic_quorum(population),population,reservation);
  insert into private.civic_decision_roll(proposal_id,citizen_id) select proposal,unnest(electorate);
  if reservation>0 then
    perform private.civic_project_transfer(nation,project.id,treasury,escrow,reservation,
      'public_project_reservation','Funds held during referendum','civic-reserve:'||proposal);
  end if;
  perform private.civic_news(nation,'decision_opened','A national decision opens for discussion',
    title,jsonb_build_object('proposal_id',proposal));
  return private.finish_action((request->>'request_id')::bigint,
    jsonb_build_object('proposal_id',proposal,'closes_at',closes,'reserved_cents',reservation));
end $$;

create or replace function public.propose_policy(p_title text,p_summary text,p_policy_type text,p_proposed_value integer,p_idempotency_key text)
returns jsonb language sql security definer set search_path='' as $$
  select private.civic_open_decision(p_title,p_summary,p_policy_type,p_proposed_value,null,p_idempotency_key)
$$;
create function public.propose_project(p_project_id bigint,p_summary text,p_idempotency_key text)
returns jsonb language sql security definer set search_path='' as $$
  select private.civic_open_decision(null,p_summary,'project_appropriation',null,p_project_id,p_idempotency_key)
$$;
create or replace function public.fund_public_project(p_project_id bigint,p_amount_cents bigint,p_idempotency_key text)
returns jsonb language sql security definer set search_path='' as $$
  select private.civic_open_decision(null,'Use public funds to close the remaining gap on this regional project.',
    'project_appropriation',p_amount_cents,p_project_id,p_idempotency_key)
$$;

create or replace function public.vote_policy(p_proposal_id bigint,p_support boolean,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  request jsonb:=private.civic_action('vote_policy',p_idempotency_key,8);
  me bigint:=private.current_citizen_id();
  ballot_open timestamptz;
  ballot_close timestamptz;
  instant timestamptz;
  saved bigint;
begin
  if (request->>'replay')::boolean then return request->'result'; end if;
  select d.voting_starts_at,p.closes_at into ballot_open,ballot_close
    from public.policy_proposals p join private.civic_decisions d on d.proposal_id=p.id
    where p.id=p_proposal_id and p.status='voting' for share of p;
  instant:=clock_timestamp();
  if ballot_open is null or instant<ballot_open or instant>=ballot_close then raise exception 'referendum polls are closed'; end if;
  if not exists(select 1 from private.civic_decision_roll where proposal_id=p_proposal_id and citizen_id=me)
    then raise exception 'you are not on the referendum roll'; end if;
  insert into public.policy_votes(proposal_id,citizen_id,support) values(p_proposal_id,me,p_support)
    on conflict(proposal_id,citizen_id) do nothing returning id into saved;
  if saved is null then raise exception 'your referendum ballot has already been recorded'; end if;
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object('proposal_id',p_proposal_id,'vote_id',saved));
end $$;

create or replace function private.policy_vote_count(p_proposal_id bigint,p_support boolean)
returns bigint language sql stable security definer set search_path='' as $$
  select count(*) from public.policy_votes v join public.policy_proposals p on p.id=v.proposal_id and p.status in ('enacted','rejected')
  where v.proposal_id=p_proposal_id and v.support=p_support
$$;

create function private.civic_complete_project(p_nation bigint,p_project bigint,p_proposer bigint,p_public_amount bigint,p_at timestamptz)
returns void language plpgsql set search_path='' as $$
declare
  project public.public_projects%rowtype;
  contributor record;
begin
  update public.public_projects set government_funding_cents=government_funding_cents+p_public_amount,status='complete',completed_at=p_at
    where id=p_project and status='funding' and government_funding_cents+citizen_funding_cents+p_public_amount=target_cents
    returning * into project;
  if not found then raise exception 'project funding did not match its target'; end if;
  if project.project_type='transport' then
    update public.region_connections set improvement_level=least(3,improvement_level+1)
    where origin_region_id=project.region_id or destination_region_id=project.region_id;
  end if;
  if p_proposer is not null then
    perform private.s1_award(p_proposer,'project_'||p_project,'public_service','Public project completed',
      project.name||' opened after citizen approval and treasury settlement.',p_at,false);
  end if;
  for contributor in select c.citizen_id from public.public_project_contributions c
    where c.project_id=p_project and c.contribution_type='citizen' group by c.citizen_id
    having sum(c.amount_cents)>=project.target_cents/10 loop
    perform private.s1_award(contributor.citizen_id,'first_civic_backing','public_service','Helped open a public project',
      'Contributed at least a tenth of the cost to complete '||project.name||'.',p_at,true);
  end loop;
  perform private.civic_news(p_nation,'public_project_complete',project.name||' opens',
    'The project reached its funding target and is open to the community.',jsonb_build_object('public_project_id',p_project,'region_id',project.region_id));
end $$;

create or replace function public.contribute_to_project(p_project_id bigint,p_amount_cents bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  request jsonb:=private.civic_action('contribute_to_project',p_idempotency_key,12);
  me bigint:=private.current_citizen_id();
  nation bigint;
  project public.public_projects%rowtype;
  payer bigint;
  escrow bigint;
  treasury bigint;
  reserve bigint;
  amount bigint;
  gap bigint;
  old_pledges bigint;
  receipt bigint;
  contribution bigint;
begin
  if (request->>'replay')::boolean then return request->'result'; end if;
  if p_amount_cents is null or p_amount_cents not between 100 and 1000000
    then raise exception 'contribution must be between 1 and 10,000 SC'; end if;
  select nation_id into nation from public.citizens where id=me;
  select p.* into project from public.public_projects p join public.regions r on r.id=p.region_id and r.nation_id=nation
    where p.id=p_project_id and p.status='funding' for update of p;
  if project.id is null then raise exception 'project is not accepting contributions'; end if;
  if exists(select 1 from private.civic_decisions where project_id=project.id and decided_at is null)
    then raise exception 'contributions pause while this appropriation is on the ballot'; end if;
  gap:=project.target_cents-project.citizen_funding_cents-project.government_funding_cents;
  if gap<=0 then raise exception 'project has reached its funding target'; end if;
  amount:=least(p_amount_cents,gap);
  old_pledges:=project.citizen_funding_cents-project.civic_pledges_cents;
  select id into payer from public.accounts where owner_citizen_id=me;
  select id into treasury from public.accounts where nation_id=nation and account_type='treasury';
  select id into reserve from public.accounts where nation_id=nation and account_type='founding_reserve';
  escrow:=private.civic_project_escrow(project.id,nation);
  perform 1 from public.accounts where id in(payer,escrow,treasury,reserve) order by id for update;
  receipt:=private.civic_project_transfer(nation,project.id,payer,escrow,amount,
    'public_project_contribution','Citizen contribution held for a public project','civic-pledge:'||(request->>'request_id'));
  insert into public.public_project_contributions(project_id,citizen_id,contribution_type,amount_cents,transaction_id)
    values(project.id,me,'citizen',amount,receipt) returning id into contribution;
  update public.public_projects set citizen_funding_cents=citizen_funding_cents+amount,civic_pledges_cents=civic_pledges_cents+amount
    where id=project.id;
  if amount=gap then
    if old_pledges>0 then
      perform private.civic_project_transfer(nation,project.id,treasury,escrow,old_pledges,
        'public_project_legacy_pledges','Apply earlier citizen contributions','civic-legacy:'||project.id);
    end if;
    perform private.civic_project_transfer(nation,project.id,escrow,reserve,project.civic_pledges_cents+amount+old_pledges,
      'public_project_spending','Complete a citizen-funded public project','civic-community-settlement:'||project.id);
    perform private.civic_complete_project(nation,project.id,null,0,now());
  end if;
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object(
    'contribution_id',contribution,'amount_cents',amount,'complete',amount=gap));
end $$;

create function private.civic_settle_decisions(p_at timestamptz)
returns integer language plpgsql set search_path='' as $$
declare
  charter private.civic_charters%rowtype;
  decision record;
  project public.public_projects%rowtype;
  yes_count bigint;
  no_count bigint;
  outcome_label text;
  treasury bigint;
  reserve bigint;
  receipt bigint;
  processed integer:=0;
begin
  for charter in select * from private.civic_charters order by nation_id for update skip locked loop
    perform 1 from public.government_institutions where nation_id=charter.nation_id for update;
    for decision in select p.*,d.project_id,d.quorum,d.reserved_cents
      from public.policy_proposals p join private.civic_decisions d on d.proposal_id=p.id
      where p.nation_id=charter.nation_id and p.status='voting' and p.closes_at<=p_at order by p.id for update of p
    loop
      select count(*) filter(where support),count(*) filter(where not support) into yes_count,no_count
        from public.policy_votes where proposal_id=decision.id;
      outcome_label:=case when yes_count+no_count<decision.quorum then 'no_quorum'
        when yes_count=no_count then 'tie' when yes_count>no_count then 'approved' else 'rejected' end;
      receipt:=null;
      if decision.project_id is not null then
        select * into project from public.public_projects where id=decision.project_id for update;
        select id into reserve from public.accounts where nation_id=charter.nation_id and account_type='founding_reserve';
        select id into treasury from public.accounts where nation_id=charter.nation_id and account_type='treasury';
        if outcome_label='approved' then
          receipt:=private.civic_project_transfer(charter.nation_id,project.id,project.civic_escrow_id,reserve,
            decision.reserved_cents+project.civic_pledges_cents,'public_project_spending',
            'Settle a citizen-approved public project','civic-settlement:'||decision.id);
          insert into public.public_project_contributions(project_id,contribution_type,amount_cents,transaction_id)
            values(project.id,'government',decision.proposed_value,receipt);
          perform private.civic_complete_project(charter.nation_id,project.id,decision.proposer_citizen_id,decision.proposed_value,p_at);
        else
          receipt:=private.civic_project_transfer(charter.nation_id,project.id,project.civic_escrow_id,treasury,
            decision.reserved_cents,'public_project_release','Return held funds after referendum','civic-release:'||decision.id);
        end if;
      elsif outcome_label='approved' then
        update public.government_institutions set
          market_tax_bps=case when decision.policy_type='market_tax' then decision.proposed_value else market_tax_bps end,
          income_tax_bps=case when decision.policy_type='income_tax' then decision.proposed_value else income_tax_bps end,
          corporate_tax_bps=case when decision.policy_type='corporate_tax' then decision.proposed_value else corporate_tax_bps end,
          welfare_payment_cents=case when decision.policy_type='welfare_payment' then decision.proposed_value else welfare_payment_cents end,
          welfare_effective_at=case when decision.policy_type='welfare_payment' then p_at else welfare_effective_at end,
          food_subsidy_bps=case when decision.policy_type='food_subsidy' then decision.proposed_value else food_subsidy_bps end,
          food_subsidy_effective_at=case when decision.policy_type='food_subsidy' then p_at else food_subsidy_effective_at end
          where nation_id=charter.nation_id;
      end if;
      update private.civic_decisions set decided_at=p_at,outcome=outcome_label,settlement_id=receipt where proposal_id=decision.id;
      update public.policy_proposals set status=case when outcome_label='approved' then 'enacted' else 'rejected' end,
        enacted_at=case when outcome_label='approved' then p_at end where id=decision.id;
      perform private.civic_news(charter.nation_id,'decision_certified',
        case when outcome_label='approved' then 'Citizens approve a national decision' else 'A national decision falls short' end,
        decision.title,jsonb_build_object('proposal_id',decision.id,'outcome',outcome_label));
      processed:=processed+1;
    end loop;
  end loop;
  return processed;
end $$;

create or replace function private.finalize_government_windows()
returns integer language plpgsql security definer set search_path='' as $$
declare
  instant timestamptz:=now();
  processed integer;
begin
  processed:=private.civic_advance_elections(instant);
  return processed+private.civic_settle_decisions(instant);
end $$;

-- Regional venues add a second simultaneous event slot for public events their facilities support.
create function private.civic_venue(p_region bigint,p_event_type text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from public.public_projects p where p.region_id=p_region and p.status='complete'
    and ((p.project_type='park' and p_event_type='community_festival')
      or (p.project_type='market_hall' and p_event_type in ('local_market','business_fair'))
      or (p.project_type='community_centre' and p_event_type in ('art_exhibition','community_festival'))))
$$;

create or replace function public.create_community_event(p_region_id bigint,p_event_type text,p_title text,p_description text,
  p_starts_at timestamptz,p_ends_at timestamptz,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  request jsonb:=private.civic_action('create_community_event',p_idempotency_key,3);
  me bigint:=private.current_citizen_id();
  event_id bigint;
  open_count integer;
begin
  if (request->>'replay')::boolean then return request->'result'; end if;
  if p_starts_at is null or p_ends_at is null or p_starts_at<now()+interval '15 minutes'
    or p_starts_at>now()+interval '30 days' or p_ends_at<=p_starts_at or p_ends_at>p_starts_at+interval '2 days'
    then raise exception 'event must be scheduled 15 minutes to 30 days ahead and last no more than two days'; end if;
  if not exists(select 1 from public.regions r join public.citizens c on c.nation_id=r.nation_id where r.id=p_region_id and c.id=me)
    then raise exception 'region is unavailable'; end if;
  perform 1 from public.citizens where id=me for update;
  select count(*) into open_count from public.community_events where organiser_citizen_id=me and status in ('scheduled','open')
    and ends_at>now();
  if open_count>=(case when private.civic_venue(p_region_id,p_event_type) then 2 else 1 end)
    then raise exception 'finish a scheduled event before posting another in this venue'; end if;
  insert into public.community_events(region_id,organiser_citizen_id,event_type,title,description,starts_at,ends_at)
    values(p_region_id,me,p_event_type,trim(p_title),trim(p_description),p_starts_at,p_ends_at) returning id into event_id;
  insert into public.community_event_attendance(event_id,citizen_id) values(event_id,me);
  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata)
  select c.world_id,c.nation_id,'community_event_announced','society','Local: '||trim(p_title),
    'A citizen-organised regional event has been announced.',jsonb_build_object('community_event_id',event_id,'region_id',p_region_id)
  from public.citizens c where c.id=me;
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object('event_id',event_id));
end $$;

revoke all on function private.civic_current_term(bigint,timestamptz),private.civic_minister(bigint),private.civic_project_lead(bigint,timestamptz),
  private.civic_project_escrow(bigint,bigint),private.civic_project_transfer(bigint,bigint,bigint,bigint,bigint,text,text,text),
  private.civic_open_decision(text,text,text,bigint,bigint,text),private.civic_complete_project(bigint,bigint,bigint,bigint,timestamptz),
  private.civic_settle_decisions(timestamptz),private.civic_venue(bigint,text)
from public,anon,authenticated;
revoke all on function public.volunteer_for_treasury(boolean,text),public.appoint_treasury_minister(bigint,text),
  public.resign_treasury(text),public.propose_project(bigint,text,text) from public,anon,authenticated;
grant execute on function public.volunteer_for_treasury(boolean,text),public.appoint_treasury_minister(bigint,text),
  public.resign_treasury(text),public.propose_project(bigint,text,text) to authenticated;
