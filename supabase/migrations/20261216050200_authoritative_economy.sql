-- Server-authoritative player, business, labour, land, and marketplace actions.

create or replace function private.current_citizen_id()
returns bigint
language sql stable security definer set search_path = ''
as $$
  select c.id from public.citizens c
  where c.user_id = (select auth.uid()) and c.status = 'active'
$$;

create or replace function private.start_action(p_action_name text, p_idempotency_key text, p_limit integer default 30)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  existing private.action_requests%rowtype;
  inserted_id bigint;
  new_count integer;
begin
  if caller is null then raise exception 'authentication required' using errcode = '28000'; end if;
  if p_idempotency_key is null or char_length(p_idempotency_key) < 8 or char_length(p_idempotency_key) > 120 then
    raise exception 'invalid idempotency key' using errcode = '22023';
  end if;

  select * into existing from private.action_requests
  where user_id = caller and idempotency_key = p_idempotency_key;
  if found then
    if existing.action_name <> p_action_name then raise exception 'idempotency key already used for another action' using errcode = '23505'; end if;
    if existing.status = 'completed' then return jsonb_build_object('replay', true, 'result', existing.result); end if;
    raise exception 'matching action is already processing' using errcode = '40001';
  end if;

  insert into private.action_rate_limits(user_id, action_name, window_start, request_count)
  values (caller, p_action_name, now(), 1)
  on conflict (user_id, action_name) do update set
    window_start = case when private.action_rate_limits.window_start <= now() - interval '1 minute' then now() else private.action_rate_limits.window_start end,
    request_count = case when private.action_rate_limits.window_start <= now() - interval '1 minute' then 1 else private.action_rate_limits.request_count + 1 end
  returning request_count into new_count;
  if new_count > p_limit then raise exception 'action rate limit exceeded' using errcode = '54000'; end if;

  insert into private.action_requests(user_id, action_name, idempotency_key)
  values (caller, p_action_name, p_idempotency_key)
  returning id into inserted_id;
  return jsonb_build_object('replay', false, 'request_id', inserted_id);
end;
$$;

create or replace function private.finish_action(p_request_id bigint, p_result jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  update private.action_requests set status = 'completed', result = p_result, completed_at = now()
  where id = p_request_id and user_id = (select auth.uid());
  if not found then raise exception 'action request not found' using errcode = 'P0002'; end if;
  return p_result;
end;
$$;

create or replace function private.new_ledger_transaction(
  p_world_id bigint, p_nation_id bigint, p_type text, p_description text,
  p_reference_type text default null, p_reference_id bigint default null, p_idempotency_key text default null
)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare transaction_id bigint;
begin
  insert into public.ledger_transactions(world_id,nation_id,transaction_type,description,reference_type,reference_id,idempotency_key)
  values(p_world_id,p_nation_id,p_type,p_description,p_reference_type,p_reference_id,p_idempotency_key)
  returning id into transaction_id;
  return transaction_id;
end;
$$;

create or replace function public.onboard_citizen(p_username text, p_idempotency_key text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  action jsonb;
  request_id bigint;
  caller uuid := (select auth.uid());
  world_row public.worlds%rowtype;
  nation_row public.nations%rowtype;
  citizen_id bigint;
  citizen_account_id bigint;
  reserve_account_id bigint;
  reserve_balance bigint;
  transaction_id bigint;
  grant_cents constant bigint := 1500000;
  result jsonb;
begin
  action := private.start_action('onboard_citizen', p_idempotency_key, 5);
  if (action->>'replay')::boolean then return action->'result'; end if;
  request_id := (action->>'request_id')::bigint;

  select c.id into citizen_id from public.citizens c where c.user_id = caller;
  if citizen_id is not null then
    select jsonb_build_object('citizen_id', c.id, 'username', p.username, 'already_onboarded', true)
      into result from public.citizens c join public.citizen_profiles p on p.citizen_id = c.id where c.id = citizen_id;
    return private.finish_action(request_id, result);
  end if;

  select * into world_row from public.worlds where slug = 'aster' and status = 'active';
  select * into nation_row from public.nations where world_id = world_row.id and slug = 'republic-of-aster';
  if world_row.id is null or nation_row.id is null then raise exception 'founding world is unavailable'; end if;

  select id, balance_cents into reserve_account_id, reserve_balance
  from public.accounts where nation_id = nation_row.id and account_type = 'founding_reserve' for update;
  if reserve_balance < grant_cents then raise exception 'founding grant reserve is exhausted'; end if;

  insert into public.citizens(user_id,world_id,nation_id) values(caller,world_row.id,nation_row.id) returning id into citizen_id;
  insert into public.citizen_profiles(citizen_id,username) values(citizen_id,trim(p_username));
  insert into public.accounts(owner_citizen_id,account_type,balance_cents) values(citizen_id,'citizen',grant_cents) returning id into citizen_account_id;
  update public.accounts set balance_cents = balance_cents - grant_cents where id = reserve_account_id;

  insert into public.inventories(owner_citizen_id,resource_id,quantity)
  select citizen_id, r.id, case r.code when 'food' then 6 when 'wood' then 3 when 'stone' then 1 else 0 end
  from public.resources r;

  transaction_id := private.new_ledger_transaction(world_row.id,nation_row.id,'founding_grant','Founding citizen grant','citizen',citizen_id,'onboard:'||caller::text);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,reserve_account_id,-grant_cents,reserve_balance-grant_cents),
    (transaction_id,citizen_account_id,grant_cents,grant_cents);

  insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id)
  select i.id,'founding_grant',i.quantity,i.quantity,'citizen',citizen_id
  from public.inventories i where i.owner_citizen_id = citizen_id and i.quantity > 0;

  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata)
  values(world_row.id,nation_row.id,'citizen_joined','society',trim(p_username)||' joins the republic','A new real citizen has taken the founding oath.',jsonb_build_object('citizen_id',citizen_id));

  result := jsonb_build_object('citizen_id',citizen_id,'username',trim(p_username),'balance_cents',grant_cents,'already_onboarded',false);
  return private.finish_action(request_id,result);
