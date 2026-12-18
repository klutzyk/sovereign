-- Milestone 4: public identity, player-created parties, and national discussion.
-- All browser writes remain narrow authenticated RPCs. Public text is stored as
-- plain text and rendered by React; no HTML is accepted or interpreted.

alter table public.citizen_profiles
  add column if not exists updated_at timestamptz not null default now();

create table public.citizen_achievements (
  id bigint generated always as identity primary key,
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  achievement_code text not null check (achievement_code ~ '^[a-z0-9_]{3,40}$'),
  title text not null check (char_length(title) between 3 and 80),
  description text not null check (char_length(description) between 3 and 240),
  source_type text not null check (source_type in ('citizenship','business','election','government','economy')),
  source_id bigint,
  awarded_at timestamptz not null default now(),
  unique (citizen_id, achievement_code, source_type, source_id)
);
create index citizen_achievements_citizen_awarded_idx on public.citizen_achievements(citizen_id, awarded_at desc);

create table public.political_parties (
  id bigint generated always as identity primary key,
  nation_id bigint not null references public.nations(id) on delete cascade,
  founder_citizen_id bigint not null references public.citizens(id),
  name text not null check (char_length(name) between 3 and 60),
  slug text not null check (slug ~ '^[a-z0-9-]{3,60}$'),
  description text not null check (char_length(description) between 12 and 280),
  manifesto text not null check (char_length(manifesto) between 20 and 2000),
  colour text not null check (colour ~ '^#[0-9A-Fa-f]{6}$'),
  status text not null default 'active' check (status in ('active','archived','suspended')),
  created_at timestamptz not null default now(),
  unique (nation_id, name), unique (nation_id, slug)
);
create index political_parties_founder_idx on public.political_parties(founder_citizen_id);

create table public.party_memberships (
  id bigint generated always as identity primary key,
  party_id bigint not null references public.political_parties(id) on delete cascade,
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  role text not null default 'member' check (role in ('founder','officer','member')),
  status text not null default 'active' check (status in ('active','left','removed')),
  joined_at timestamptz not null default now(), left_at timestamptz,
  unique (party_id, citizen_id)
);
create unique index party_memberships_one_active_party on public.party_memberships(citizen_id) where status='active';
create index party_memberships_party_status_idx on public.party_memberships(party_id, status);

create table public.party_endorsements (
  party_id bigint not null references public.political_parties(id) on delete cascade,
  candidate_id bigint not null references public.candidates(id) on delete cascade,
  endorsed_by_citizen_id bigint not null references public.citizens(id),
  created_at timestamptz not null default now(),
  primary key (party_id, candidate_id)
);
create index party_endorsements_candidate_idx on public.party_endorsements(candidate_id);
create index party_endorsements_endorser_idx on public.party_endorsements(endorsed_by_citizen_id);

create table public.public_statements (
  id bigint generated always as identity primary key,
  nation_id bigint not null references public.nations(id) on delete cascade,
  author_citizen_id bigint not null references public.citizens(id) on delete cascade,
  party_id bigint references public.political_parties(id) on delete set null,
  proposal_id bigint references public.policy_proposals(id) on delete cascade,
  statement_type text not null check (statement_type in ('national','campaign','party','policy')),
  body text not null check (char_length(body) between 3 and 600 and body !~ '[<>]'),
  status text not null default 'published' check (status in ('published','removed','author_hidden')),
  created_at timestamptz not null default now()
);
create index public_statements_feed_idx on public.public_statements(nation_id, created_at desc) where status='published';
create index public_statements_author_idx on public.public_statements(author_citizen_id, created_at desc);
create index public_statements_party_idx on public.public_statements(party_id) where party_id is not null;
create index public_statements_proposal_idx on public.public_statements(proposal_id) where proposal_id is not null;

create table public.statement_comments (
  id bigint generated always as identity primary key,
  statement_id bigint not null references public.public_statements(id) on delete cascade,
  author_citizen_id bigint not null references public.citizens(id) on delete cascade,
  body text not null check (char_length(body) between 2 and 400 and body !~ '[<>]'),
  status text not null default 'published' check (status in ('published','removed','author_hidden')),
  created_at timestamptz not null default now()
);
create index statement_comments_statement_idx on public.statement_comments(statement_id, created_at);
create index statement_comments_author_idx on public.statement_comments(author_citizen_id, created_at desc);

