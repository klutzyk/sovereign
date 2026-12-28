-- Public identity is a projection. Auth identities and gameplay proof stay private.
create table private.s1_profile_settings (
  citizen_id bigint primary key references public.citizens(id) on delete cascade,
  show_biography boolean not null default false,
  public_x_provider_id text check (public_x_provider_id ~ '^[0-9]{1,30}$'),
  show_recognition boolean not null default true
);

create table private.recognition (
  id bigint generated always as identity primary key,
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  nation_id bigint not null references public.nations(id) on delete restrict,
  code text not null,
  category text not null check (category in ('fishing','records','career','commerce','collecting','exploration','community','public_service','politics')),
  title text not null,
  detail text not null,
  earned_at timestamptz not null,
  headline boolean not null default false,
  catch_id bigint unique references private.fishing_catches(id) on delete cascade,
  unique (citizen_id,code)
);
create index recognition_citizen_recent_idx on private.recognition(citizen_id,earned_at desc,id desc);
create index recognition_national_category_idx on private.recognition(nation_id,category,earned_at desc,id desc);
create index recognition_headlines_idx on private.recognition(nation_id,earned_at desc,id desc) where headline;

create table private.national_fishing_records (
  nation_id bigint not null references public.nations(id) on delete cascade,
  species_id bigint not null references public.fishing_species(id) on delete restrict,
  catch_id bigint not null unique references private.fishing_catches(id) on delete cascade,
  length_mm integer not null check (length_mm>0),
  primary key(nation_id,species_id)
);
create index national_fishing_records_species_idx on private.national_fishing_records(species_id);
create index s1_employee_paid_days_idx on public.work_shifts(business_id,citizen_id,work_day);
alter table private.recognition enable row level security;
alter table private.national_fishing_records enable row level security;
alter table private.s1_profile_settings enable row level security;
revoke all on private.recognition,private.national_fishing_records,private.s1_profile_settings from public,anon,authenticated;

create function private.s1_award(p_citizen bigint,p_code text,p_category text,p_title text,p_detail text,
  p_at timestamptz,p_headline boolean,p_catch bigint default null) returns void
language sql set search_path='' as $$
  insert into private.recognition(citizen_id,nation_id,code,category,title,detail,earned_at,headline,catch_id)
  select id,nation_id,p_code,p_category,p_title,p_detail,p_at,p_headline,p_catch
  from public.citizens where id=p_citizen and status='active'
  on conflict (citizen_id,code) do nothing;
$$;

create function private.s1_fishing(p_catch private.fishing_catches) returns void
language plpgsql set search_path='' as $$
declare nation bigint; species public.fishing_species%rowtype;
begin
  if p_catch.length_mm is null then return; end if;
  select nation_id into nation from public.citizens where id=p_catch.citizen_id and status='active';
  if nation is null then return; end if;
  select * into strict species from public.fishing_species where id=p_catch.species_id;
  perform private.s1_award(p_catch.citizen_id,'species_'||species.code,'fishing',species.name||' discovered',
    'Landed and identified a '||species.name||'.',p_catch.caught_at,species.rarity='rare');

  if not p_catch.kept then return; end if;
  -- One locked national record per species. Equal lengths preserve the incumbent.
  insert into private.national_fishing_records(nation_id,species_id,catch_id,length_mm)
    values(nation,species.id,p_catch.id,p_catch.length_mm)
  on conflict (nation_id,species_id) do update set catch_id=excluded.catch_id,length_mm=excluded.length_mm
    where excluded.length_mm>national_fishing_records.length_mm;
  if found then
    perform private.s1_award(p_catch.citizen_id,'record_'||p_catch.id,'records',species.name||' length record',
      format('%s mm long, with a measured weight of %s g.',p_catch.length_mm,p_catch.weight_g),p_catch.caught_at,true,p_catch.id);
  end if;
end $$;

create function private.s1_legacy_achievement(p_award public.citizen_achievements) returns void
language plpgsql set search_path='' as $$
declare category text; label text; explanation text;
begin
  case
    when p_award.achievement_code ~ '^career_level_[2-9][0-9]*$' then
      category:='career'; label:='Career promotion';
      explanation:=format('Reached contract level %s through paid work.',p_award.source_id);
    when p_award.achievement_code in ('work_specialist_farm','work_specialist_wood','work_specialist_retail') then
      category:='career'; label:=p_award.title; explanation:=p_award.description;
    when p_award.achievement_code ~ '^collection_[a-z0-9_]+$' and p_award.source_type='lifestyle' then
      category:='collecting'; label:='Collection complete'; explanation:=p_award.description;
    when p_award.achievement_code='vehicle_collection' and p_award.source_type='lifestyle' then
      category:='collecting'; label:='Founding vehicle collection'; explanation:=p_award.description;
    when p_award.achievement_code='all_regions' and p_award.source_type='world' then
      category:='exploration'; label:='Aster Explorer'; explanation:=p_award.description;
    else return;
  end case;
  perform private.s1_award(p_award.citizen_id,p_award.achievement_code,category,label,explanation,p_award.awarded_at,true);
