-- One canonical placement record keeps trade, gifts and rental cleanup in sync.
create table private.room_footprints (
  possession_catalog_id bigint primary key references public.possession_catalog(id) on delete restrict,
  width integer not null check (width between 1 and 4),
  depth integer not null check (depth between 1 and 2),
  surface text not null check (surface in ('floor','wall','rug'))
);

create function private.legacy_room_cell(p_slot text)
returns integer[] language sql immutable set search_path='' as $$
  select case p_slot
    when 'bed' then array[0,5] when 'sofa' then array[4,5] when 'table' then array[8,5]
    when 'lighting' then array[11,3] when 'wall' then array[5,0]
    when 'plant' then array[8,3] else array[1,3] end;
$$;

alter table public.home_furnishings add column room_x integer, add column room_y integer;
update public.home_furnishings
set room_x=(private.legacy_room_cell(slot_type))[1], room_y=(private.legacy_room_cell(slot_type))[2];
alter table public.home_furnishings
  alter column room_x set not null,
  alter column room_y set not null,
  add constraint home_furnishings_room_cell check (room_x between 0 and 13 and room_y between 0 and 8),
  drop constraint home_furnishings_pkey,
  add primary key (citizen_possession_id);
drop index public.home_furnishings_possession_idx;
alter table public.citizen_homes add column layout_revision integer not null default 0;

create table private.room_finishes (
  home_id bigint not null references public.citizen_homes(id) on delete cascade,
  resident_id bigint not null references public.citizens(id) on delete cascade,
  style_id text not null check (style_id in ('sunlit','sage','harbour','plum')),
  primary key (home_id,resident_id)
);
create index room_finishes_resident_idx on private.room_finishes(resident_id);
alter table private.room_finishes enable row level security;
alter table private.room_footprints enable row level security;
revoke all on private.room_finishes, private.room_footprints from public,anon,authenticated;

insert into public.possession_catalog(code,name,description,category,slot_type,price_cents,prestige,visual_style,is_available,edition_size,remaining_quantity) values
  ('oak_chair','Oak Dining Chair','A spindle-backed chair of local oak.','furniture','table',4800,1,'oak_chair',true,60,60),
  ('woven_rug','Willow Valley Rug','A flatwoven rug with a valley diamond border.','decoration','display',5600,1,'woven_rug',true,60,60),
  ('civic_bookshelf','Civic Bookshelf','Open shelves with room for well-used books.','furniture','display',15500,3,'civic_bookshelf',false,null,null),
  ('copper_pendant','Copper Pendant','A spun light shade in warm Greenweald copper tones.','decoration','wall',11500,2,'copper_pendant',false,null,null),
  ('linen_settee','Linen Settee','A compact upholstered seat with a single golden cushion.','furniture','sofa',19500,3,'linen_settee',false,null,null),
  ('painted_sideboard','Painted Sideboard','A quiet sage finish over a cabinet of pine.','furniture','display',17500,3,'painted_sideboard',false,null,null),
  ('clay_vase','Kiln Clay Vase','A small wheel-thrown vessel on a timber stand.','decoration','display',3200,1,'clay_vase',true,60,60),
  ('valley_tapestry','Valley Tapestry','A woven wall hanging depicting a stylised valley.','decoration','wall',12500,2,'valley_tapestry',false,null,null);

with definitions(item_code,width,depth,surface) as (values
  ('patchwork_bed',4,2,'floor'),('reading_lamp',1,1,'floor'),('pine_table',3,2,'floor'),
  ('green_sofa',4,2,'floor'),('window_plant',2,1,'floor'),('aster_print',3,1,'wall'),
  ('river_stone',1,1,'floor'),('meridian_watch',1,1,'floor'),('larkspur_brooch',1,1,'floor'),
  ('silverrun_canvas',4,1,'wall'),('foundry_compass',1,1,'floor'),('first_ball_programme',1,1,'floor'),
  ('solstice_cabinet',3,1,'floor'),('harbour_glass',1,1,'floor'),
  ('oak_chair',2,1,'floor'),('woven_rug',4,2,'rug'),('civic_bookshelf',3,1,'floor'),
  ('copper_pendant',2,1,'wall'),('linen_settee',3,2,'floor'),('painted_sideboard',3,1,'floor'),
  ('clay_vase',1,1,'floor'),('valley_tapestry',3,1,'wall')
)
insert into private.room_footprints(possession_catalog_id,width,depth,surface)
select pc.id,definitions.width,definitions.depth,definitions.surface
from definitions join public.possession_catalog pc on pc.code=definitions.item_code;

