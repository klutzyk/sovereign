-- S2A/B: fixed terms, caretaker scheduling, frozen rolls and secret ballots.
create table private.civic_charters (
  nation_id bigint primary key references public.nations(id),
  election_minimum integer not null default 5 check (election_minimum between 5 and 100),
  minister_minimum integer not null default 25 check (minister_minimum >= election_minimum),
  campaign_window interval not null default interval '48 hours' check (campaign_window between interval '24 hours' and interval '72 hours'),
  ballot_window interval not null default interval '48 hours' check (ballot_window between interval '24 hours' and interval '72 hours'),
  retry_window interval not null default interval '48 hours' check (retry_window between interval '24 hours' and interval '7 days'),
  activated_at timestamptz
);
insert into private.civic_charters(nation_id) select id from public.nations;
alter table public.government_institutions alter column presidential_term_days set default 10;
update public.government_institutions set presidential_term_days=10;

alter table public.elections
  add column voting_starts_at timestamptz,
  add column eligible_count integer,
  add column quorum integer,
  add column certified_at timestamptz,
  add column outcome text check (outcome in ('elected','tie','no_candidates','no_quorum','charter_transition'));
create unique index civic_one_election_per_nation on public.elections(nation_id)
  where voting_starts_at is not null and status in ('scheduled','open');
alter table public.candidates
  add column slogan text not null default '' check (char_length(slogan)<=80),
  add column priorities text[] not null default '{}' check (cardinality(priorities)<=2),
  add column discussion_id bigint unique references public.public_statements(id) on delete set null;

create table private.civic_election_roll (
  election_id bigint not null references public.elections(id),
  citizen_id bigint not null references public.citizens(id),
  primary key(election_id,citizen_id)
);
create index civic_election_roll_citizen on private.civic_election_roll(citizen_id);
create table private.civic_endorsements (
  election_id bigint not null,
  citizen_id bigint not null,
  candidate_id bigint not null references public.candidates(id),
  created_at timestamptz not null default now(),
  primary key(election_id,citizen_id),
  foreign key(election_id,citizen_id) references private.civic_election_roll(election_id,citizen_id)
);
create index civic_endorsements_candidate on private.civic_endorsements(candidate_id);
create table private.civic_terms (
  id bigint generated always as identity primary key,
  nation_id bigint not null references public.nations(id),
  citizen_id bigint not null references public.citizens(id),
  election_id bigint unique references public.elections(id),
  starts_at timestamptz,
  ends_at timestamptz not null,
  concluded_at timestamptz,
  check (starts_at is null or starts_at<ends_at)
);
create index civic_terms_nation_ends on private.civic_terms(nation_id,ends_at desc);
create index civic_terms_citizen on private.civic_terms(citizen_id);

-- Preserve the sitting term, certified history and every historical ballot.
insert into private.civic_terms(nation_id,citizen_id,ends_at)
select nation_id,president_citizen_id,president_term_ends_at from public.government_institutions
where president_citizen_id is not null and president_term_ends_at>now();
update public.elections set status='cancelled',outcome='charter_transition',certified_at=now()
where status in ('scheduled','open');

-- Publish the same aggregates for everyone. A separate count after excluding
-- a candidate's own ballot would reveal information about that secret ballot.
update private.recognition set detail='Won a certified national election.'
where category='politics' and starts_with(code,'election_');
create or replace function private.s1_election(p_election public.elections,p_at timestamptz)
returns void language plpgsql set search_path='' as $$
declare winner bigint;
begin
  if p_election.status<>'closed' or p_election.outcome is distinct from 'elected' then return; end if;
  select citizen_id into winner from public.candidates where id=p_election.winner_candidate_id and election_id=p_election.id;
  perform private.s1_award(winner,'civic_elected_president','politics','Elected President',
    'Won a certified national election under the civic charter.',p_at,true);
end $$;

