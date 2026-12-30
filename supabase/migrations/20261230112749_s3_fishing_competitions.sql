-- UTC schedules create adjoining windows. Each window keeps its own rules.
-- Additional measurement precision keeps the Cup's top score equally likely
-- for short and long species. The displayed whole millimetres and weight
-- calculation still follow PX1E2. Old specimens keep their original precision.
alter table private.fishing_catches add column length_um integer
  check (length_um is null or (length_mm is not null and length_um/1000=length_mm));

create table private.competition_schedules (
  nation_id bigint not null references public.nations(id) on delete cascade,
  kind text not null check (kind in ('fishing')),
  name text not null,
  next_start timestamptz not null,
  duration_days integer not null check (duration_days between 1 and 28),
  daily_attempts integer not null check (daily_attempts between 1 and 6),
  minimum_participants integer not null check (minimum_participants>=2),
  primary key (nation_id,kind)
);
create table private.competition_windows (
  id bigint generated always as identity primary key,
  nation_id bigint not null,
  kind text not null,
  name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at>starts_at),
  daily_attempts integer not null check (daily_attempts between 1 and 6),
  minimum_participants integer not null check (minimum_participants>=2),
  certified_at timestamptz,
  participants integer,
  outcome text check (outcome in ('empty','uncontested','insufficient','winner','shared')),
  unique (nation_id,kind,starts_at),
  foreign key (nation_id,kind) references private.competition_schedules(nation_id,kind) on delete cascade,
  check ((certified_at is null and participants is null and outcome is null)
      or (certified_at is not null and certified_at>=ends_at and participants is not null
          and participants>=0 and outcome is not null))
);
create index competition_due_idx on private.competition_windows(ends_at,id) where certified_at is null;
create table private.competition_entries (
  window_id bigint not null references private.competition_windows(id) on delete cascade,
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  joined_at timestamptz not null,
  catch_id bigint unique references private.fishing_catches(id) on delete cascade,
  score integer check (score between 0 and 1000),
  final_rank integer check (final_rank>0),
  primary key (window_id,citizen_id),
  check ((catch_id is null)=(score is null)),
  check (final_rank is null or score is not null)
);
create index competition_entries_citizen_idx on private.competition_entries(citizen_id);
create index competition_entries_standings_idx on private.competition_entries(window_id,score desc,citizen_id) where score is not null;
create table private.competition_fishing_casts (
  session_id uuid primary key references private.fishing_sessions(id) on delete cascade,
  window_id bigint not null,
  citizen_id bigint not null,
  cast_day date not null,
  attempt integer not null check (attempt between 1 and 6),
  score integer check (score between 0 and 1000),
  unique (window_id,citizen_id,cast_day,attempt),
  foreign key (window_id,citizen_id) references private.competition_entries(window_id,citizen_id) on delete cascade
);

alter table private.competition_schedules enable row level security;
alter table private.competition_windows enable row level security;
alter table private.competition_entries enable row level security;
alter table private.competition_fishing_casts enable row level security;
revoke all on private.competition_schedules,private.competition_windows,private.competition_entries,private.competition_fishing_casts
  from public,anon,authenticated;

alter table private.recognition add column competition_id bigint references private.competition_windows(id) on delete restrict;
create unique index recognition_competition_idx on private.recognition(competition_id,citizen_id) where competition_id is not null;

create function private.schedule_competitions() returns void
language plpgsql set search_path='' set timezone='UTC' as $$
declare
  schedule private.competition_schedules%rowtype;
  next_window_start timestamptz;
  next_window_end timestamptz;
begin
  for schedule in select * from private.competition_schedules order by nation_id,kind for update loop
    next_window_start:=schedule.next_start;
    for slot in 1..16 loop
      exit when next_window_start>=statement_timestamp()+interval '14 days';
      next_window_end:=next_window_start+make_interval(days=>schedule.duration_days);
      insert into private.competition_windows(nation_id,kind,name,starts_at,ends_at,daily_attempts,minimum_participants)
      values(schedule.nation_id,schedule.kind,schedule.name,next_window_start,next_window_end,
        schedule.daily_attempts,schedule.minimum_participants);
      next_window_start:=next_window_end;
    end loop;
    update private.competition_schedules s set next_start=next_window_start
    where s.nation_id=schedule.nation_id and s.kind=schedule.kind and s.next_start<>next_window_start;
  end loop;