update public.possession_catalog set edition_size=120,remaining_quantity=120
where code in ('patchwork_bed','window_plant')
  and edition_size is null;

with recipes(item_code,business_type,quantity,minutes,cost) as (values
  ('oak_chair','furniture_maker',2,60,1400),('woven_rug','clothier',2,75,1800),
  ('civic_bookshelf','furniture_maker',1,90,2400),('copper_pendant','decorator',1,75,1700),
  ('linen_settee','furniture_maker',1,120,3000),('painted_sideboard','furniture_maker',1,90,2500),
  ('clay_vase','decorator',2,60,1200),('valley_tapestry','clothier',1,90,2000)
)
insert into public.consumer_recipes(code,business_type,possession_catalog_id,output_quantity,duration_minutes,operating_cost_cents)
select 'make_'||recipes.item_code,recipes.business_type,pc.id,quantity,minutes,cost
from recipes join public.possession_catalog pc on pc.code=recipes.item_code;

with inputs(item_code,resource_code,quantity) as (values
  ('oak_chair','wood',2),('woven_rug','fibre',3),('civic_bookshelf','wood',3),
  ('copper_pendant','iron',2),('linen_settee','wood',3),('linen_settee','fibre',3),
  ('painted_sideboard','wood',4),('clay_vase','stone',2),('valley_tapestry','fibre',4)
)
insert into public.consumer_recipe_inputs(recipe_id,resource_id,quantity)
select cr.id,r.id,inputs.quantity from inputs
join public.consumer_recipes cr on cr.code='make_'||inputs.item_code
join public.resources r on r.code=inputs.resource_code;

create function private.primary_room(p_resident bigint)
returns bigint language sql stable set search_path='' as $$
  select coalesce(
    (select citizen_home_id from public.rental_agreements where tenant_citizen_id=p_resident and is_primary and status in ('active','delinquent')),
    (select id from public.citizen_homes where citizen_id=p_resident and is_primary)
  );
$$;

create function private.room_projection(p_home bigint,p_resident bigint,p_editable boolean)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'home_id',ch.id,'name',hc.name,'location',hc.location,'tier',hc.tier,
    'revision',case when p_editable then ch.layout_revision else null end,
    'style_id',coalesce(rf.style_id,'sunlit'),
    'placements',coalesce((
      select jsonb_agg(jsonb_build_object(
        'instanceId',case when p_editable and hf.placed_by_citizen_id=p_resident
          then hf.citizen_possession_id::text else 'piece-'||hf.ordinal end,
        'assetId',pc.visual_style,'name',pc.name,'x',hf.room_x,'y',hf.room_y,
        'locked',not p_editable or hf.placed_by_citizen_id<>p_resident
      ) order by hf.ordinal)
      from (
        select h.*,row_number() over(order by room_y,room_x,citizen_possession_id) ordinal
        from public.home_furnishings h
        where h.citizen_home_id=p_home
          and (h.placed_by_citizen_id=p_resident or (p_editable and h.placed_by_citizen_id=ch.citizen_id))
      ) hf
      join public.citizen_possessions cp on cp.id=hf.citizen_possession_id
      join public.possession_catalog pc on pc.id=cp.possession_catalog_id
    ),'[]'::jsonb)
  )
  from public.citizen_homes ch
  join public.home_catalog hc on hc.id=ch.home_catalog_id
  left join private.room_finishes rf on rf.home_id=ch.id and rf.resident_id=p_resident
  where ch.id=p_home;
$$;