create table public.statement_reactions (
  statement_id bigint not null references public.public_statements(id) on delete cascade,
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  reaction text not null check (reaction in ('support','oppose')),
  created_at timestamptz not null default now(),
  primary key (statement_id, citizen_id)
);
create index statement_reactions_citizen_idx on public.statement_reactions(citizen_id);

create table public.content_reports (
  id bigint generated always as identity primary key,
  reporter_citizen_id bigint not null references public.citizens(id) on delete cascade,
  statement_id bigint references public.public_statements(id) on delete cascade,
  comment_id bigint references public.statement_comments(id) on delete cascade,
  reason text not null check (reason in ('harassment','hate','spam','unsafe','other')),
  detail text not null default '' check (char_length(detail) <= 300 and detail !~ '[<>]'),
  status text not null default 'open' check (status in ('open','reviewed','dismissed','actioned')),
  created_at timestamptz not null default now(),
  check ((statement_id is not null)::integer + (comment_id is not null)::integer = 1)
);
create index content_reports_reporter_idx on public.content_reports(reporter_citizen_id, created_at desc);
create index content_reports_statement_idx on public.content_reports(statement_id) where statement_id is not null;
create index content_reports_comment_idx on public.content_reports(comment_id) where comment_id is not null;

create table public.citizen_blocks (
  blocker_citizen_id bigint not null references public.citizens(id) on delete cascade,
  blocked_citizen_id bigint not null references public.citizens(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_citizen_id, blocked_citizen_id),
  check (blocker_citizen_id <> blocked_citizen_id)
);
create index citizen_blocks_blocked_idx on public.citizen_blocks(blocked_citizen_id);

do $$ declare table_name text; begin
  foreach table_name in array array['citizen_achievements','political_parties','party_memberships','party_endorsements','public_statements','statement_comments','statement_reactions','content_reports','citizen_blocks']
  loop execute format('alter table public.%I enable row level security',table_name); end loop;
end $$;

create policy achievements_read on public.citizen_achievements for select to authenticated using (true);
create policy parties_read on public.political_parties for select to authenticated using (status <> 'suspended');
create policy memberships_read on public.party_memberships for select to authenticated using (true);
create policy endorsements_read on public.party_endorsements for select to authenticated using (true);
create policy statements_read on public.public_statements for select to authenticated using (status='published' or author_citizen_id=private.current_citizen_id());
create policy comments_read on public.statement_comments for select to authenticated using (status='published' or author_citizen_id=private.current_citizen_id());
create policy reactions_read on public.statement_reactions for select to authenticated using (true);
create policy reports_own_read on public.content_reports for select to authenticated using (reporter_citizen_id=private.current_citizen_id());
create policy blocks_own_read on public.citizen_blocks for select to authenticated using (blocker_citizen_id=private.current_citizen_id());

grant select on public.citizen_achievements,public.political_parties,public.party_memberships,public.party_endorsements,public.public_statements,public.statement_comments,public.statement_reactions,public.content_reports,public.citizen_blocks to authenticated;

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
        (select pe.candidate_id from public.party_endorsements pe where pe.party_id=pp.id) endorsed_candidate_id,
        (select ecp.username from public.party_endorsements pe join public.candidates ca on ca.id=pe.candidate_id join public.citizen_profiles ecp on ecp.citizen_id=ca.citizen_id where pe.party_id=pp.id) endorsed_candidate_username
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

