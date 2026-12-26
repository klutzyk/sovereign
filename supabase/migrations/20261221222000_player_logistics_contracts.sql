-- Player-owned logistics, commercial vehicles and escrowed delivery contracts.

alter table public.consumer_business_types drop constraint consumer_business_types_business_type_check;
alter table public.consumer_business_types add constraint consumer_business_types_business_type_check
  check (business_type in ('furniture_maker','clothier','decorator','logistics'));
insert into public.consumer_business_types(business_type,display_name,description,default_wage_cents)
values ('logistics','Logistics company','Moves player-owned goods between connected regions.',8500)
on conflict (business_type) do nothing;
alter table public.businesses drop constraint businesses_recipe_or_system;
alter table public.businesses add constraint businesses_recipe_or_system check (
  is_system_operated or business_type in ('farm','fibre_farm','timber','quarry','ironworks','furniture_maker','clothier','decorator','logistics')
);

create table public.commercial_vehicle_catalog (
  id bigint generated always as identity primary key,
  code text not null unique check (code ~ '^[a-z0-9_]{3,40}$'),
  name text not null check (char_length(name) between 3 and 80),
  description text not null check (char_length(description) between 12 and 280),
  capacity_units bigint not null check (capacity_units between 20 and 2000),
  purchase_price_cents bigint not null check (purchase_price_cents between 10000 and 100000000),
  operating_cost_cents bigint not null check (operating_cost_cents between 0 and 1000000),
  duration_reduction_minutes integer not null check (duration_reduction_minutes between 0 and 5),
  visual_style text not null check (visual_style ~ '^[a-z0-9_]{3,40}$'),
  is_available boolean not null default true
);
insert into public.commercial_vehicle_catalog(code,name,description,capacity_units,purchase_price_cents,operating_cost_cents,duration_reduction_minutes,visual_style) values
 ('bramble_delivery_van','Bramble Delivery Van','A compact moss-green van for nimble regional deliveries.',120,450000,1200,0,'bramble_van'),
 ('ironwing_light_truck','Ironwing Light Cargo','A brass-trimmed work truck balancing capacity with speed.',400,1100000,2800,1,'ironwing_light'),
 ('harbour_haul_heavy','Harbour Haul Heavy','A broad coastal freight truck built for the largest founding routes.',1000,2600000,6500,2,'harbour_heavy');

create table public.business_vehicles (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete restrict,
  catalog_id bigint not null references public.commercial_vehicle_catalog(id) on delete restrict,
  is_active boolean not null default true,
  acquired_at timestamptz not null default now(),
  unique (business_id,catalog_id)
);
create index business_vehicles_catalog_idx on public.business_vehicles(catalog_id);