create function public.get_room_state(p_home_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me bigint:=private.current_citizen_id(); target bigint;
begin
  if me is null then raise exception 'authentication required'; end if;
  target:=coalesce(p_home_id,private.primary_room(me));
  if not exists (
    select 1 from public.citizen_homes ch where ch.id=target and (
      exists(select 1 from public.rental_agreements ra where ra.citizen_home_id=target and ra.tenant_citizen_id=me and ra.status in ('active','delinquent'))
      or (ch.citizen_id=me and not exists(select 1 from public.rental_agreements ra where ra.citizen_home_id=target and ra.status in ('active','delinquent')))
    )
  ) then return null; end if;
  return private.room_projection(target,me,true);
end $$;

create function public.save_room_layout(p_home_id bigint,p_expected_revision integer,p_style_id text,p_placements jsonb,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me bigint:=private.current_citizen_id();
  request jsonb;
  home public.citizen_homes%rowtype;
  occupancy public.rental_agreements%rowtype;
  tier integer;
  capacity integer;
  columns integer;
  rows integer;
  owned_count integer;
  submitted_ids bigint[];
begin
  if me is null then raise exception 'authentication required'; end if;
  request:=private.start_action('save_room_layout',p_idempotency_key,30);
  if (request->>'replay')::boolean then return request->'result'; end if;
  if p_style_id is null or p_style_id not in ('sunlit','sage','harbour','plum') then raise exception 'invalid room finish'; end if;
  if jsonb_typeof(p_placements) is distinct from 'array' or pg_column_size(p_placements)>8192 then raise exception 'invalid room layout'; end if;
  if jsonb_array_length(p_placements)>18 then raise exception 'room capacity exceeded'; end if;

  -- Agreement first, as used by termination. The deed lock serialises saves and
  -- prevents a property sale or rental acceptance from changing authority mid-save.
  select * into occupancy from public.rental_agreements
  where citizen_home_id=p_home_id and status in ('active','delinquent') for update;
  select * into home from public.citizen_homes where id=p_home_id for update;
  if home.id is null
    or (occupancy.id is not null and occupancy.tenant_citizen_id<>me)
    or (occupancy.id is null and (
      home.citizen_id<>me or exists(select 1 from public.rental_agreements where citizen_home_id=p_home_id and status in ('active','delinquent'))
    ))
    or exists(select 1 from public.property_listings where citizen_home_id=p_home_id and status='open')
    or exists(select 1 from public.rental_listings where citizen_home_id=p_home_id and status='open')
  then raise exception 'home not available for decoration'; end if;
  if home.layout_revision is distinct from p_expected_revision then raise exception 'room layout changed; reopen the editor'; end if;

  select hc.tier into tier from public.home_catalog hc where hc.id=home.home_catalog_id;
  columns:=case when tier>=3 then 14 when tier>=1 then 13 else 12 end;
  rows:=case when tier>=2 then 9 else 8 end;
  capacity:=case when tier>=4 then 18 when tier>=2 then 14 when tier>=1 then 11 else 9 end;
  if jsonb_array_length(p_placements)+(select count(*) from public.home_furnishings where citizen_home_id=p_home_id and placed_by_citizen_id<>me)>capacity
  then raise exception 'room capacity exceeded'; end if;
  if exists(select 1 from jsonb_array_elements(p_placements) item
    where coalesce(item->>'instanceId','') !~ '^[1-9][0-9]{0,17}$'
       or jsonb_typeof(item->'x') is distinct from 'number'
       or jsonb_typeof(item->'y') is distinct from 'number'
       or coalesce(item->>'x','') !~ '^[0-9]{1,2}$'
       or coalesce(item->>'y','') !~ '^[0-9]{1,2}$')
  then raise exception 'invalid placement coordinate or possession'; end if;
  select array_agg((item->>'instanceId')::bigint) into submitted_ids from jsonb_array_elements(p_placements) item;
  if (select count(distinct id) from unnest(submitted_ids) id)<>jsonb_array_length(p_placements)
  then raise exception 'duplicate furniture placement'; end if;

  -- Trade and gift actions lock these same canonical possession rows.
  perform 1 from public.citizen_possessions cp
  where cp.citizen_id=me and (cp.id=any(submitted_ids) or exists(
    select 1 from public.home_furnishings hf where hf.citizen_possession_id=cp.id and hf.citizen_home_id=p_home_id
  )) order by cp.id for update;
  select count(*) into owned_count
  from public.citizen_possessions cp
  join public.possession_catalog pc on pc.id=cp.possession_catalog_id
  join private.room_footprints f on f.possession_catalog_id=pc.id
  where cp.id=any(submitted_ids) and cp.citizen_id=me and pc.slot_type is not null;
  if owned_count<>jsonb_array_length(p_placements) then raise exception 'furnishing unavailable or not owned'; end if;
  if exists(select 1 from public.home_furnishings where citizen_possession_id=any(submitted_ids) and citizen_home_id<>p_home_id)
    or exists(select 1 from public.resale_listings where possession_id=any(submitted_ids) and status='open')
    or exists(select 1 from public.possession_gifts where possession_id=any(submitted_ids) and status='pending')
  then raise exception 'furnishing is placed elsewhere or awaiting transfer'; end if;

  if exists (
    select 1 from jsonb_array_elements(p_placements) item
    join public.citizen_possessions cp on cp.id=(item->>'instanceId')::bigint
    join public.possession_catalog pc on pc.id=cp.possession_catalog_id
    join private.room_footprints f on f.possession_catalog_id=pc.id
    where (item->>'x')::int+f.width>columns
       or (f.surface='wall' and (item->>'y')::int+f.depth>2)
       or (f.surface<>'wall' and ((item->>'y')::int<2 or (item->>'y')::int+f.depth>rows))
  ) then raise exception 'placement outside room bounds or surface'; end if;

  delete from public.home_furnishings where citizen_home_id=p_home_id and placed_by_citizen_id=me;
  insert into public.home_furnishings(citizen_home_id,slot_type,citizen_possession_id,placed_by_citizen_id,room_x,room_y)
  select p_home_id,pc.slot_type,cp.id,me,(item->>'x')::int,(item->>'y')::int
  from jsonb_array_elements(p_placements) item
  join public.citizen_possessions cp on cp.id=(item->>'instanceId')::bigint
  join public.possession_catalog pc on pc.id=cp.possession_catalog_id;
  if exists (
    with placed as (
      select hf.citizen_possession_id id,hf.placed_by_citizen_id resident,hf.room_x x,hf.room_y y,f.width,f.depth,f.surface
      from public.home_furnishings hf join public.citizen_possessions cp on cp.id=hf.citizen_possession_id
      join public.possession_catalog pc on pc.id=cp.possession_catalog_id
      join private.room_footprints f on f.possession_catalog_id=pc.id
      where hf.citizen_home_id=p_home_id
    )
    select 1 from placed a join placed b on a.id<b.id
    where (a.resident=me or b.resident=me) and a.surface<>'rug' and b.surface<>'rug'
      and a.x<b.x+b.width and b.x<a.x+a.width and a.y<b.y+b.depth and b.y<a.y+a.depth
  ) then raise exception 'furnishings overlap'; end if;

  insert into private.room_finishes(home_id,resident_id,style_id) values(p_home_id,me,p_style_id)
  on conflict (home_id,resident_id) do update set style_id=excluded.style_id;
  update public.citizen_homes set layout_revision=layout_revision+1 where id=p_home_id;
  if owned_count>0 then
    perform private.award_achievement(me,'first_room_layout','A Place to Call Home','Saved a room with an owned furnishing.','lifestyle',0);
  end if;
  return private.finish_action((request->>'request_id')::bigint,private.room_projection(p_home_id,me,true));
end $$;

create function private.room_tenancy_ended()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from private.room_finishes where home_id=new.citizen_home_id and resident_id=new.tenant_citizen_id;
  update public.citizen_homes set layout_revision=layout_revision+1 where id=new.citizen_home_id;
  return new;
end $$;

-- Older clients can still use their seven slot intents. Route them through the
-- same revision, ownership, transfer and collision checks as the editor.
create or replace function public.furnish_home(p_home_id bigint,p_slot_type text,p_citizen_possession_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me bigint:=private.current_citizen_id();
  request jsonb;
  current_room jsonb;
  placement jsonb;
  cell integer[]:=private.legacy_room_cell(p_slot_type);
begin
  request:=private.start_action('furnish_home',p_idempotency_key,30);
  if (request->>'replay')::boolean then return request->'result'; end if;
  current_room:=public.get_room_state(p_home_id);
  if current_room is null then raise exception 'home not available for decoration'; end if;
  if not exists(select 1 from public.citizen_possessions cp join public.possession_catalog pc on pc.id=cp.possession_catalog_id
    where cp.id=p_citizen_possession_id and cp.citizen_id=me and pc.slot_type=p_slot_type)
  then raise exception 'this item does not fit that space or is not owned'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('instanceId',citizen_possession_id::text,'x',room_x,'y',room_y)),'[]'::jsonb)
  into placement from public.home_furnishings
  where citizen_home_id=p_home_id and placed_by_citizen_id=me and citizen_possession_id<>p_citizen_possession_id
    and not (slot_type=p_slot_type and room_x=cell[1] and room_y=cell[2]);
  perform public.save_room_layout(p_home_id,(current_room->>'revision')::integer,current_room->>'style_id',
    placement||jsonb_build_array(jsonb_build_object('instanceId',p_citizen_possession_id::text,'x',cell[1],'y',cell[2])),
    'legacy-place-'||(request->>'request_id'));
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object(
    'home_id',p_home_id,'slot_type',p_slot_type,'possession_id',p_citizen_possession_id));
