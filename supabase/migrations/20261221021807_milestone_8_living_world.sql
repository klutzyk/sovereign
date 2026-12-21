-- Sovereign Milestone 8: a living, connected single-nation world.
-- Existing citizens, deeds, plots, businesses and orders are preserved and
-- deterministically placed. Browser roles mutate this model only through the
-- reviewed RPCs below.

create table public.regions (
  id bigint generated always as identity primary key,
  world_id bigint not null references public.worlds(id) on delete restrict,
  nation_id bigint not null references public.nations(id) on delete restrict,
  code text not null check (code ~ '^[a-z][a-z0-9_]{2,30}$'),
  name text not null check (char_length(name) between 3 and 60),
  identity text not null check (char_length(identity) between 3 and 80),
  description text not null check (char_length(description) between 20 and 320),
  visual_style text not null check (visual_style in ('capital','agricultural','forest','industrial','coastal')),
  map_x integer not null check (map_x between 0 and 100),
  map_y integer not null check (map_y between 0 and 100),
  landmark text not null,
  specialisations text[] not null,
  public_services text[] not null,
  created_at timestamptz not null default now(),
  unique (nation_id,code)
);
create index regions_world_idx on public.regions(world_id);

create table public.region_resources (
  region_id bigint not null references public.regions(id) on delete cascade,
  resource_id bigint not null references public.resources(id) on delete restrict,
  availability text not null check (availability in ('abundant','local','imported')),
  production_note text not null,
  primary key(region_id,resource_id)
);
create index region_resources_resource_idx on public.region_resources(resource_id);

create table public.region_connections (
  id bigint generated always as identity primary key,
  origin_region_id bigint not null references public.regions(id) on delete cascade,
  destination_region_id bigint not null references public.regions(id) on delete cascade,
  route_name text not null,
  distance_km integer not null check (distance_km between 1 and 500),
  public_minutes integer not null check (public_minutes between 1 and 60),
  vehicle_minutes integer not null check (vehicle_minutes between 1 and 60),
  cycle_minutes integer not null check (cycle_minutes between 1 and 120),
  public_cost_cents bigint not null check (public_cost_cents between 0 and 100000),
  vehicle_cost_cents bigint not null check (vehicle_cost_cents between 0 and 100000),
  methods text[] not null,
  improvement_level integer not null default 0 check (improvement_level between 0 and 3),
  check (origin_region_id < destination_region_id),
  unique(origin_region_id,destination_region_id)
);
create index region_connections_destination_idx on public.region_connections(destination_region_id);

create table public.citizen_locations (
  citizen_id bigint primary key references public.citizens(id) on delete cascade,
  current_region_id bigint not null references public.regions(id) on delete restrict,
  residence_region_id bigint not null references public.regions(id) on delete restrict,
  updated_at timestamptz not null default now()
);
create index citizen_locations_current_idx on public.citizen_locations(current_region_id);
create index citizen_locations_residence_idx on public.citizen_locations(residence_region_id);

create table public.travel_journeys (
  id bigint generated always as identity primary key,
  citizen_id bigint not null references public.citizens(id) on delete restrict,
  origin_region_id bigint not null references public.regions(id) on delete restrict,
  destination_region_id bigint not null references public.regions(id) on delete restrict,
  connection_id bigint not null references public.region_connections(id) on delete restrict,
  method text not null check (method in ('public_coach','bicycle','personal_vehicle')),
  vehicle_id bigint references public.citizen_vehicles(id) on delete restrict,
  cost_cents bigint not null check (cost_cents >= 0),
  duration_minutes integer not null check (duration_minutes between 1 and 120),
  status text not null default 'travelling' check (status in ('travelling','arrived','cancelled')),
  departed_at timestamptz not null default now(),
  arrives_at timestamptz not null,
  arrived_at timestamptz,
  transaction_id bigint unique references public.ledger_transactions(id) on delete restrict,
  check (origin_region_id <> destination_region_id),
  check ((method='personal_vehicle')=(vehicle_id is not null))
);
create unique index travel_one_active_citizen_idx on public.travel_journeys(citizen_id) where status='travelling';
create index travel_due_idx on public.travel_journeys(arrives_at,id) where status='travelling';
create index travel_history_idx on public.travel_journeys(citizen_id,departed_at desc);
create index travel_connection_idx on public.travel_journeys(connection_id);
create index travel_vehicle_idx on public.travel_journeys(vehicle_id) where vehicle_id is not null;

create table public.region_visits (
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  region_id bigint not null references public.regions(id) on delete cascade,
  first_visited_at timestamptz not null default now(),
  primary key(citizen_id,region_id)
);

create table public.shipments (
  id bigint generated always as identity primary key,
  citizen_id bigint not null references public.citizens(id) on delete restrict,
  origin_region_id bigint not null references public.regions(id) on delete restrict,
  destination_region_id bigint not null references public.regions(id) on delete restrict,
  source_inventory_id bigint not null references public.inventories(id) on delete restrict,
  destination_inventory_id bigint not null references public.inventories(id) on delete restrict,
  resource_id bigint not null references public.resources(id) on delete restrict,
  quantity bigint not null check (quantity > 0),
  method text not null check (method in ('system_freight','personal_vehicle')),
  vehicle_id bigint references public.citizen_vehicles(id) on delete restrict,
  cargo_capacity bigint not null check (cargo_capacity > 0),
  delivery_cost_cents bigint not null check (delivery_cost_cents >= 0),
  status text not null default 'in_transit' check (status in ('in_transit','delivered','cancelled')),
  created_at timestamptz not null default now(),
  arrives_at timestamptz not null,
  delivered_at timestamptz,
  transaction_id bigint not null unique references public.ledger_transactions(id) on delete restrict,
  check (origin_region_id <> destination_region_id),
  check (quantity <= cargo_capacity),
  check ((method='personal_vehicle')=(vehicle_id is not null))
);
create index shipments_due_idx on public.shipments(arrives_at,id) where status='in_transit';
create index shipments_citizen_history_idx on public.shipments(citizen_id,created_at desc);
create index shipments_origin_idx on public.shipments(origin_region_id);
create index shipments_destination_idx on public.shipments(destination_region_id);
create index shipments_source_inventory_idx on public.shipments(source_inventory_id);
create index shipments_destination_inventory_idx on public.shipments(destination_inventory_id);
create index shipments_resource_idx on public.shipments(resource_id);
create index shipments_vehicle_idx on public.shipments(vehicle_id) where vehicle_id is not null;

