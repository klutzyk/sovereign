-- Avoid referencing an unassigned vehicle record for system freight.
create or replace function public.create_shipment(p_source_inventory_id bigint,p_destination_inventory_id bigint,p_quantity bigint,p_method text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; source public.inventories%rowtype; destination public.inventories%rowtype; origin_id bigint; destination_id bigint; connection public.region_connections%rowtype; selected_vehicle_id bigint; selected_vehicle_category text; capacity bigint; cost bigint; duration integer; payer public.accounts%rowtype; treasury public.accounts%rowtype; transaction_id bigint; shipment_id bigint; result jsonb;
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
    select cv.id,vc.category into selected_vehicle_id,selected_vehicle_category from public.citizen_vehicles cv join public.vehicle_catalog vc on vc.id=cv.vehicle_catalog_id where cv.citizen_id=me and cv.is_active and vc.category in ('compact','family','premium','sports','luxury'); if selected_vehicle_id is null then raise exception 'select a cargo-capable active vehicle first'; end if;
    capacity:=case selected_vehicle_category when 'compact' then 25 when 'family' then 60 when 'premium' then 45 when 'sports' then 12 else 80 end; duration:=greatest(2,connection.vehicle_minutes); cost:=connection.vehicle_cost_cents+(connection.distance_km*p_quantity*3);
  else raise exception 'unknown shipment method'; end if;
  if p_quantity>capacity then raise exception 'shipment exceeds cargo capacity'; end if; if source.quantity<p_quantity then raise exception 'insufficient available inventory'; end if;
  select * into payer from public.accounts where owner_citizen_id=me; select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury'; perform 1 from public.accounts where id in(payer.id,treasury.id) order by id for update; select * into payer from public.accounts where id=payer.id; select * into treasury from public.accounts where id=treasury.id; if payer.balance_cents<cost then raise exception 'insufficient funds for delivery'; end if;
  update public.inventories set quantity=quantity-p_quantity,reserved_quantity=reserved_quantity+p_quantity,updated_at=now() where id=source.id;
  update public.accounts set balance_cents=balance_cents-cost where id=payer.id; update public.accounts set balance_cents=balance_cents+cost where id=treasury.id;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'shipment_fee','Regional goods delivery','region_connection',connection.id,'shipment:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,payer.id,-cost,payer.balance_cents-cost),(transaction_id,treasury.id,cost,treasury.balance_cents+cost);
  insert into public.shipments(citizen_id,origin_region_id,destination_region_id,source_inventory_id,destination_inventory_id,resource_id,quantity,method,vehicle_id,cargo_capacity,delivery_cost_cents,arrives_at,transaction_id)
  values(me,origin_id,destination_id,source.id,destination.id,source.resource_id,p_quantity,p_method,selected_vehicle_id,capacity,cost,now()+make_interval(mins=>duration),transaction_id) returning id into shipment_id;
  insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(source.id,'shipment_reservation',-p_quantity,source.quantity-p_quantity,'shipment',shipment_id);
  result:=jsonb_build_object('shipment_id',shipment_id,'cost_cents',cost,'cargo_capacity',capacity,'arrives_at',now()+make_interval(mins=>duration)); return private.finish_action(request_id,result);
end $$;

revoke execute on function public.create_shipment(bigint,bigint,bigint,text,text) from public,anon;
grant execute on function public.create_shipment(bigint,bigint,bigint,text,text) to authenticated;