end $$;

create function private.s1_business_milestone(p_business bigint,p_at timestamptz,p_employment boolean) returns void
language plpgsql set search_path='' as $$
declare enterprise public.businesses%rowtype; milestone text;
begin
  select * into enterprise from public.businesses where id=p_business and status='active' and not is_system_operated;
  if enterprise.owner_citizen_id is null then return; end if;
  milestone:=case when p_employment then 'established_employer' else 'established_shop' end;
  -- Existing settlements lock the business/account. This transaction lock also
  -- serializes same-business qualification across separate settlement callers.
  perform pg_advisory_xact_lock(hashtextextended('s1_business:'||p_business,0));
  if exists(select 1 from private.recognition r where r.citizen_id=enterprise.owner_citizen_id and r.code=milestone) then return; end if;
  if p_employment then
    if (select count(*) from (
      select s.citizen_id from public.work_shifts s join public.citizens c on c.id=s.citizen_id
      where s.business_id=p_business and s.citizen_id<>enterprise.owner_citizen_id
        and c.status='active' and c.created_at<=s.created_at-interval '2 days'
      group by s.citizen_id having count(distinct s.work_day)>=3 limit 2
    ) eligible)<2 then return; end if;
    perform private.s1_award(enterprise.owner_citizen_id,milestone,'commerce','Established employer',
      'Paid two independent citizens for work on at least three separate UTC days each.',p_at,true);
  else
    if (select count(*) from (
      select distinct s.buyer_citizen_id from public.consumer_sales s join public.citizens c on c.id=s.buyer_citizen_id
      where s.seller_business_id=p_business and s.buyer_citizen_id<>enterprise.owner_citizen_id and s.gross_cents>=100
        and c.status='active' and c.created_at<=s.created_at-interval '2 days' limit 3
    ) eligible)<3 then return; end if;
    perform private.s1_award(enterprise.owner_citizen_id,milestone,'commerce','Established shop',
      'Completed qualifying sales to three distinct established citizens.',p_at,true);
  end if;
end $$;

create function private.s1_election(p_election public.elections,p_at timestamptz) returns void
language plpgsql set search_path='' as $$
declare winner bigint; independent_votes integer;
begin
  if p_election.status<>'closed' or p_election.winner_candidate_id is null then return; end if;
  select citizen_id into winner from public.candidates where id=p_election.winner_candidate_id and election_id=p_election.id;
  select count(*) into independent_votes from public.ballots b join public.citizens c on c.id=b.citizen_id
    where b.election_id=p_election.id and b.candidate_id=p_election.winner_candidate_id
      and b.citizen_id<>winner and c.created_at<=b.created_at-interval '1 day';
  if independent_votes<2 or exists (
    select 1 from public.ballots b join public.candidates ca on ca.id=b.candidate_id
    where b.election_id=p_election.id and ca.id<>p_election.winner_candidate_id and b.citizen_id<>ca.citizen_id
    group by ca.id having count(*)>=independent_votes
  ) then return; end if;
  perform private.s1_award(winner,'election_'||p_election.id,'politics','Elected President',
    format('Won a national election with %s qualifying independent ballots.',independent_votes),p_at,true);
end $$;

create function private.s1_regional_service(p_contract public.delivery_contracts) returns void
language plpgsql set search_path='' as $$
declare carrier bigint; clients integer; routes integer;
begin
  select owner_citizen_id into carrier from public.businesses where id=p_contract.logistics_business_id
    and not is_system_operated and status='active';
  if carrier is null or carrier=p_contract.requester_citizen_id then return; end if;
  if exists(select 1 from private.recognition where citizen_id=carrier and code='regional_service') then return; end if;
  select count(distinct d.requester_citizen_id),
    count(distinct (least(d.origin_region_id,d.destination_region_id),greatest(d.origin_region_id,d.destination_region_id)))
  into clients,routes from public.delivery_contracts d join public.citizens c on c.id=d.requester_citizen_id
  where d.logistics_business_id=p_contract.logistics_business_id and d.status='delivered'
    and d.settlement_transaction_id is not null and d.requester_citizen_id<>carrier
    and d.quantity>=5 and d.operating_cost_cents>0 and d.delivery_price_cents>d.operating_cost_cents
    and c.status='active' and c.created_at<=d.requested_at-interval '7 days';
  if clients>=3 and routes>=2 then
    perform private.s1_award(carrier,'regional_service','community','Regional service provider',
      'Delivered qualifying cargo for three established citizens across at least two regional routes.',p_contract.delivered_at,true);
  end if;
