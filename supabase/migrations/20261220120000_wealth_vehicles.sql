-- Milestone 7, slice 1: persistent vehicle ownership, finite dealership stock,
-- privacy-aware garages, active vehicles, and citizen-to-citizen resale.

alter table public.citizen_profiles
  add column show_vehicles_publicly boolean not null default true;

create table public.vehicle_catalog (
  id bigint generated always as identity primary key,
  code text not null unique check (code ~ '^[a-z0-9_]{3,40}$'),
  name text not null check (char_length(name) between 3 and 80),
  description text not null check (char_length(description) between 12 and 280),
  category text not null check (category in ('bicycle','scooter','compact','family','premium','sports','luxury')),
  tier integer not null check (tier between 1 and 7),
  price_cents bigint not null check (price_cents between 100 and 100000000),
  prestige integer not null check (prestige between 0 and 100),
  visual_style text not null check (visual_style ~ '^[a-z0-9_]{3,40}$'),
  edition_size integer not null check (edition_size between 1 and 10000),
  is_available boolean not null default true,
  unique (tier),
  unique (category)
);

create table public.vehicle_dealership_stock (
  nation_id bigint not null references public.nations(id) on delete restrict,
  vehicle_catalog_id bigint not null references public.vehicle_catalog(id) on delete restrict,
  remaining_quantity integer not null check (remaining_quantity>=0),
  updated_at timestamptz not null default now(),
  primary key (nation_id,vehicle_catalog_id)
);
create index vehicle_dealership_stock_catalog_idx on public.vehicle_dealership_stock(vehicle_catalog_id);

create table public.citizen_vehicles (
  id bigint generated always as identity primary key,
  citizen_id bigint not null references public.citizens(id) on delete restrict,
  vehicle_catalog_id bigint not null references public.vehicle_catalog(id) on delete restrict,
  is_active boolean not null default false,
  acquisition_type text not null check (acquisition_type in ('dealership','resale')),
  acquired_at timestamptz not null default now(),
  unique (citizen_id,vehicle_catalog_id)
);
create unique index citizen_vehicles_one_active_idx on public.citizen_vehicles(citizen_id) where is_active;
create index citizen_vehicles_catalog_idx on public.citizen_vehicles(vehicle_catalog_id);