alter table private.civic_charters enable row level security;
alter table private.civic_terms enable row level security;
alter table private.civic_election_roll enable row level security;
alter table private.civic_endorsements enable row level security;
revoke all on private.civic_charters,private.civic_terms,private.civic_election_roll,private.civic_endorsements from public,anon,authenticated;
create index action_requests_recent_completed on private.action_requests(user_id,completed_at desc) where status='completed';

create function private.civic_population(p_nation bigint,p_at timestamptz)
returns table(citizen_id bigint) language sql stable set search_path='' as $$
  select c.id from public.citizens c where c.nation_id=p_nation and c.status='active'
    and c.created_at<=p_at-interval '48 hours' and 2<=(
      select count(distinct (a.completed_at at time zone 'UTC')::date) from private.action_requests a
      where a.user_id=c.user_id and a.status='completed'
        and a.completed_at between p_at-interval '336 hours' and p_at
        and a.action_name not in ('declare_candidacy','cast_ballot','endorse_campaign','endorse_candidate',
          'civic_open_decision','vote_policy','volunteer_for_treasury','appoint_treasury_minister','resign_treasury')
    )
$$;

create function private.civic_quorum(p_population integer)
returns integer language sql immutable set search_path='' as $$
  select greatest(3,least(25,(p_population+4)/5),(p_population+9)/10)
$$;

create function private.civic_action(p_name text,p_key text,p_limit integer)
returns jsonb language plpgsql set search_path='' as $$
begin
  if private.current_citizen_id() is null then raise exception 'active citizenship required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||p_key,94201));
  return private.start_action(p_name,p_key,p_limit);
end $$;

create function private.civic_news(p_nation bigint,p_type text,p_headline text,p_body text,p_metadata jsonb)
returns void language sql set search_path='' as $$
  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata)
  select world_id,id,p_type,'government',p_headline,p_body,p_metadata from public.nations where id=p_nation
$$;

create function private.civic_advance_elections(p_at timestamptz)
returns integer language plpgsql set search_path='' as $$
declare
  charter private.civic_charters%rowtype;
  government public.government_institutions%rowtype;
  election public.elections%rowtype;
  last_election public.elections%rowtype;
  winner record;
  outcome_label text;
  electorate bigint[];
  population integer;
  total bigint;
  cutoff timestamptz;
  processed integer:=0;