end $$;

create function private.s1_capture_recognition() returns trigger
language plpgsql security definer set search_path='' as $$
declare president bigint;
begin
  case tg_table_name
    when 'fishing_catches' then perform private.s1_fishing(new);
    when 'citizen_achievements' then perform private.s1_legacy_achievement(new);
    when 'consumer_sales' then perform private.s1_business_milestone(new.seller_business_id,new.created_at,false);
    when 'work_shifts' then perform private.s1_business_milestone(new.business_id,new.created_at,true);
    when 'delivery_contracts' then perform private.s1_regional_service(new);
    when 'elections' then perform private.s1_election(new,now());
    when 'public_projects' then
      select g.president_citizen_id into president from public.regions r
        join public.government_institutions g on g.nation_id=r.nation_id
        where r.id=new.region_id and g.president_citizen_id=private.current_citizen_id() and g.president_term_ends_at>now();
      if president is not null then
        perform private.s1_award(president,'project_'||new.id,'public_service','Public project completed',
          new.name||' opened after treasury settlement.',new.completed_at,false);
      end if;
  end case;
  return null;
end $$;

-- Historical backfill uses recorded proof and real timestamps where available.
do $$
declare catch private.fishing_catches%rowtype; award public.citizen_achievements%rowtype; election public.elections%rowtype;
begin
  for catch in select * from private.fishing_catches where length_mm is not null order by caught_at,id loop
    perform private.s1_fishing(catch);
  end loop;
  for award in select * from public.citizen_achievements order by awarded_at,id loop
    perform private.s1_legacy_achievement(award);
  end loop;
  for election in select * from public.elections where status='closed' and winner_candidate_id is not null order by ends_at,id loop
    perform private.s1_election(election,election.ends_at);
  end loop;
end $$;

create trigger s1_fishing_award after insert on private.fishing_catches for each row execute function private.s1_capture_recognition();
create trigger s1_legacy_award after insert on public.citizen_achievements for each row execute function private.s1_capture_recognition();
create trigger s1_shop_award after insert on public.consumer_sales for each row execute function private.s1_capture_recognition();
create trigger s1_employer_award after insert on public.work_shifts for each row execute function private.s1_capture_recognition();
create trigger s1_election_award after update of status on public.elections for each row
  when (old.status is distinct from new.status and new.status='closed') execute function private.s1_capture_recognition();
create trigger s1_regional_service_award after update of status on public.delivery_contracts for each row
  when (old.status is distinct from new.status and new.status='delivered' and new.delivered_at is not null)
  execute function private.s1_capture_recognition();
create trigger s1_project_award after update of status on public.public_projects for each row
  when (old.status is distinct from new.status and new.status='complete' and new.completed_at is not null) execute function private.s1_capture_recognition();

create function private.s1_visible(p_viewer bigint,p_subject bigint) returns boolean
language sql stable set search_path='' as $$
  select not exists(select 1 from public.citizen_blocks
    where (blocker_citizen_id=p_viewer and blocked_citizen_id=p_subject)
       or (blocker_citizen_id=p_subject and blocked_citizen_id=p_viewer));
$$;

-- Only provider-verified identity data from Supabase Auth is used. The provider
-- account ID is unique per provider in Auth and never enters the browser model.
create function private.s1_x_identity(p_user uuid,p_provider_id text default null)
returns table(provider_id text,handle text)
language sql stable set search_path='' as $$
  select i.provider_id,i.identity_data->>'preferred_username' from auth.identities i
  where i.user_id=p_user and i.provider='custom:sovereign-x' and i.provider_id ~ '^[0-9]{1,30}$'
    and (p_provider_id is null or i.provider_id=p_provider_id)
    and i.identity_data->>'preferred_username' ~ '^[A-Za-z0-9_]{1,15}$'
  order by i.created_at nulls last,i.provider_id limit 1;