create table public.logistics_services (
  id bigint generated always as identity primary key,
  business_id bigint not null unique references public.businesses(id) on delete restrict,
  base_price_cents bigint not null check (base_price_cents between 100 and 1000000),
  per_km_cents bigint not null check (per_km_cents between 0 and 100000),
  per_unit_cents bigint not null check (per_unit_cents between 0 and 100000),
  advertised boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.accounts drop constraint accounts_account_type_check;
alter table public.accounts add constraint accounts_account_type_check
  check (account_type in ('citizen','business','treasury','founding_reserve','escrow'));
alter table public.accounts drop constraint accounts_owner_shape;
alter table public.accounts add constraint accounts_owner_shape check (
  (account_type='citizen' and owner_citizen_id is not null and owner_business_id is null and nation_id is null) or
  (account_type='business' and owner_business_id is not null and owner_citizen_id is null and nation_id is null) or
  (account_type in ('treasury','founding_reserve','escrow') and nation_id is not null and owner_citizen_id is null and owner_business_id is null)
);

create table public.delivery_contracts (
  id bigint generated always as identity primary key,
  requester_citizen_id bigint not null references public.citizens(id) on delete restrict,
  requester_business_id bigint references public.businesses(id) on delete restrict,
  logistics_business_id bigint not null references public.businesses(id) on delete restrict,
  service_id bigint not null references public.logistics_services(id) on delete restrict,
  vehicle_id bigint references public.business_vehicles(id) on delete restrict,
  source_inventory_id bigint not null references public.inventories(id) on delete restrict,
  destination_inventory_id bigint not null references public.inventories(id) on delete restrict,
  resource_id bigint not null references public.resources(id) on delete restrict,
  origin_region_id bigint not null references public.regions(id) on delete restrict,
  destination_region_id bigint not null references public.regions(id) on delete restrict,
  quantity bigint not null check (quantity>0),
  cargo_capacity bigint not null check (cargo_capacity>0 and quantity<=cargo_capacity),
  delivery_price_cents bigint not null check (delivery_price_cents>0),
  operating_cost_cents bigint not null check (operating_cost_cents>=0),
  escrow_account_id bigint not null unique references public.accounts(id) on delete restrict,
  status text not null default 'requested' check (status in ('requested','accepted','in_transit','delivered','cancelled','expired')),
  requested_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '24 hours'),
  accepted_at timestamptz,
  arrives_at timestamptz,
  delivered_at timestamptz,
  request_transaction_id bigint unique references public.ledger_transactions(id) on delete restrict,
  settlement_transaction_id bigint unique references public.ledger_transactions(id) on delete restrict,
  check (origin_region_id<>destination_region_id),
  check (source_inventory_id<>destination_inventory_id)
);
create index delivery_contracts_provider_status_idx on public.delivery_contracts(logistics_business_id,status,requested_at);
create index delivery_contracts_requester_status_idx on public.delivery_contracts(requester_citizen_id,status,requested_at desc);
create index delivery_contracts_due_idx on public.delivery_contracts(arrives_at,id) where status='in_transit';
create index delivery_contracts_source_inventory_idx on public.delivery_contracts(source_inventory_id);
create index delivery_contracts_destination_inventory_idx on public.delivery_contracts(destination_inventory_id);
create index delivery_contracts_resource_idx on public.delivery_contracts(resource_id);
create index delivery_contracts_origin_region_idx on public.delivery_contracts(origin_region_id);
create index delivery_contracts_destination_region_idx on public.delivery_contracts(destination_region_id);
create index delivery_contracts_service_idx on public.delivery_contracts(service_id);
create index delivery_contracts_vehicle_idx on public.delivery_contracts(vehicle_id) where vehicle_id is not null;

alter table public.commercial_vehicle_catalog enable row level security;
alter table public.business_vehicles enable row level security;
alter table public.logistics_services enable row level security;
alter table public.delivery_contracts enable row level security;
revoke all on public.commercial_vehicle_catalog,public.business_vehicles,public.logistics_services,public.delivery_contracts from anon,authenticated;

create or replace function public.purchase_commercial_vehicle(p_business_id bigint,p_catalog_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); business public.businesses%rowtype; catalog public.commercial_vehicle_catalog%rowtype; buyer public.accounts%rowtype; treasury public.accounts%rowtype; citizen public.citizens%rowtype; transaction_id bigint; vehicle_id bigint; result jsonb;
begin
 action:=private.start_action('purchase_commercial_vehicle',p_idempotency_key,8); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
 select * into business from public.businesses where id=p_business_id and owner_citizen_id=me and business_type='logistics' and status='active' for update; if business.id is null then raise exception 'active logistics business not found or controlled by you'; end if;
 select * into catalog from public.commercial_vehicle_catalog where id=p_catalog_id and is_available; if catalog.id is null then raise exception 'commercial vehicle is unavailable'; end if;
 if exists(select 1 from public.business_vehicles where business_id=business.id and catalog_id=catalog.id) then raise exception 'business already owns this commercial vehicle model'; end if;
 select * into citizen from public.citizens where id=me; select * into buyer from public.accounts where owner_business_id=business.id; select * into treasury from public.accounts where nation_id=business.nation_id and account_type='treasury'; perform 1 from public.accounts where id in(buyer.id,treasury.id) order by id for update; select * into buyer from public.accounts where id=buyer.id; select * into treasury from public.accounts where id=treasury.id;
 if buyer.balance_cents<catalog.purchase_price_cents then raise exception 'business cannot afford this commercial vehicle'; end if;
 update public.accounts set balance_cents=balance_cents-catalog.purchase_price_cents where id=buyer.id; update public.accounts set balance_cents=balance_cents+catalog.purchase_price_cents where id=treasury.id;
 transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'commercial_vehicle_purchase','Commercial vehicle acquisition','commercial_vehicle_catalog',catalog.id,'commercial-vehicle:'||p_idempotency_key);
 insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,buyer.id,-catalog.purchase_price_cents,buyer.balance_cents-catalog.purchase_price_cents),(transaction_id,treasury.id,catalog.purchase_price_cents,treasury.balance_cents+catalog.purchase_price_cents);
 insert into public.business_vehicles(business_id,catalog_id,is_active) values(business.id,catalog.id,true) returning id into vehicle_id;
 result:=jsonb_build_object('vehicle_id',vehicle_id,'price_cents',catalog.purchase_price_cents,'capacity_units',catalog.capacity_units); return private.finish_action(request_id,result);