begin
  for charter in select * from private.civic_charters order by nation_id for update skip locked loop
    select * into government from public.government_institutions where nation_id=charter.nation_id for update;
    update private.civic_terms set concluded_at=p_at
    where nation_id=charter.nation_id and concluded_at is null and ends_at<=p_at;
    if government.president_term_ends_at<=p_at or not exists (
      select 1 from public.citizens c where c.id=government.president_citizen_id and c.status='active'
    ) then
      update private.civic_terms set concluded_at=p_at
      where nation_id=charter.nation_id and citizen_id=government.president_citizen_id and concluded_at is null;
      update public.government_institutions set president_citizen_id=null,president_term_ends_at=null
      where id=government.id and president_citizen_id is not null;
      government.president_citizen_id:=null;
      government.president_term_ends_at:=null;
    end if;
    select * into election from public.elections
    where nation_id=charter.nation_id and voting_starts_at is not null and status='open' for update;
    if election.id is not null and election.ends_at<=p_at then
      select count(*) into total from public.ballots where election_id=election.id;
      select candidate.id,candidate.citizen_id,count(b.id) as votes into winner
      from public.candidates candidate join public.citizens c on c.id=candidate.citizen_id and c.status='active'
      left join public.ballots b on b.candidate_id=candidate.id and b.election_id=election.id
      where candidate.election_id=election.id
      group by candidate.id order by count(b.id) desc,candidate.id limit 1;
      outcome_label:=case
        when winner.id is null then 'no_candidates'
        when total<election.quorum or winner.votes=0 then 'no_quorum'
        when exists(select 1 from public.candidates rival join public.citizens c on c.id=rival.citizen_id and c.status='active'
          left join public.ballots b on b.candidate_id=rival.id and b.election_id=election.id
          where rival.election_id=election.id and rival.id<>winner.id group by rival.id having count(b.id)=winner.votes)
          then 'tie'
        else 'elected' end;
      if outcome_label='elected' then
        cutoff:=p_at+make_interval(hours=>24*government.presidential_term_days);
        insert into private.civic_terms(nation_id,citizen_id,election_id,starts_at,ends_at)
        values(charter.nation_id,winner.citizen_id,election.id,p_at,cutoff);
        update public.government_institutions set president_citizen_id=winner.citizen_id,president_term_ends_at=cutoff
        where id=government.id;
        government.president_term_ends_at:=cutoff;
      end if;
      update public.elections set status='closed',outcome=outcome_label,certified_at=p_at,
        winner_candidate_id=case when outcome_label='elected' then winner.id end where id=election.id;
      perform private.civic_news(charter.nation_id,
        case when outcome_label='elected' then 'president_elected' else 'election_closed' end,
        case when outcome_label='elected' then 'Aster elects a president' else 'Presidential election ends without a winner' end,
        case outcome_label when 'tie' then 'The leading candidates tied. A new election will be scheduled.'
          when 'no_candidates' then 'No eligible candidate stood for office.'
          when 'no_quorum' then 'Too few ballots were cast to seat a president.'
          else 'The election office has certified the result.' end,
        jsonb_build_object('election_id',election.id));
      processed:=processed+1;
    elsif election.id is not null then
      continue;
    end if;
    if government.president_term_ends_at>p_at+charter.campaign_window+charter.ballot_window then continue; end if;
    select * into last_election from public.elections where nation_id=charter.nation_id and voting_starts_at is not null
    order by id desc limit 1;
    if last_election.outcome in ('tie','no_candidates','no_quorum') and last_election.certified_at+charter.retry_window>p_at
      then continue; end if;
    select array_agg(citizen_id order by citizen_id) into electorate from private.civic_population(charter.nation_id,p_at);
    population:=coalesce(cardinality(electorate),0);
    if population<charter.election_minimum then continue; end if;
    cutoff:=greatest(p_at+charter.campaign_window+charter.ballot_window,government.president_term_ends_at);
    insert into public.elections(nation_id,title,status,starts_at,voting_starts_at,ends_at,eligible_count,quorum)
    values(charter.nation_id,'Presidential election','open',cutoff-charter.campaign_window-charter.ballot_window,
      cutoff-charter.ballot_window,cutoff,population,private.civic_quorum(population)) returning * into election;
    insert into private.civic_election_roll(election_id,citizen_id) select election.id,unnest(electorate);
    update private.civic_charters set activated_at=coalesce(activated_at,p_at) where nation_id=charter.nation_id;
    update public.nations set charter_status='constitutional' where id=charter.nation_id and charter_status='founding_charter';
    perform private.civic_news(charter.nation_id,'election_announced','Aster opens its presidential campaign',
      'Eligible citizens can register to stand for president.',jsonb_build_object('election_id',election.id));
    processed:=processed+1;
  end loop;
  return processed;
end $$;

create function private.civic_register(p_election bigint,p_slogan text,p_priorities text[],p_manifesto text,p_independent boolean,p_key text)
returns jsonb language plpgsql set search_path='' as $$
declare
  request jsonb:=private.civic_action('declare_candidacy',p_key,5);
  me bigint:=private.current_citizen_id();
  election public.elections%rowtype;
  candidate bigint;
  discussion bigint;
  party text;
  instant timestamptz;