end $$;

create or replace function public.unfurnish_home(p_home_id bigint,p_slot_type text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me bigint:=private.current_citizen_id();
  request jsonb;
  current_room jsonb;
  placement jsonb;
  removed bigint;
begin
  request:=private.start_action('unfurnish_home',p_idempotency_key,30);
  if (request->>'replay')::boolean then return request->'result'; end if;
  current_room:=public.get_room_state(p_home_id);
  if current_room is null then raise exception 'home not available for decoration'; end if;
  select citizen_possession_id into removed from public.home_furnishings
  where citizen_home_id=p_home_id and placed_by_citizen_id=me and slot_type=p_slot_type
  order by placed_at,citizen_possession_id limit 1;
  if removed is null then raise exception 'no owned piece in that slot'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('instanceId',citizen_possession_id::text,'x',room_x,'y',room_y)),'[]'::jsonb)
  into placement from public.home_furnishings
  where citizen_home_id=p_home_id and placed_by_citizen_id=me and citizen_possession_id<>removed;
  perform public.save_room_layout(p_home_id,(current_room->>'revision')::integer,current_room->>'style_id',placement,
    'legacy-remove-'||(request->>'request_id'));
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object(
    'home_id',p_home_id,'slot_type',p_slot_type,'possession_id',removed));
