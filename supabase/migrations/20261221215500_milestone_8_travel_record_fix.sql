-- Avoid referencing an unassigned record for public-coach and bicycle travel.
create or replace function public.begin_travel(p_destination_region_id bigint,p_method text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; location public.citizen_locations%rowtype; connection public.region_connections%rowtype; selected_vehicle_id bigint; selected_vehicle_tier integer; cost bigint; duration integer; buyer public.accounts%rowtype; treasury public.accounts%rowtype; transaction_id bigint; journey_id bigint; result jsonb;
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
    select cv.id into selected_vehicle_id from public.citizen_vehicles cv join public.vehicle_catalog vc on vc.id=cv.vehicle_catalog_id where cv.citizen_id=me and cv.is_active and vc.category='bicycle';
    if selected_vehicle_id is null then raise exception 'select an owned bicycle as your active vehicle first'; end if; cost:=0; duration:=connection.cycle_minutes;
  elsif p_method='personal_vehicle' then
    select cv.id,vc.tier into selected_vehicle_id,selected_vehicle_tier from public.citizen_vehicles cv join public.vehicle_catalog vc on vc.id=cv.vehicle_catalog_id where cv.citizen_id=me and cv.is_active and vc.category<>'bicycle';
    if selected_vehicle_id is null then raise exception 'select an eligible owned vehicle first'; end if; cost:=connection.vehicle_cost_cents; duration:=greatest(2,connection.vehicle_minutes-case when selected_vehicle_tier>=5 then 1 else 0 end);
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
  values(me,location.current_region_id,p_destination_region_id,connection.id,p_method,case when p_method='personal_vehicle' then selected_vehicle_id end,cost,duration,now()+make_interval(mins=>duration),transaction_id) returning id into journey_id;
  result:=jsonb_build_object('journey_id',journey_id,'cost_cents',cost,'duration_minutes',duration,'arrives_at',now()+make_interval(mins=>duration)); return private.finish_action(request_id,result);
end $$;

revoke execute on function public.begin_travel(bigint,text,text) from public,anon;
grant execute on function public.begin_travel(bigint,text,text) to authenticated;
