-- Real elections, bounded policy authority, idempotent simulation ticks, RLS, and grants.

create or replace function public.get_world_state()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare citizen_id bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype; result jsonb;
begin
  if citizen_id is null then raise exception 'complete citizen onboarding first'; end if;
  select * into citizen_row from public.citizens where id=citizen_id;
  select jsonb_build_object(
    'citizen_count',(select count(*) from public.citizens where nation_id=citizen_row.nation_id and status='active'),
    'profiles',(select coalesce(jsonb_agg(jsonb_build_object('citizen_id',p.citizen_id,'username',p.username,'title',p.title,'district',p.district,'biography',p.biography,'campaign_statement',p.campaign_statement) order by p.citizen_id),'[]'::jsonb) from public.citizen_profiles p join public.citizens c on c.id=p.citizen_id where c.nation_id=citizen_row.nation_id and c.status='active'),
    'resources',(select jsonb_agg(to_jsonb(r) order by r.id) from public.resources r),
    'plots',(select coalesce(jsonb_agg(jsonb_build_object('id',lp.id,'plot_key',lp.plot_key,'name',lp.name,'terrain',lp.terrain,'resource_id',lp.resource_id,'yield_index',lp.yield_index,'price_cents',lp.price_cents,'owner_citizen_id',lp.owner_citizen_id,'public_trust',lp.public_trust) order by lp.id),'[]'::jsonb) from public.land_plots lp where lp.world_id=citizen_row.world_id),
    'businesses',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'business_type',b.business_type,'owner_citizen_id',b.owner_citizen_id,'owner_username',p.username,'is_system_operated',b.is_system_operated,'job_slots',b.job_slots,'wage_cents',b.wage_cents,'status',b.status,'employee_count',(select count(*) from public.employment_contracts ec where ec.business_id=b.id and ec.status='active')) order by b.id),'[]'::jsonb) from public.businesses b left join public.citizen_profiles p on p.citizen_id=b.owner_citizen_id where b.nation_id=citizen_row.nation_id),
    'market_orders',(select coalesce(jsonb_agg(jsonb_build_object('id',mo.id,'resource_id',mo.resource_id,'resource_code',r.code,'resource_name',r.name,'seller_citizen_id',mo.seller_citizen_id,'seller_business_id',mo.seller_business_id,'seller_name',coalesce(cp.username::text,b.name::text),'system_operated',coalesce(b.is_system_operated,false),'remaining_quantity',mo.remaining_quantity,'unit_price_cents',mo.unit_price_cents,'created_at',mo.created_at) order by mo.unit_price_cents,mo.created_at,mo.id),'[]'::jsonb) from public.market_orders mo join public.resources r on r.id=mo.resource_id left join public.citizen_profiles cp on cp.citizen_id=mo.seller_citizen_id left join public.businesses b on b.id=mo.seller_business_id where mo.nation_id=citizen_row.nation_id and mo.status='open'),
    'recent_trades',(select coalesce(jsonb_agg(row_data order by created_at desc,id desc),'[]'::jsonb) from (select mt.id,mt.resource_id,r.code as resource_code,mt.quantity,mt.unit_price_cents,mt.gross_cents,mt.tax_cents,mt.created_at from public.market_trades mt join public.resources r on r.id=mt.resource_id join public.market_orders mo on mo.id=mt.order_id where mo.nation_id=citizen_row.nation_id order by mt.created_at desc,mt.id desc limit 30) row_data),
    'government',(select jsonb_build_object('id',g.id,'president_citizen_id',g.president_citizen_id,'president_username',p.username,'income_tax_bps',g.income_tax_bps,'corporate_tax_bps',g.corporate_tax_bps,'market_tax_bps',g.market_tax_bps,'presidential_term_days',g.presidential_term_days,'president_term_ends_at',g.president_term_ends_at,'treasury_balance_cents',(select balance_cents from public.accounts where nation_id=g.nation_id and account_type='treasury')) from public.government_institutions g left join public.citizen_profiles p on p.citizen_id=g.president_citizen_id where g.nation_id=citizen_row.nation_id),
    'election',(select jsonb_build_object('id',e.id,'title',e.title,'status',e.status,'starts_at',e.starts_at,'ends_at',e.ends_at,'winner_candidate_id',e.winner_candidate_id,'candidates',(select coalesce(jsonb_agg(jsonb_build_object('id',ca.id,'citizen_id',ca.citizen_id,'username',cp.username,'party_name',ca.party_name,'statement',ca.statement,'votes',(select count(*) from public.ballots ba where ba.candidate_id=ca.id)) order by ca.id),'[]'::jsonb) from public.candidates ca join public.citizen_profiles cp on cp.citizen_id=ca.citizen_id where ca.election_id=e.id)) from public.elections e where e.nation_id=citizen_row.nation_id and e.status in('scheduled','open') order by e.starts_at limit 1),
    'proposals',(select coalesce(jsonb_agg(jsonb_build_object('id',pp.id,'proposer_citizen_id',pp.proposer_citizen_id,'proposer_username',cp.username,'title',pp.title,'summary',pp.summary,'policy_type',pp.policy_type,'proposed_value',pp.proposed_value,'status',pp.status,'opens_at',pp.opens_at,'closes_at',pp.closes_at,'yes_votes',(select count(*) from public.policy_votes pv where pv.proposal_id=pp.id and pv.support),'no_votes',(select count(*) from public.policy_votes pv where pv.proposal_id=pp.id and not pv.support)) order by pp.created_at desc),'[]'::jsonb) from public.policy_proposals pp join public.citizen_profiles cp on cp.citizen_id=pp.proposer_citizen_id where pp.nation_id=citizen_row.nation_id),
    'events',(select coalesce(jsonb_agg(row_data order by created_at desc,id desc),'[]'::jsonb) from (select id,event_type,category,headline,body,metadata,created_at from public.world_events where world_id=citizen_row.world_id and visibility='public' order by created_at desc,id desc limit 50) row_data),
    'ticks',(select coalesce(jsonb_agg(row_data order by scheduled_for desc),'[]'::jsonb) from (select id,tick_type,scheduled_for,status,processed_count,completed_at from public.simulation_ticks where world_id=citizen_row.world_id order by scheduled_for desc limit 20) row_data)
  ) into result;
  return result;