create table public.community_events (
  id bigint generated always as identity primary key,
  region_id bigint not null references public.regions(id) on delete restrict,
  organiser_citizen_id bigint not null references public.citizens(id) on delete restrict,
  event_type text not null check (event_type in ('local_market','art_exhibition','vehicle_showcase','home_exhibition','business_fair','community_festival')),
  title text not null check (char_length(title) between 4 and 80 and title !~ '[<>]'),
  description text not null check (char_length(description) between 12 and 400 and description !~ '[<>]'),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','open','ended','cancelled')),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '2 days')
);
create index community_events_region_time_idx on public.community_events(region_id,starts_at);
create index community_events_organiser_idx on public.community_events(organiser_citizen_id,created_at desc);

create table public.community_event_attendance (
  event_id bigint not null references public.community_events(id) on delete cascade,
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(event_id,citizen_id)
);
create index community_event_attendance_citizen_idx on public.community_event_attendance(citizen_id,joined_at desc);

create table public.public_projects (
  id bigint generated always as identity primary key,
  region_id bigint not null references public.regions(id) on delete restrict,
  code text not null unique,
  name text not null,
  description text not null,
  project_type text not null check (project_type in ('park','market_hall','transport','community_centre','industrial_infrastructure')),
  target_cents bigint not null check (target_cents > 0),
  citizen_funding_cents bigint not null default 0 check (citizen_funding_cents >= 0),
  government_funding_cents bigint not null default 0 check (government_funding_cents >= 0),
  status text not null default 'funding' check (status in ('funding','complete','cancelled')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check (citizen_funding_cents + government_funding_cents <= target_cents)
);
create index public_projects_region_idx on public.public_projects(region_id,status);

create table public.public_project_contributions (
  id bigint generated always as identity primary key,
  project_id bigint not null references public.public_projects(id) on delete restrict,
  citizen_id bigint references public.citizens(id) on delete restrict,
  contribution_type text not null check (contribution_type in ('citizen','government')),
  amount_cents bigint not null check (amount_cents > 0),
  transaction_id bigint not null unique references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  check ((contribution_type='citizen')=(citizen_id is not null))
);
create index public_project_contributions_project_idx on public.public_project_contributions(project_id,created_at desc);
create index public_project_contributions_citizen_idx on public.public_project_contributions(citizen_id) where citizen_id is not null;

alter table public.land_plots add column region_id bigint references public.regions(id) on delete restrict;
alter table public.businesses add column region_id bigint references public.regions(id) on delete restrict;
alter table public.home_catalog add column region_id bigint references public.regions(id) on delete restrict;
alter table public.market_orders add column origin_region_id bigint references public.regions(id) on delete restrict;
create index land_plots_region_idx on public.land_plots(region_id);
create index businesses_region_idx on public.businesses(region_id,status);
create index home_catalog_region_idx on public.home_catalog(region_id);
create index market_orders_region_book_idx on public.market_orders(origin_region_id,resource_id,status,unit_price_cents,created_at,id);

alter table public.regions enable row level security;
alter table public.region_resources enable row level security;
alter table public.region_connections enable row level security;
alter table public.citizen_locations enable row level security;
alter table public.travel_journeys enable row level security;
alter table public.region_visits enable row level security;
alter table public.shipments enable row level security;
alter table public.community_events enable row level security;
alter table public.community_event_attendance enable row level security;
alter table public.public_projects enable row level security;
alter table public.public_project_contributions enable row level security;

revoke all on public.regions,public.region_resources,public.region_connections,public.citizen_locations,
  public.travel_journeys,public.region_visits,public.shipments,public.community_events,
  public.community_event_attendance,public.public_projects,public.public_project_contributions from anon,authenticated;

insert into public.regions(world_id,nation_id,code,name,identity,description,visual_style,map_x,map_y,landmark,specialisations,public_services)
select n.world_id,n.id,v.code,v.name,v.identity,v.description,v.visual_style,v.map_x,v.map_y,v.landmark,v.specialisations,v.public_services
from public.nations n cross join (values
  ('aster_crown','Aster Crown','Capital city','The civic heart of Aster: ministries, professional careers, flagship shops and the nation''s busiest public square.','capital',50,42,'Assembly Spire',array['government','commerce','professional careers','luxury retail'],array['central station','civic hospital','national market']),
  ('willowmere','Willowmere','Agricultural valley','A broad river valley of orchards, grain fields and practical homes, supplying affordable food to every region.','agricultural',24,64,'Willowmere Windmill',array['farming','food production','affordable housing'],array['produce exchange','rural clinic','coach depot']),
  ('greenweald','Greenweald','Forest settlements','Timber villages beneath an old green canopy, known for forestry, carpentry and carefully managed natural resources.','forest',20,26,'Great Cedar',array['forestry','timber','furniture'],array['forestry school','trail network','community hall']),
  ('ironvale','Ironvale','Industrial highlands','Mineral-rich uplands where quarries, foundries and workshops turn raw stone and ore into national industry.','industrial',78,25,'Iron Arch Foundry',array['mining','manufacturing','industrial employment'],array['freight yard','technical college','workers clinic']),
  ('saltmere','Saltmere Coast','Coastal harbour','A bright working harbour connecting regional producers through warehousing, logistics and coastal homes.','coastal',81,68,'Tideglass Lighthouse',array['trade','logistics','coastal property'],array['public quay','ferry terminal','market pier'])
) as v(code,name,identity,description,visual_style,map_x,map_y,landmark,specialisations,public_services);

insert into public.region_resources(region_id,resource_id,availability,production_note)
select rg.id,r.id,x.availability,x.production_note
from public.regions rg
join (values
  ('willowmere','food','abundant','Fertile valley plots support dependable staple harvests.'),
  ('willowmere','fibre','local','Valley growers supply fibre for clothing and household goods.'),
  ('greenweald','wood','abundant','Managed forests make timber the region''s signature resource.'),
  ('greenweald','fibre','local','Woodland fibre supports textiles and furnishings.'),
  ('ironvale','stone','abundant','Highland quarries provide the nation''s strongest stone supply.'),
  ('ironvale','iron','local','Foundries refine local inputs into useful iron.'),
  ('saltmere','food','local','Coastal markets add seasonal food supply without infinite stock.'),
  ('saltmere','fibre','local','Harbour trade makes fibre easier to source here.'),
  ('aster_crown','food','imported','The capital depends on genuine regional trade for staple food.'),
  ('aster_crown','wood','imported','Capital workshops source timber from Greenweald.')
) x(region_code,resource_code,availability,production_note) on x.region_code=rg.code
join public.resources r on r.code=x.resource_code;

insert into public.region_connections(origin_region_id,destination_region_id,route_name,distance_km,public_minutes,vehicle_minutes,cycle_minutes,public_cost_cents,vehicle_cost_cents,methods)
select least(a.id,b.id),greatest(a.id,b.id),x.route_name,x.distance_km,x.public_minutes,x.vehicle_minutes,x.cycle_minutes,x.public_cost_cents,x.vehicle_cost_cents,array['public_coach','bicycle','personal_vehicle']::text[]
from public.nations n
join (values
 ('aster_crown','willowmere','Orchard Road',28,5,3,8,800::bigint,500::bigint),
 ('aster_crown','greenweald','Cedar Way',34,6,4,10,900::bigint,600::bigint),
 ('aster_crown','ironvale','Foundry Line',38,6,4,11,1000::bigint,700::bigint),
 ('aster_crown','saltmere','Coast Road',42,7,5,12,1100::bigint,800::bigint),
 ('willowmere','greenweald','Mill Track',24,5,3,7,700::bigint,450::bigint),
 ('ironvale','saltmere','Freight Pass',30,5,3,9,850::bigint,550::bigint)
) x(origin_code,destination_code,route_name,distance_km,public_minutes,vehicle_minutes,cycle_minutes,public_cost_cents,vehicle_cost_cents) on true
join public.regions a on a.nation_id=n.id and a.code=x.origin_code
join public.regions b on b.nation_id=n.id and b.code=x.destination_code;

-- Deterministic placement assumptions: starter and legacy civic assets begin in
-- Aster Crown; resource plots and their businesses move to their natural region.
update public.land_plots lp set region_id=rg.id
from public.regions rg
where rg.nation_id=lp.nation_id and rg.code=case
  when lp.terrain='farmland' or (select r.code from public.resources r where r.id=lp.resource_id)='food' then 'willowmere'
  when lp.terrain='forest' or (select r.code from public.resources r where r.id=lp.resource_id) in ('wood','fibre') then 'greenweald'
  when lp.terrain in ('industrial','mountain') or (select r.code from public.resources r where r.id=lp.resource_id) in ('stone','iron') then 'ironvale'
  when lp.terrain='river' then 'saltmere' else 'aster_crown' end;

update public.businesses b set region_id=coalesce((select lp.region_id from public.land_plots lp where lp.id=b.plot_id),rg.id)
from public.regions rg
where rg.nation_id=b.nation_id and rg.code=case b.business_type when 'farm' then 'willowmere' when 'fibre_farm' then 'willowmere' when 'timber' then 'greenweald' when 'furniture_maker' then 'greenweald' when 'quarry' then 'ironvale' when 'ironworks' then 'ironvale' else 'aster_crown' end;

update public.home_catalog hc set region_id=rg.id
from public.regions rg
where rg.code=case hc.code when 'garden_cottage' then 'greenweald' when 'family_home' then 'willowmere' when 'hilltop_villa' then 'saltmere' else 'aster_crown' end
and rg.nation_id=(select id from public.nations order by id limit 1);

insert into public.citizen_locations(citizen_id,current_region_id,residence_region_id)
select c.id,rg.id,rg.id from public.citizens c join public.regions rg on rg.nation_id=c.nation_id and rg.code='aster_crown';
update public.citizen_locations cl set residence_region_id=resolved.region_id,current_region_id=resolved.region_id,updated_at=now()
from (
  select c.id as citizen_id,coalesce(
    (select hc.region_id from public.rental_agreements ra join public.citizen_homes ch on ch.id=ra.citizen_home_id join public.home_catalog hc on hc.id=ch.home_catalog_id where ra.tenant_citizen_id=c.id and ra.is_primary and ra.status in ('active','delinquent')),
    (select hc.region_id from public.citizen_homes ch join public.home_catalog hc on hc.id=ch.home_catalog_id where ch.citizen_id=c.id and ch.is_primary),
    (select r.id from public.regions r where r.nation_id=c.nation_id and r.code='aster_crown')) as region_id
  from public.citizens c
) resolved where resolved.citizen_id=cl.citizen_id;
insert into public.region_visits(citizen_id,region_id)
select citizen_id,current_region_id from public.citizen_locations;

update public.market_orders mo set origin_region_id=coalesce(
  (select b.region_id from public.businesses b where b.id=mo.seller_business_id),
  (select cl.current_region_id from public.citizen_locations cl where cl.citizen_id=mo.seller_citizen_id),
  rg.id)
from public.regions rg where rg.nation_id=mo.nation_id and rg.code='aster_crown';

alter table public.land_plots alter column region_id set not null;
alter table public.businesses alter column region_id set not null;
alter table public.home_catalog alter column region_id set not null;
alter table public.market_orders alter column origin_region_id set not null;

create or replace function private.assign_business_region()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.region_id is null then
    select coalesce(lp.region_id,rg.id) into new.region_id
    from public.regions rg left join public.land_plots lp on lp.id=new.plot_id
    where rg.nation_id=new.nation_id and rg.code=case new.business_type when 'farm' then 'willowmere' when 'fibre_farm' then 'willowmere' when 'timber' then 'greenweald' when 'furniture_maker' then 'greenweald' when 'quarry' then 'ironvale' when 'ironworks' then 'ironvale' else 'aster_crown' end;
  end if;
  return new;
end $$;
revoke all on function private.assign_business_region() from public,anon,authenticated;
create trigger businesses_assign_region before insert on public.businesses for each row execute function private.assign_business_region();

create or replace function private.assign_market_region()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.origin_region_id is null then
    if new.seller_business_id is not null then select region_id into new.origin_region_id from public.businesses where id=new.seller_business_id;
    else select current_region_id into new.origin_region_id from public.citizen_locations where citizen_id=new.seller_citizen_id; end if;
  end if;
  return new;
end $$;
revoke all on function private.assign_market_region() from public,anon,authenticated;
create trigger market_orders_assign_region before insert on public.market_orders for each row execute function private.assign_market_region();

create or replace function private.create_citizen_location()
returns trigger language plpgsql security definer set search_path='' as $$
declare capital_id bigint;
begin
  select id into capital_id from public.regions where nation_id=new.nation_id and code='aster_crown';
  insert into public.citizen_locations(citizen_id,current_region_id,residence_region_id) values(new.id,capital_id,capital_id);
  insert into public.region_visits(citizen_id,region_id) values(new.id,capital_id);
  return new;
end $$;
revoke all on function private.create_citizen_location() from public,anon,authenticated;
create trigger citizens_create_location after insert on public.citizens for each row execute function private.create_citizen_location();

create or replace function private.sync_home_residence_region()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.is_primary then
    update public.citizen_locations cl set residence_region_id=hc.region_id,updated_at=now()
    from public.home_catalog hc where cl.citizen_id=new.citizen_id and hc.id=new.home_catalog_id;
  end if;
  return new;
end $$;
revoke all on function private.sync_home_residence_region() from public,anon,authenticated;
create trigger citizen_homes_sync_residence after insert or update of is_primary on public.citizen_homes for each row execute function private.sync_home_residence_region();

create or replace function private.sync_rental_residence_region()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.is_primary and new.status in ('active','delinquent') then
    update public.citizen_locations cl set residence_region_id=hc.region_id,updated_at=now()
    from public.citizen_homes ch join public.home_catalog hc on hc.id=ch.home_catalog_id
    where cl.citizen_id=new.tenant_citizen_id and ch.id=new.citizen_home_id;
  end if;
  return new;
end $$;
revoke all on function private.sync_rental_residence_region() from public,anon,authenticated;
create trigger rental_agreements_sync_residence after insert or update of is_primary,status on public.rental_agreements for each row execute function private.sync_rental_residence_region();

create or replace function private.complete_due_travel(p_as_of timestamptz default now(),p_citizen_id bigint default null)
returns integer language plpgsql security definer set search_path='' as $$
declare journey record; completed integer:=0; visit_count integer;
begin
  for journey in select * from public.travel_journeys where status='travelling' and arrives_at<=p_as_of and (p_citizen_id is null or citizen_id=p_citizen_id) order by id for update skip locked loop
    update public.citizen_locations set current_region_id=journey.destination_region_id,updated_at=p_as_of where citizen_id=journey.citizen_id;
    update public.travel_journeys set status='arrived',arrived_at=p_as_of where id=journey.id and status='travelling';
    insert into public.region_visits(citizen_id,region_id,first_visited_at) values(journey.citizen_id,journey.destination_region_id,p_as_of) on conflict do nothing;
    select count(*) into visit_count from public.region_visits where citizen_id=journey.citizen_id;
    perform private.award_achievement(journey.citizen_id,'first_journey','Beyond the Ward','Completed a first regional journey.','world',journey.id);
    if visit_count=(select count(*) from public.regions r join public.citizens c on c.nation_id=r.nation_id where c.id=journey.citizen_id) then
      perform private.award_achievement(journey.citizen_id,'all_regions','Aster Explorer','Visited all five regions of Aster.','world',journey.id);
    end if;
    completed:=completed+1;
  end loop;
  return completed;
end $$;
revoke all on function private.complete_due_travel(timestamptz,bigint) from public,anon,authenticated;

create or replace function public.begin_travel(p_destination_region_id bigint,p_method text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; location public.citizen_locations%rowtype; connection public.region_connections%rowtype; vehicle record; cost bigint; duration integer; buyer public.accounts%rowtype; treasury public.accounts%rowtype; transaction_id bigint; journey_id bigint; result jsonb;
begin
  action:=private.start_action('begin_travel',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  perform private.complete_due_travel(now(),me);
  select * into citizen from public.citizens where id=me and status='active'; if citizen.id is null then raise exception 'active citizen required'; end if;
  select * into location from public.citizen_locations where citizen_id=me for update; if location.citizen_id is null then raise exception 'citizen location is unavailable'; end if;
  if exists(select 1 from public.travel_journeys where citizen_id=me and status='travelling') then raise exception 'finish your current journey first'; end if;
  select * into connection from public.region_connections where (origin_region_id=location.current_region_id and destination_region_id=p_destination_region_id) or (destination_region_id=location.current_region_id and origin_region_id=p_destination_region_id);
  if connection.id is null then raise exception 'these regions do not have a direct travel connection'; end if;
  if p_method='public_coach' then cost:=greatest(200,connection.public_cost_cents-(connection.improvement_level*100)); duration:=greatest(2,connection.public_minutes-connection.improvement_level);
  elsif p_method='bicycle' then
    select cv.id,vc.category into vehicle from public.citizen_vehicles cv join public.vehicle_catalog vc on vc.id=cv.vehicle_catalog_id where cv.citizen_id=me and cv.is_active and vc.category='bicycle';
    if vehicle.id is null then raise exception 'select an owned bicycle as your active vehicle first'; end if; cost:=0; duration:=connection.cycle_minutes;
  elsif p_method='personal_vehicle' then
    select cv.id,vc.category,vc.tier into vehicle from public.citizen_vehicles cv join public.vehicle_catalog vc on vc.id=cv.vehicle_catalog_id where cv.citizen_id=me and cv.is_active and vc.category<>'bicycle';
    if vehicle.id is null then raise exception 'select an eligible owned vehicle first'; end if; cost:=connection.vehicle_cost_cents; duration:=greatest(2,connection.vehicle_minutes-case when vehicle.tier>=5 then 1 else 0 end);
  else raise exception 'unknown travel method'; end if;
  if cost>0 then
    select * into buyer from public.accounts where owner_citizen_id=me; select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury';
    perform 1 from public.accounts where id in(buyer.id,treasury.id) order by id for update; select * into buyer from public.accounts where id=buyer.id; select * into treasury from public.accounts where id=treasury.id;
    if buyer.balance_cents<cost then raise exception 'insufficient funds for this journey'; end if;
    update public.accounts set balance_cents=balance_cents-cost where id=buyer.id; update public.accounts set balance_cents=balance_cents+cost where id=treasury.id;
    transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'regional_travel','Regional travel fare','region_connection',connection.id,'travel:'||p_idempotency_key);
    insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,buyer.id,-cost,buyer.balance_cents-cost),(transaction_id,treasury.id,cost,treasury.balance_cents+cost);
  end if;
  insert into public.travel_journeys(citizen_id,origin_region_id,destination_region_id,connection_id,method,vehicle_id,cost_cents,duration_minutes,arrives_at,transaction_id)
  values(me,location.current_region_id,p_destination_region_id,connection.id,p_method,case when p_method='personal_vehicle' then vehicle.id end,cost,duration,now()+make_interval(mins=>duration),transaction_id) returning id into journey_id;
  result:=jsonb_build_object('journey_id',journey_id,'cost_cents',cost,'duration_minutes',duration,'arrives_at',now()+make_interval(mins=>duration)); return private.finish_action(request_id,result);
end $$;

create or replace function public.finish_travel(p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); completed integer; current_id bigint; result jsonb;
begin
  action:=private.start_action('finish_travel',p_idempotency_key,60); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  completed:=private.complete_due_travel(now(),me); select current_region_id into current_id from public.citizen_locations where citizen_id=me;
  if completed=0 and exists(select 1 from public.travel_journeys where citizen_id=me and status='travelling') then raise exception 'your journey has not arrived yet'; end if;
  result:=jsonb_build_object('completed',completed,'current_region_id',current_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.relocate_primary_residence(p_home_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); region_id bigint; result jsonb;
begin
  action:=private.start_action('relocate_primary_residence',p_idempotency_key,10); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select hc.region_id into region_id from public.citizen_homes ch join public.home_catalog hc on hc.id=ch.home_catalog_id where ch.id=p_home_id and (ch.citizen_id=me or exists(select 1 from public.rental_agreements ra where ra.citizen_home_id=ch.id and ra.tenant_citizen_id=me and ra.status in ('active','delinquent'))) and not exists(select 1 from public.property_listings pl where pl.citizen_home_id=ch.id and pl.status='open') and not exists(select 1 from public.rental_listings rl where rl.citizen_home_id=ch.id and rl.status='open');
  if region_id is null then raise exception 'owned or rented residence not found'; end if;
  update public.citizen_homes set is_primary=false where citizen_id=me; update public.rental_agreements set is_primary=false where tenant_citizen_id=me and status in ('active','delinquent');
  if exists(select 1 from public.citizen_homes where id=p_home_id and citizen_id=me) then update public.citizen_homes set is_primary=true where id=p_home_id; else update public.rental_agreements set is_primary=true where citizen_home_id=p_home_id and tenant_citizen_id=me and status in ('active','delinquent'); end if;
  update public.citizen_locations set residence_region_id=region_id,updated_at=now() where citizen_id=me;
  result:=jsonb_build_object('home_id',p_home_id,'residence_region_id',region_id); return private.finish_action(request_id,result);
end $$;

create or replace function private.complete_due_shipments(p_as_of timestamptz default now(),p_citizen_id bigint default null)
returns integer language plpgsql security definer set search_path='' as $$
declare shipment public.shipments%rowtype; destination public.inventories%rowtype; completed integer:=0;
begin
  for shipment in select * from public.shipments where status='in_transit' and arrives_at<=p_as_of and (p_citizen_id is null or citizen_id=p_citizen_id) order by id for update skip locked loop
    perform 1 from public.inventories where id in(shipment.source_inventory_id,shipment.destination_inventory_id) order by id for update;
    if not exists(select 1 from public.inventories where id=shipment.source_inventory_id and reserved_quantity>=shipment.quantity) then raise exception 'shipment reservation is inconsistent'; end if;
    update public.inventories set reserved_quantity=reserved_quantity-shipment.quantity,updated_at=p_as_of where id=shipment.source_inventory_id;
    update public.inventories set quantity=quantity+shipment.quantity,updated_at=p_as_of where id=shipment.destination_inventory_id returning * into destination;
    insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(destination.id,'shipment_delivery',shipment.quantity,destination.quantity,'shipment',shipment.id);
    update public.shipments set status='delivered',delivered_at=p_as_of where id=shipment.id and status='in_transit';
    perform private.award_achievement(shipment.citizen_id,'first_delivery','Across Aster','Completed a first regional goods delivery.','economy',shipment.id);
    completed:=completed+1;
  end loop; return completed;
end $$;
revoke all on function private.complete_due_shipments(timestamptz,bigint) from public,anon,authenticated;

create or replace function public.create_shipment(p_source_inventory_id bigint,p_destination_inventory_id bigint,p_quantity bigint,p_method text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; source public.inventories%rowtype; destination public.inventories%rowtype; origin_id bigint; destination_id bigint; connection public.region_connections%rowtype; vehicle record; capacity bigint; cost bigint; duration integer; payer public.accounts%rowtype; treasury public.accounts%rowtype; transaction_id bigint; shipment_id bigint; result jsonb;
begin
  action:=private.start_action('create_shipment',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_quantity<1 then raise exception 'shipment quantity must be positive'; end if; select * into citizen from public.citizens where id=me;
  select * into source from public.inventories where id=p_source_inventory_id and (owner_citizen_id=me or owner_business_id in(select id from public.businesses where owner_citizen_id=me)) for update;
  select * into destination from public.inventories where id=p_destination_inventory_id and resource_id=source.resource_id and (owner_citizen_id=me or owner_business_id in(select id from public.businesses where owner_citizen_id=me)) for update;
  if source.id is null or destination.id is null or source.id=destination.id then raise exception 'source and destination inventories must be distinct, compatible and controlled by you'; end if;
  select coalesce(b.region_id,cl.current_region_id) into origin_id from public.inventories i left join public.businesses b on b.id=i.owner_business_id left join public.citizen_locations cl on cl.citizen_id=i.owner_citizen_id where i.id=source.id;
  select coalesce(b.region_id,cl.current_region_id) into destination_id from public.inventories i left join public.businesses b on b.id=i.owner_business_id left join public.citizen_locations cl on cl.citizen_id=i.owner_citizen_id where i.id=destination.id;
  if origin_id=destination_id then raise exception 'shipments are for movement between regions'; end if;
  select * into connection from public.region_connections where (origin_region_id=origin_id and destination_region_id=destination_id) or (destination_region_id=origin_id and origin_region_id=destination_id); if connection.id is null then raise exception 'no direct freight connection exists'; end if;
  if p_method='system_freight' then capacity:=500; duration:=greatest(3,connection.public_minutes+2-connection.improvement_level); cost:=500+(connection.distance_km*p_quantity*8);
  elsif p_method='personal_vehicle' then
    select cv.id,vc.category,vc.tier into vehicle from public.citizen_vehicles cv join public.vehicle_catalog vc on vc.id=cv.vehicle_catalog_id where cv.citizen_id=me and cv.is_active and vc.category in ('compact','family','premium','sports','luxury'); if vehicle.id is null then raise exception 'select a cargo-capable active vehicle first'; end if;
    capacity:=case vehicle.category when 'compact' then 25 when 'family' then 60 when 'premium' then 45 when 'sports' then 12 else 80 end; duration:=greatest(2,connection.vehicle_minutes); cost:=connection.vehicle_cost_cents+(connection.distance_km*p_quantity*3);
  else raise exception 'unknown shipment method'; end if;
  if p_quantity>capacity then raise exception 'shipment exceeds cargo capacity'; end if; if source.quantity<p_quantity then raise exception 'insufficient available inventory'; end if;
  select * into payer from public.accounts where owner_citizen_id=me; select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury'; perform 1 from public.accounts where id in(payer.id,treasury.id) order by id for update; select * into payer from public.accounts where id=payer.id; select * into treasury from public.accounts where id=treasury.id; if payer.balance_cents<cost then raise exception 'insufficient funds for delivery'; end if;
  update public.inventories set quantity=quantity-p_quantity,reserved_quantity=reserved_quantity+p_quantity,updated_at=now() where id=source.id;
  update public.accounts set balance_cents=balance_cents-cost where id=payer.id; update public.accounts set balance_cents=balance_cents+cost where id=treasury.id;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'shipment_fee','Regional goods delivery','region_connection',connection.id,'shipment:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,payer.id,-cost,payer.balance_cents-cost),(transaction_id,treasury.id,cost,treasury.balance_cents+cost);
  insert into public.shipments(citizen_id,origin_region_id,destination_region_id,source_inventory_id,destination_inventory_id,resource_id,quantity,method,vehicle_id,cargo_capacity,delivery_cost_cents,arrives_at,transaction_id)
  values(me,origin_id,destination_id,source.id,destination.id,source.resource_id,p_quantity,p_method,case when p_method='personal_vehicle' then vehicle.id end,capacity,cost,now()+make_interval(mins=>duration),transaction_id) returning id into shipment_id;
  insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(source.id,'shipment_reservation',-p_quantity,source.quantity-p_quantity,'shipment',shipment_id);
  result:=jsonb_build_object('shipment_id',shipment_id,'cost_cents',cost,'cargo_capacity',capacity,'arrives_at',now()+make_interval(mins=>duration)); return private.finish_action(request_id,result);
end $$;

create or replace function public.finish_shipments(p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); completed integer; result jsonb;
begin action:=private.start_action('finish_shipments',p_idempotency_key,60); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint; completed:=private.complete_due_shipments(now(),me); result:=jsonb_build_object('completed',completed); return private.finish_action(request_id,result); end $$;

create or replace function public.create_community_event(p_region_id bigint,p_event_type text,p_title text,p_description text,p_starts_at timestamptz,p_ends_at timestamptz,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); event_id bigint; result jsonb;
begin
  action:=private.start_action('create_community_event',p_idempotency_key,3); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_starts_at<now()+interval '15 minutes' or p_starts_at>now()+interval '30 days' or p_ends_at<=p_starts_at or p_ends_at>p_starts_at+interval '2 days' then raise exception 'event must be scheduled 15 minutes to 30 days ahead and last no more than two days'; end if;
  if not exists(select 1 from public.regions r join public.citizens c on c.nation_id=r.nation_id where r.id=p_region_id and c.id=me) then raise exception 'region is unavailable'; end if;
  if exists(select 1 from public.community_events where organiser_citizen_id=me and status in ('scheduled','open') and starts_at>now()-interval '1 day') then raise exception 'finish your current announced event before creating another'; end if;
  insert into public.community_events(region_id,organiser_citizen_id,event_type,title,description,starts_at,ends_at) values(p_region_id,me,p_event_type,btrim(p_title),btrim(p_description),p_starts_at,p_ends_at) returning id into event_id;
  insert into public.community_event_attendance(event_id,citizen_id) values(event_id,me);
  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata) select c.world_id,c.nation_id,'community_event_announced','society','Local: '||btrim(p_title),'A citizen-organised regional event has been announced.',jsonb_build_object('community_event_id',event_id,'region_id',p_region_id) from public.citizens c where c.id=me;
  result:=jsonb_build_object('event_id',event_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.attend_community_event(p_event_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); event public.community_events%rowtype; result jsonb;
begin
  action:=private.start_action('attend_community_event',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into event from public.community_events where id=p_event_id and status in ('scheduled','open') and ends_at>now() for update; if event.id is null then raise exception 'event is unavailable'; end if;
  if not exists(select 1 from public.citizen_locations where citizen_id=me and current_region_id=event.region_id) then raise exception 'travel to the event region before attending'; end if;
  insert into public.community_event_attendance(event_id,citizen_id) values(event.id,me) on conflict do nothing;
  perform private.award_achievement(me,'community_guest','Neighbour About Town','Attended a genuine regional community event.','world',event.id);
  result:=jsonb_build_object('event_id',event.id,'attending',true); return private.finish_action(request_id,result);
end $$;

insert into public.public_projects(region_id,code,name,description,project_type,target_cents)
select r.id,r.code||'_founding_project',case r.code when 'aster_crown' then 'Civic Garden' when 'willowmere' then 'Valley Market Hall' when 'greenweald' then 'Woodland Community Hall' when 'ironvale' then 'Freight Yard Renewal' else 'Public Quay Shelter' end,
case r.code when 'aster_crown' then 'A public garden for exhibitions and civic gatherings.' when 'willowmere' then 'A covered market giving local produce more room to meet buyers.' when 'greenweald' then 'A shared hall for workshops, exhibitions and community events.' when 'ironvale' then 'A safer freight connection between the highlands and coast.' else 'A weatherproof public space beside the working harbour.' end,
case r.code when 'aster_crown' then 'park' when 'willowmere' then 'market_hall' when 'greenweald' then 'community_centre' when 'ironvale' then 'transport' else 'community_centre' end,250000
from public.regions r;

create or replace function public.contribute_to_project(p_project_id bigint,p_amount_cents bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; project public.public_projects%rowtype; payer public.accounts%rowtype; treasury public.accounts%rowtype; amount bigint; transaction_id bigint; contribution_id bigint; result jsonb;
begin
  action:=private.start_action('contribute_to_project',p_idempotency_key,12); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_amount_cents<100 or p_amount_cents>1000000 then raise exception 'contribution must be between 1 and 10,000 SC'; end if; select * into citizen from public.citizens where id=me;
  select * into project from public.public_projects where id=p_project_id and status='funding' for update; if project.id is null then raise exception 'project is not accepting contributions'; end if;
  if project.target_cents-project.citizen_funding_cents-project.government_funding_cents<=10000 then raise exception 'this project now requires a final presidential appropriation'; end if;
  amount:=least(p_amount_cents,project.target_cents-project.citizen_funding_cents-project.government_funding_cents-10000); if amount<=0 then raise exception 'project is already awaiting final appropriation'; end if;
  select * into payer from public.accounts where owner_citizen_id=me; select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury'; perform 1 from public.accounts where id in(payer.id,treasury.id) order by id for update; select * into payer from public.accounts where id=payer.id; select * into treasury from public.accounts where id=treasury.id; if payer.balance_cents<amount then raise exception 'insufficient funds for this voluntary contribution'; end if;
  update public.accounts set balance_cents=balance_cents-amount where id=payer.id; update public.accounts set balance_cents=balance_cents+amount where id=treasury.id;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'public_project_contribution','Voluntary public project contribution','public_project',project.id,'project-contribution:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,payer.id,-amount,payer.balance_cents-amount),(transaction_id,treasury.id,amount,treasury.balance_cents+amount);
  insert into public.public_project_contributions(project_id,citizen_id,contribution_type,amount_cents,transaction_id) values(project.id,me,'citizen',amount,transaction_id) returning id into contribution_id;
  update public.public_projects set citizen_funding_cents=citizen_funding_cents+amount where id=project.id;
  result:=jsonb_build_object('contribution_id',contribution_id,'amount_cents',amount); return private.finish_action(request_id,result);
end $$;

create or replace function public.fund_public_project(p_project_id bigint,p_amount_cents bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; project public.public_projects%rowtype; treasury public.accounts%rowtype; reserve public.accounts%rowtype; amount bigint; spend_amount bigint; transaction_id bigint; completed boolean:=false; result jsonb;
begin
  action:=private.start_action('fund_public_project',p_idempotency_key,6); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_amount_cents<10000 then raise exception 'government project funding must be at least 100 SC'; end if; select * into citizen from public.citizens where id=me;
  if not exists(select 1 from public.government_institutions where nation_id=citizen.nation_id and president_citizen_id=me and president_term_ends_at>now()) then raise exception 'only the serving president may authorise treasury project spending'; end if;
  select * into project from public.public_projects where id=p_project_id and status='funding' for update; if project.id is null then raise exception 'project is not accepting funding'; end if;
  amount:=least(p_amount_cents,project.target_cents-project.citizen_funding_cents-project.government_funding_cents); spend_amount:=amount+case when project.citizen_funding_cents+project.government_funding_cents+amount=project.target_cents then project.citizen_funding_cents else 0 end; select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury'; select * into reserve from public.accounts where nation_id=citizen.nation_id and account_type='founding_reserve'; perform 1 from public.accounts where id in(treasury.id,reserve.id) order by id for update; select * into treasury from public.accounts where id=treasury.id; select * into reserve from public.accounts where id=reserve.id; if treasury.balance_cents<spend_amount then raise exception 'treasury cannot cover this appropriation and its earmarked citizen funding'; end if;
  update public.accounts set balance_cents=balance_cents-spend_amount where id=treasury.id; update public.accounts set balance_cents=balance_cents+spend_amount where id=reserve.id;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'public_project_spending','Government public project expenditure','public_project',project.id,'project-government:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,treasury.id,-spend_amount,treasury.balance_cents-spend_amount),(transaction_id,reserve.id,spend_amount,reserve.balance_cents+spend_amount);
  insert into public.public_project_contributions(project_id,contribution_type,amount_cents,transaction_id) values(project.id,'government',amount,transaction_id);
  update public.public_projects set government_funding_cents=government_funding_cents+amount,status=case when citizen_funding_cents+government_funding_cents+amount=target_cents then 'complete' else status end,completed_at=case when citizen_funding_cents+government_funding_cents+amount=target_cents then now() end where id=project.id returning status='complete' into completed;
  if completed then
    if project.project_type='transport' then update public.region_connections set improvement_level=least(3,improvement_level+1) where origin_region_id=project.region_id or destination_region_id=project.region_id; end if;
    insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata) values(citizen.world_id,citizen.nation_id,'public_project_complete','government',project.name||' completed','A funded regional public project is now open.',jsonb_build_object('public_project_id',project.id,'region_id',project.region_id));
  end if;
  result:=jsonb_build_object('amount_cents',amount,'complete',completed); return private.finish_action(request_id,result);
end $$;

create or replace function public.get_geography_state()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; result jsonb;
begin
  if me is null then raise exception 'authentication required'; end if; select * into citizen from public.citizens where id=me;
  select jsonb_build_object(
    'location',(select jsonb_build_object('current_region_id',cl.current_region_id,'residence_region_id',cl.residence_region_id) from public.citizen_locations cl where cl.citizen_id=me),
    'active_journey',(select jsonb_build_object('id',j.id,'origin_region_id',j.origin_region_id,'destination_region_id',j.destination_region_id,'method',j.method,'cost_cents',j.cost_cents,'departed_at',j.departed_at,'arrives_at',j.arrives_at) from public.travel_journeys j where j.citizen_id=me and j.status='travelling'),
    'regions',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'code',r.code,'name',r.name,'identity',r.identity,'description',r.description,'visual_style',r.visual_style,'map_x',r.map_x,'map_y',r.map_y,'landmark',r.landmark,'specialisations',r.specialisations,'public_services',r.public_services,'resources',(select coalesce(jsonb_agg(jsonb_build_object('code',rs.code,'name',rs.name,'availability',rr.availability,'note',rr.production_note)),'[]'::jsonb) from public.region_resources rr join public.resources rs on rs.id=rr.resource_id where rr.region_id=r.id),'business_count',(select count(*) from public.businesses b where b.region_id=r.id and b.status='active'),'job_count',(select coalesce(sum(greatest(0,b.job_slots-(select count(*) from public.employment_contracts ec where ec.business_id=b.id and ec.status='active'))),0) from public.businesses b where b.region_id=r.id and b.status='active'),'property_count',(select count(*) from public.home_catalog hc where hc.region_id=r.id and hc.is_available),'market_count',(select count(*) from public.market_orders mo where mo.origin_region_id=r.id and mo.status='open')) order by r.id),'[]'::jsonb) from public.regions r where r.nation_id=citizen.nation_id),
    'connections',(select coalesce(jsonb_agg(to_jsonb(rc) order by rc.id),'[]'::jsonb) from public.region_connections rc join public.regions r on r.id=rc.origin_region_id where r.nation_id=citizen.nation_id),
    'businesses',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'business_type',b.business_type,'region_id',b.region_id,'wage_cents',b.wage_cents,'vacancies',greatest(0,b.job_slots-(select count(*) from public.employment_contracts ec where ec.business_id=b.id and ec.status='active'))) order by b.id),'[]'::jsonb) from public.businesses b where b.nation_id=citizen.nation_id and b.status='active'),
    'logistics_inventories',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'label',coalesce(b.name::text,'Personal inventory'),'region_id',coalesce(b.region_id,cl.current_region_id),'resource_id',i.resource_id,'resource_name',rs.name,'quantity',i.quantity,'reserved_quantity',i.reserved_quantity) order by coalesce(b.name::text,'Personal inventory'),rs.name),'[]'::jsonb) from public.inventories i join public.resources rs on rs.id=i.resource_id left join public.businesses b on b.id=i.owner_business_id left join public.citizen_locations cl on cl.citizen_id=i.owner_citizen_id where i.owner_citizen_id=me or b.owner_citizen_id=me),
    'properties',(select coalesce(jsonb_agg(jsonb_build_object('id',hc.id,'name',hc.name,'region_id',hc.region_id,'price_cents',hc.price_cents,'prestige',hc.prestige,'visual_style',hc.visual_style) order by hc.tier),'[]'::jsonb) from public.home_catalog hc where hc.is_available),
    'market_orders',(select coalesce(jsonb_agg(jsonb_build_object('id',mo.id,'region_id',mo.origin_region_id,'resource_name',rs.name,'remaining_quantity',mo.remaining_quantity,'unit_price_cents',mo.unit_price_cents) order by mo.unit_price_cents,mo.id),'[]'::jsonb) from public.market_orders mo join public.resources rs on rs.id=mo.resource_id where mo.nation_id=citizen.nation_id and mo.status='open'),
    'journey_history',(select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'origin_region_id',j.origin_region_id,'destination_region_id',j.destination_region_id,'method',j.method,'cost_cents',j.cost_cents,'departed_at',j.departed_at,'arrived_at',j.arrived_at) order by j.departed_at desc),'[]'::jsonb) from (select * from public.travel_journeys where citizen_id=me order by departed_at desc limit 12) j),
    'shipments',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'origin_region_id',s.origin_region_id,'destination_region_id',s.destination_region_id,'resource_name',rs.name,'quantity',s.quantity,'method',s.method,'delivery_cost_cents',s.delivery_cost_cents,'status',s.status,'created_at',s.created_at,'arrives_at',s.arrives_at,'delivered_at',s.delivered_at) order by s.created_at desc),'[]'::jsonb) from (select * from public.shipments where citizen_id=me order by created_at desc limit 20) s join public.resources rs on rs.id=s.resource_id),
    'events',(select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'region_id',e.region_id,'organiser_citizen_id',e.organiser_citizen_id,'organiser_name',cp.display_name,'event_type',e.event_type,'title',e.title,'description',e.description,'starts_at',e.starts_at,'ends_at',e.ends_at,'status',case when e.ends_at<=now() then 'ended' when e.starts_at<=now() then 'open' else e.status end,'attendance_count',(select count(*) from public.community_event_attendance a where a.event_id=e.id),'attending',exists(select 1 from public.community_event_attendance a where a.event_id=e.id and a.citizen_id=me)) order by e.starts_at),'[]'::jsonb) from public.community_events e join public.regions r on r.id=e.region_id join public.citizen_profiles cp on cp.citizen_id=e.organiser_citizen_id where r.nation_id=citizen.nation_id and e.status<>'cancelled' and e.ends_at>now()-interval '1 day'),
    'projects',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'region_id',p.region_id,'name',p.name,'description',p.description,'project_type',p.project_type,'target_cents',p.target_cents,'citizen_funding_cents',p.citizen_funding_cents,'government_funding_cents',p.government_funding_cents,'status',p.status,'completed_at',p.completed_at) order by p.id),'[]'::jsonb) from public.public_projects p join public.regions r on r.id=p.region_id where r.nation_id=citizen.nation_id)
  ) into result; return result;