begin
  if (request->>'replay')::boolean then return request->'result'; end if;
  select * into election from public.elections where id=p_election for share;
  instant:=clock_timestamp();
  if election.status is distinct from 'open' or election.voting_starts_at is null
    or instant<election.starts_at or instant>=election.voting_starts_at then raise exception 'the campaign window is closed'; end if;
  if not exists(select 1 from private.civic_election_roll where election_id=p_election and citizen_id=me)
    then raise exception 'you are not on the electoral roll for this election'; end if;
  if p_slogan is null or p_manifesto is null or char_length(trim(p_slogan)) not between 4 and 80
    or char_length(trim(p_manifesto)) not between 20 and 800 or (p_slogan||p_manifesto) ~ '[<>]'
    or coalesce(cardinality(p_priorities),0) not between 1 and 2
    or cardinality(p_priorities)<>(select count(distinct priority) from unnest(p_priorities) priority)
    or not (p_priorities <@ array['jobs','living_costs','public_transport','trade']::text[])
    then raise exception 'provide a slogan, manifesto and one or two distinct campaign priorities'; end if;
  if not coalesce(p_independent,true) then
    select pp.name::text into party from public.party_memberships pm join public.political_parties pp on pp.id=pm.party_id
      where pm.citizen_id=me and pm.status='active' and pp.status='active' and pp.nation_id=election.nation_id;
    if party is null then raise exception 'join a party before running as its member'; end if;
  end if;
  insert into public.public_statements(nation_id,author_citizen_id,statement_type,body)
  values(election.nation_id,me,'campaign',left(trim(p_manifesto),600)) returning id into discussion;
  insert into public.candidates(election_id,citizen_id,party_name,statement,slogan,priorities,discussion_id)
  values(p_election,me,coalesce(party,'Independent'),trim(p_manifesto),trim(p_slogan),p_priorities,discussion) returning id into candidate;
  perform private.civic_news(election.nation_id,'campaign_launched','A citizen enters the presidential race',
    'A candidate has published their campaign and priorities.',jsonb_build_object('election_id',p_election,'candidate_id',candidate));
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object('candidate_id',candidate,'election_id',p_election));
end $$;

create function public.register_campaign(p_election_id bigint,p_slogan text,p_priorities text[],p_manifesto text,p_independent boolean,p_idempotency_key text)
returns jsonb language sql security definer set search_path='' as $$
  select private.civic_register(p_election_id,p_slogan,p_priorities,p_manifesto,p_independent,p_idempotency_key)
$$;

create or replace function public.declare_candidacy(p_election_id bigint,p_party_name text,p_statement text,p_idempotency_key text)
returns jsonb language sql security definer set search_path='' as $$
  select private.civic_register(p_election_id,'A campaign for Aster',array['jobs'],p_statement,
    lower(trim(p_party_name))='independent',p_idempotency_key)
$$;

create function public.endorse_campaign(p_candidate_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  request jsonb:=private.civic_action('endorse_campaign',p_idempotency_key,5);
  me bigint:=private.current_citizen_id();
  candidate public.candidates%rowtype;
  election public.elections%rowtype;
  instant timestamptz;
begin
  if (request->>'replay')::boolean then return request->'result'; end if;
  select * into candidate from public.candidates where id=p_candidate_id;
  select * into election from public.elections where id=candidate.election_id for share;
  instant:=clock_timestamp();
  if election.status is distinct from 'open' or election.voting_starts_at is null
    or instant<election.starts_at or instant>=election.voting_starts_at then raise exception 'the campaign window is closed'; end if;
  if candidate.citizen_id=me or not private.s1_visible(me,candidate.citizen_id)
    or not exists(select 1 from private.civic_election_roll where election_id=election.id and citizen_id=me)
    then raise exception 'you cannot endorse this campaign'; end if;
  insert into private.civic_endorsements(election_id,citizen_id,candidate_id) values(election.id,me,candidate.id)
  on conflict(election_id,citizen_id) do update set candidate_id=excluded.candidate_id,created_at=now();
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object('candidate_id',candidate.id));
end $$;