end;
$$;

create or replace function public.get_player_state()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare citizen_id bigint := private.current_citizen_id(); result jsonb;
begin
  if citizen_id is null then return null; end if;
  select jsonb_build_object(
    'citizen', jsonb_build_object('id',c.id,'username',cp.username,'title',cp.title,'district',cp.district,'wellbeing',c.wellbeing,'reputation',c.reputation,'nation_id',c.nation_id,'created_at',c.created_at),
    'account', (select to_jsonb(a) - 'owner_citizen_id' - 'owner_business_id' - 'nation_id' from public.accounts a where a.owner_citizen_id = citizen_id),
    'inventory', coalesce((select jsonb_agg(jsonb_build_object('resource_id',r.id,'code',r.code,'name',r.name,'quantity',i.quantity,'reserved_quantity',i.reserved_quantity) order by r.id) from public.inventories i join public.resources r on r.id=i.resource_id where i.owner_citizen_id=citizen_id),'[]'::jsonb),
    'employment', (select jsonb_build_object('id',ec.id,'business_id',b.id,'business_name',b.name,'wage_cents',ec.wage_cents,'started_at',ec.started_at) from public.employment_contracts ec join public.businesses b on b.id=ec.business_id where ec.citizen_id=citizen_id and ec.status='active'),
    'businesses', coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'business_type',b.business_type,'status',b.status,'job_slots',b.job_slots,'wage_cents',b.wage_cents,'last_produced_at',b.last_produced_at,'plot_id',b.plot_id,'account',to_jsonb(ba)-'owner_business_id'-'owner_citizen_id'-'nation_id','inventory',(select coalesce(jsonb_agg(jsonb_build_object('resource_id',r.id,'code',r.code,'name',r.name,'quantity',bi.quantity,'reserved_quantity',bi.reserved_quantity) order by r.id),'[]'::jsonb) from public.inventories bi join public.resources r on r.id=bi.resource_id where bi.owner_business_id=b.id)) order by b.id) from public.businesses b join public.accounts ba on ba.owner_business_id=b.id where b.owner_citizen_id=citizen_id),'[]'::jsonb),
    'ledger', coalesce((select jsonb_agg(row_data order by created_at desc,id desc) from (select le.id,le.amount_cents,le.balance_after_cents,le.created_at,lt.transaction_type,lt.description from public.ledger_entries le join public.ledger_transactions lt on lt.id=le.transaction_id join public.accounts a on a.id=le.account_id where a.owner_citizen_id=citizen_id order by le.created_at desc,le.id desc limit 30) row_data),'[]'::jsonb),
    'orders', coalesce((select jsonb_agg(to_jsonb(mo) order by mo.created_at desc) from public.market_orders mo where mo.seller_citizen_id=citizen_id or mo.seller_business_id in (select id from public.businesses where owner_citizen_id=citizen_id)),'[]'::jsonb),
    'government', (select to_jsonb(g) from public.government_institutions g where g.nation_id=c.nation_id),
    'world', (select jsonb_build_object('id',w.id,'name',w.name,'simulation_time',w.simulation_time,'seed',w.seed) from public.worlds w where w.id=c.world_id),
    'nation', (select jsonb_build_object('id',n.id,'name',n.name,'currency_code',n.currency_code,'charter_status',n.charter_status) from public.nations n where n.id=c.nation_id)
  ) into result
  from public.citizens c join public.citizen_profiles cp on cp.citizen_id=c.id where c.id=citizen_id;
  return result;