end $$;

create function public.join_s3_competition(p_id bigint,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  me bigint:=private.current_citizen_id();
  request jsonb;
  event private.competition_windows%rowtype;
  joined timestamptz;
begin
  if me is null then raise exception 'An active citizen is required'; end if;
  -- Serialize replay lookup for concurrent entry requests from the same citizen.
  perform pg_advisory_xact_lock(hashtextextended('competition_entry:'||me,0));
  request:=private.start_action('join_s3_competition',p_idempotency_key,6);
  if (request->>'replay')::boolean then return request->'result'; end if;
  select w.* into event from private.competition_windows w
  join public.citizens c on c.id=me and c.nation_id=w.nation_id
  where w.id=p_id for share of w;
  joined:=clock_timestamp();
  if event.id is null or event.certified_at is not null or joined<event.starts_at or joined>=event.ends_at then
    raise exception 'This challenge is not open for entries';
  end if;
  insert into private.competition_entries(window_id,citizen_id,joined_at) values(event.id,me,joined)
  on conflict (window_id,citizen_id) do nothing;
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object('id',event.id::text));
end $$;

-- A cast reserves a slot even if abandoned. Transfers never run this trigger.
create function private.record_competition_cast() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  event private.competition_windows%rowtype;
  cast_at timestamptz;
  day_utc date;
  attempt_number integer;
begin
  select w.* into event from private.competition_entries e
  join private.competition_windows w on w.id=e.window_id and w.kind='fishing'
  join public.regions r on r.id=new.region_id and r.nation_id=w.nation_id
  where e.citizen_id=new.citizen_id and e.joined_at<=new.started_at and w.certified_at is null
    and new.started_at>=w.starts_at and new.started_at<w.ends_at
  for share of w;
  cast_at:=clock_timestamp();
  if event.id is null or cast_at>=event.ends_at then return null; end if;
  day_utc:=(cast_at at time zone 'UTC')::date;
  select count(*)::integer+1 into attempt_number from private.competition_fishing_casts
  where window_id=event.id and citizen_id=new.citizen_id and cast_day=day_utc;
  if attempt_number<=event.daily_attempts then
    insert into private.competition_fishing_casts(session_id,window_id,citizen_id,cast_day,attempt)
    values(new.id,event.id,new.citizen_id,day_utc,attempt_number)
    on conflict (window_id,citizen_id,cast_day,attempt) do nothing;
  end if;
  return null;
end $$;
create trigger s3_competition_cast after insert on private.fishing_sessions
for each row execute function private.record_competition_cast();

create function private.fishing_measurement_bounds(p_species bigint)
returns table(min_mm integer,max_mm integer,grams_per_cm_cubed numeric)
language sql stable set search_path='' as $$
  select b.min_mm,b.max_mm,b.grams_per_cm_cubed
  from public.fishing_species s join (values
    ('crown_dace',90,240,.011), ('lantern_carp',220,670,.021), ('archive_eel',370,950,.002),
    ('willow_roach',120,330,.014), ('orchard_perch',130,410,.018), ('moonpond_bream',200,540,.026),
    ('moss_minnow',45,115,.011), ('fernfin_trout',190,600,.015), ('ghostroot_char',270,700,.012),
    ('slate_gudgeon',80,210,.016), ('ember_pike',380,1000,.007), ('redcrag_salmon',420,940,.013),
    ('salt_sprat',70,160,.010), ('harbour_gurnard',170,480,.016), ('aster_ray',280,810,.018)
  ) b(code,min_mm,max_mm,grams_per_cm_cubed) on b.code=s.code where s.id=p_species;