$$;

create function private.s1_award_json(p_award private.recognition) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',p_award.id::text,'category',p_award.category,'title',p_award.title,
    'detail',p_award.detail,'earned_at',p_award.earned_at,
    'current_record',exists(select 1 from private.national_fishing_records n where n.catch_id=p_award.catch_id));
$$;

create function public.get_s1_profile_settings() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('show_biography',coalesce(s.show_biography,false),
    'show_x',coalesce(s.public_x_provider_id=x.provider_id,false),
    'show_recognition',coalesce(s.show_recognition,true),'x_handle',x.handle)
  from public.citizens c left join private.s1_profile_settings s on s.citizen_id=c.id
  left join lateral private.s1_x_identity(c.user_id,s.public_x_provider_id) public_x on true
  left join lateral private.s1_x_identity(c.user_id,public_x.provider_id) x on true
  where c.id=private.current_citizen_id();
$$;

create function public.set_s1_profile_settings(p_show_biography boolean,p_show_x boolean,p_show_recognition boolean,
  p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me bigint:=private.current_citizen_id(); action jsonb; x_id text;
begin
  action:=private.start_action('set_s1_profile_settings',p_idempotency_key,12);
  if (action->>'replay')::boolean then return action->'result'; end if;
  if me is null or p_show_biography is null or p_show_x is null or p_show_recognition is null then
    raise exception 'Choose public profile visibility';
  end if;
  if p_show_x then
    select x.provider_id into x_id from public.citizens c
      left join private.s1_profile_settings s on s.citizen_id=c.id
      left join lateral private.s1_x_identity(c.user_id,s.public_x_provider_id) currently_public on true
      cross join lateral private.s1_x_identity(c.user_id,currently_public.provider_id) x where c.id=me;
    if x_id is null then raise exception 'Link an X account before displaying a handle'; end if;
  end if;
  insert into private.s1_profile_settings(citizen_id,show_biography,public_x_provider_id,show_recognition)
    values(me,p_show_biography,x_id,p_show_recognition)
  on conflict(citizen_id) do update set show_biography=excluded.show_biography,
    public_x_provider_id=excluded.public_x_provider_id,show_recognition=excluded.show_recognition;
  return private.finish_action((action->>'request_id')::bigint,public.get_s1_profile_settings());
end $$;

create function public.get_s1_citizen(p_citizen bigint,p_offset integer default 0) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'id',c.id::text,'name',p.display_name,'world',w.name,'nation',nation.name,'citizenship_date',c.created_at,'region',region.name,
    'biography',case when s.show_biography then nullif(p.biography,'') end,
    'x_handle',case when s.public_x_provider_id is not null then
      (select x.handle from private.s1_x_identity(c.user_id,s.public_x_provider_id) x) end,
    'avatar',jsonb_build_object('skin',p.skin_tone,'hair',p.hairstyle,'hairColour',p.hair_colour,
      'facial',p.facial_appearance,'outfit',p.outfit,'background',p.background,'accessory',p.accessory),
    'occupation',(select b.name::text from public.employment_contracts e join public.businesses b on b.id=e.business_id
      where e.citizen_id=c.id and e.status='active' and b.status='active'),
    'businesses',array(select b.name::text from public.businesses b where b.owner_citizen_id=c.id and b.status='active'
      and not b.is_system_operated order by b.id limit 20),
    'office',(select 'President' from public.government_institutions g where g.nation_id=c.nation_id
      and g.president_citizen_id=c.id and g.president_term_ends_at>now()),
    'home',case when p.home_access='public' then (select hc.name from public.citizen_homes ch
      join public.home_catalog hc on hc.id=ch.home_catalog_id where ch.id=private.primary_room(c.id)) end,
    'showcase',case when p.show_possessions_publicly then array(select pc.name from public.citizen_showcases s
      join public.citizen_possessions owned on owned.id=s.citizen_possession_id and owned.citizen_id=s.citizen_id
      join public.possession_catalog pc on pc.id=owned.possession_catalog_id where s.citizen_id=c.id order by s.position) end,
    'fish_collection',case when exists(select 1 from private.fishing_preferences fp where fp.citizen_id=c.id
      and fp.show_collection_publicly) then array(select s.name from private.fishing_discoveries d
        join public.fishing_species s on s.id=d.species_id where d.citizen_id=c.id order by s.name) end,
    'recognition',case when coalesce(s.show_recognition,true) then coalesce((select jsonb_agg(private.s1_award_json(a) order by a.earned_at desc,a.id desc)
      from (select r.* from private.recognition r where r.citizen_id=c.id order by r.earned_at desc,r.id desc
        limit 11 offset greatest(0,least(coalesce(p_offset,0),1000))) a),'[]'::jsonb) end,
    'records',case when coalesce(s.show_recognition,true) then coalesce((select jsonb_agg(private.s1_award_json(r) order by r.earned_at desc,r.id desc)
      from private.national_fishing_records n join private.recognition r on r.catch_id=n.catch_id where r.citizen_id=c.id),'[]'::jsonb) end
  ) from public.citizens c join public.citizen_profiles p on p.citizen_id=c.id
  left join private.s1_profile_settings s on s.citizen_id=c.id
  join public.worlds w on w.id=c.world_id
  join public.nations nation on nation.id=c.nation_id
  left join public.citizen_locations l on l.citizen_id=c.id left join public.regions region on region.id=l.residence_region_id
  where c.id=p_citizen and c.status='active' and private.s1_visible(private.current_citizen_id(),c.id);
