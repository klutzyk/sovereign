-- Remove PL/pgSQL variable/column name collisions from action RPCs.

create or replace function public.take_job(p_business_id bigint, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; v_citizen_id bigint:=private.current_citizen_id(); business_row public.businesses%rowtype; active_count integer; contract_id bigint; result jsonb;
begin
  action:=private.start_action('take_job',p_idempotency_key,10); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if v_citizen_id is null then raise exception 'complete citizen onboarding first'; end if;
  select * into business_row from public.businesses where id=p_business_id and status='active' for update;
  if business_row.id is null then raise exception 'business is not hiring'; end if;
  select count(*) into active_count from public.employment_contracts ec where ec.business_id=p_business_id and ec.status='active';
  if active_count >= business_row.job_slots then raise exception 'no vacancies remain'; end if;
  update public.employment_contracts ec set status='resigned',ended_at=now() where ec.citizen_id=v_citizen_id and ec.status='active';
  insert into public.employment_contracts(business_id,citizen_id,wage_cents) values(p_business_id,v_citizen_id,business_row.wage_cents) returning id into contract_id;
  result:=jsonb_build_object('contract_id',contract_id,'business_id',p_business_id,'wage_cents',business_row.wage_cents); return private.finish_action(request_id,result);
end;
$$;

create or replace function public.resign_job(p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; v_citizen_id bigint:=private.current_citizen_id(); contract_id bigint; result jsonb;
begin
  action:=private.start_action('resign_job',p_idempotency_key,10); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  update public.employment_contracts ec set status='resigned',ended_at=now() where ec.citizen_id=v_citizen_id and ec.status='active' returning ec.id into contract_id;
  if contract_id is null then raise exception 'no active employment contract'; end if;
  result:=jsonb_build_object('contract_id',contract_id,'status','resigned'); return private.finish_action(request_id,result);
end;
$$;

create or replace function public.work_shift(p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; v_citizen_id bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype; contract_row public.employment_contracts%rowtype; business_account public.accounts%rowtype; citizen_account public.accounts%rowtype; treasury public.accounts%rowtype; tax_bps integer; tax_cents bigint; net_cents bigint; transaction_id bigint; result jsonb;
begin
  action:=private.start_action('work_shift',p_idempotency_key,5); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen_row from public.citizens c where c.id=v_citizen_id;
  select * into contract_row from public.employment_contracts ec where ec.citizen_id=v_citizen_id and ec.status='active' for update;
  if contract_row.id is null then raise exception 'no active employment contract'; end if;
  if exists(select 1 from public.work_shifts ws where ws.citizen_id=v_citizen_id and ws.work_day=(now() at time zone 'utc')::date) then raise exception 'today''s shift is already complete'; end if;
  select gi.income_tax_bps into tax_bps from public.government_institutions gi where gi.nation_id=citizen_row.nation_id;
  tax_cents:=(contract_row.wage_cents*tax_bps+9999)/10000; net_cents:=contract_row.wage_cents-tax_cents;
  select * into business_account from public.accounts a where a.owner_business_id=contract_row.business_id for update;
  select * into citizen_account from public.accounts a where a.owner_citizen_id=v_citizen_id for update;
  select * into treasury from public.accounts a where a.nation_id=citizen_row.nation_id and a.account_type='treasury' for update;
  if business_account.balance_cents < contract_row.wage_cents then raise exception 'employer cannot cover the wage'; end if;
  update public.accounts set balance_cents=balance_cents-contract_row.wage_cents where id=business_account.id;
  update public.accounts set balance_cents=balance_cents+net_cents where id=citizen_account.id;
  if tax_cents>0 then update public.accounts set balance_cents=balance_cents+tax_cents where id=treasury.id; end if;
  transaction_id:=private.new_ledger_transaction(citizen_row.world_id,citizen_row.nation_id,'wage','Daily wage settlement','employment_contract',contract_row.id,'work:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,business_account.id,-contract_row.wage_cents,business_account.balance_cents-contract_row.wage_cents),
    (transaction_id,citizen_account.id,net_cents,citizen_account.balance_cents+net_cents);
  if tax_cents>0 then insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,treasury.id,tax_cents,treasury.balance_cents+tax_cents); end if;
  insert into public.work_shifts(contract_id,citizen_id,business_id,work_day,gross_cents,tax_cents,transaction_id) values(contract_row.id,v_citizen_id,contract_row.business_id,(now() at time zone 'utc')::date,contract_row.wage_cents,tax_cents,transaction_id);
  result:=jsonb_build_object('gross_cents',contract_row.wage_cents,'tax_cents',tax_cents,'net_cents',net_cents,'transaction_id',transaction_id); return private.finish_action(request_id,result);
end;
$$;

create or replace function public.place_sell_order(p_resource_code text, p_quantity bigint, p_unit_price_cents bigint, p_business_id bigint, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; v_citizen_id bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype; v_resource_id bigint; inventory_row public.inventories%rowtype; v_order_id bigint; result jsonb;
begin
  action:=private.start_action('place_sell_order',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_quantity<1 or p_quantity>100000 or p_unit_price_cents<1 or p_unit_price_cents>100000000 then raise exception 'invalid order quantity or price'; end if;
  select * into citizen_row from public.citizens c where c.id=v_citizen_id;
  if citizen_row.id is null then raise exception 'complete citizen onboarding first'; end if;
  select r.id into v_resource_id from public.resources r where r.code=p_resource_code and r.is_tradeable;
  if v_resource_id is null then raise exception 'unknown resource'; end if;
  if p_business_id is null then
    select * into inventory_row from public.inventories i where i.owner_citizen_id=v_citizen_id and i.resource_id=v_resource_id for update;
  else
    if not exists(select 1 from public.businesses b where b.id=p_business_id and b.owner_citizen_id=v_citizen_id and b.status='active') then raise exception 'business not controlled by you'; end if;
    select * into inventory_row from public.inventories i where i.owner_business_id=p_business_id and i.resource_id=v_resource_id for update;
  end if;
  if inventory_row.quantity<p_quantity then raise exception 'insufficient available inventory'; end if;
  update public.inventories set quantity=quantity-p_quantity,reserved_quantity=reserved_quantity+p_quantity where id=inventory_row.id;
  insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type) values(inventory_row.id,'market_reservation',-p_quantity,inventory_row.quantity-p_quantity,'market_order');
  insert into public.market_orders(nation_id,resource_id,seller_citizen_id,seller_business_id,original_quantity,remaining_quantity,unit_price_cents)
  values(citizen_row.nation_id,v_resource_id,case when p_business_id is null then v_citizen_id end,p_business_id,p_quantity,p_quantity,p_unit_price_cents) returning id into v_order_id;
  update public.inventory_movements set reference_id=v_order_id where id=(select max(im.id) from public.inventory_movements im where im.inventory_id=inventory_row.id and im.reference_type='market_order' and im.reference_id is null);
  result:=jsonb_build_object('order_id',v_order_id,'quantity',p_quantity,'unit_price_cents',p_unit_price_cents); return private.finish_action(request_id,result);
end;
$$;

create or replace function public.declare_candidacy(p_election_id bigint,p_party_name text,p_statement text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; v_citizen_id bigint:=private.current_citizen_id(); election_row public.elections%rowtype; candidate_id bigint; result jsonb;
begin
  action:=private.start_action('declare_candidacy',p_idempotency_key,5); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if char_length(trim(p_party_name))<2 or char_length(trim(p_statement))<12 then raise exception 'party and campaign statement are required'; end if;
  select * into election_row from public.elections e where e.id=p_election_id for update;
  if election_row.id is null or election_row.status<>'open' or now() not between election_row.starts_at and election_row.ends_at then raise exception 'election is not open'; end if;
  insert into public.candidates(election_id,citizen_id,party_name,statement) values(p_election_id,v_citizen_id,trim(p_party_name),trim(p_statement)) returning id into candidate_id;
  update public.citizen_profiles cp set campaign_statement=trim(p_statement) where cp.citizen_id=v_citizen_id;
  result:=jsonb_build_object('candidate_id',candidate_id,'election_id',p_election_id); return private.finish_action(request_id,result);
end;
$$;