create table public.vehicle_resale_listings (
  id bigint generated always as identity primary key,
  vehicle_id bigint not null references public.citizen_vehicles(id) on delete restrict,
  seller_citizen_id bigint not null references public.citizens(id) on delete restrict,
  buyer_citizen_id bigint references public.citizens(id) on delete restrict,
  price_cents bigint not null check (price_cents between 10000 and 100000000),
  status text not null default 'open' check (status in ('open','sold','cancelled')),
  transaction_id bigint unique references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index vehicle_resale_one_open_vehicle_idx on public.vehicle_resale_listings(vehicle_id) where status='open';
create index vehicle_resale_open_idx on public.vehicle_resale_listings(created_at desc) where status='open';
create index vehicle_resale_seller_idx on public.vehicle_resale_listings(seller_citizen_id,created_at desc);
create index vehicle_resale_buyer_idx on public.vehicle_resale_listings(buyer_citizen_id,created_at desc) where buyer_citizen_id is not null;

create table public.vehicle_sales (
  id bigint generated always as identity primary key,
  vehicle_id bigint not null references public.citizen_vehicles(id) on delete restrict,
  seller_citizen_id bigint references public.citizens(id) on delete restrict,
  buyer_citizen_id bigint not null references public.citizens(id) on delete restrict,
  sale_type text not null check (sale_type in ('dealership','resale')),
  gross_cents bigint not null check (gross_cents>0),
  tax_cents bigint not null check (tax_cents>=0 and tax_cents<=gross_cents),
  transaction_id bigint not null unique references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  check ((sale_type='dealership' and seller_citizen_id is null) or (sale_type='resale' and seller_citizen_id is not null))
);
create index vehicle_sales_vehicle_idx on public.vehicle_sales(vehicle_id,created_at desc);
create index vehicle_sales_buyer_idx on public.vehicle_sales(buyer_citizen_id,created_at desc);
create index vehicle_sales_seller_idx on public.vehicle_sales(seller_citizen_id,created_at desc) where seller_citizen_id is not null;

alter table public.vehicle_catalog enable row level security;
alter table public.vehicle_dealership_stock enable row level security;
alter table public.citizen_vehicles enable row level security;
alter table public.vehicle_resale_listings enable row level security;
alter table public.vehicle_sales enable row level security;

revoke all on public.vehicle_catalog,public.vehicle_dealership_stock,public.citizen_vehicles,
  public.vehicle_resale_listings,public.vehicle_sales from anon,authenticated;

with vehicle_data(code,name,description,category,tier,price_cents,prestige,visual_style,edition_size) as (values
  ('aster_pedal_1','Aster Pedal No. 1','A bright steel city bicycle built for errands, park paths and an honest first set of wheels.','bicycle',1,35000::bigint,4,'aster_pedal',40),
  ('wren_city_scooter','Wren City Scooter','A nimble enclosed scooter with a cheerful copper nose and room for a market bag.','scooter',2,160000::bigint,9,'wren_scooter',25),
  ('morrow_c2','Morrow C2 Compact','A tidy two-door city car designed for narrow streets and everyday independence.','compact',3,600000::bigint,18,'morrow_compact',16),
  ('hearthline_estate','Hearthline Estate','A calm, roomy family car made for shared journeys and a life that is getting bigger.','family',4,1250000::bigint,30,'hearthline_family',10),
  ('vesper_regent','Vesper Regent','A quiet premium sedan with deep green coachwork and a hand-finished civic crest.','premium',5,2800000::bigint,48,'vesper_regent',6),
  ('kestrel_sprint','Kestrel Sprint','A low, vivid sports coupé whose swept silhouette makes every arrival feel like an occasion.','sports',6,6500000::bigint,70,'kestrel_sprint',3),
  ('auric_solenne','Auric Solenne','A limited grand touring car in pearl and brass, made as a moving piece of Aster design.','luxury',7,14000000::bigint,95,'auric_solenne',2)
)
insert into public.vehicle_catalog(code,name,description,category,tier,price_cents,prestige,visual_style,edition_size)
select code,name,description,category,tier,price_cents,prestige,visual_style,edition_size from vehicle_data;

insert into public.vehicle_dealership_stock(nation_id,vehicle_catalog_id,remaining_quantity)
select n.id,vc.id,vc.edition_size from public.nations n cross join public.vehicle_catalog vc;

create or replace function public.purchase_vehicle(p_vehicle_catalog_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype;
  catalog public.vehicle_catalog%rowtype; stock public.vehicle_dealership_stock%rowtype;
  buyer public.accounts%rowtype; treasury public.accounts%rowtype; transaction_id bigint; vehicle_id bigint; result jsonb;
begin
  action:=private.start_action('purchase_vehicle',p_idempotency_key,12);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen from public.citizens where id=me and status='active';
  if citizen.id is null then raise exception 'active citizen required'; end if;
  select * into catalog from public.vehicle_catalog where id=p_vehicle_catalog_id and is_available;
  if catalog.id is null then raise exception 'vehicle is unavailable'; end if;
  if exists(select 1 from public.citizen_vehicles where citizen_id=me and vehicle_catalog_id=catalog.id) then raise exception 'you already own this vehicle model'; end if;
  select * into stock from public.vehicle_dealership_stock where nation_id=citizen.nation_id and vehicle_catalog_id=catalog.id for update;
  if stock.vehicle_catalog_id is null or stock.remaining_quantity<1 then raise exception 'this limited dealership edition is sold out'; end if;
  select * into buyer from public.accounts where owner_citizen_id=me;
  select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury';
  perform 1 from public.accounts where id in(buyer.id,treasury.id) order by id for update;
  select * into buyer from public.accounts where id=buyer.id;
  select * into treasury from public.accounts where id=treasury.id;
  if buyer.balance_cents<catalog.price_cents then raise exception 'insufficient funds for this vehicle'; end if;
  update public.accounts set balance_cents=balance_cents-catalog.price_cents where id=buyer.id;
  update public.accounts set balance_cents=balance_cents+catalog.price_cents where id=treasury.id;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'vehicle_purchase','Vehicle dealership purchase','vehicle_catalog',catalog.id,'vehicle-purchase:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,buyer.id,-catalog.price_cents,buyer.balance_cents-catalog.price_cents),
    (transaction_id,treasury.id,catalog.price_cents,treasury.balance_cents+catalog.price_cents);
  insert into public.citizen_vehicles(citizen_id,vehicle_catalog_id,is_active,acquisition_type)
  values(me,catalog.id,not exists(select 1 from public.citizen_vehicles where citizen_id=me),'dealership') returning id into vehicle_id;
  update public.vehicle_dealership_stock set remaining_quantity=remaining_quantity-1,updated_at=now()
  where nation_id=citizen.nation_id and vehicle_catalog_id=catalog.id;
  insert into public.vehicle_sales(vehicle_id,buyer_citizen_id,sale_type,gross_cents,tax_cents,transaction_id)
  values(vehicle_id,me,'dealership',catalog.price_cents,0,transaction_id);
  perform private.award_achievement(me,'first_vehicle','First set of wheels','Purchased a first persistent vehicle.','lifestyle',0);
  if (select count(*) from public.citizen_vehicles where citizen_id=me)=(select count(*) from public.vehicle_catalog where is_available) then
    perform private.award_achievement(me,'vehicle_collection','Keeper of the Roads','Completed the founding vehicle collection.','lifestyle',0);
  end if;
  result:=jsonb_build_object('vehicle_id',vehicle_id,'transaction_id',transaction_id,'price_cents',catalog.price_cents);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.set_active_vehicle(p_vehicle_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); vehicle public.citizen_vehicles%rowtype; result jsonb;
begin
  action:=private.start_action('set_active_vehicle',p_idempotency_key,30);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into vehicle from public.citizen_vehicles where id=p_vehicle_id and citizen_id=me for update;
  if vehicle.id is null then raise exception 'vehicle not found in your garage'; end if;
  if exists(select 1 from public.vehicle_resale_listings where vehicle_id=vehicle.id and status='open') then raise exception 'a listed vehicle cannot be active'; end if;
  update public.citizen_vehicles set is_active=false where citizen_id=me and is_active;
  update public.citizen_vehicles set is_active=true where id=vehicle.id;
  result:=jsonb_build_object('vehicle_id',vehicle.id,'is_active',true);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.list_vehicle_for_resale(p_vehicle_id bigint,p_price_cents bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); vehicle public.citizen_vehicles%rowtype; listing_id bigint; result jsonb;
begin
  action:=private.start_action('list_vehicle_for_resale',p_idempotency_key,20);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_price_cents<10000 or p_price_cents>100000000 then raise exception 'resale price is outside the allowed range'; end if;
  select * into vehicle from public.citizen_vehicles where id=p_vehicle_id and citizen_id=me for update;
  if vehicle.id is null then raise exception 'vehicle not found in your garage'; end if;
  if exists(select 1 from public.vehicle_resale_listings where vehicle_id=vehicle.id and status='open') then raise exception 'vehicle is already listed'; end if;
  update public.citizen_vehicles set is_active=false where id=vehicle.id;
  insert into public.vehicle_resale_listings(vehicle_id,seller_citizen_id,price_cents)
  values(vehicle.id,me,p_price_cents) returning id into listing_id;
  result:=jsonb_build_object('listing_id',listing_id,'vehicle_id',vehicle.id,'price_cents',p_price_cents);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.cancel_vehicle_resale_listing(p_listing_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); listing public.vehicle_resale_listings%rowtype; result jsonb;
begin
  action:=private.start_action('cancel_vehicle_resale_listing',p_idempotency_key,20);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into listing from public.vehicle_resale_listings where id=p_listing_id and seller_citizen_id=me and status='open' for update;
  if listing.id is null then raise exception 'open vehicle listing not found or not controlled by you'; end if;
  update public.vehicle_resale_listings set status='cancelled',closed_at=now() where id=listing.id;
  result:=jsonb_build_object('listing_id',listing.id,'vehicle_id',listing.vehicle_id);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.buy_vehicle_resale_listing(p_listing_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype;
  listing public.vehicle_resale_listings%rowtype; vehicle public.citizen_vehicles%rowtype;
  buyer public.accounts%rowtype; seller public.accounts%rowtype; treasury public.accounts%rowtype;
  tax_bps integer; tax_cents bigint; seller_net bigint; ledger_transaction_id bigint; result jsonb;
begin
  action:=private.start_action('buy_vehicle_resale_listing',p_idempotency_key,12);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen from public.citizens where id=me and status='active';
  if citizen.id is null then raise exception 'active citizen required'; end if;
  select * into listing from public.vehicle_resale_listings where id=p_listing_id for update;
  if listing.id is null or listing.status<>'open' then raise exception 'vehicle listing is no longer available'; end if;
  if listing.seller_citizen_id=me then raise exception 'you cannot buy your own vehicle'; end if;
  select * into vehicle from public.citizen_vehicles where id=listing.vehicle_id for update;
  if vehicle.id is null or vehicle.citizen_id<>listing.seller_citizen_id then raise exception 'vehicle ownership changed before settlement'; end if;
  if exists(select 1 from public.citizen_vehicles where citizen_id=me and vehicle_catalog_id=vehicle.vehicle_catalog_id) then raise exception 'you already own this vehicle model'; end if;
  select market_tax_bps into tax_bps from public.government_institutions where nation_id=citizen.nation_id;
  tax_cents:=(listing.price_cents*tax_bps+9999)/10000; seller_net:=listing.price_cents-tax_cents;
  select * into buyer from public.accounts where owner_citizen_id=me;
  select * into seller from public.accounts where owner_citizen_id=listing.seller_citizen_id;
  select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury';
  perform 1 from public.accounts where id in(buyer.id,seller.id,treasury.id) order by id for update;
  select * into buyer from public.accounts where id=buyer.id;
  select * into seller from public.accounts where id=seller.id;
  select * into treasury from public.accounts where id=treasury.id;
  if buyer.balance_cents<listing.price_cents then raise exception 'insufficient funds for this vehicle'; end if;
  update public.accounts set balance_cents=balance_cents-listing.price_cents where id=buyer.id;
  update public.accounts set balance_cents=balance_cents+seller_net where id=seller.id;
  if tax_cents>0 then update public.accounts set balance_cents=balance_cents+tax_cents where id=treasury.id; end if;
  ledger_transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'vehicle_resale','Citizen vehicle resale','vehicle',vehicle.id,'vehicle-resale:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (ledger_transaction_id,buyer.id,-listing.price_cents,buyer.balance_cents-listing.price_cents),
    (ledger_transaction_id,seller.id,seller_net,seller.balance_cents+seller_net);
  if tax_cents>0 then insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents)
    values(ledger_transaction_id,treasury.id,tax_cents,treasury.balance_cents+tax_cents); end if;
  update public.citizen_vehicles set citizen_id=me,is_active=false,acquisition_type='resale',acquired_at=now() where id=vehicle.id;
  update public.vehicle_resale_listings set status='sold',buyer_citizen_id=me,transaction_id=ledger_transaction_id,closed_at=now() where id=listing.id;
  insert into public.vehicle_sales(vehicle_id,seller_citizen_id,buyer_citizen_id,sale_type,gross_cents,tax_cents,transaction_id)
  values(vehicle.id,listing.seller_citizen_id,me,'resale',listing.price_cents,tax_cents,ledger_transaction_id);
  perform private.award_achievement(me,'first_vehicle','First set of wheels','Purchased a first persistent vehicle.','lifestyle',0);
  perform private.award_achievement(listing.seller_citizen_id,'first_vehicle_sale','Passed on the Keys','Completed a genuine vehicle sale to another citizen.','economy',0);
  if (select count(*) from public.citizen_vehicles where citizen_id=me)=(select count(*) from public.vehicle_catalog where is_available) then
    perform private.award_achievement(me,'vehicle_collection','Keeper of the Roads','Completed the founding vehicle collection.','lifestyle',0);
  end if;
  result:=jsonb_build_object('vehicle_id',vehicle.id,'transaction_id',ledger_transaction_id,'gross_cents',listing.price_cents,'tax_cents',tax_cents);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.set_garage_visibility(p_show_vehicles_publicly boolean,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('set_garage_visibility',p_idempotency_key,20);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  update public.citizen_profiles set show_vehicles_publicly=coalesce(p_show_vehicles_publicly,false),updated_at=now() where citizen_id=me;
  if not found then raise exception 'citizen profile not found'; end if;
  result:=jsonb_build_object('show_vehicles_publicly',coalesce(p_show_vehicles_publicly,false));
  return private.finish_action(request_id,result);
end $$;

create or replace function public.get_vehicle_state()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; result jsonb;
begin
  if me is null then raise exception 'authentication required'; end if;
  select * into citizen from public.citizens where id=me and status='active';
  if citizen.id is null then raise exception 'active citizen required'; end if;
  select jsonb_build_object(
    'show_vehicles_publicly',(select cp.show_vehicles_publicly from public.citizen_profiles cp where cp.citizen_id=me),
    'catalog',(select coalesce(jsonb_agg(jsonb_build_object('id',vc.id,'code',vc.code,'name',vc.name,'description',vc.description,
      'category',vc.category,'tier',vc.tier,'price_cents',vc.price_cents,'prestige',vc.prestige,'visual_style',vc.visual_style,
      'edition_size',vc.edition_size,'remaining_quantity',coalesce(vds.remaining_quantity,0)) order by vc.tier),'[]'::jsonb)
      from public.vehicle_catalog vc left join public.vehicle_dealership_stock vds on vds.vehicle_catalog_id=vc.id and vds.nation_id=citizen.nation_id where vc.is_available),
    'vehicles',(select coalesce(jsonb_agg(jsonb_build_object('id',cv.id,'vehicle_catalog_id',vc.id,'code',vc.code,'name',vc.name,'description',vc.description,
      'category',vc.category,'tier',vc.tier,'price_cents',vc.price_cents,'prestige',vc.prestige,'visual_style',vc.visual_style,
      'is_active',cv.is_active,'acquisition_type',cv.acquisition_type,'acquired_at',cv.acquired_at,
      'transfer_locked',exists(select 1 from public.vehicle_resale_listings vrl where vrl.vehicle_id=cv.id and vrl.status='open')) order by cv.is_active desc,cv.acquired_at desc),'[]'::jsonb)
      from public.citizen_vehicles cv join public.vehicle_catalog vc on vc.id=cv.vehicle_catalog_id where cv.citizen_id=me),
    'resale_market',(select coalesce(jsonb_agg(jsonb_build_object('id',vrl.id,'vehicle_id',cv.id,'seller_citizen_id',vrl.seller_citizen_id,
      'seller_username',cp.username,'vehicle_catalog_id',vc.id,'name',vc.name,'description',vc.description,'category',vc.category,'tier',vc.tier,
      'prestige',vc.prestige,'visual_style',vc.visual_style,'price_cents',vrl.price_cents,'created_at',vrl.created_at) order by vrl.created_at desc),'[]'::jsonb)
      from public.vehicle_resale_listings vrl join public.citizen_vehicles cv on cv.id=vrl.vehicle_id
      join public.vehicle_catalog vc on vc.id=cv.vehicle_catalog_id join public.citizen_profiles cp on cp.citizen_id=vrl.seller_citizen_id where vrl.status='open'),
    'history',(select coalesce(jsonb_agg(row_data order by created_at desc),'[]'::jsonb) from (
      select vs.id,vs.sale_type,vc.name,vs.gross_cents,vs.tax_cents,vs.created_at,
        case when vs.sale_type='dealership' then 'Aster Civic Motors' when vs.buyer_citizen_id=me then seller.username else buyer.username end counterparty,
        vs.buyer_citizen_id=me as purchased
      from public.vehicle_sales vs join public.citizen_vehicles cv on cv.id=vs.vehicle_id join public.vehicle_catalog vc on vc.id=cv.vehicle_catalog_id
      left join public.citizen_profiles seller on seller.citizen_id=vs.seller_citizen_id left join public.citizen_profiles buyer on buyer.citizen_id=vs.buyer_citizen_id
      where vs.buyer_citizen_id=me or vs.seller_citizen_id=me order by vs.created_at desc limit 30) row_data)
  ) into result;
  return result;
end $$;

create or replace function public.get_public_vehicle_profile(p_citizen_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare viewer bigint:=private.current_citizen_id(); result jsonb; visible boolean; blocked boolean;
begin
  if viewer is null then raise exception 'authentication required'; end if;
  blocked:=exists(select 1 from public.citizen_blocks where
    (blocker_citizen_id=viewer and blocked_citizen_id=p_citizen_id)
    or (blocker_citizen_id=p_citizen_id and blocked_citizen_id=viewer));
  if blocked then raise exception 'citizen is unavailable because of a privacy control'; end if;
  select viewer=p_citizen_id or cp.show_vehicles_publicly into visible from public.citizen_profiles cp where cp.citizen_id=p_citizen_id;
  select jsonb_build_object(
    'citizen_id',c.id,'collection_is_public',cp.show_vehicles_publicly,
    'vehicles',case when visible then (select coalesce(jsonb_agg(jsonb_build_object('name',vc.name,'category',vc.category,'prestige',vc.prestige,
      'visual_style',vc.visual_style,'is_active',cv.is_active) order by cv.is_active desc,cv.acquired_at desc),'[]'::jsonb)
      from public.citizen_vehicles cv join public.vehicle_catalog vc on vc.id=cv.vehicle_catalog_id where cv.citizen_id=c.id) else null end
  ) into result from public.citizens c join public.citizen_profiles cp on cp.citizen_id=c.id where c.id=p_citizen_id and c.status='active';
  if result is null then raise exception 'citizen is unavailable'; end if;
  return result;
end $$;

revoke execute on function public.purchase_vehicle(bigint,text),public.set_active_vehicle(bigint,text),
  public.list_vehicle_for_resale(bigint,bigint,text),public.cancel_vehicle_resale_listing(bigint,text),
  public.buy_vehicle_resale_listing(bigint,text),public.set_garage_visibility(boolean,text),
  public.get_vehicle_state(),public.get_public_vehicle_profile(bigint) from public,anon;
grant execute on function public.purchase_vehicle(bigint,text),public.set_active_vehicle(bigint,text),
  public.list_vehicle_for_resale(bigint,bigint,text),public.cancel_vehicle_resale_listing(bigint,text),
  public.buy_vehicle_resale_listing(bigint,text),public.set_garage_visibility(boolean,text),
  public.get_vehicle_state(),public.get_public_vehicle_profile(bigint) to authenticated;