end;
$$;

create or replace function public.declare_candidacy(p_election_id bigint,p_party_name text,p_statement text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); election_row public.elections%rowtype; candidate_id bigint; result jsonb;
begin
  action:=private.start_action('declare_candidacy',p_idempotency_key,5); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into election_row from public.elections where id=p_election_id for update;
  if election_row.id is null or election_row.status<>'open' or now() not between election_row.starts_at and election_row.ends_at then raise exception 'election is not open'; end if;
  insert into public.candidates(election_id,citizen_id,party_name,statement) values(p_election_id,citizen_id,trim(p_party_name),trim(p_statement)) returning id into candidate_id;
  update public.citizen_profiles set campaign_statement=trim(p_statement) where citizen_id=citizen_id;
  result:=jsonb_build_object('candidate_id',candidate_id,'election_id',p_election_id); return private.finish_action(request_id,result);
end;
$$;

create or replace function public.cast_ballot(p_election_id bigint,p_candidate_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); election_row public.elections%rowtype; ballot_id bigint; result jsonb;
begin
  action:=private.start_action('cast_ballot',p_idempotency_key,5); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into election_row from public.elections where id=p_election_id for share;
  if election_row.id is null or election_row.status<>'open' or now() not between election_row.starts_at and election_row.ends_at then raise exception 'election is not open'; end if;
  if not exists(select 1 from public.candidates where id=p_candidate_id and election_id=p_election_id) then raise exception 'candidate is not in this election'; end if;
  insert into public.ballots(election_id,candidate_id,citizen_id) values(p_election_id,p_candidate_id,citizen_id) returning id into ballot_id;
  result:=jsonb_build_object('ballot_id',ballot_id,'election_id',p_election_id); return private.finish_action(request_id,result);
end;
$$;

