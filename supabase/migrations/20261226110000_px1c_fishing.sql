-- PX-1C fishing: server-selected outcomes, bounded extraction and permanent discovery.
create table public.fishing_species (
  id bigint generated always as identity primary key,
  code text not null unique check (code ~ '^[a-z][a-z0-9_]{2,40}$'),
  name text not null unique,
  rarity text not null check (rarity in ('common','uncommon','rare')),
  habitat_codes text[] not null check (cardinality(habitat_codes) between 1 and 2),
  description text not null,
  visual_style text not null,
  reel_pattern text[] not null check (cardinality(reel_pattern) between 2 and 4)
);

insert into public.fishing_species(code,name,rarity,habitat_codes,description,visual_style,reel_pattern) values
('crown_dace','Crown Dace','common',array['aster_crown'],'A quick silver river fish with a tiny gold brow mark.','dart silver gold',array['steady','left']),
('lantern_carp','Lantern Carp','uncommon',array['aster_crown','willowmere'],'Copper scales glow like city lanterns beneath dark water.','round copper gold',array['right','steady','left']),
('archive_eel','Archive Eel','rare',array['aster_crown'],'An ink-blue eel once said to shelter below the old records hall.','long ink lilac',array['left','right','right','steady']),
('willow_roach','Willow Roach','common',array['willowmere'],'Leaf-green fins let it vanish under the millpond canopy.','dart leaf gold',array['left','steady']),
('orchard_perch','Orchard Perch','uncommon',array['willowmere'],'A plump striped perch coloured like late-summer fruit.','spined orange umber',array['steady','right','left']),
('moonpond_bream','Moonpond Bream','rare',array['willowmere'],'Its broad pearl flank catches even the faintest moonlight.','round pearl cream',array['right','left','steady','right']),
('moss_minnow','Moss Minnow','common',array['greenweald'],'A small speckled fish that hovers beside moss-covered roots.','dart moss gold',array['steady','right']),
('fernfin_trout','Fernfin Trout','uncommon',array['greenweald'],'Crimson spots and tall green fins distinguish this forest trout.','spined green red',array['left','steady','right']),
('ghostroot_char','Ghostroot Char','rare',array['greenweald','ironvale'],'A pale, elusive char found where cold water passes ancient roots.','long pearl lilac',array['right','right','left','steady']),
('slate_gudgeon','Slate Gudgeon','common',array['ironvale'],'A sturdy bottom fish patterned like fractured highland stone.','round slate copper',array['left','steady']),
('ember_pike','Ember Pike','uncommon',array['ironvale'],'Long-jawed and swift, with orange fins against a charcoal back.','long charcoal orange',array['right','left','right']),
('redcrag_salmon','Redcrag Salmon','rare',array['ironvale'],'A powerful highland salmon bearing a red ridge along its spine.','spined silver red',array['left','right','steady','left']),
('salt_sprat','Salt Sprat','common',array['saltmere'],'A bright schooling fish with a sharp cobalt stripe.','dart silver blue',array['steady','left']),
('harbour_gurnard','Harbour Gurnard','uncommon',array['saltmere'],'Its fan-like coral fins appear to walk over the harbour floor.','winged coral gold',array['right','steady','right']),
('aster_ray','Aster Ray','rare',array['saltmere'],'A midnight ray scattered with pale stars, seen beyond the kelp line.','winged midnight cream',array['left','right','left','steady']);

create table private.fishing_sessions (
  id uuid primary key default gen_random_uuid(),
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  region_id bigint not null references public.regions(id) on delete restrict,
  spot_id text not null,
  species_id bigint not null references public.fishing_species(id) on delete restrict,
  status text not null check (status in ('bite','reeling','caught','settled','cancelled','expired')),
  reel_step integer not null default 0 check (reel_step between 0 and 4),
  quality integer not null default 100 check (quality between 0 and 100),
  new_discovery boolean,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  settled_at timestamptz,
  unique(citizen_id,id)
);
create unique index fishing_one_active_session_idx on private.fishing_sessions(citizen_id) where status in ('bite','reeling','caught');
create index fishing_sessions_expiry_idx on private.fishing_sessions(expires_at) where status in ('bite','reeling','caught');