end;
$$;

create or replace function public.register_business(p_name text, p_business_type text, p_plot_id bigint, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  action jsonb; request_id bigint; citizen_id bigint := private.current_citizen_id(); citizen_row public.citizens%rowtype;
  recipe public.business_recipes%rowtype; plot_row public.land_plots%rowtype; citizen_account public.accounts%rowtype;
  treasury_account public.accounts%rowtype; business_id bigint; business_account_id bigint; transaction_id bigint; result jsonb;
  registration_cost constant bigint := 1200000; opening_cash constant bigint := 350000;
begin
  action:=private.start_action('register_business',p_idempotency_key,5); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if citizen_id is null then raise exception 'complete citizen onboarding first'; end if;
  if char_length(trim(p_name)) < 3 or char_length(trim(p_name)) > 80 then raise exception 'business name must be 3 to 80 characters'; end if;
  select * into citizen_row from public.citizens where id=citizen_id;
  select * into recipe from public.business_recipes where business_type=p_business_type;
  if recipe.business_type is null then raise exception 'unsupported business type'; end if;
  if p_plot_id is null then
    select * into plot_row from public.land_plots lp where lp.nation_id=citizen_row.nation_id and not lp.public_trust and lp.owner_citizen_id is null and not exists(select 1 from public.businesses b where b.plot_id=lp.id) order by lp.price_cents,lp.id for update skip locked limit 1;
  else
    select * into plot_row from public.land_plots lp where lp.id=p_plot_id and lp.nation_id=citizen_row.nation_id for update;
  end if;
  if plot_row.id is null or plot_row.public_trust or plot_row.owner_citizen_id is not null or exists(select 1 from public.businesses b where b.plot_id=plot_row.id) then raise exception 'plot is not available'; end if;
  select * into citizen_account from public.accounts where owner_citizen_id=citizen_id for update;
  select * into treasury_account from public.accounts where nation_id=citizen_row.nation_id and account_type='treasury' for update;
  if citizen_account.balance_cents < registration_cost then raise exception 'insufficient funds'; end if;
  insert into public.businesses(nation_id,owner_citizen_id,plot_id,name,business_type,wage_cents) values(citizen_row.nation_id,citizen_id,plot_row.id,trim(p_name),p_business_type,recipe.default_wage_cents) returning id into business_id;
  update public.land_plots set owner_citizen_id=citizen_id where id=plot_row.id;
  insert into public.accounts(owner_business_id,account_type,balance_cents) values(business_id,'business',opening_cash) returning id into business_account_id;
  insert into public.inventories(owner_business_id,resource_id) select business_id,id from public.resources;
  update public.accounts set balance_cents=balance_cents-registration_cost where id=citizen_account.id;
  update public.accounts set balance_cents=balance_cents+(registration_cost-opening_cash) where id=treasury_account.id;
  transaction_id:=private.new_ledger_transaction(citizen_row.world_id,citizen_row.nation_id,'business_registration','Registered '||trim(p_name),'business',business_id,'register:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,citizen_account.id,-registration_cost,citizen_account.balance_cents-registration_cost),
    (transaction_id,business_account_id,opening_cash,opening_cash),
    (transaction_id,treasury_account.id,registration_cost-opening_cash,treasury_account.balance_cents+registration_cost-opening_cash);
  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata) values(citizen_row.world_id,citizen_row.nation_id,'business_founded','economy',trim(p_name)||' opens',trim(p_name)||' is a real player-owned '||recipe.display_name||' enterprise.',jsonb_build_object('business_id',business_id,'citizen_id',citizen_id));
  result:=jsonb_build_object('business_id',business_id,'plot_id',plot_row.id,'opening_cash_cents',opening_cash);
  return private.finish_action(request_id,result);
end;
$$;

create or replace function public.produce_business(p_business_id bigint, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); business_row public.businesses%rowtype; recipe public.business_recipes%rowtype;
  business_account public.accounts%rowtype; treasury_account public.accounts%rowtype; input_inventory public.inventories%rowtype; output_inventory public.inventories%rowtype;
  transaction_id bigint; result jsonb;
begin
  action:=private.start_action('produce_business',p_idempotency_key,12); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into business_row from public.businesses where id=p_business_id and owner_citizen_id=citizen_id and status='active' for update;
  if business_row.id is null then raise exception 'business not found or not controlled by you'; end if;
  if business_row.last_produced_at is not null and business_row.last_produced_at > now()-interval '55 minutes' then raise exception 'production is available once per hour'; end if;
  select * into recipe from public.business_recipes where business_type=business_row.business_type;
  select * into business_account from public.accounts where owner_business_id=business_row.id for update;
  select * into treasury_account from public.accounts where nation_id=business_row.nation_id and account_type='treasury' for update;
  if business_account.balance_cents < recipe.operating_cost_cents then raise exception 'business cannot cover operating expenses'; end if;
  if recipe.input_resource_id is not null then
    select * into input_inventory from public.inventories where owner_business_id=business_row.id and resource_id=recipe.input_resource_id for update;
    if input_inventory.quantity < recipe.input_quantity then raise exception 'insufficient production inputs'; end if;
    update public.inventories set quantity=quantity-recipe.input_quantity where id=input_inventory.id;
    insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(input_inventory.id,'production_input',-recipe.input_quantity,input_inventory.quantity-recipe.input_quantity,'business',business_row.id);
  end if;
  select * into output_inventory from public.inventories where owner_business_id=business_row.id and resource_id=recipe.output_resource_id for update;
  update public.inventories set quantity=quantity+recipe.output_quantity where id=output_inventory.id;
  insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(output_inventory.id,'production_output',recipe.output_quantity,output_inventory.quantity+recipe.output_quantity,'business',business_row.id);
  update public.accounts set balance_cents=balance_cents-recipe.operating_cost_cents where id=business_account.id;
  update public.accounts set balance_cents=balance_cents+recipe.operating_cost_cents where id=treasury_account.id;
  update public.businesses set last_produced_at=now() where id=business_row.id;
  transaction_id:=private.new_ledger_transaction((select world_id from public.nations where id=business_row.nation_id),business_row.nation_id,'operating_expense','Hourly operating expense','business',business_row.id,'produce:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,business_account.id,-recipe.operating_cost_cents,business_account.balance_cents-recipe.operating_cost_cents),
    (transaction_id,treasury_account.id,recipe.operating_cost_cents,treasury_account.balance_cents+recipe.operating_cost_cents);
  result:=jsonb_build_object('business_id',business_row.id,'resource_id',recipe.output_resource_id,'quantity_produced',recipe.output_quantity,'operating_cost_cents',recipe.operating_cost_cents);
  return private.finish_action(request_id,result);
end;
$$;

create or replace function public.purchase_land(p_plot_id bigint, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype; plot_row public.land_plots%rowtype; buyer public.accounts%rowtype; treasury public.accounts%rowtype; transaction_id bigint; result jsonb;
begin
  action:=private.start_action('purchase_land',p_idempotency_key,10); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen_row from public.citizens where id=citizen_id;
  select * into plot_row from public.land_plots where id=p_plot_id and nation_id=citizen_row.nation_id for update;
  if plot_row.id is null or plot_row.public_trust or plot_row.owner_citizen_id is not null or exists(select 1 from public.businesses where plot_id=plot_row.id) then raise exception 'plot is not available'; end if;
  select * into buyer from public.accounts where owner_citizen_id=citizen_id for update;
  select * into treasury from public.accounts where nation_id=citizen_row.nation_id and account_type='treasury' for update;
  if buyer.balance_cents < plot_row.price_cents then raise exception 'insufficient funds'; end if;
  update public.accounts set balance_cents=balance_cents-plot_row.price_cents where id=buyer.id;
  update public.accounts set balance_cents=balance_cents+plot_row.price_cents where id=treasury.id;
  update public.land_plots set owner_citizen_id=citizen_id where id=plot_row.id;
  transaction_id:=private.new_ledger_transaction(citizen_row.world_id,citizen_row.nation_id,'land_purchase','Purchased '||plot_row.name,'land_plot',plot_row.id,'land:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,buyer.id,-plot_row.price_cents,buyer.balance_cents-plot_row.price_cents),(transaction_id,treasury.id,plot_row.price_cents,treasury.balance_cents+plot_row.price_cents);
  result:=jsonb_build_object('plot_id',plot_row.id,'price_cents',plot_row.price_cents); return private.finish_action(request_id,result);
end;
$$;

create or replace function public.take_job(p_business_id bigint, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); business_row public.businesses%rowtype; active_count integer; contract_id bigint; result jsonb;
begin
  action:=private.start_action('take_job',p_idempotency_key,10); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into business_row from public.businesses where id=p_business_id and status='active' for update;
  if business_row.id is null then raise exception 'business is not hiring'; end if;
  select count(*) into active_count from public.employment_contracts where business_id=p_business_id and status='active';
  if active_count >= business_row.job_slots then raise exception 'no vacancies remain'; end if;
  update public.employment_contracts set status='resigned',ended_at=now() where citizen_id=citizen_id and status='active';
  insert into public.employment_contracts(business_id,citizen_id,wage_cents) values(p_business_id,citizen_id,business_row.wage_cents) returning id into contract_id;
  result:=jsonb_build_object('contract_id',contract_id,'business_id',p_business_id,'wage_cents',business_row.wage_cents); return private.finish_action(request_id,result);
end;
$$;

create or replace function public.resign_job(p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); contract_id bigint; result jsonb;
begin
  action:=private.start_action('resign_job',p_idempotency_key,10); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  update public.employment_contracts set status='resigned',ended_at=now() where citizen_id=citizen_id and status='active' returning id into contract_id;
  if contract_id is null then raise exception 'no active employment contract'; end if;
  result:=jsonb_build_object('contract_id',contract_id,'status','resigned'); return private.finish_action(request_id,result);
end;
$$;

create or replace function public.work_shift(p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype; contract_row public.employment_contracts%rowtype; business_account public.accounts%rowtype; citizen_account public.accounts%rowtype; treasury public.accounts%rowtype; tax_bps integer; tax_cents bigint; net_cents bigint; transaction_id bigint; result jsonb;
begin
  action:=private.start_action('work_shift',p_idempotency_key,5); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen_row from public.citizens where id=citizen_id;
  select * into contract_row from public.employment_contracts where citizen_id=citizen_id and status='active' for update;
  if contract_row.id is null then raise exception 'no active employment contract'; end if;
  if exists(select 1 from public.work_shifts where citizen_id=citizen_id and work_day=(now() at time zone 'utc')::date) then raise exception 'today''s shift is already complete'; end if;
  select income_tax_bps into tax_bps from public.government_institutions where nation_id=citizen_row.nation_id;
  tax_cents:=(contract_row.wage_cents*tax_bps+9999)/10000; net_cents:=contract_row.wage_cents-tax_cents;
  select * into business_account from public.accounts where owner_business_id=contract_row.business_id for update;
  select * into citizen_account from public.accounts where owner_citizen_id=citizen_id for update;
  select * into treasury from public.accounts where nation_id=citizen_row.nation_id and account_type='treasury' for update;
  if business_account.balance_cents < contract_row.wage_cents then raise exception 'employer cannot cover the wage'; end if;
  update public.accounts set balance_cents=balance_cents-contract_row.wage_cents where id=business_account.id;
  update public.accounts set balance_cents=balance_cents+net_cents where id=citizen_account.id;
  if tax_cents>0 then update public.accounts set balance_cents=balance_cents+tax_cents where id=treasury.id; end if;
  transaction_id:=private.new_ledger_transaction(citizen_row.world_id,citizen_row.nation_id,'wage','Daily wage settlement','employment_contract',contract_row.id,'work:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,business_account.id,-contract_row.wage_cents,business_account.balance_cents-contract_row.wage_cents),
    (transaction_id,citizen_account.id,net_cents,citizen_account.balance_cents+net_cents);
  if tax_cents>0 then insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,treasury.id,tax_cents,treasury.balance_cents+tax_cents); end if;
  insert into public.work_shifts(contract_id,citizen_id,business_id,work_day,gross_cents,tax_cents,transaction_id) values(contract_row.id,citizen_id,contract_row.business_id,(now() at time zone 'utc')::date,contract_row.wage_cents,tax_cents,transaction_id);
  result:=jsonb_build_object('gross_cents',contract_row.wage_cents,'tax_cents',tax_cents,'net_cents',net_cents,'transaction_id',transaction_id); return private.finish_action(request_id,result);
end;
$$;

create or replace function public.place_sell_order(p_resource_code text, p_quantity bigint, p_unit_price_cents bigint, p_business_id bigint, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype; resource_id bigint; inventory_row public.inventories%rowtype; order_id bigint; result jsonb;
begin
  action:=private.start_action('place_sell_order',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_quantity<1 or p_quantity>100000 or p_unit_price_cents<1 or p_unit_price_cents>100000000 then raise exception 'invalid order quantity or price'; end if;
  select * into citizen_row from public.citizens where id=citizen_id;
  select id into resource_id from public.resources where code=p_resource_code and is_tradeable;
  if resource_id is null then raise exception 'unknown resource'; end if;
  if p_business_id is null then
    select * into inventory_row from public.inventories where owner_citizen_id=citizen_id and resource_id=resource_id for update;
  else
    if not exists(select 1 from public.businesses where id=p_business_id and owner_citizen_id=citizen_id and status='active') then raise exception 'business not controlled by you'; end if;
    select * into inventory_row from public.inventories where owner_business_id=p_business_id and resource_id=resource_id for update;
  end if;
  if inventory_row.quantity<p_quantity then raise exception 'insufficient available inventory'; end if;
  update public.inventories set quantity=quantity-p_quantity,reserved_quantity=reserved_quantity+p_quantity where id=inventory_row.id;
  insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type) values(inventory_row.id,'market_reservation',-p_quantity,inventory_row.quantity-p_quantity,'market_order');
  insert into public.market_orders(nation_id,resource_id,seller_citizen_id,seller_business_id,original_quantity,remaining_quantity,unit_price_cents)
  values(citizen_row.nation_id,resource_id,case when p_business_id is null then citizen_id end,p_business_id,p_quantity,p_quantity,p_unit_price_cents) returning id into order_id;
  update public.inventory_movements set reference_id=order_id where id=(select max(id) from public.inventory_movements where inventory_id=inventory_row.id and reference_type='market_order' and reference_id is null);
  result:=jsonb_build_object('order_id',order_id,'quantity',p_quantity,'unit_price_cents',p_unit_price_cents); return private.finish_action(request_id,result);
end;
$$;

create or replace function public.cancel_market_order(p_order_id bigint, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); order_row public.market_orders%rowtype; inventory_row public.inventories%rowtype; result jsonb;
begin
  action:=private.start_action('cancel_market_order',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into order_row from public.market_orders where id=p_order_id for update;
  if order_row.id is null or order_row.status<>'open' or not(order_row.seller_citizen_id=citizen_id or order_row.seller_business_id in(select id from public.businesses where owner_citizen_id=citizen_id)) then raise exception 'open order not controlled by you'; end if;
  if order_row.seller_citizen_id is not null then select * into inventory_row from public.inventories where owner_citizen_id=order_row.seller_citizen_id and resource_id=order_row.resource_id for update;
  else select * into inventory_row from public.inventories where owner_business_id=order_row.seller_business_id and resource_id=order_row.resource_id for update; end if;
  update public.inventories set quantity=quantity+order_row.remaining_quantity,reserved_quantity=reserved_quantity-order_row.remaining_quantity where id=inventory_row.id;
  insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(inventory_row.id,'market_release',order_row.remaining_quantity,inventory_row.quantity+order_row.remaining_quantity,'market_order',order_row.id);
  update public.market_orders set status='cancelled',closed_at=now() where id=order_row.id;
  result:=jsonb_build_object('order_id',order_row.id,'released_quantity',order_row.remaining_quantity); return private.finish_action(request_id,result);
end;
$$;

create or replace function public.buy_market_order(p_order_id bigint, p_quantity bigint, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; buyer_id bigint:=private.current_citizen_id(); buyer_row public.citizens%rowtype; order_row public.market_orders%rowtype; buyer_account public.accounts%rowtype; seller_account public.accounts%rowtype; treasury public.accounts%rowtype; seller_inventory public.inventories%rowtype; buyer_inventory public.inventories%rowtype; gross bigint; tax bigint; net bigint; tax_bps integer; transaction_id bigint; trade_id bigint; result jsonb;
begin
  action:=private.start_action('buy_market_order',p_idempotency_key,30); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_quantity<1 then raise exception 'quantity must be positive'; end if;
  select * into buyer_row from public.citizens where id=buyer_id;
  select * into order_row from public.market_orders where id=p_order_id and status='open' for update;
  if order_row.id is null or order_row.remaining_quantity<p_quantity then raise exception 'insufficient order quantity'; end if;
  if order_row.seller_citizen_id=buyer_id or order_row.seller_business_id in(select id from public.businesses where owner_citizen_id=buyer_id) then raise exception 'cannot purchase your own listing'; end if;
  select market_tax_bps into tax_bps from public.government_institutions where nation_id=buyer_row.nation_id;
  gross:=p_quantity*order_row.unit_price_cents; tax:=(gross*tax_bps+9999)/10000; net:=gross-tax;
  select * into buyer_account from public.accounts where owner_citizen_id=buyer_id;
  if order_row.seller_citizen_id is not null then select * into seller_account from public.accounts where owner_citizen_id=order_row.seller_citizen_id;
  else select * into seller_account from public.accounts where owner_business_id=order_row.seller_business_id; end if;
  select * into treasury from public.accounts where nation_id=buyer_row.nation_id and account_type='treasury';
  perform 1 from public.accounts where id in(buyer_account.id,seller_account.id,treasury.id) order by id for update;
  select * into buyer_account from public.accounts where id=buyer_account.id;
  select * into seller_account from public.accounts where id=seller_account.id;
  select * into treasury from public.accounts where id=treasury.id;
  if buyer_account.balance_cents<gross then raise exception 'insufficient funds'; end if;
  if order_row.seller_citizen_id is not null then select * into seller_inventory from public.inventories where owner_citizen_id=order_row.seller_citizen_id and resource_id=order_row.resource_id for update;
  else select * into seller_inventory from public.inventories where owner_business_id=order_row.seller_business_id and resource_id=order_row.resource_id for update; end if;
  if seller_inventory.reserved_quantity<p_quantity then raise exception 'reserved stock is inconsistent'; end if;
  select * into buyer_inventory from public.inventories where owner_citizen_id=buyer_id and resource_id=order_row.resource_id for update;
  update public.accounts set balance_cents=balance_cents-gross where id=buyer_account.id;
  update public.accounts set balance_cents=balance_cents+net where id=seller_account.id;
  if tax>0 then update public.accounts set balance_cents=balance_cents+tax where id=treasury.id; end if;
  update public.inventories set reserved_quantity=reserved_quantity-p_quantity where id=seller_inventory.id;
  update public.inventories set quantity=quantity+p_quantity where id=buyer_inventory.id;
  update public.market_orders set remaining_quantity=remaining_quantity-p_quantity,status=case when remaining_quantity=p_quantity then 'filled' else 'open' end,closed_at=case when remaining_quantity=p_quantity then now() end where id=order_row.id;
  transaction_id:=private.new_ledger_transaction(buyer_row.world_id,buyer_row.nation_id,'market_trade','Purchased resource listing','market_order',order_row.id,'trade:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,buyer_account.id,-gross,buyer_account.balance_cents-gross),(transaction_id,seller_account.id,net,seller_account.balance_cents+net);
  if tax>0 then insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,treasury.id,tax,treasury.balance_cents+tax); end if;
  insert into public.market_trades(order_id,buyer_citizen_id,seller_citizen_id,seller_business_id,resource_id,quantity,unit_price_cents,gross_cents,tax_cents,transaction_id) values(order_row.id,buyer_id,order_row.seller_citizen_id,order_row.seller_business_id,order_row.resource_id,p_quantity,order_row.unit_price_cents,gross,tax,transaction_id) returning id into trade_id;
  insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(buyer_inventory.id,'market_purchase',p_quantity,buyer_inventory.quantity+p_quantity,'market_trade',trade_id);
  result:=jsonb_build_object('trade_id',trade_id,'order_id',order_row.id,'quantity',p_quantity,'gross_cents',gross,'tax_cents',tax,'transaction_id',transaction_id); return private.finish_action(request_id,result);
end;
$$;