create or replace function public.update_public_profile(p_biography text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('update_public_profile',p_idempotency_key,10); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if char_length(trim(coalesce(p_biography,'')))>500 or coalesce(p_biography,'') ~ '[<>]' then raise exception 'biography must be plain text of 500 characters or fewer'; end if;
  update public.citizen_profiles set biography=trim(coalesce(p_biography,'')),updated_at=now() where citizen_id=me;
  result:=jsonb_build_object('citizen_id',me); return private.finish_action(request_id,result);
end $$;

create or replace function public.create_party(p_name text,p_description text,p_manifesto text,p_colour text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; party_id bigint; result jsonb; slug text;
begin
  action:=private.start_action('create_party',p_idempotency_key,2); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if exists(select 1 from public.party_memberships where citizen_id=me and status='active') then raise exception 'leave your current party before founding another'; end if;
  if coalesce(p_name,'') ~ '[<>]' or coalesce(p_description,'') ~ '[<>]' or coalesce(p_manifesto,'') ~ '[<>]' then raise exception 'party text must be plain text'; end if;
  select * into citizen from public.citizens where id=me; slug:=trim(both '-' from regexp_replace(lower(trim(p_name)),'[^a-z0-9]+','-','g'));
  insert into public.political_parties(nation_id,founder_citizen_id,name,slug,description,manifesto,colour) values(citizen.nation_id,me,trim(p_name),slug,trim(p_description),trim(p_manifesto),upper(p_colour)) returning id into party_id;
  insert into public.party_memberships(party_id,citizen_id,role) values(party_id,me,'founder');
  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata) values(citizen.world_id,citizen.nation_id,'party_formed','politics',trim(p_name)||' enters national life','A citizen-founded political party has published its manifesto.',jsonb_build_object('party_id',party_id,'citizen_id',me));
  result:=jsonb_build_object('party_id',party_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.join_party(p_party_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); party public.political_parties%rowtype; result jsonb;
begin
  action:=private.start_action('join_party',p_idempotency_key,6); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if exists(select 1 from public.party_memberships where citizen_id=me and status='active') then raise exception 'leave your current party first'; end if;
  select * into party from public.political_parties where id=p_party_id and status='active'; if party.id is null then raise exception 'party is unavailable'; end if;
  insert into public.party_memberships(party_id,citizen_id) values(p_party_id,me) on conflict(party_id,citizen_id) do update set status='active',role='member',joined_at=now(),left_at=null;
  result:=jsonb_build_object('party_id',p_party_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.leave_party(p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); membership public.party_memberships%rowtype; successor_id bigint; result jsonb;
begin
  action:=private.start_action('leave_party',p_idempotency_key,6); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into membership from public.party_memberships where citizen_id=me and status='active' for update; if membership.id is null then raise exception 'you are not a party member'; end if;
  if membership.role='founder' then
    select pm.citizen_id into successor_id from public.party_memberships pm where pm.party_id=membership.party_id and pm.status='active' and pm.citizen_id<>me order by case when pm.role='officer' then 0 else 1 end,pm.joined_at,pm.id limit 1 for update;
    if successor_id is null then update public.political_parties set status='archived' where id=membership.party_id;
    else
      update public.party_memberships set role='founder' where party_id=membership.party_id and citizen_id=successor_id;
      update public.political_parties set founder_citizen_id=successor_id where id=membership.party_id;
    end if;
  end if;
  update public.party_memberships set status='left',left_at=now() where id=membership.id;
  result:=jsonb_build_object('party_id',membership.party_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.endorse_candidate(p_candidate_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); membership public.party_memberships%rowtype; candidate public.candidates%rowtype; result jsonb;
begin
  action:=private.start_action('endorse_candidate',p_idempotency_key,6); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into membership from public.party_memberships where citizen_id=me and status='active' and role in('founder','officer'); if membership.id is null then raise exception 'only a party founder or officer may endorse'; end if;
  select ca.* into candidate from public.candidates ca join public.elections e on e.id=ca.election_id where ca.id=p_candidate_id and e.status='open' and now() between e.starts_at and e.ends_at; if candidate.id is null then raise exception 'candidate is unavailable'; end if;
  insert into public.party_endorsements(party_id,candidate_id,endorsed_by_citizen_id) values(membership.party_id,p_candidate_id,me) on conflict(party_id,candidate_id) do update set endorsed_by_citizen_id=excluded.endorsed_by_citizen_id,created_at=now();
  delete from public.party_endorsements where party_id=membership.party_id and candidate_id<>p_candidate_id;
  result:=jsonb_build_object('party_id',membership.party_id,'candidate_id',p_candidate_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.publish_statement(p_type text,p_body text,p_proposal_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; party_id bigint; statement_id bigint; result jsonb;
begin
  action:=private.start_action('publish_statement',p_idempotency_key,8); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_type not in('national','campaign','party','policy') or char_length(trim(p_body)) not between 3 and 600 or p_body ~ '[<>]' then raise exception 'statement must be plain text between 3 and 600 characters'; end if;
  if (select count(*) from public.public_statements where author_citizen_id=me and created_at>now()-interval '1 hour')>=5 then raise exception 'statement rate limit reached; try again later'; end if;
  select * into citizen from public.citizens where id=me; select pm.party_id into party_id from public.party_memberships pm where pm.citizen_id=me and pm.status='active';
  if p_type='party' and party_id is null then raise exception 'party statements require active membership'; end if;
  if p_type='policy' and not exists(select 1 from public.policy_proposals where id=p_proposal_id and nation_id=citizen.nation_id) then raise exception 'policy proposal is unavailable'; end if;
  insert into public.public_statements(nation_id,author_citizen_id,party_id,proposal_id,statement_type,body) values(citizen.nation_id,me,case when p_type='party' then party_id end,case when p_type='policy' then p_proposal_id end,p_type,trim(p_body)) returning id into statement_id;
  result:=jsonb_build_object('statement_id',statement_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.comment_on_statement(p_statement_id bigint,p_body text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); comment_id bigint; result jsonb;
begin
  action:=private.start_action('comment_on_statement',p_idempotency_key,15); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if char_length(trim(p_body)) not between 2 and 400 or p_body ~ '[<>]' then raise exception 'comment must be plain text between 2 and 400 characters'; end if;
  if (select count(*) from public.statement_comments where author_citizen_id=me and created_at>now()-interval '1 hour')>=12 then raise exception 'comment rate limit reached; try again later'; end if;
  if not exists(select 1 from public.public_statements where id=p_statement_id and status='published') then raise exception 'statement is unavailable'; end if;
  insert into public.statement_comments(statement_id,author_citizen_id,body) values(p_statement_id,me,trim(p_body)) returning id into comment_id;
  result:=jsonb_build_object('comment_id',comment_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.react_to_statement(p_statement_id bigint,p_reaction text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('react_to_statement',p_idempotency_key,30); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_reaction not in('support','oppose') or not exists(select 1 from public.public_statements where id=p_statement_id and status='published') then raise exception 'invalid reaction or statement'; end if;
  insert into public.statement_reactions(statement_id,citizen_id,reaction) values(p_statement_id,me,p_reaction) on conflict(statement_id,citizen_id) do update set reaction=excluded.reaction,created_at=now();
  result:=jsonb_build_object('statement_id',p_statement_id,'reaction',p_reaction); return private.finish_action(request_id,result);
end $$;

create or replace function public.report_content(p_statement_id bigint,p_comment_id bigint,p_reason text,p_detail text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); report_id bigint; result jsonb;
begin
  action:=private.start_action('report_content',p_idempotency_key,10); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_reason not in('harassment','hate','spam','unsafe','other') or char_length(coalesce(p_detail,''))>300 or coalesce(p_detail,'') ~ '[<>]' or ((p_statement_id is not null)::integer+(p_comment_id is not null)::integer<>1) then raise exception 'invalid report'; end if;
  insert into public.content_reports(reporter_citizen_id,statement_id,comment_id,reason,detail) values(me,p_statement_id,p_comment_id,p_reason,trim(coalesce(p_detail,''))) returning id into report_id;
  result:=jsonb_build_object('report_id',report_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.set_citizen_block(p_citizen_id bigint,p_blocked boolean,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('set_citizen_block',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_citizen_id=me or not exists(select 1 from public.citizens where id=p_citizen_id) then raise exception 'invalid citizen'; end if;
  if p_blocked then insert into public.citizen_blocks values(me,p_citizen_id,now()) on conflict do nothing; else delete from public.citizen_blocks where blocker_citizen_id=me and blocked_citizen_id=p_citizen_id; end if;
  result:=jsonb_build_object('citizen_id',p_citizen_id,'blocked',p_blocked); return private.finish_action(request_id,result);
end $$;

-- Intentional definer read: the fixed projection relates public profiles to
-- private employment without exposing auth identifiers, accounts, or ledgers.
revoke execute on function public.get_society_state(),public.update_public_profile(text,text),public.create_party(text,text,text,text,text),public.join_party(bigint,text),public.leave_party(text),public.endorse_candidate(bigint,text),public.publish_statement(text,text,bigint,text),public.comment_on_statement(bigint,text,text),public.react_to_statement(bigint,text,text),public.report_content(bigint,bigint,text,text,text),public.set_citizen_block(bigint,boolean,text) from public,anon;
grant execute on function public.get_society_state(),public.update_public_profile(text,text),public.create_party(text,text,text,text,text),public.join_party(bigint,text),public.leave_party(text),public.endorse_candidate(bigint,text),public.publish_statement(text,text,bigint,text),public.comment_on_statement(bigint,text,text),public.react_to_statement(bigint,text,text),public.report_content(bigint,bigint,text,text,text),public.set_citizen_block(bigint,boolean,text) to authenticated;

insert into public.citizen_achievements(citizen_id,achievement_code,title,description,source_type,source_id)
select c.id,'founding_citizen','Founding Citizen','Joined Aster during its founding era.','citizenship',c.id from public.citizens c on conflict do nothing;