end $$;

create or replace function public.configure_logistics_service(p_business_id bigint,p_base_price_cents bigint,p_per_km_cents bigint,p_per_unit_cents bigint,p_advertised boolean,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); service_id bigint; result jsonb;
begin
 action:=private.start_action('configure_logistics_service',p_idempotency_key,10); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
 if not exists(select 1 from public.businesses where id=p_business_id and owner_citizen_id=me and business_type='logistics' and status='active') then raise exception 'active logistics business not found or controlled by you'; end if;
 if p_base_price_cents not between 100 and 1000000 or p_per_km_cents not between 0 and 100000 or p_per_unit_cents not between 0 and 100000 then raise exception 'delivery pricing is outside the allowed range'; end if;
 if p_advertised and not exists(select 1 from public.business_vehicles where business_id=p_business_id and is_active) then raise exception 'acquire an active commercial vehicle before advertising'; end if;
 insert into public.logistics_services(business_id,base_price_cents,per_km_cents,per_unit_cents,advertised,updated_at) values(p_business_id,p_base_price_cents,p_per_km_cents,p_per_unit_cents,p_advertised,now())
 on conflict (business_id) do update set base_price_cents=excluded.base_price_cents,per_km_cents=excluded.per_km_cents,per_unit_cents=excluded.per_unit_cents,advertised=excluded.advertised,updated_at=now() returning id into service_id;
 result:=jsonb_build_object('service_id',service_id,'advertised',p_advertised); return private.finish_action(request_id,result);
end $$;