create table private.fishing_discoveries (
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  species_id bigint not null references public.fishing_species(id) on delete restrict,
  first_discovered_at timestamptz not null default now(),
  primary key(citizen_id,species_id)
);

create table private.fishing_catches (
  id bigint generated always as identity primary key,
  session_id uuid not null unique references private.fishing_sessions(id) on delete restrict,
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  species_id bigint not null references public.fishing_species(id) on delete restrict,
  region_id bigint not null references public.regions(id) on delete restrict,
  quality integer not null check (quality between 0 and 100),
  kept boolean not null,
  caught_at timestamptz not null default now()
);
create index fishing_catches_citizen_day_idx on private.fishing_catches(citizen_id,caught_at desc);

create table private.fish_inventory (
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  species_id bigint not null references public.fishing_species(id) on delete restrict,
  quantity integer not null check (quantity >= 0),
  primary key(citizen_id,species_id)
);

create table private.fishing_preferences (
  citizen_id bigint primary key references public.citizens(id) on delete cascade,
  show_collection_publicly boolean not null default false
);

alter table public.fishing_species enable row level security;
alter table private.fishing_sessions enable row level security;
alter table private.fishing_discoveries enable row level security;
alter table private.fishing_catches enable row level security;
alter table private.fish_inventory enable row level security;
alter table private.fishing_preferences enable row level security;
revoke all on public.fishing_species from public,anon,authenticated;
revoke all on private.fishing_sessions,private.fishing_discoveries,private.fishing_catches,private.fish_inventory,private.fishing_preferences from public,anon,authenticated;

create function private.fishing_spots(p_region text) returns text[]
language sql immutable set search_path='' as $$
  select case p_region
    when 'aster_crown' then array['reeds','arch','wall']
    when 'willowmere' then array['lilies','mill','willow']
    when 'greenweald' then array['root','run','pool']
    when 'ironvale' then array['shelf','inlet','dam']
    when 'saltmere' then array['kelp','channel','piles']
    else array[]::text[] end
$$;

create function private.expire_fishing_session(p_citizen_id bigint) returns void
language plpgsql security definer set search_path='' as $$
begin
  update private.fishing_sessions set status='expired',settled_at=now()
  where citizen_id=p_citizen_id and status in ('bite','reeling','caught') and expires_at<=now();
end $$;

create function public.get_fishing_state() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_me bigint:=private.current_citizen_id(); v_region text; v_session private.fishing_sessions%rowtype;
begin
  if v_me is null then return null; end if;
  select r.code into v_region from public.citizen_locations l join public.regions r on r.id=l.current_region_id where l.citizen_id=v_me;
  select * into v_session from private.fishing_sessions where citizen_id=v_me and status in ('bite','reeling','caught') and expires_at>now();
  return jsonb_build_object(
    'current_region',v_region,
    'active_journey',exists(select 1 from public.travel_journeys where citizen_id=v_me and status='travelling'),
    'kept_today',(select count(*) from private.fishing_catches where citizen_id=v_me and kept and caught_at>=(now() at time zone 'UTC')::date at time zone 'UTC'),
    'daily_keep_limit',6,
    'show_collection_publicly',coalesce((select show_collection_publicly from private.fishing_preferences where citizen_id=v_me),false),
    'session',case when v_session.id is null then null else jsonb_build_object(
      'id',v_session.id,'location_id',v_region,'spot_id',v_session.spot_id,'status',v_session.status,
      'step',v_session.reel_step,'quality',v_session.quality,
      'cue',case when v_session.status='reeling' then (select reel_pattern[v_session.reel_step+1] from public.fishing_species where id=v_session.species_id) end,
      'catch',case when v_session.status='caught' then (select jsonb_build_object('species_id',s.code,'new_discovery',v_session.new_discovery,
        'can_keep',(select count(*)<6 from private.fishing_catches c where c.citizen_id=v_me and c.kept and c.caught_at>=(now() at time zone 'UTC')::date at time zone 'UTC')) from public.fishing_species s where s.id=v_session.species_id) end
    ) end,
    'collection',coalesce((select jsonb_agg(jsonb_build_object('species_id',s.code,'first_discovered_at',d.first_discovered_at,
      'catches',(select count(*) from private.fishing_catches c where c.citizen_id=v_me and c.species_id=s.id),
      'kept',(select count(*) from private.fishing_catches c where c.citizen_id=v_me and c.species_id=s.id and c.kept),
      'best_quality',coalesce((select max(c.quality) from private.fishing_catches c where c.citizen_id=v_me and c.species_id=s.id),0)) order by d.first_discovered_at)
      from private.fishing_discoveries d join public.fishing_species s on s.id=d.species_id where d.citizen_id=v_me),'[]'::jsonb)
  );
