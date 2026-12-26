-- Milestone 8 foundation hardening discovered during pre-deployment review.
-- Keep cross-region records inside one world/nation, lock shipment inventories
-- in a deterministic order, and respect mutual citizen blocks for events.

create index travel_journeys_origin_region_idx on public.travel_journeys(origin_region_id);
create index travel_journeys_destination_region_idx on public.travel_journeys(destination_region_id);
create index region_visits_region_idx on public.region_visits(region_id);

create or replace function private.validate_region_connection_scope()
returns trigger language plpgsql set search_path='' as $$
begin
  if not exists (
    select 1
    from public.regions origin
    join public.regions destination
      on destination.id = new.destination_region_id
     and destination.world_id = origin.world_id
     and destination.nation_id = origin.nation_id
    where origin.id = new.origin_region_id
  ) then
    raise exception 'connected regions must belong to the same world and nation';
  end if;
  return new;
end $$;

create trigger region_connections_validate_scope
before insert or update of origin_region_id,destination_region_id on public.region_connections
for each row execute function private.validate_region_connection_scope();

create or replace function private.validate_citizen_location_scope()
returns trigger language plpgsql set search_path='' as $$
begin
  if not exists (
    select 1
    from public.citizens citizen
    join public.regions current_region
      on current_region.id = new.current_region_id
     and current_region.world_id = citizen.world_id
     and current_region.nation_id = citizen.nation_id
    join public.regions residence_region
      on residence_region.id = new.residence_region_id
     and residence_region.world_id = citizen.world_id
     and residence_region.nation_id = citizen.nation_id
    where citizen.id = new.citizen_id
  ) then
    raise exception 'citizen locations must belong to the citizen world and nation';
  end if;
  return new;
end $$;

create trigger citizen_locations_validate_scope
before insert or update of citizen_id,current_region_id,residence_region_id on public.citizen_locations
for each row execute function private.validate_citizen_location_scope();

revoke all on function private.validate_region_connection_scope(),private.validate_citizen_location_scope()
from public,anon,authenticated;

create or replace function public.create_shipment(p_source_inventory_id bigint,p_destination_inventory_id bigint,p_quantity bigint,p_method text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; source public.inventories%rowtype; destination public.inventories%rowtype; origin_id bigint; destination_id bigint; connection public.region_connections%rowtype; vehicle record; capacity bigint; cost bigint; duration integer; payer public.accounts%rowtype; treasury public.accounts%rowtype; transaction_id bigint; shipment_id bigint; result jsonb;
begin
  action:=private.start_action('create_shipment',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_quantity<1 then raise exception 'shipment quantity must be positive'; end if;
  if p_source_inventory_id=p_destination_inventory_id then raise exception 'source and destination inventories must be distinct, compatible and controlled by you'; end if;
  select * into citizen from public.citizens where id=me;
  perform 1 from public.inventories where id in(p_source_inventory_id,p_destination_inventory_id) order by id for update;
  select * into source from public.inventories where id=p_source_inventory_id and (owner_citizen_id=me or owner_business_id in(select id from public.businesses where owner_citizen_id=me));
  select * into destination from public.inventories where id=p_destination_inventory_id and resource_id=source.resource_id and (owner_citizen_id=me or owner_business_id in(select id from public.businesses where owner_citizen_id=me));
  if source.id is null or destination.id is null then raise exception 'source and destination inventories must be distinct, compatible and controlled by you'; end if;
  select coalesce(b.region_id,cl.current_region_id) into origin_id from public.inventories i left join public.businesses b on b.id=i.owner_business_id left join public.citizen_locations cl on cl.citizen_id=i.owner_citizen_id where i.id=source.id;
  select coalesce(b.region_id,cl.current_region_id) into destination_id from public.inventories i left join public.businesses b on b.id=i.owner_business_id left join public.citizen_locations cl on cl.citizen_id=i.owner_citizen_id where i.id=destination.id;
  if origin_id is null or destination_id is null or origin_id=destination_id then raise exception 'shipments are for movement between regions'; end if;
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

create or replace function public.attend_community_event(p_event_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); event public.community_events%rowtype; result jsonb;
begin
  action:=private.start_action('attend_community_event',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into event from public.community_events where id=p_event_id and status in ('scheduled','open') and ends_at>now() for update; if event.id is null then raise exception 'event is unavailable'; end if;
  if exists(select 1 from public.citizen_blocks where (blocker_citizen_id=me and blocked_citizen_id=event.organiser_citizen_id) or (blocker_citizen_id=event.organiser_citizen_id and blocked_citizen_id=me)) then raise exception 'event is unavailable'; end if;
  if not exists(select 1 from public.citizen_locations where citizen_id=me and current_region_id=event.region_id) then raise exception 'travel to the event region before attending'; end if;
  insert into public.community_event_attendance(event_id,citizen_id) values(event.id,me) on conflict do nothing;
  perform private.award_achievement(me,'community_guest','Neighbour About Town','Attended a genuine regional community event.','world',event.id);
  result:=jsonb_build_object('event_id',event.id,'attending',true); return private.finish_action(request_id,result);
end $$;

create or replace function private.visible_community_events(p_citizen_id bigint,p_nation_id bigint)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'region_id',e.region_id,'organiser_citizen_id',e.organiser_citizen_id,
    'organiser_name',cp.display_name,'event_type',e.event_type,'title',e.title,
    'description',e.description,'starts_at',e.starts_at,'ends_at',e.ends_at,
    'status',case when e.ends_at<=now() then 'ended' when e.starts_at<=now() then 'open' else e.status end,
    'attendance_count',(select count(*) from public.community_event_attendance a where a.event_id=e.id),
    'attending',exists(select 1 from public.community_event_attendance a where a.event_id=e.id and a.citizen_id=p_citizen_id)
  ) order by e.starts_at),'[]'::jsonb)
  from public.community_events e
  join public.regions r on r.id=e.region_id
  join public.citizen_profiles cp on cp.citizen_id=e.organiser_citizen_id
  where r.nation_id=p_nation_id and e.status<>'cancelled' and e.ends_at>now()-interval '1 day'
    and not exists(
      select 1 from public.citizen_blocks block
      where (block.blocker_citizen_id=p_citizen_id and block.blocked_citizen_id=e.organiser_citizen_id)
         or (block.blocker_citizen_id=e.organiser_citizen_id and block.blocked_citizen_id=p_citizen_id)
    )
$$;

revoke all on function private.visible_community_events(bigint,bigint) from public,anon,authenticated;

-- Patch the event projection in the public read model without duplicating the
-- rest of its large JSON construction. The original function is replaced below
-- with the same projection and delegates only its event list to the private helper.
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
    'events',private.visible_community_events(me,citizen.nation_id),
    'projects',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'region_id',p.region_id,'name',p.name,'description',p.description,'project_type',p.project_type,'target_cents',p.target_cents,'citizen_funding_cents',p.citizen_funding_cents,'government_funding_cents',p.government_funding_cents,'status',p.status,'completed_at',p.completed_at) order by p.id),'[]'::jsonb) from public.public_projects p join public.regions r on r.id=p.region_id where r.nation_id=citizen.nation_id)
  ) into result; return result;
end $$;

revoke execute on function public.create_shipment(bigint,bigint,bigint,text,text),public.attend_community_event(bigint,text),public.get_geography_state() from public,anon;
grant execute on function public.create_shipment(bigint,bigint,bigint,text,text),public.attend_community_event(bigint,text),public.get_geography_state() to authenticated;