$$;

create function private.fishing_competition_score(p_species bigint,p_length_um integer) returns integer
language sql stable set search_path='' as $$
  select ((p_length_um-b.min_mm*1000)::bigint*1001/((b.max_mm+1-b.min_mm)*1000))::integer
  from private.fishing_measurement_bounds(p_species) b
  where p_length_um>=b.min_mm*1000 and p_length_um<(b.max_mm+1)*1000;
$$;

create or replace function public.settle_fishing(p_session_id uuid,p_keep boolean,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_action jsonb; v_me bigint:=private.current_citizen_id(); v_session private.fishing_sessions%rowtype;
  v_region bigint; v_min integer; v_max integer; v_length integer; v_length_um integer;
  v_weight integer; v_factor numeric; v_code text;
begin
  perform pg_advisory_xact_lock(hashtextextended('settle_fishing:'||v_me||':'||p_idempotency_key,0));
  v_action:=private.start_action('settle_fishing',p_idempotency_key,10);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  if p_keep is null then raise exception 'Choose whether to keep or release'; end if;
  v_region:=private.lock_fish_region(v_me);
  select * into v_session from private.fishing_sessions where citizen_id=v_me and id=p_session_id for update;
  if v_session.id is null or v_session.status<>'caught' or v_session.expires_at<=now() or v_session.region_id<>v_region
    then raise exception 'Catch is unavailable for settlement in this region'; end if;
  if p_keep and (select count(*) from private.fishing_catches where citizen_id=v_me and kept
      and caught_at>=(now() at time zone 'UTC')::date at time zone 'UTC')>=6
    then raise exception 'Today''s six economic catches are already kept; release this practice catch'; end if;

  select code into v_code from public.fishing_species where id=v_session.species_id;
  select min_mm,max_mm,grams_per_cm_cubed into strict v_min,v_max,v_factor
    from private.fishing_measurement_bounds(v_session.species_id);
  v_length_um:=v_min*1000+floor(random()*((v_max-v_min+1)*1000))::integer;
  v_length:=v_length_um/1000;
  v_weight:=greatest(1,round(v_factor*power(v_length::numeric/10,3)*(.9+random()::numeric*.2))::integer);
  insert into private.fishing_catches(session_id,citizen_id,species_id,region_id,quality,kept,owner_citizen_id,length_mm,weight_g,length_um)
    values(v_session.id,v_me,v_session.species_id,v_region,v_session.quality,p_keep,case when p_keep then v_me end,v_length,v_weight,v_length_um);
  update private.fishing_sessions set status='settled',settled_at=now() where id=v_session.id;
  return private.finish_action((v_action->>'request_id')::bigint,
    public.get_fishing_state() || jsonb_build_object('settled_specimen',jsonb_build_object(
      'species_id',v_code,'kept',p_keep,'length_mm',v_length,'weight_g',v_weight,'quality',v_session.quality,
      'length_record',not exists(select 1 from private.fishing_catches where citizen_id=v_me and species_id=v_session.species_id
        and session_id<>p_session_id and length_mm>=v_length),
      'weight_record',not exists(select 1 from private.fishing_catches where citizen_id=v_me and species_id=v_session.species_id
        and session_id<>p_session_id and weight_g>=v_weight))));
end
$$;

create function private.record_competition_catch() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  event private.competition_windows%rowtype;
  points integer;
begin
  if new.quality<85 or new.length_um is null then return null; end if;
  select w.* into event from private.competition_fishing_casts a
  join private.competition_windows w on w.id=a.window_id
  join public.citizens c on c.id=a.citizen_id and c.status='active' and c.nation_id=w.nation_id
  where a.session_id=new.session_id and a.citizen_id=new.citizen_id and w.certified_at is null
    and new.caught_at>=w.starts_at and new.caught_at<w.ends_at
  for share of w;
  if event.id is null or clock_timestamp()>=event.ends_at then return null; end if;
  points:=private.fishing_competition_score(new.species_id,new.length_um);
  if points is not null then
    update private.competition_fishing_casts set score=points where session_id=new.session_id;
    update private.competition_entries set score=points,catch_id=new.id
    where window_id=event.id and citizen_id=new.citizen_id and (score is null or score<points);
  end if;
  return null;
end $$;
create trigger s0_competition_catch after insert on private.fishing_catches
for each row execute function private.record_competition_catch();

create function private.certify_competition(p_id bigint) returns boolean
language plpgsql set search_path='' as $$
declare
  event private.competition_windows%rowtype;
  field_size integer;
  first_places integer;
  result text;
  certified_time timestamptz;
begin
  select * into event from private.competition_windows where id=p_id for update;
  if event.id is null or event.certified_at is not null or clock_timestamp()<event.ends_at then return false; end if;
  -- Score writes share the window lock, so the final field is read after
  -- all in-flight admitted catches have committed.
  with ranked as (
    select e.citizen_id,rank() over (order by e.score desc)::integer as place
    from private.competition_entries e join public.citizens c on c.id=e.citizen_id
    where e.window_id=event.id and e.score is not null and c.status='active' and c.nation_id=event.nation_id
  ), placed as (
    update private.competition_entries e set final_rank=r.place from ranked r
    where e.window_id=event.id and e.citizen_id=r.citizen_id returning e.final_rank
  )
  select count(*)::integer,count(*) filter (where final_rank=1)::integer into field_size,first_places from placed;
  result:=case when field_size=0 then 'empty' when field_size=1 then 'uncontested'
    when field_size<event.minimum_participants then 'insufficient'
    when first_places>1 then 'shared' else 'winner' end;
  certified_time:=clock_timestamp();
  update private.competition_windows set participants=field_size,outcome=result,certified_at=certified_time
  where id=event.id;
  if result in ('winner','shared') then
    insert into private.recognition(citizen_id,nation_id,code,category,title,detail,earned_at,headline,competition_id)
    select e.citizen_id,event.nation_id,'competition_'||event.id,'fishing',
      case when result='shared' then 'Joint fishing champion' else 'Weekly fishing champion' end,
      format('%s points with a %s mm %s from %s. %s citizens posted qualifying catches.',
        e.score,f.length_mm,s.name,r.name,field_size),certified_time,result='winner',event.id
    from private.competition_entries e join private.fishing_catches f on f.id=e.catch_id
    join public.fishing_species s on s.id=f.species_id join public.regions r on r.id=f.region_id
    where e.window_id=event.id and e.final_rank=1
    on conflict (citizen_id,code) do nothing;
  end if;
  return true;
end $$;

create function private.process_competitions() returns void
language plpgsql set search_path='' as $$
declare event_id bigint;
begin
  perform private.schedule_competitions();
  for event_id in select id from private.competition_windows
    where certified_at is null and ends_at<=statement_timestamp()
    order by ends_at,id limit 24 for update skip locked
  loop
    perform private.certify_competition(event_id);
  end loop;
end $$;

-- Shared by standings and the existing S1 accomplishment page.
create function private.s3_public_citizen(p_citizen bigint,p_viewer bigint) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',c.id::text,'name',p.display_name,
    'avatar',jsonb_build_object('skin',p.skin_tone,'hair',p.hairstyle,'hairColour',p.hair_colour,
      'facial',p.facial_appearance,'outfit',p.outfit,'background',p.background,'accessory',p.accessory),
    'x_handle',case when s.public_x_provider_id is not null then
      (select x.handle from private.s1_x_identity(c.user_id,s.public_x_provider_id) x) end)
  from public.citizens c join public.citizen_profiles p on p.citizen_id=c.id
  left join private.s1_profile_settings s on s.citizen_id=c.id
  where c.id=p_citizen and c.status='active' and coalesce(s.show_recognition,true)
    and private.s1_visible(p_viewer,c.id);