create or replace function public.propose_policy(p_title text,p_summary text,p_policy_type text,p_proposed_value integer,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype; proposal_id bigint; result jsonb;
begin
  action:=private.start_action('propose_policy',p_idempotency_key,5); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen_row from public.citizens where id=citizen_id;
  if not exists(select 1 from public.government_institutions where nation_id=citizen_row.nation_id and president_citizen_id=citizen_id and president_term_ends_at>now()) then raise exception 'only the serving president may introduce tax policy'; end if;
  insert into public.policy_proposals(nation_id,proposer_citizen_id,title,summary,policy_type,proposed_value,closes_at)
  values(citizen_row.nation_id,citizen_id,trim(p_title),trim(p_summary),p_policy_type,p_proposed_value,now()+interval '24 hours') returning id into proposal_id;
  result:=jsonb_build_object('proposal_id',proposal_id,'closes_at',now()+interval '24 hours'); return private.finish_action(request_id,result);
end;
$$;

create or replace function public.vote_policy(p_proposal_id bigint,p_support boolean,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); proposal_row public.policy_proposals%rowtype; vote_id bigint; result jsonb;
begin
  action:=private.start_action('vote_policy',p_idempotency_key,10); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into proposal_row from public.policy_proposals where id=p_proposal_id for share;
  if proposal_row.id is null or proposal_row.status<>'voting' or now() not between proposal_row.opens_at and proposal_row.closes_at then raise exception 'proposal is not open for voting'; end if;
  insert into public.policy_votes(proposal_id,citizen_id,support) values(p_proposal_id,citizen_id,p_support) returning id into vote_id;
  result:=jsonb_build_object('vote_id',vote_id,'proposal_id',p_proposal_id,'support',p_support); return private.finish_action(request_id,result);
end;
$$;

create or replace function private.finalize_government_windows()
returns integer language plpgsql security definer set search_path = '' as $$
declare election_row record; proposal_row record; winner_id bigint; winner_citizen_id bigint; yes_count bigint; no_count bigint; processed integer:=0;
begin
  for election_row in select * from public.elections where status='open' and ends_at<=now() order by id for update skip locked loop
    select c.id,c.citizen_id into winner_id,winner_citizen_id from public.candidates c left join public.ballots b on b.candidate_id=c.id where c.election_id=election_row.id group by c.id,c.citizen_id order by count(b.id) desc,c.id asc limit 1;
    update public.elections set status='closed',winner_candidate_id=winner_id where id=election_row.id;
    if winner_citizen_id is not null then
      update public.government_institutions set president_citizen_id=winner_citizen_id,president_term_ends_at=now()+(presidential_term_days||' days')::interval where nation_id=election_row.nation_id;
      insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata)
      select n.world_id,n.id,'president_elected','government',cp.username||' elected president','Citizens have elected a real player to a limited presidential term.',jsonb_build_object('citizen_id',winner_citizen_id,'election_id',election_row.id)
      from public.nations n join public.citizen_profiles cp on cp.citizen_id=winner_citizen_id where n.id=election_row.nation_id;
    end if;
    processed:=processed+1;
  end loop;
  for proposal_row in select * from public.policy_proposals where status='voting' and closes_at<=now() order by id for update skip locked loop
    select count(*) filter(where support),count(*) filter(where not support) into yes_count,no_count from public.policy_votes where proposal_id=proposal_row.id;
    if yes_count>no_count and yes_count>0 then
      update public.policy_proposals set status='enacted',enacted_at=now() where id=proposal_row.id;
      update public.government_institutions set
        market_tax_bps=case when proposal_row.policy_type='market_tax' then proposal_row.proposed_value else market_tax_bps end,
        income_tax_bps=case when proposal_row.policy_type='income_tax' then proposal_row.proposed_value else income_tax_bps end,
        corporate_tax_bps=case when proposal_row.policy_type='corporate_tax' then proposal_row.proposed_value else corporate_tax_bps end
      where nation_id=proposal_row.nation_id;
    else update public.policy_proposals set status='rejected' where id=proposal_row.id; end if;
    processed:=processed+1;
  end loop;
  return processed;
