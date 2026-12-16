-- Identity RPCs join tables containing citizen_id columns; use unambiguous locals.

create or replace function public.onboard_citizen(p_username text, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  action jsonb; request_id bigint; caller uuid := (select auth.uid());
  world_row public.worlds%rowtype; nation_row public.nations%rowtype;
  v_citizen_id bigint; citizen_account_id bigint; reserve_account_id bigint;
  reserve_balance bigint; transaction_id bigint; grant_cents constant bigint := 1500000; result jsonb;
begin
  action := private.start_action('onboard_citizen', p_idempotency_key, 5);
  if (action->>'replay')::boolean then return action->'result'; end if;
  request_id := (action->>'request_id')::bigint;
  if caller is null then raise exception 'authentication required'; end if;
  if char_length(trim(p_username)) < 3 or char_length(trim(p_username)) > 24 or trim(p_username) !~ '^[A-Za-z0-9_]+$' then raise exception 'username must be 3 to 24 letters, numbers, or underscores'; end if;

  select c.id into v_citizen_id from public.citizens c where c.user_id = caller;
  if v_citizen_id is not null then
    select jsonb_build_object('citizen_id', c.id, 'username', p.username, 'already_onboarded', true)
      into result from public.citizens c join public.citizen_profiles p on p.citizen_id = c.id where c.id = v_citizen_id;
    return private.finish_action(request_id, result);
  end if;

  select * into world_row from public.worlds w where w.slug = 'aster' and w.status = 'active';
  select * into nation_row from public.nations n where n.world_id = world_row.id and n.slug = 'republic-of-aster';
  if world_row.id is null or nation_row.id is null then raise exception 'founding world is unavailable'; end if;
  select a.id, a.balance_cents into reserve_account_id, reserve_balance from public.accounts a where a.nation_id = nation_row.id and a.account_type = 'founding_reserve' for update;
  if reserve_balance < grant_cents then raise exception 'founding grant reserve is exhausted'; end if;

  insert into public.citizens(user_id,world_id,nation_id) values(caller,world_row.id,nation_row.id) returning id into v_citizen_id;
  insert into public.citizen_profiles(citizen_id,username) values(v_citizen_id,trim(p_username));
  insert into public.accounts(owner_citizen_id,account_type,balance_cents) values(v_citizen_id,'citizen',grant_cents) returning id into citizen_account_id;
  update public.accounts set balance_cents = balance_cents - grant_cents where id = reserve_account_id;
  insert into public.inventories(owner_citizen_id,resource_id,quantity)
  select v_citizen_id, r.id, case r.code when 'food' then 6 when 'wood' then 3 when 'stone' then 1 else 0 end from public.resources r;
  transaction_id := private.new_ledger_transaction(world_row.id,nation_row.id,'founding_grant','Founding citizen grant','citizen',v_citizen_id,'onboard:'||caller::text);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,reserve_account_id,-grant_cents,reserve_balance-grant_cents),(transaction_id,citizen_account_id,grant_cents,grant_cents);
  insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id)
  select i.id,'founding_grant',i.quantity,i.quantity,'citizen',v_citizen_id from public.inventories i where i.owner_citizen_id = v_citizen_id and i.quantity > 0;
  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata)
  values(world_row.id,nation_row.id,'citizen_joined','society',trim(p_username)||' joins the republic','A new real citizen has taken the founding oath.',jsonb_build_object('citizen_id',v_citizen_id));
  result := jsonb_build_object('citizen_id',v_citizen_id,'username',trim(p_username),'balance_cents',grant_cents,'already_onboarded',false);
  return private.finish_action(request_id,result);
end;
$$;

create or replace function public.get_player_state()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_citizen_id bigint := private.current_citizen_id(); result jsonb;
begin
  if v_citizen_id is null then return null; end if;
  select jsonb_build_object(
    'citizen', jsonb_build_object('id',c.id,'username',cp.username,'title',cp.title,'district',cp.district,'wellbeing',c.wellbeing,'reputation',c.reputation,'nation_id',c.nation_id,'created_at',c.created_at),
    'account', (select to_jsonb(a) - 'owner_citizen_id' - 'owner_business_id' - 'nation_id' from public.accounts a where a.owner_citizen_id = v_citizen_id),
    'inventory', coalesce((select jsonb_agg(jsonb_build_object('resource_id',r.id,'code',r.code,'name',r.name,'quantity',i.quantity,'reserved_quantity',i.reserved_quantity) order by r.id) from public.inventories i join public.resources r on r.id=i.resource_id where i.owner_citizen_id=v_citizen_id),'[]'::jsonb),
    'employment', (select jsonb_build_object('id',ec.id,'business_id',b.id,'business_name',b.name,'wage_cents',ec.wage_cents,'started_at',ec.started_at) from public.employment_contracts ec join public.businesses b on b.id=ec.business_id where ec.citizen_id=v_citizen_id and ec.status='active'),
    'businesses', coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'business_type',b.business_type,'status',b.status,'job_slots',b.job_slots,'wage_cents',b.wage_cents,'last_produced_at',b.last_produced_at,'plot_id',b.plot_id,'account',to_jsonb(ba)-'owner_business_id'-'owner_citizen_id'-'nation_id','inventory',(select coalesce(jsonb_agg(jsonb_build_object('resource_id',r.id,'code',r.code,'name',r.name,'quantity',bi.quantity,'reserved_quantity',bi.reserved_quantity) order by r.id),'[]'::jsonb) from public.inventories bi join public.resources r on r.id=bi.resource_id where bi.owner_business_id=b.id)) order by b.id) from public.businesses b join public.accounts ba on ba.owner_business_id=b.id where b.owner_citizen_id=v_citizen_id),'[]'::jsonb),
    'ledger', coalesce((select jsonb_agg(row_data order by created_at desc,id desc) from (select le.id,le.amount_cents,le.balance_after_cents,le.created_at,lt.transaction_type,lt.description from public.ledger_entries le join public.ledger_transactions lt on lt.id=le.transaction_id join public.accounts a on a.id=le.account_id where a.owner_citizen_id=v_citizen_id order by le.created_at desc,le.id desc limit 30) row_data),'[]'::jsonb),
    'orders', coalesce((select jsonb_agg(to_jsonb(mo) order by mo.created_at desc) from public.market_orders mo where mo.seller_citizen_id=v_citizen_id or mo.seller_business_id in (select b2.id from public.businesses b2 where b2.owner_citizen_id=v_citizen_id)),'[]'::jsonb),
    'government', (select to_jsonb(g) from public.government_institutions g where g.nation_id=c.nation_id),
    'world', (select jsonb_build_object('id',w.id,'name',w.name,'simulation_time',w.simulation_time,'seed',w.seed) from public.worlds w where w.id=c.world_id),
    'nation', (select jsonb_build_object('id',n.id,'name',n.name,'currency_code',n.currency_code,'charter_status',n.charter_status) from public.nations n where n.id=c.nation_id)
  ) into result from public.citizens c join public.citizen_profiles cp on cp.citizen_id=c.id where c.id=v_citizen_id;
  return result;
end;
$$;