$$;

create function private.competition_summary(p_window private.competition_windows) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',p_window.id::text,'name',p_window.name,'starts_at',p_window.starts_at,'ends_at',p_window.ends_at,
    'daily_attempts',p_window.daily_attempts,'minimum_participants',p_window.minimum_participants,
    'certified_at',p_window.certified_at,'outcome',p_window.outcome,
    'status',case when p_window.certified_at is not null then 'certified' when statement_timestamp()>=p_window.ends_at then 'pending'
      when statement_timestamp()<p_window.starts_at then 'upcoming' else 'open' end);
$$;

create function private.competition_standings(p_window private.competition_windows)
returns table(citizen_id bigint,catch_id bigint,score integer,place integer)
language sql stable set search_path='' as $$
  select e.citizen_id,e.catch_id,e.score,e.final_rank
    from private.competition_entries e where p_window.certified_at is not null and e.window_id=p_window.id and e.final_rank is not null
  union all
  select e.citizen_id,e.catch_id,e.score,rank() over (order by e.score desc)::integer
    from private.competition_entries e join public.citizens c on c.id=e.citizen_id
    where p_window.certified_at is null and e.window_id=p_window.id and e.score is not null
      and c.status='active' and c.nation_id=p_window.nation_id;
$$;

create function private.competition_catch_json(p_catch bigint) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('species',s.name,'region',r.name,'length_mm',f.length_mm,'weight_g',f.weight_g,
    'caught_at',f.caught_at,'kept',f.kept)
  from private.fishing_catches f join public.fishing_species s on s.id=f.species_id
  join public.regions r on r.id=f.region_id where f.id=p_catch;