end $$;
create trigger room_tenancy_ended after update of status on public.rental_agreements
for each row when (old.status in ('active','delinquent') and new.status='ended')
execute function private.room_tenancy_ended();

create function private.room_deed_transferred()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from public.home_furnishings where citizen_home_id=new.id;
  delete from private.room_finishes where home_id=new.id;
  new.layout_revision:=old.layout_revision+1;
  return new;
end $$;
create trigger room_deed_transferred before update of citizen_id on public.citizen_homes
for each row when (old.citizen_id is distinct from new.citizen_id)
execute function private.room_deed_transferred();

create or replace function public.list_property_for_sale(p_home_id bigint,p_asking_price_cents bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  request jsonb:=private.start_action('list_property_for_sale',p_idempotency_key,12);
  me bigint:=private.current_citizen_id();
  home public.citizen_homes%rowtype;
  listing_id bigint;
begin
  if (request->>'replay')::boolean then return request->'result'; end if;
  select * into home from public.citizen_homes where id=p_home_id for update;
  if home.id is null or home.citizen_id<>me then raise exception 'property not found or not owned by you'; end if;
  if home.is_primary then raise exception 'choose another primary residence before selling this property'; end if;
  if exists(select 1 from public.rental_agreements where citizen_home_id=home.id and status in ('active','delinquent'))
    then raise exception 'an occupied property cannot be sold'; end if;
  if exists(select 1 from public.rental_listings where citizen_home_id=home.id and status='open')
    then raise exception 'cancel the rental listing first'; end if;
  if exists(select 1 from public.home_catalog where id=home.home_catalog_id and price_cents=0)
    then raise exception 'starter accommodation is always available and cannot be sold'; end if;
  insert into public.property_listings(citizen_home_id,seller_citizen_id,asking_price_cents)
  values(home.id,me,p_asking_price_cents) returning id into listing_id;
  return private.finish_action((request->>'request_id')::bigint,jsonb_build_object(
    'listing_id',listing_id,'home_id',home.id,'asking_price_cents',p_asking_price_cents));
end $$;

alter function public.get_public_life_profile(bigint) rename to get_public_life_profile_px1a;
create function public.get_public_life_profile(p_citizen_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare profile jsonb;
begin
  profile:=public.get_public_life_profile_px1a(p_citizen_id);
  return profile||jsonb_build_object('room_layout',case when (profile->>'can_visit')::boolean
    then private.room_projection((profile#>>'{primary_home,id}')::bigint,p_citizen_id,false) else null end);
end $$;

alter function public.get_life_state() rename to get_life_state_px1a;
create function public.get_life_state()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare life jsonb:=public.get_life_state_px1a(); me bigint:=private.current_citizen_id(); goal jsonb;
begin
  goal:=jsonb_build_object(
    'code','first_room_layout','title','A Place to Call Home',
    'detail','Arrange and save your first furnished room.','target','life',
    'complete',exists(select 1 from public.citizen_achievements where citizen_id=me and achievement_code='first_room_layout')
  );
  return life||jsonb_build_object('room_layout',public.get_room_state(),'goals',(life->'goals')||jsonb_build_array(goal));
end $$;

revoke all on function private.legacy_room_cell(text),private.primary_room(bigint),private.room_projection(bigint,bigint,boolean),
  private.room_tenancy_ended(),private.room_deed_transferred() from public,anon,authenticated;
revoke all on function public.get_public_life_profile_px1a(bigint),public.get_life_state_px1a() from public,anon,authenticated;
revoke all on function public.get_public_life_profile(bigint),public.get_life_state(),public.get_room_state(bigint),
  public.save_room_layout(bigint,integer,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.get_public_life_profile(bigint),public.get_life_state(),public.get_room_state(bigint),
  public.save_room_layout(bigint,integer,text,jsonb,text) to authenticated;