end $$;

create function public.begin_fishing(p_spot_id text,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id(); v_region public.regions%rowtype; v_species bigint; v_rarity text;
begin
  v_action:=private.start_action('begin_fishing',p_idempotency_key,6);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  perform private.expire_fishing_session(v_me);
  if exists(select 1 from public.travel_journeys where citizen_id=v_me and status='travelling') then raise exception 'Arrive before fishing'; end if;
  if exists(select 1 from private.fishing_sessions where citizen_id=v_me and status in ('bite','reeling','caught')) then raise exception 'Finish the active fishing session first'; end if;
  select r.* into v_region from public.citizen_locations l join public.regions r on r.id=l.current_region_id where l.citizen_id=v_me for share of r;
  if v_region.id is null or not p_spot_id=any(private.fishing_spots(v_region.code)) then raise exception 'That fishing spot is unavailable here'; end if;
  v_rarity:=case when random()<0.58 then 'common' when random()<0.72 then 'uncommon' else 'rare' end;
  select id into v_species from public.fishing_species where rarity=v_rarity and v_region.code=any(habitat_codes) order by md5(gen_random_uuid()::text||code) limit 1;
  insert into private.fishing_sessions(citizen_id,region_id,spot_id,species_id,status,expires_at) values(v_me,v_region.id,p_spot_id,v_species,'bite',now()+interval '10 minutes');
  return private.finish_action((v_action->>'request_id')::bigint,public.get_fishing_state());
end $$;

create function public.hook_fish(p_session_id uuid,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id(); v_session private.fishing_sessions%rowtype;
begin
  v_action:=private.start_action('hook_fish',p_idempotency_key,12); if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  select * into v_session from private.fishing_sessions where citizen_id=v_me and id=p_session_id for update;
  if v_session.id is null or v_session.status<>'bite' or v_session.expires_at<=now() then raise exception 'The bite is no longer available'; end if;
  update private.fishing_sessions set status='reeling' where id=v_session.id;
  return private.finish_action((v_action->>'request_id')::bigint,public.get_fishing_state());
end $$;

create function public.reel_fish(p_session_id uuid,p_choice text,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id(); v_session private.fishing_sessions%rowtype; v_pattern text[]; v_expected text; v_next integer; v_region text;
begin
  v_action:=private.start_action('reel_fish',p_idempotency_key,20); if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  if p_choice not in ('ease','hold','lift') then raise exception 'Invalid reeling decision'; end if;
  select * into v_session from private.fishing_sessions where citizen_id=v_me and id=p_session_id for update;
  if v_session.id is null or v_session.status<>'reeling' or v_session.expires_at<=now() then raise exception 'Fishing session is not ready to reel'; end if;
  select reel_pattern into v_pattern from public.fishing_species where id=v_session.species_id;
  v_expected:=case v_pattern[v_session.reel_step+1] when 'left' then 'ease' when 'steady' then 'hold' else 'lift' end;
  v_next:=v_session.reel_step+1;
  update private.fishing_sessions set reel_step=v_next,quality=greatest(40,quality-case when p_choice=v_expected then 0 else 15 end),
    status=case when v_next>=cardinality(v_pattern) then 'caught' else 'reeling' end,
    new_discovery=case when v_next>=cardinality(v_pattern) then not exists(select 1 from private.fishing_discoveries where citizen_id=v_me and species_id=v_session.species_id) else new_discovery end
  where id=v_session.id;
  if v_next>=cardinality(v_pattern) then
    insert into private.fishing_discoveries(citizen_id,species_id) values(v_me,v_session.species_id) on conflict do nothing;
    perform private.award_achievement(v_me,'fishing_first_discovery','First water discovery','Identified a fish in Aster''s waters.','world',0);
    select code into v_region from public.regions where id=v_session.region_id;
    if (select count(*) from public.fishing_species where v_region=any(habitat_codes)) =
       (select count(*) from private.fishing_discoveries d join public.fishing_species s on s.id=d.species_id where d.citizen_id=v_me and v_region=any(s.habitat_codes)) then
      perform private.award_achievement(v_me,'fishing_region_'||v_region,'Regional water naturalist','Discovered every recorded species in '||(select name from public.regions where id=v_session.region_id)||'.','world',0);
    end if;
  end if;
  return private.finish_action((v_action->>'request_id')::bigint,public.get_fishing_state());
end $$;

create function public.settle_fishing(p_session_id uuid,p_keep boolean,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id(); v_session private.fishing_sessions%rowtype; v_kept integer;
begin
  v_action:=private.start_action('settle_fishing',p_idempotency_key,10); if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  select * into v_session from private.fishing_sessions where citizen_id=v_me and id=p_session_id for update;
  if v_session.id is null or v_session.status<>'caught' or v_session.expires_at<=now() then raise exception 'Catch is unavailable for settlement'; end if;
  select count(*) into v_kept from private.fishing_catches where citizen_id=v_me and kept and caught_at>=(now() at time zone 'UTC')::date at time zone 'UTC';
  if p_keep and v_kept>=6 then raise exception 'Today''s six economic catches are already kept; release this practice catch'; end if;
  insert into private.fishing_catches(session_id,citizen_id,species_id,region_id,quality,kept) values(v_session.id,v_me,v_session.species_id,v_session.region_id,v_session.quality,p_keep);
  if p_keep then insert into private.fish_inventory as i(citizen_id,species_id,quantity) values(v_me,v_session.species_id,1) on conflict(citizen_id,species_id) do update set quantity=i.quantity+1; end if;
  update private.fishing_sessions set status='settled',settled_at=now() where id=v_session.id;
  return private.finish_action((v_action->>'request_id')::bigint,public.get_fishing_state());
end $$;

create function public.cancel_fishing(p_session_id uuid,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id();
begin
  v_action:=private.start_action('cancel_fishing',p_idempotency_key,8); if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  update private.fishing_sessions set status='cancelled',settled_at=now() where citizen_id=v_me and id=p_session_id and status in ('bite','reeling');
  if not found then raise exception 'Fishing session cannot be cancelled'; end if;
  return private.finish_action((v_action->>'request_id')::bigint,public.get_fishing_state());
end $$;

create function public.set_fishing_collection_visibility(p_visible boolean,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id();
begin
  v_action:=private.start_action('set_fishing_collection_visibility',p_idempotency_key,6); if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  insert into private.fishing_preferences(citizen_id,show_collection_publicly) values(v_me,p_visible) on conflict(citizen_id) do update set show_collection_publicly=excluded.show_collection_publicly;
  return private.finish_action((v_action->>'request_id')::bigint,public.get_fishing_state());
end $$;

create function public.get_public_fishing_collection(p_citizen_id bigint) returns jsonb
language sql stable security definer set search_path='' as $$
  select case when coalesce((select show_collection_publicly from private.fishing_preferences where citizen_id=p_citizen_id),false)
    then coalesce((select jsonb_agg(jsonb_build_object('species_id',s.code,'name',s.name,'rarity',s.rarity)) from private.fishing_discoveries d join public.fishing_species s on s.id=d.species_id where d.citizen_id=p_citizen_id),'[]'::jsonb)
    else null end
$$;

revoke execute on function private.fishing_spots(text),private.expire_fishing_session(bigint),public.get_fishing_state(),public.begin_fishing(text,text),public.hook_fish(uuid,text),public.reel_fish(uuid,text,text),public.settle_fishing(uuid,boolean,text),public.cancel_fishing(uuid,text),public.set_fishing_collection_visibility(boolean,text),public.get_public_fishing_collection(bigint) from public,anon,authenticated;
grant execute on function public.get_fishing_state(),public.begin_fishing(text,text),public.hook_fish(uuid,text),public.reel_fish(uuid,text,text),public.settle_fishing(uuid,boolean,text),public.cancel_fishing(uuid,text),public.set_fishing_collection_visibility(boolean,text),public.get_public_fishing_collection(bigint) to authenticated;