$$;

create function public.get_s3_competition(p_id bigint,p_offset integer default 0) returns jsonb
language sql stable security definer set search_path='' as $$
  with event as (select * from private.competition_windows where id=p_id),
  standings as materialized (
    select s.* from event w cross join lateral private.competition_standings(w) s
  ), visible as (
    select s.*,identity.data from standings s
    cross join lateral (select private.s3_public_citizen(s.citizen_id,private.current_citizen_id()) data offset 0) identity
    where identity.data is not null
    order by s.place,s.citizen_id limit 11 offset greatest(0,least(coalesce(p_offset,0),10000))
  )
  select private.competition_summary(w)||jsonb_build_object('world',world.name,'nation',n.name,
    'participants',coalesce(w.participants,(select count(*) from standings)),
    'standings',coalesce((select jsonb_agg(jsonb_build_object('citizen',v.data,'score',v.score,'rank',v.place,
        'catch',private.competition_catch_json(v.catch_id),'award_id',a.id::text) order by v.place,v.citizen_id)
      from visible v left join private.recognition a on a.competition_id=w.id and a.citizen_id=v.citizen_id),'[]'::jsonb),
    'previous_id',(select prior.id::text from private.competition_windows prior
      where prior.nation_id=w.nation_id and prior.kind=w.kind and prior.starts_at<w.starts_at
      order by prior.starts_at desc limit 1),
    'next_id',(select following.id::text from private.competition_windows following
      where following.nation_id=w.nation_id and following.kind=w.kind and following.starts_at>w.starts_at
        and following.starts_at<=statement_timestamp() order by following.starts_at limit 1))
  from event w join public.nations n on n.id=w.nation_id join public.worlds world on world.id=n.world_id;
$$;