create or replace function public.request_delivery_contract(p_service_id bigint,p_source_inventory_id bigint,p_destination_inventory_id bigint,p_quantity bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; service public.logistics_services%rowtype; provider public.businesses%rowtype; source public.inventories%rowtype; destination public.inventories%rowtype; origin_id bigint; destination_id bigint; route public.region_connections%rowtype; selected_vehicle_id bigint; selected_capacity bigint; selected_operating_cost bigint; selected_duration_reduction integer; payer public.accounts%rowtype; escrow_id bigint; contract_id bigint; price bigint; transaction_id bigint; result jsonb;
begin
 action:=private.start_action('request_delivery_contract',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
 if p_quantity<1 or p_source_inventory_id=p_destination_inventory_id then raise exception 'delivery inventories and quantity are invalid'; end if; select * into citizen from public.citizens where id=me;
 select * into service from public.logistics_services where id=p_service_id and advertised for share; select * into provider from public.businesses where id=service.business_id and business_type='logistics' and status='active'; if provider.id is null or provider.owner_citizen_id=me then raise exception 'independent logistics service is unavailable'; end if;
 select bv.id,cvc.capacity_units,cvc.operating_cost_cents,cvc.duration_reduction_minutes into selected_vehicle_id,selected_capacity,selected_operating_cost,selected_duration_reduction from public.business_vehicles bv join public.commercial_vehicle_catalog cvc on cvc.id=bv.catalog_id where bv.business_id=provider.id and bv.is_active and cvc.capacity_units>=p_quantity order by cvc.capacity_units,bv.id limit 1; if selected_vehicle_id is null then raise exception 'provider has no available vehicle with enough cargo capacity'; end if;
 perform 1 from public.inventories where id in(p_source_inventory_id,p_destination_inventory_id) order by id for update;
 select * into source from public.inventories where id=p_source_inventory_id and (owner_citizen_id=me or owner_business_id in(select id from public.businesses where owner_citizen_id=me));
 select * into destination from public.inventories where id=p_destination_inventory_id and resource_id=source.resource_id and (owner_citizen_id=me or owner_business_id in(select id from public.businesses where owner_citizen_id=me));
 if source.id is null or destination.id is null or source.quantity<p_quantity then raise exception 'controlled compatible inventory or available goods are insufficient'; end if;
 select coalesce(b.region_id,cl.current_region_id) into origin_id from public.inventories i left join public.businesses b on b.id=i.owner_business_id left join public.citizen_locations cl on cl.citizen_id=i.owner_citizen_id where i.id=source.id;
 select coalesce(b.region_id,cl.current_region_id) into destination_id from public.inventories i left join public.businesses b on b.id=i.owner_business_id left join public.citizen_locations cl on cl.citizen_id=i.owner_citizen_id where i.id=destination.id;
 select * into route from public.region_connections where (origin_region_id=origin_id and destination_region_id=destination_id) or (origin_region_id=destination_id and destination_region_id=origin_id); if route.id is null then raise exception 'delivery requires a direct regional connection'; end if;
 price:=service.base_price_cents+(route.distance_km*service.per_km_cents)+(p_quantity*service.per_unit_cents); if price<=selected_operating_cost*2 then raise exception 'advertised price cannot sustainably cover this vehicle operating cost'; end if;
 if source.owner_business_id is not null then select * into payer from public.accounts where owner_business_id=source.owner_business_id; else select * into payer from public.accounts where owner_citizen_id=me; end if;
 select * into payer from public.accounts where id=payer.id for update; if payer.balance_cents<price then raise exception 'requester cannot fund delivery escrow'; end if;
 insert into public.accounts(nation_id,account_type,balance_cents) values(citizen.nation_id,'escrow',0) returning id into escrow_id;
 insert into public.delivery_contracts(requester_citizen_id,requester_business_id,logistics_business_id,service_id,vehicle_id,source_inventory_id,destination_inventory_id,resource_id,origin_region_id,destination_region_id,quantity,cargo_capacity,delivery_price_cents,operating_cost_cents,escrow_account_id)
 values(me,source.owner_business_id,provider.id,service.id,selected_vehicle_id,source.id,destination.id,source.resource_id,origin_id,destination_id,p_quantity,selected_capacity,price,selected_operating_cost,escrow_id) returning id into contract_id;
 update public.inventories set quantity=quantity-p_quantity,reserved_quantity=reserved_quantity+p_quantity,updated_at=now() where id=source.id;
 update public.accounts set balance_cents=balance_cents-price where id=payer.id; update public.accounts set balance_cents=price where id=escrow_id;
 transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'delivery_escrow_funding','Delivery price reserved in escrow','delivery_contract',contract_id,'delivery-request:'||p_idempotency_key);
 insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,payer.id,-price,payer.balance_cents-price),(transaction_id,escrow_id,price,price);
 update public.delivery_contracts set request_transaction_id=transaction_id where id=contract_id;
 insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(source.id,'delivery_contract_reservation',-p_quantity,source.quantity-p_quantity,'delivery_contract',contract_id);
 result:=jsonb_build_object('contract_id',contract_id,'delivery_price_cents',price,'cargo_capacity',selected_capacity,'status','requested'); return private.finish_action(request_id,result);
end $$;