end;
$$;

create or replace function private.process_hourly_tick(p_scheduled_for timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare world_row public.worlds%rowtype; tick_id bigint; business_row record; business_account public.accounts%rowtype; treasury public.accounts%rowtype; input_inventory public.inventories%rowtype; output_inventory public.inventories%rowtype; transaction_id bigint; processed integer:=0;
begin
  if not pg_try_advisory_xact_lock(hashtext('sovereign_hourly_tick'),extract(epoch from date_trunc('hour',p_scheduled_for))::integer) then return jsonb_build_object('status','locked'); end if;
  select * into world_row from public.worlds where slug='aster';
  insert into public.simulation_ticks(world_id,tick_type,scheduled_for) values(world_row.id,'hourly',date_trunc('hour',p_scheduled_for)) on conflict do nothing returning id into tick_id;
  if tick_id is null then return jsonb_build_object('status','already_processed'); end if;
  for business_row in
    select b.*,br.output_resource_id,br.output_quantity,br.input_resource_id,br.input_quantity,br.operating_cost_cents
    from public.businesses b join public.business_recipes br on br.business_type=b.business_type
    where b.status='active' and b.owner_citizen_id is not null and (b.last_produced_at is null or b.last_produced_at<date_trunc('hour',p_scheduled_for))
    order by b.id for update of b skip locked limit 250
  loop
    select * into business_account from public.accounts where owner_business_id=business_row.id for update;
    select * into treasury from public.accounts where nation_id=business_row.nation_id and account_type='treasury' for update;
    if business_account.balance_cents<business_row.operating_cost_cents then continue; end if;
    if business_row.input_resource_id is not null then
      select * into input_inventory from public.inventories where owner_business_id=business_row.id and resource_id=business_row.input_resource_id for update;
      if input_inventory.quantity<business_row.input_quantity then continue; end if;
      update public.inventories set quantity=quantity-business_row.input_quantity where id=input_inventory.id;
      insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(input_inventory.id,'scheduled_production_input',-business_row.input_quantity,input_inventory.quantity-business_row.input_quantity,'simulation_tick',tick_id);
    end if;
    select * into output_inventory from public.inventories where owner_business_id=business_row.id and resource_id=business_row.output_resource_id for update;
    update public.inventories set quantity=quantity+business_row.output_quantity where id=output_inventory.id;
    insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(output_inventory.id,'scheduled_production_output',business_row.output_quantity,output_inventory.quantity+business_row.output_quantity,'simulation_tick',tick_id);
    update public.accounts set balance_cents=balance_cents-business_row.operating_cost_cents where id=business_account.id;
    update public.accounts set balance_cents=balance_cents+business_row.operating_cost_cents where id=treasury.id;
    update public.businesses set last_produced_at=date_trunc('hour',p_scheduled_for) where id=business_row.id;
    transaction_id:=private.new_ledger_transaction(world_row.id,business_row.nation_id,'operating_expense','Scheduled hourly operating expense','simulation_tick',tick_id,'tick:'||tick_id||':business:'||business_row.id);
    insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,business_account.id,-business_row.operating_cost_cents,business_account.balance_cents-business_row.operating_cost_cents),(transaction_id,treasury.id,business_row.operating_cost_cents,treasury.balance_cents+business_row.operating_cost_cents);
    processed:=processed+1;
  end loop;
  processed:=processed+private.finalize_government_windows();
  update public.worlds set simulation_time=greatest(simulation_time,p_scheduled_for) where id=world_row.id;
  update public.simulation_ticks set status='completed',processed_count=processed,completed_at=now() where id=tick_id;
  return jsonb_build_object('status','completed','tick_id',tick_id,'processed_count',processed);
exception when others then
  if tick_id is not null then update public.simulation_ticks set status='failed',error_message=sqlerrm,completed_at=now() where id=tick_id; end if;
  raise;
end;
$$;