$$;

create function public.get_s1_accomplishment(p_id bigint) returns jsonb
language sql stable security definer set search_path='' as $$
  select private.s1_award_json(r)||jsonb_build_object('citizen_id',c.id::text,'name',p.display_name,'world',w.name,
    'x_handle',case when s.public_x_provider_id is not null then
      (select x.handle from private.s1_x_identity(c.user_id,s.public_x_provider_id) x) end)
  from private.recognition r join public.citizens c on c.id=r.citizen_id
  join public.citizen_profiles p on p.citizen_id=c.id join public.worlds w on w.id=c.world_id
  left join private.s1_profile_settings s on s.citizen_id=c.id
  where r.id=p_id and c.status='active' and coalesce(s.show_recognition,true) and private.s1_visible(private.current_citizen_id(),c.id);
$$;

create function public.get_s1_edition() returns jsonb
language sql stable security definer set search_path='' as $$
  with viewer as (select id,nation_id from public.citizens where id=private.current_citizen_id()),
  visible_recognition as not materialized (
    select r.*,p.display_name from viewer v join private.recognition r on r.nation_id=v.nation_id
    join public.citizens c on c.id=r.citizen_id and c.status='active'
    join public.citizen_profiles p on p.citizen_id=r.citizen_id
    left join private.s1_profile_settings s on s.citizen_id=r.citizen_id
    where coalesce(s.show_recognition,true) and private.s1_visible(v.id,r.citizen_id)
  ), recent as (
    select rr.* from visible_recognition rr where rr.headline and rr.earned_at>=now()-interval '7 days'
      and (rr.category<>'records' or exists(select 1 from private.national_fishing_records n where n.catch_id=rr.catch_id))
    order by rr.earned_at desc,rr.id desc limit 36
  ), stories as (
    select 'award-'||r.id as key,r.id::text as recognition_id,null::text as project_id,r.citizen_id::text as citizen_id,r.display_name as name,
      r.category,r.title,r.detail,r.earned_at as published_at from recent r
    union all
    select 'project-'||pr.id,null,pr.id::text,null,null,'public_service',pr.name||' opens',
      'A completed regional project is now open in '||reg.name||'.',pr.completed_at
    from viewer v join public.regions reg on reg.nation_id=v.nation_id
    join public.public_projects pr on pr.region_id=reg.id and pr.status='complete' and pr.completed_at>=now()-interval '7 days'
  ), by_category as (
    select *,row_number() over(partition by category order by published_at desc,key) as category_order from stories
  )
  select jsonb_build_object(
    'headlines',coalesce((select jsonb_agg(to_jsonb(h)-'category_order' order by h.published_at desc,h.key)
      from (select * from by_category where category_order<=2 order by published_at desc,key limit 8) h),'[]'::jsonb),
    'records',coalesce((select jsonb_agg(private.s1_award_json(q.award)||jsonb_build_object('name',q.display_name,'citizen_id',q.citizen_id::text)
      order by q.earned_at desc,q.id desc) from (
        select r as award,p.display_name,r.citizen_id,r.earned_at,r.id from viewer v
        join private.national_fishing_records n on n.nation_id=v.nation_id join private.recognition r on r.catch_id=n.catch_id
        join public.citizens c on c.id=r.citizen_id and c.status='active'
        join public.citizen_profiles p on p.citizen_id=r.citizen_id
        left join private.s1_profile_settings s on s.citizen_id=r.citizen_id
        where coalesce(s.show_recognition,true) and private.s1_visible(v.id,r.citizen_id) order by r.earned_at desc,r.id desc limit 4
      ) q),'[]'::jsonb),
    'people',coalesce((select jsonb_agg(jsonb_build_object('id',q.citizen_id::text,'name',q.display_name,'detail',q.title)
      order by q.earned_at desc,q.id desc) from (
        select * from (select distinct on (r.citizen_id) r.* from recent r where r.category<>'records'
          order by r.citizen_id,r.earned_at desc,r.id desc) newest order by earned_at desc,id desc limit 4
      ) q),'[]'::jsonb),
    'community',coalesce((select jsonb_agg(to_jsonb(q) order by q.starts_at,q.id) from (
      select e.id::text,e.title,e.starts_at,r.name as region,c.id::text as citizen_id,p.display_name as name
      from viewer v join public.regions r on r.nation_id=v.nation_id join public.community_events e on e.region_id=r.id
      join public.citizens c on c.id=e.organiser_citizen_id and c.status='active' join public.citizen_profiles p on p.citizen_id=c.id
      where e.status in ('scheduled','open') and e.ends_at>now() and e.starts_at<now()+interval '7 days'
        and private.s1_visible(v.id,c.id) order by e.starts_at,e.id limit 4
    ) q),'[]'::jsonb)
  ) from viewer;