create or replace function public.accept_delivery_contract(p_contract_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); contract public.delivery_contracts%rowtype; route public.region_connections%rowtype; reduction integer; duration integer; result jsonb;
begin
 action:=private.start_action('accept_delivery_contract',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
 select * into contract from public.delivery_contracts where id=p_contract_id and status='requested' and expires_at>now() for update; if contract.id is null then raise exception 'delivery request is unavailable'; end if;
 if not exists(select 1 from public.businesses where id=contract.logistics_business_id and owner_citizen_id=me and status='active') then raise exception 'delivery provider is not controlled by you'; end if;
 select cvc.duration_reduction_minutes into reduction from public.business_vehicles bv join public.commercial_vehicle_catalog cvc on cvc.id=bv.catalog_id where bv.id=contract.vehicle_id and bv.business_id=contract.logistics_business_id and bv.is_active and cvc.capacity_units>=contract.quantity; if reduction is null then raise exception 'assigned commercial vehicle is unavailable'; end if;
 select * into route from public.region_connections where (origin_region_id=contract.origin_region_id and destination_region_id=contract.destination_region_id) or (origin_region_id=contract.destination_region_id and destination_region_id=contract.origin_region_id);
 duration:=greatest(2,route.vehicle_minutes-reduction-route.improvement_level);
 update public.delivery_contracts set status='in_transit',accepted_at=now(),arrives_at=now()+make_interval(mins=>duration) where id=contract.id;
 result:=jsonb_build_object('contract_id',contract.id,'status','in_transit','arrives_at',now()+make_interval(mins=>duration)); return private.finish_action(request_id,result);
end $$;

create or replace function public.complete_delivery_contract(p_contract_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); contract public.delivery_contracts%rowtype; requester public.citizens%rowtype; escrow public.accounts%rowtype; provider_account public.accounts%rowtype; treasury public.accounts%rowtype; source public.inventories%rowtype; destination public.inventories%rowtype; tax_bps integer; tax bigint; payout bigint; transaction_id bigint; result jsonb;
begin
 action:=private.start_action('complete_delivery_contract',p_idempotency_key,30); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
 select * into contract from public.delivery_contracts where id=p_contract_id and status='in_transit' for update; if contract.id is null then raise exception 'in-transit delivery not found'; end if;
 if contract.arrives_at>now() then raise exception 'delivery has not arrived yet'; end if;
 if me<>contract.requester_citizen_id and not exists(select 1 from public.businesses where id=contract.logistics_business_id and owner_citizen_id=me) then raise exception 'delivery is not visible to you'; end if;
 perform 1 from public.inventories where id in(contract.source_inventory_id,contract.destination_inventory_id) order by id for update;
 select * into source from public.inventories where id=contract.source_inventory_id; select * into destination from public.inventories where id=contract.destination_inventory_id; if source.reserved_quantity<contract.quantity then raise exception 'reserved delivery inventory is inconsistent'; end if;
 select * into requester from public.citizens where id=contract.requester_citizen_id; select market_tax_bps into tax_bps from public.government_institutions where nation_id=requester.nation_id; tax:=(contract.delivery_price_cents*tax_bps)/10000; payout:=contract.delivery_price_cents-tax;
 select * into escrow from public.accounts where id=contract.escrow_account_id; select * into provider_account from public.accounts where owner_business_id=contract.logistics_business_id; select * into treasury from public.accounts where nation_id=requester.nation_id and account_type='treasury'; perform 1 from public.accounts where id in(escrow.id,provider_account.id,treasury.id) order by id for update; select * into escrow from public.accounts where id=escrow.id; select * into provider_account from public.accounts where id=provider_account.id; select * into treasury from public.accounts where id=treasury.id; if escrow.balance_cents<>contract.delivery_price_cents then raise exception 'delivery escrow balance is inconsistent'; end if;
 update public.inventories set reserved_quantity=reserved_quantity-contract.quantity,updated_at=now() where id=source.id; update public.inventories set quantity=quantity+contract.quantity,updated_at=now() where id=destination.id;
 update public.accounts set balance_cents=0 where id=escrow.id; update public.accounts set balance_cents=balance_cents+payout-contract.operating_cost_cents where id=provider_account.id; update public.accounts set balance_cents=balance_cents+tax+contract.operating_cost_cents where id=treasury.id;
 transaction_id:=private.new_ledger_transaction(requester.world_id,requester.nation_id,'delivery_contract_settlement','Delivered goods and settled provider escrow','delivery_contract',contract.id,'delivery-complete:'||p_idempotency_key);
 insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,escrow.id,-contract.delivery_price_cents,0),(transaction_id,provider_account.id,payout-contract.operating_cost_cents,provider_account.balance_cents+payout-contract.operating_cost_cents),(transaction_id,treasury.id,tax+contract.operating_cost_cents,treasury.balance_cents+tax+contract.operating_cost_cents);
 insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(destination.id,'delivery_contract_receipt',contract.quantity,destination.quantity+contract.quantity,'delivery_contract',contract.id);
 update public.delivery_contracts set status='delivered',delivered_at=now(),settlement_transaction_id=transaction_id where id=contract.id;
 perform private.award_achievement(me,'regional_carrier','Roads of Aster','Completed a player-contracted regional delivery.','economy',contract.id);
 result:=jsonb_build_object('contract_id',contract.id,'status','delivered','provider_payout_cents',payout-contract.operating_cost_cents,'tax_cents',tax,'operating_cost_cents',contract.operating_cost_cents); return private.finish_action(request_id,result);