create or replace function private.process_daily_tick(p_scheduled_for timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare world_row public.worlds%rowtype; tick_id bigint; citizen_row record; food_inventory public.inventories%rowtype; processed integer:=0;
begin
  if not pg_try_advisory_xact_lock(hashtext('sovereign_daily_tick'),extract(epoch from date_trunc('day',p_scheduled_for))::integer) then return jsonb_build_object('status','locked'); end if;
  select * into world_row from public.worlds where slug='aster';
  insert into public.simulation_ticks(world_id,tick_type,scheduled_for) values(world_row.id,'daily',date_trunc('day',p_scheduled_for)) on conflict do nothing returning id into tick_id;
  if tick_id is null then return jsonb_build_object('status','already_processed'); end if;
  for citizen_row in select c.id from public.citizens c where c.world_id=world_row.id and c.status='active' order by c.id for update skip locked limit 1000 loop
    select i.* into food_inventory from public.inventories i join public.resources r on r.id=i.resource_id where i.owner_citizen_id=citizen_row.id and r.code='food' for update;
    if food_inventory.quantity>0 then
      update public.inventories set quantity=quantity-1 where id=food_inventory.id;
      update public.citizens set wellbeing=least(100,wellbeing+1) where id=citizen_row.id;
      insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(food_inventory.id,'daily_consumption',-1,food_inventory.quantity-1,'simulation_tick',tick_id);
    else update public.citizens set wellbeing=greatest(0,wellbeing-12) where id=citizen_row.id; end if;
    processed:=processed+1;
  end loop;
  update public.simulation_ticks set status='completed',processed_count=processed,completed_at=now() where id=tick_id;
  return jsonb_build_object('status','completed','tick_id',tick_id,'processed_count',processed);
exception when others then
  if tick_id is not null then update public.simulation_ticks set status='failed',error_message=sqlerrm,completed_at=now() where id=tick_id; end if;
  raise;
end;
$$;

create or replace function private.catch_up_simulation()
returns void language plpgsql security definer set search_path = '' as $$
declare v_world_id bigint; last_hour timestamptz; last_day timestamptz; tick_time timestamptz;
begin
  select id into v_world_id from public.worlds where slug='aster';
  select coalesce(max(scheduled_for),date_trunc('hour',now())-interval '1 hour') into last_hour from public.simulation_ticks where world_id=v_world_id and tick_type='hourly' and status='completed';
  for tick_time in select generate_series(last_hour+interval '1 hour',date_trunc('hour',now()),interval '1 hour') limit 24 loop perform private.process_hourly_tick(tick_time); end loop;
  select coalesce(max(scheduled_for),date_trunc('day',now())-interval '1 day') into last_day from public.simulation_ticks where world_id=v_world_id and tick_type='daily' and status='completed';
  for tick_time in select generate_series(last_day+interval '1 day',date_trunc('day',now()),interval '1 day') limit 7 loop perform private.process_daily_tick(tick_time); end loop;
end;
$$;

do $$
declare table_name text;
begin
  foreach table_name in array array['worlds','nations','resources','citizens','citizen_profiles','land_plots','business_recipes','businesses','government_institutions','accounts','ledger_transactions','ledger_entries','inventories','inventory_movements','employment_contracts','work_shifts','market_orders','market_trades','elections','candidates','ballots','policy_proposals','policy_votes','simulation_ticks','world_events']
  loop execute format('alter table public.%I enable row level security',table_name); end loop;
end $$;

create policy worlds_read on public.worlds for select to authenticated using (true);
create policy nations_read on public.nations for select to authenticated using (true);
create policy resources_read on public.resources for select to authenticated using (true);
create policy citizen_own_read on public.citizens for select to authenticated using (user_id=(select auth.uid()));
create policy citizen_profiles_read on public.citizen_profiles for select to authenticated using (true);
create policy land_plots_read on public.land_plots for select to authenticated using (true);
create policy recipes_read on public.business_recipes for select to authenticated using (true);
create policy businesses_read on public.businesses for select to authenticated using (true);
create policy government_read on public.government_institutions for select to authenticated using (true);
create policy accounts_owner_read on public.accounts for select to authenticated using (owner_citizen_id=private.current_citizen_id() or owner_business_id in(select id from public.businesses where owner_citizen_id=private.current_citizen_id()) or account_type='treasury');
create policy ledger_transactions_owner_read on public.ledger_transactions for select to authenticated using (exists(select 1 from public.ledger_entries le join public.accounts a on a.id=le.account_id where le.transaction_id=ledger_transactions.id and (a.owner_citizen_id=private.current_citizen_id() or a.owner_business_id in(select id from public.businesses where owner_citizen_id=private.current_citizen_id()))));
create policy ledger_entries_owner_read on public.ledger_entries for select to authenticated using (exists(select 1 from public.accounts a where a.id=ledger_entries.account_id and (a.owner_citizen_id=private.current_citizen_id() or a.owner_business_id in(select id from public.businesses where owner_citizen_id=private.current_citizen_id()))));
create policy inventories_owner_read on public.inventories for select to authenticated using (owner_citizen_id=private.current_citizen_id() or owner_business_id in(select id from public.businesses where owner_citizen_id=private.current_citizen_id()));
create policy inventory_movements_owner_read on public.inventory_movements for select to authenticated using (exists(select 1 from public.inventories i where i.id=inventory_movements.inventory_id and (i.owner_citizen_id=private.current_citizen_id() or i.owner_business_id in(select id from public.businesses where owner_citizen_id=private.current_citizen_id()))));
create policy employment_participant_read on public.employment_contracts for select to authenticated using (citizen_id=private.current_citizen_id() or business_id in(select id from public.businesses where owner_citizen_id=private.current_citizen_id()));
create policy work_shifts_participant_read on public.work_shifts for select to authenticated using (citizen_id=private.current_citizen_id() or business_id in(select id from public.businesses where owner_citizen_id=private.current_citizen_id()));
create policy market_orders_read on public.market_orders for select to authenticated using (true);
create policy market_trades_read on public.market_trades for select to authenticated using (true);
create policy elections_read on public.elections for select to authenticated using (true);
create policy candidates_read on public.candidates for select to authenticated using (true);
create policy ballots_own_read on public.ballots for select to authenticated using (citizen_id=private.current_citizen_id());
create policy proposals_read on public.policy_proposals for select to authenticated using (true);
create policy policy_votes_own_read on public.policy_votes for select to authenticated using (citizen_id=private.current_citizen_id());
create policy simulation_ticks_read on public.simulation_ticks for select to authenticated using (true);
create policy world_events_public_read on public.world_events for select to authenticated using (visibility='public');

grant usage on schema public to authenticated;
grant select on public.worlds,public.nations,public.resources,public.citizens,public.citizen_profiles,public.land_plots,public.business_recipes,public.businesses,public.government_institutions,public.accounts,public.ledger_transactions,public.ledger_entries,public.inventories,public.inventory_movements,public.employment_contracts,public.work_shifts,public.market_orders,public.market_trades,public.elections,public.candidates,public.ballots,public.policy_proposals,public.policy_votes,public.simulation_ticks,public.world_events to authenticated;

revoke execute on all functions in schema public from public,anon,authenticated;
grant execute on function public.onboard_citizen(text,text),public.get_player_state(),public.get_world_state(),public.register_business(text,text,bigint,text),public.produce_business(bigint,text),public.purchase_land(bigint,text),public.take_job(bigint,text),public.resign_job(text),public.work_shift(text),public.place_sell_order(text,bigint,bigint,bigint,text),public.cancel_market_order(bigint,text),public.buy_market_order(bigint,bigint,text),public.declare_candidacy(bigint,text,text,text),public.cast_ballot(bigint,bigint,text),public.propose_policy(text,text,text,integer,text),public.vote_policy(bigint,boolean,text) to authenticated;

revoke execute on all functions in schema private from public,anon,authenticated;

select cron.schedule('sovereign-simulation-catchup','*/10 * * * *','select private.catch_up_simulation();')
where not exists(select 1 from cron.job where jobname='sovereign-simulation-catchup');