$$;

create function public.get_s1_rankings(p_category text,p_window text,p_offset integer default 0) returns jsonb
language sql stable security definer set search_path='' as $$
  with viewer as (select id,nation_id from public.citizens where id=private.current_citizen_id()), bounds as (
    select case p_window when 'week' then date_trunc('week',now() at time zone 'UTC') at time zone 'UTC'
      when 'month' then date_trunc('month',now() at time zone 'UTC') at time zone 'UTC' else '-infinity'::timestamptz end as since
    where p_window in ('week','month','all') and p_category in
      ('fishing','records','career','commerce','collecting','exploration','community','public_service','politics','recognition')
  ), totals as (
    select c.id,p.display_name as name,
      case when p_category='recognition' then count(distinct r.category) else count(*) end as metric,
      max(r.earned_at) as latest
    from viewer v cross join bounds b join private.recognition r on r.nation_id=v.nation_id and r.earned_at>=b.since
    join public.citizens c on c.id=r.citizen_id and c.status='active'
    join public.citizen_profiles p on p.citizen_id=c.id
    left join private.s1_profile_settings s on s.citizen_id=c.id
    where coalesce(s.show_recognition,true) and (case when p_category='recognition' then r.category<>'records' else r.category=p_category end)
      and (r.category<>'records' or exists(select 1 from private.national_fishing_records n where n.catch_id=r.catch_id))
      and private.s1_visible(v.id,c.id)
    group by c.id,p.display_name
  ), ranked as (
    select id::text,name,metric,rank() over(order by metric desc) as rank,latest from totals
    order by metric desc,latest,totals.id limit 11 offset greatest(0,least(coalesce(p_offset,0),1000))
  )
  select coalesce(jsonb_agg(to_jsonb(r)-'latest' order by r.metric desc,r.latest,r.id::bigint),'[]'::jsonb) from ranked r;
$$;

revoke all on function private.s1_award(bigint,text,text,text,text,timestamptz,boolean,bigint),
  private.s1_fishing(private.fishing_catches),private.s1_legacy_achievement(public.citizen_achievements),
  private.s1_business_milestone(bigint,timestamptz,boolean),private.s1_election(public.elections,timestamptz),
  private.s1_regional_service(public.delivery_contracts),
  private.s1_capture_recognition(),private.s1_visible(bigint,bigint),private.s1_x_identity(uuid,text),
  private.s1_award_json(private.recognition) from public,anon,authenticated;
revoke all on function public.get_s1_citizen(bigint,integer),public.get_s1_accomplishment(bigint),
  public.get_s1_edition(),public.get_s1_rankings(text,text,integer),public.get_s1_profile_settings(),
  public.set_s1_profile_settings(boolean,boolean,boolean,text) from public,anon,authenticated;
grant execute on function public.get_s1_citizen(bigint,integer),public.get_s1_accomplishment(bigint) to anon,authenticated;
grant execute on function public.get_s1_edition(),public.get_s1_rankings(text,text,integer),public.get_s1_profile_settings(),
  public.set_s1_profile_settings(boolean,boolean,boolean,text) to authenticated;