end $$;

create or replace function public.get_logistics_state()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; result jsonb;
begin
 if me is null then raise exception 'authentication required'; end if; select * into citizen from public.citizens where id=me;
 select jsonb_build_object(
  'catalog',(select coalesce(jsonb_agg(to_jsonb(c) order by c.capacity_units),'[]'::jsonb) from public.commercial_vehicle_catalog c where c.is_available),
  'services',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'business_id',b.id,'business_name',b.name,'region_id',b.region_id,'base_price_cents',s.base_price_cents,'per_km_cents',s.per_km_cents,'per_unit_cents',s.per_unit_cents,'max_capacity',(select coalesce(max(cvc.capacity_units),0) from public.business_vehicles bv join public.commercial_vehicle_catalog cvc on cvc.id=bv.catalog_id where bv.business_id=b.id and bv.is_active)) order by b.name),'[]'::jsonb) from public.logistics_services s join public.businesses b on b.id=s.business_id where s.advertised and b.nation_id=citizen.nation_id and b.status='active' and b.owner_citizen_id<>me),
  'owned_businesses',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'region_id',b.region_id,'account_balance_cents',a.balance_cents,'service',(select to_jsonb(s) from public.logistics_services s where s.business_id=b.id),'vehicles',(select coalesce(jsonb_agg(jsonb_build_object('id',bv.id,'name',cvc.name,'capacity_units',cvc.capacity_units,'operating_cost_cents',cvc.operating_cost_cents,'is_active',bv.is_active)),'[]'::jsonb) from public.business_vehicles bv join public.commercial_vehicle_catalog cvc on cvc.id=bv.catalog_id where bv.business_id=b.id)) order by b.id),'[]'::jsonb) from public.businesses b join public.accounts a on a.owner_business_id=b.id where b.owner_citizen_id=me and b.business_type='logistics' and b.status='active'),
  'contracts',(select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'requester_citizen_id',d.requester_citizen_id,'logistics_business_id',d.logistics_business_id,'provider_name',b.name,'resource_name',r.name,'origin_region_id',d.origin_region_id,'destination_region_id',d.destination_region_id,'quantity',d.quantity,'cargo_capacity',d.cargo_capacity,'delivery_price_cents',d.delivery_price_cents,'operating_cost_cents',d.operating_cost_cents,'status',d.status,'requested_at',d.requested_at,'expires_at',d.expires_at,'arrives_at',d.arrives_at,'delivered_at',d.delivered_at) order by d.requested_at desc),'[]'::jsonb) from (select * from public.delivery_contracts where requester_citizen_id=me or logistics_business_id in(select id from public.businesses where owner_citizen_id=me) order by requested_at desc limit 40) d join public.businesses b on b.id=d.logistics_business_id join public.resources r on r.id=d.resource_id)
 ) into result; return result;
end $$;

revoke execute on function public.purchase_commercial_vehicle(bigint,bigint,text),public.configure_logistics_service(bigint,bigint,bigint,bigint,boolean,text),public.request_delivery_contract(bigint,bigint,bigint,bigint,text),public.accept_delivery_contract(bigint,text),public.complete_delivery_contract(bigint,text),public.get_logistics_state() from public,anon;
grant execute on function public.purchase_commercial_vehicle(bigint,bigint,text),public.configure_logistics_service(bigint,bigint,bigint,bigint,boolean,text),public.request_delivery_contract(bigint,bigint,bigint,bigint,text),public.accept_delivery_contract(bigint,text),public.complete_delivery_contract(bigint,text),public.get_logistics_state() to authenticated;