create function public.get_s3_competitions(p_session uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
  with viewer as (select id,nation_id from public.citizens where id=private.current_citizen_id()),
  current_window as (
    select w.* from viewer v join private.competition_windows w on w.nation_id=v.nation_id
    where w.kind='fishing' and w.starts_at<=statement_timestamp() and w.ends_at>statement_timestamp()
    order by w.starts_at desc limit 1
  )
  select jsonb_build_object(
    'current',(select public.get_s3_competition(w.id) from current_window w),
    'personal',(select jsonb_build_object('joined',e.joined_at is not null,'score',e.score,
        'catch',private.competition_catch_json(e.catch_id),'rank',s.place,
        'attempts_used',(select count(*) from private.competition_fishing_casts a where a.window_id=w.id
          and a.citizen_id=v.id and a.cast_day=(statement_timestamp() at time zone 'UTC')::date))
      from current_window w left join private.competition_entries e on e.window_id=w.id and e.citizen_id=v.id
      left join lateral (select place from private.competition_standings(w) where citizen_id=v.id) s on true),
    'catch_result',(select case
        when a.session_id is null then case when e.joined_at<=flight.started_at then 'outside_slots' else 'before_entry' end
        when f.caught_at>=w.ends_at then 'deadline'
        when f.quality<85 then 'reeling'
        when private.fishing_competition_score(f.species_id,f.length_um) is null then 'unmeasured'
        when a.score is null then 'deadline'
        when e.catch_id=f.id then 'best' else 'counted' end
      from private.fishing_catches f join private.fishing_sessions flight on flight.id=f.session_id
      left join private.competition_fishing_casts a on a.session_id=f.session_id
      left join private.competition_windows w on w.id=a.window_id
      left join private.competition_entries e on e.window_id=coalesce(a.window_id,(select id from current_window)) and e.citizen_id=v.id
      where f.session_id=p_session and f.citizen_id=v.id),
    'records',coalesce((select jsonb_agg(jsonb_build_object('id',q.id::text,'name',q.holder->>'name',
        'citizen_id',q.citizen_id::text,'catch',private.competition_catch_json(q.catch_id)) order by q.species)
      from (select a.id,a.citizen_id,a.catch_id,s.name as species,identity.data as holder
        from private.national_fishing_records r join private.recognition a on a.catch_id=r.catch_id
        join public.fishing_species s on s.id=r.species_id
        cross join lateral (select private.s3_public_citizen(a.citizen_id,v.id) data offset 0) identity
        where r.nation_id=v.nation_id and identity.data is not null order by s.name limit 30) q),'[]'::jsonb),
    'history',coalesce((select jsonb_agg(private.competition_summary(q.event)||jsonb_build_object(
        'personal_rank',q.final_rank,'personal_score',case when q.final_rank is not null then q.score end) order by q.ends_at desc)
      from (select w as event,w.ends_at,e.final_rank,e.score from private.competition_windows w
        left join private.competition_entries e on e.window_id=w.id and e.citizen_id=v.id
        where w.nation_id=v.nation_id and w.kind='fishing' and w.ends_at<=statement_timestamp()
        order by w.ends_at desc limit 6) q),'[]'::jsonb)
  ) from viewer v;
$$;

-- The first event is the remainder of the current UTC week. Subsequent UTC
-- Mondays start a full week. No previous casts are eligible.
insert into private.competition_schedules(nation_id,kind,name,next_start,duration_days,daily_attempts,minimum_participants)
select n.id,'fishing','Aster Anglers’ Cup',date_trunc('week',now(),'UTC'),7,2,2
from public.nations n join public.worlds w on w.id=n.world_id where w.slug='aster';
select private.process_competitions();
select cron.schedule('sovereign-competition-windows','*/5 * * * *','select private.process_competitions();')
where not exists(select 1 from cron.job where jobname='sovereign-competition-windows');

revoke all on function private.schedule_competitions(),private.record_competition_cast(),
  private.fishing_measurement_bounds(bigint),private.fishing_competition_score(bigint,integer),private.record_competition_catch(),
  private.certify_competition(bigint),private.process_competitions(),private.s3_public_citizen(bigint,bigint),
  private.competition_summary(private.competition_windows),private.competition_standings(private.competition_windows),
  private.competition_catch_json(bigint),public.join_s3_competition(bigint,text),public.get_s3_competitions(uuid),
  public.get_s3_competition(bigint,integer) from public,anon,authenticated;
grant execute on function public.get_s3_competition(bigint,integer) to anon,authenticated;
grant execute on function public.join_s3_competition(bigint,text),public.get_s3_competitions(uuid) to authenticated;

-- S1 already recorded each broken national record. Its strict length increase
-- establishes the predecessor among those recorded awards, without inventing firsts.
alter table private.recognition add column previous_record_id bigint references private.recognition(id) on delete set null;
create index recognition_previous_record_idx on private.recognition(previous_record_id) where previous_record_id is not null;
with history as (
  select a.id,lag(a.id) over (partition by a.nation_id,f.species_id order by f.length_mm,a.id) as previous_id
  from private.recognition a join private.fishing_catches f on f.id=a.catch_id where a.category='records'
)
update private.recognition a set previous_record_id=h.previous_id from history h
where h.id=a.id and h.previous_id is not null;

create or replace function private.s1_fishing(p_catch private.fishing_catches) returns void
language plpgsql set search_path='' as $$
declare
  nation bigint;
  species public.fishing_species%rowtype;
  previous_award bigint;
begin
  if p_catch.length_mm is null then return; end if;
  select nation_id into nation from public.citizens where id=p_catch.citizen_id and status='active';
  if nation is null then return; end if;
  select * into strict species from public.fishing_species where id=p_catch.species_id;
  perform private.s1_award(p_catch.citizen_id,'species_'||species.code,'fishing',species.name||' discovered',
    'Landed and identified a '||species.name||'.',p_catch.caught_at,species.rarity='rare');

  if not p_catch.kept then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('national_fishing_record:'||nation||':'||species.id,0));
  select a.id into previous_award from private.national_fishing_records n
  join private.recognition a on a.catch_id=n.catch_id
  where n.nation_id=nation and n.species_id=species.id;
  insert into private.national_fishing_records(nation_id,species_id,catch_id,length_mm)
    values(nation,species.id,p_catch.id,p_catch.length_mm)
  on conflict (nation_id,species_id) do update set catch_id=excluded.catch_id,length_mm=excluded.length_mm
    where excluded.length_mm>national_fishing_records.length_mm;
  if found then
    perform private.s1_award(p_catch.citizen_id,'record_'||p_catch.id,'records',species.name||' length record',
      format('%s mm long, with a measured weight of %s g.',p_catch.length_mm,p_catch.weight_g),p_catch.caught_at,true,p_catch.id);
    update private.recognition set previous_record_id=previous_award where catch_id=p_catch.id and previous_award is not null;
  end if;