create or replace function public.cast_ballot(p_election_id bigint,p_candidate_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  request jsonb:=private.civic_action('cast_ballot',p_idempotency_key,6);
  me bigint:=private.current_citizen_id();
  election public.elections%rowtype;
  instant timestamptz;
  saved bigint;
begin
  if (request->>'replay')::boolean then return request->'result'; end if;
  select * into election from public.elections where id=p_election_id for share;
  instant:=clock_timestamp();
  if election.status is distinct from 'open' or election.voting_starts_at is null
    or instant<election.voting_starts_at or instant>=election.ends_at then raise exception 'polls are closed'; end if;
  if not exists(select 1 from private.civic_election_roll where election_id=p_election_id and citizen_id=me)
    then raise exception 'you are not on the electoral roll for this election'; end if;
  if not exists(select 1 from public.candidates candidate join public.citizens c on c.id=candidate.citizen_id and c.status='active'
    where candidate.id=p_candidate_id and candidate.election_id=p_election_id)
    then raise exception 'candidate is unavailable in this election'; end if;
  insert into public.ballots(election_id,candidate_id,citizen_id) values(p_election_id,p_candidate_id,me)
    on conflict(election_id,citizen_id) do nothing returning id into saved;
  if saved is null then raise exception 'your ballot has already been recorded'; end if;
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object('ballot_id',saved,'election_id',p_election_id));
end $$;

create or replace function private.candidate_vote_count(p_candidate_id bigint)
returns bigint language sql stable security definer set search_path='' as $$
  select count(*) from public.ballots b join public.elections e on e.id=b.election_id and e.status='closed'
  where b.candidate_id=p_candidate_id
$$;

-- Preserve the existing tick entry point and the legacy program settlement until S2C.
create or replace function private.finalize_government_windows()
returns integer language plpgsql security definer set search_path='' as $$
declare proposal_row record; yes_count bigint; no_count bigint; processed integer:=0; policy_label text;
begin
  processed:=private.civic_advance_elections(now());
  for proposal_row in select * from public.policy_proposals where status='voting' and closes_at<=now() order by id for update skip locked loop
    select count(*) filter(where support),count(*) filter(where not support) into yes_count,no_count from public.policy_votes where proposal_id=proposal_row.id;
    if yes_count>no_count and yes_count>0 then
      update public.policy_proposals set status='enacted',enacted_at=now() where id=proposal_row.id;
      update public.government_institutions set
        market_tax_bps=case when proposal_row.policy_type='market_tax' then proposal_row.proposed_value else market_tax_bps end,
        income_tax_bps=case when proposal_row.policy_type='income_tax' then proposal_row.proposed_value else income_tax_bps end,
        corporate_tax_bps=case when proposal_row.policy_type='corporate_tax' then proposal_row.proposed_value else corporate_tax_bps end,
        welfare_payment_cents=case when proposal_row.policy_type='welfare_payment' then proposal_row.proposed_value else welfare_payment_cents end,
        welfare_effective_at=case when proposal_row.policy_type='welfare_payment' then now() else welfare_effective_at end,
        food_subsidy_bps=case when proposal_row.policy_type='food_subsidy' then proposal_row.proposed_value else food_subsidy_bps end,
        food_subsidy_effective_at=case when proposal_row.policy_type='food_subsidy' then now() else food_subsidy_effective_at end
      where nation_id=proposal_row.nation_id;
      policy_label:=replace(proposal_row.policy_type,'_',' ');
      insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata)
      select n.world_id,n.id,'policy_enacted','government',proposal_row.title||' becomes law','Citizens approved a change to '||policy_label||'. The policy is effective immediately.',jsonb_build_object('proposal_id',proposal_row.id,'policy_type',proposal_row.policy_type,'value',proposal_row.proposed_value)
      from public.nations n where n.id=proposal_row.nation_id;
    else update public.policy_proposals set status='rejected' where id=proposal_row.id; end if;
    processed:=processed+1;
  end loop; return processed;
end $$;

revoke all on function private.civic_population(bigint,timestamptz),private.civic_quorum(integer),
  private.civic_action(text,text,integer),private.civic_news(bigint,text,text,text,jsonb),
  private.civic_advance_elections(timestamptz),private.civic_register(bigint,text,text[],text,boolean,text)
from public,anon,authenticated;
revoke all on function public.register_campaign(bigint,text,text[],text,boolean,text),public.endorse_campaign(bigint,text)
from public,anon,authenticated;
grant execute on function public.register_campaign(bigint,text,text[],text,boolean,text),public.endorse_campaign(bigint,text) to authenticated;