end $$;

revoke execute on function public.begin_travel(bigint,text,text),public.finish_travel(text),public.relocate_primary_residence(bigint,text),public.create_shipment(bigint,bigint,bigint,text,text),public.finish_shipments(text),public.create_community_event(bigint,text,text,text,timestamptz,timestamptz,text),public.attend_community_event(bigint,text),public.contribute_to_project(bigint,bigint,text),public.fund_public_project(bigint,bigint,text),public.get_geography_state() from public,anon;
grant execute on function public.begin_travel(bigint,text,text),public.finish_travel(text),public.relocate_primary_residence(bigint,text),public.create_shipment(bigint,bigint,bigint,text,text),public.finish_shipments(text),public.create_community_event(bigint,text,text,text,timestamptz,timestamptz,text),public.attend_community_event(bigint,text),public.contribute_to_project(bigint,bigint,text),public.fund_public_project(bigint,bigint,text),public.get_geography_state() to authenticated;

select cron.schedule('sovereign-travel-arrivals','* * * * *','select private.complete_due_travel(now(),null);') where not exists(select 1 from cron.job where jobname='sovereign-travel-arrivals');
select cron.schedule('sovereign-shipment-arrivals','* * * * *','select private.complete_due_shipments(now(),null);') where not exists(select 1 from cron.job where jobname='sovereign-shipment-arrivals');

alter table public.citizen_achievements drop constraint citizen_achievements_source_type_check;
alter table public.citizen_achievements add constraint citizen_achievements_source_type_check check (source_type in ('citizenship','business','election','government','economy','lifestyle','social','career','world'));