end $$;

create or replace function private.s1_award_json(p_award private.recognition) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',p_award.id::text,'category',p_award.category,'title',p_award.title,
    'detail',p_award.detail,'earned_at',p_award.earned_at,'business_id',p_award.business_id::text,
    'competition_id',p_award.competition_id::text,
    'current_record',exists(select 1 from private.national_fishing_records n where n.catch_id=p_award.catch_id));
$$;

create or replace function public.get_s1_accomplishment(p_id bigint) returns jsonb
language sql stable security definer set search_path='' as $$
  select private.s1_award_json(a)||(identity.data-'id')||jsonb_build_object('citizen_id',a.citizen_id::text,
    'world',world.name,'competition',case when w.id is not null then private.competition_summary(w) end,
    'score',e.score,'catch',private.competition_catch_json(coalesce(a.catch_id,e.catch_id)),
    'previous_record',case when prior_holder.data is not null then jsonb_build_object(
      'id',prior.id::text,'name',prior_holder.data->>'name','catch',private.competition_catch_json(prior.catch_id)) end)
  from private.recognition a join public.nations n on n.id=a.nation_id join public.worlds world on world.id=n.world_id
  cross join lateral (select private.s3_public_citizen(a.citizen_id,private.current_citizen_id()) data offset 0) identity
  left join private.competition_windows w on w.id=a.competition_id
  left join private.competition_entries e on e.window_id=w.id and e.citizen_id=a.citizen_id
  left join private.recognition prior on prior.id=a.previous_record_id
  left join lateral (select private.s3_public_citizen(prior.citizen_id,private.current_citizen_id()) data offset 0) prior_holder on true
  where a.id=p_id and identity.data is not null;
$$;
