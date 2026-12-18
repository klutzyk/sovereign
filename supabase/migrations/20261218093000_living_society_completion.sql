-- Milestone 4.1: complete social controls, treasury-backed welfare and food
-- subsidies, and a concise server-derived personal activity read model.

-- Supabase table defaults are broader than Sovereign's RPC-only mutation model.
revoke all on public.citizen_achievements,public.political_parties,public.party_memberships,public.party_endorsements,public.public_statements,public.statement_comments,public.statement_reactions,public.content_reports,public.citizen_blocks from anon,authenticated;
grant select on public.citizen_achievements,public.political_parties,public.party_memberships,public.party_endorsements,public.public_statements,public.statement_comments,public.statement_reactions,public.content_reports,public.citizen_blocks to authenticated;

alter table public.government_institutions
  add column welfare_payment_cents bigint not null default 0 check (welfare_payment_cents between 0 and 100000),
  add column welfare_eligibility_wellbeing integer not null default 45 check (welfare_eligibility_wellbeing between 0 and 100),
  add column welfare_effective_at timestamptz,
  add column food_subsidy_bps integer not null default 0 check (food_subsidy_bps between 0 and 5000),
  add column food_subsidy_effective_at timestamptz,
  add column food_subsidy_daily_unit_limit integer not null default 5 check (food_subsidy_daily_unit_limit between 1 and 20),
  add column food_subsidy_max_unit_price_cents bigint not null default 1000 check (food_subsidy_max_unit_price_cents between 1 and 10000);

alter table public.market_trades add column subsidy_cents bigint not null default 0 check (subsidy_cents >= 0 and subsidy_cents <= gross_cents);

alter table public.policy_proposals drop constraint policy_proposals_policy_type_check;
alter table public.policy_proposals add constraint policy_proposals_policy_type_check check (policy_type in ('market_tax','income_tax','corporate_tax','welfare_payment','food_subsidy'));
alter table public.policy_proposals drop constraint policy_proposals_value_limits;
alter table public.policy_proposals add constraint policy_proposals_value_limits check (
  (policy_type='market_tax' and proposed_value between 0 and 1000) or
  (policy_type in ('income_tax','corporate_tax','food_subsidy') and proposed_value between 0 and 5000) or
  (policy_type='welfare_payment' and proposed_value between 0 and 100000)
);

create table public.government_payments (
  id bigint generated always as identity primary key,
  nation_id bigint not null references public.nations(id) on delete restrict,
  citizen_id bigint not null references public.citizens(id) on delete restrict,
  payment_type text not null check (payment_type in ('welfare')),
  benefit_day date not null,
  amount_cents bigint not null check (amount_cents > 0),
  eligibility_detail text not null check (char_length(eligibility_detail) between 5 and 240),
  transaction_id bigint not null unique references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (citizen_id,payment_type,benefit_day)
);
create index government_payments_nation_created_idx on public.government_payments(nation_id,created_at desc);
create index government_payments_citizen_created_idx on public.government_payments(citizen_id,created_at desc);

create table public.essential_subsidy_usage (
  citizen_id bigint not null references public.citizens(id) on delete restrict,
  resource_id bigint not null references public.resources(id) on delete restrict,
  usage_day date not null,
  subsidized_quantity bigint not null default 0 check (subsidized_quantity >= 0),
  subsidy_cents bigint not null default 0 check (subsidy_cents >= 0),
  updated_at timestamptz not null default now(),
  primary key (citizen_id,resource_id,usage_day)
);
create index essential_subsidy_usage_resource_day_idx on public.essential_subsidy_usage(resource_id,usage_day);

alter table public.government_payments enable row level security;
alter table public.essential_subsidy_usage enable row level security;
create policy government_payments_public_read on public.government_payments for select to authenticated using (true);
create policy essential_subsidy_usage_own_read on public.essential_subsidy_usage for select to authenticated using (citizen_id=private.current_citizen_id());
revoke all on public.government_payments,public.essential_subsidy_usage from anon,authenticated;
grant select on public.government_payments,public.essential_subsidy_usage to authenticated;

create or replace function public.manage_party_member(p_citizen_id bigint,p_action text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); founder public.party_memberships%rowtype; target public.party_memberships%rowtype; result jsonb;
begin
  action:=private.start_action('manage_party_member',p_idempotency_key,15); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into founder from public.party_memberships where citizen_id=me and status='active' and role='founder' for update;
  if founder.id is null then raise exception 'only the party founder may manage members'; end if;
  select * into target from public.party_memberships where party_id=founder.party_id and citizen_id=p_citizen_id and status='active' for update;
  if target.id is null or target.citizen_id=me then raise exception 'member is unavailable'; end if;
  if p_action='promote' then update public.party_memberships set role='officer' where id=target.id;
  elsif p_action='demote' then update public.party_memberships set role='member' where id=target.id;
  elsif p_action='remove' then update public.party_memberships set status='removed',left_at=now(),role='member' where id=target.id;
  else raise exception 'invalid party management action'; end if;
  result:=jsonb_build_object('party_id',founder.party_id,'citizen_id',p_citizen_id,'action',p_action); return private.finish_action(request_id,result);
end $$;

create or replace function public.hide_own_content(p_statement_id bigint,p_comment_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); affected integer; result jsonb;
begin
  action:=private.start_action('hide_own_content',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if ((p_statement_id is not null)::integer+(p_comment_id is not null)::integer)<>1 then raise exception 'choose one content item'; end if;
  if p_statement_id is not null then update public.public_statements set status='author_hidden' where id=p_statement_id and author_citizen_id=me and status='published';
  else update public.statement_comments set status='author_hidden' where id=p_comment_id and author_citizen_id=me and status='published'; end if;
  get diagnostics affected=row_count; if affected<>1 then raise exception 'published content is unavailable'; end if;
  result:=jsonb_build_object('statement_id',p_statement_id,'comment_id',p_comment_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.propose_policy(p_title text,p_summary text,p_policy_type text,p_proposed_value integer,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype; proposal_id bigint; result jsonb;
begin
  action:=private.start_action('propose_policy',p_idempotency_key,5); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen_row from public.citizens where id=citizen_id;
  if not exists(select 1 from public.government_institutions where nation_id=citizen_row.nation_id and president_citizen_id=citizen_id and president_term_ends_at>now()) then raise exception 'only the serving president may introduce policy'; end if;
  if p_policy_type not in('market_tax','income_tax','corporate_tax','welfare_payment','food_subsidy') then raise exception 'unsupported policy type'; end if;
  insert into public.policy_proposals(nation_id,proposer_citizen_id,title,summary,policy_type,proposed_value,closes_at)
  values(citizen_row.nation_id,citizen_id,trim(p_title),trim(p_summary),p_policy_type,p_proposed_value,now()+interval '24 hours') returning id into proposal_id;
  result:=jsonb_build_object('proposal_id',proposal_id,'closes_at',now()+interval '24 hours'); return private.finish_action(request_id,result);
end $$;

create or replace function private.finalize_government_windows()
returns integer language plpgsql security definer set search_path='' as $$
declare election_row record; proposal_row record; winner_id bigint; winner_citizen_id bigint; yes_count bigint; no_count bigint; processed integer:=0; policy_label text;
begin
  for election_row in select * from public.elections where status='open' and ends_at<=now() order by id for update skip locked loop
    select c.id,c.citizen_id into winner_id,winner_citizen_id from public.candidates c left join public.ballots b on b.candidate_id=c.id where c.election_id=election_row.id group by c.id,c.citizen_id order by count(b.id) desc,c.id asc limit 1;
    update public.elections set status='closed',winner_candidate_id=winner_id where id=election_row.id;
    if winner_citizen_id is not null then
      update public.government_institutions set president_citizen_id=winner_citizen_id,president_term_ends_at=now()+(presidential_term_days||' days')::interval where nation_id=election_row.nation_id;
      insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata)
      select n.world_id,n.id,'president_elected','government',cp.username||' elected president','Citizens elected a real player to a limited presidential term.',jsonb_build_object('citizen_id',winner_citizen_id,'election_id',election_row.id)
      from public.nations n join public.citizen_profiles cp on cp.citizen_id=winner_citizen_id where n.id=election_row.nation_id;
    end if; processed:=processed+1;
  end loop;
  for proposal_row in select * from public.policy_proposals where status='voting' and closes_at<=now() order by id for update skip locked loop
    select count(*) filter(where support),count(*) filter(where not support) into yes_count,no_count from public.policy_votes where proposal_id=proposal_row.id;
    if yes_count>no_count and yes_count>0 then
      update public.policy_proposals set status='enacted',enacted_at=now() where id=proposal_row.id;
      update public.government_institutions set
        market_tax_bps=case when proposal_row.policy_type='market_tax' then proposal_row.proposed_value else market_tax_bps end,
        income_tax_bps=case when proposal_row.policy_type='income_tax' then proposal_row.proposed_value else income_tax_bps end,
        corporate_tax_bps=case when proposal_row.policy_type='corporate_tax' then proposal_row.proposed_value else corporate_tax_bps end,
        welfare_payment_cents=case when proposal_row.policy_type='welfare_payment' then proposal_row.proposed_value else welfare_payment_cents end,
        welfare_effective_at=case when proposal_row.policy_type='welfare_payment' then now() else welfare_effective_at end,
        food_subsidy_bps=case when proposal_row.policy_type='food_subsidy' then proposal_row.proposed_value else food_subsidy_bps end,
        food_subsidy_effective_at=case when proposal_row.policy_type='food_subsidy' then now() else food_subsidy_effective_at end
      where nation_id=proposal_row.nation_id;
      policy_label:=replace(proposal_row.policy_type,'_',' ');
      insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata)
      select n.world_id,n.id,'policy_enacted','government',proposal_row.title||' becomes law','Citizens approved a change to '||policy_label||'. The policy is effective immediately.',jsonb_build_object('proposal_id',proposal_row.id,'policy_type',proposal_row.policy_type,'value',proposal_row.proposed_value)
      from public.nations n where n.id=proposal_row.nation_id;
    else update public.policy_proposals set status='rejected' where id=proposal_row.id; end if;
    processed:=processed+1;
  end loop; return processed;
end $$;

create or replace function public.claim_welfare(p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; government public.government_institutions%rowtype; treasury public.accounts%rowtype; recipient public.accounts%rowtype; payment_day date:=(now() at time zone 'utc')::date; transaction_id bigint; payment_id bigint; result jsonb;
begin
  action:=private.start_action('claim_welfare',p_idempotency_key,4); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen from public.citizens where id=me for update;
  select * into government from public.government_institutions where nation_id=citizen.nation_id for share;
  if government.welfare_payment_cents<=0 or government.welfare_effective_at is null or government.welfare_effective_at>now() then raise exception 'no welfare programme is currently effective'; end if;
  if citizen.wellbeing>government.welfare_eligibility_wellbeing then raise exception 'wellbeing is above the welfare eligibility threshold'; end if;
  if exists(select 1 from public.government_payments where citizen_id=me and payment_type='welfare' and benefit_day=payment_day) then raise exception 'today''s welfare payment is already settled'; end if;
  select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury'; select * into recipient from public.accounts where owner_citizen_id=me;
  perform 1 from public.accounts where id in(treasury.id,recipient.id) order by id for update;
  select * into treasury from public.accounts where id=treasury.id; select * into recipient from public.accounts where id=recipient.id;
  if treasury.balance_cents<government.welfare_payment_cents then raise exception 'the national treasury cannot fund this payment'; end if;
  update public.accounts set balance_cents=balance_cents-government.welfare_payment_cents where id=treasury.id;
  update public.accounts set balance_cents=balance_cents+government.welfare_payment_cents where id=recipient.id;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'welfare_payment','Daily citizen welfare payment','citizen',me,'welfare:'||me||':'||payment_day);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,treasury.id,-government.welfare_payment_cents,treasury.balance_cents-government.welfare_payment_cents),
    (transaction_id,recipient.id,government.welfare_payment_cents,recipient.balance_cents+government.welfare_payment_cents);
  insert into public.government_payments(nation_id,citizen_id,payment_type,benefit_day,amount_cents,eligibility_detail,transaction_id) values(citizen.nation_id,me,'welfare',payment_day,government.welfare_payment_cents,'Wellbeing at or below '||government.welfare_eligibility_wellbeing,transaction_id) returning id into payment_id;
  result:=jsonb_build_object('payment_id',payment_id,'amount_cents',government.welfare_payment_cents,'transaction_id',transaction_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.buy_market_order(p_order_id bigint,p_quantity bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; buyer_id bigint:=private.current_citizen_id(); buyer_row public.citizens%rowtype; order_row public.market_orders%rowtype; resource_row public.resources%rowtype; government public.government_institutions%rowtype; usage public.essential_subsidy_usage%rowtype; buyer_account public.accounts%rowtype; seller_account public.accounts%rowtype; treasury public.accounts%rowtype; seller_inventory public.inventories%rowtype; buyer_inventory public.inventories%rowtype; gross bigint; tax bigint; net bigint; subsidy bigint:=0; v_subsidized_quantity bigint:=0; subsidy_base bigint:=0; buyer_debit bigint; transaction_id bigint; trade_id bigint; result jsonb; v_usage_day date:=(now() at time zone 'utc')::date;
begin
  action:=private.start_action('buy_market_order',p_idempotency_key,30); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_quantity<1 then raise exception 'quantity must be positive'; end if;
  select * into buyer_row from public.citizens where id=buyer_id; select * into order_row from public.market_orders where id=p_order_id and status='open' for update;
  if order_row.id is null or order_row.remaining_quantity<p_quantity then raise exception 'insufficient order quantity'; end if;
  if order_row.seller_citizen_id=buyer_id or order_row.seller_business_id in(select id from public.businesses where owner_citizen_id=buyer_id) then raise exception 'cannot purchase your own listing'; end if;
  select * into resource_row from public.resources where id=order_row.resource_id; select * into government from public.government_institutions where nation_id=buyer_row.nation_id for share;
  gross:=p_quantity*order_row.unit_price_cents; tax:=(gross*government.market_tax_bps+9999)/10000; net:=gross-tax;
  select * into buyer_account from public.accounts where owner_citizen_id=buyer_id;
  if order_row.seller_citizen_id is not null then select * into seller_account from public.accounts where owner_citizen_id=order_row.seller_citizen_id; else select * into seller_account from public.accounts where owner_business_id=order_row.seller_business_id; end if;
  select * into treasury from public.accounts where nation_id=buyer_row.nation_id and account_type='treasury'; perform 1 from public.accounts where id in(buyer_account.id,seller_account.id,treasury.id) order by id for update;
  select * into buyer_account from public.accounts where id=buyer_account.id; select * into seller_account from public.accounts where id=seller_account.id; select * into treasury from public.accounts where id=treasury.id;
  if resource_row.code='food' and government.food_subsidy_bps>0 and government.food_subsidy_effective_at<=now() then
    insert into public.essential_subsidy_usage(citizen_id,resource_id,usage_day) values(buyer_id,resource_row.id,v_usage_day) on conflict do nothing;
    select * into usage from public.essential_subsidy_usage esu where esu.citizen_id=buyer_id and esu.resource_id=resource_row.id and esu.usage_day=v_usage_day for update;
    v_subsidized_quantity:=least(p_quantity,greatest(0,government.food_subsidy_daily_unit_limit-usage.subsidized_quantity));
    subsidy_base:=v_subsidized_quantity*least(order_row.unit_price_cents,government.food_subsidy_max_unit_price_cents); subsidy:=(subsidy_base*government.food_subsidy_bps)/10000;
    if subsidy>treasury.balance_cents then subsidy:=0; v_subsidized_quantity:=0; end if;
  end if;
  buyer_debit:=gross-subsidy; if buyer_account.balance_cents<buyer_debit then raise exception 'insufficient funds'; end if;
  if order_row.seller_citizen_id is not null then select * into seller_inventory from public.inventories where owner_citizen_id=order_row.seller_citizen_id and resource_id=order_row.resource_id for update; else select * into seller_inventory from public.inventories where owner_business_id=order_row.seller_business_id and resource_id=order_row.resource_id for update; end if;
  if seller_inventory.reserved_quantity<p_quantity then raise exception 'reserved stock is inconsistent'; end if; select * into buyer_inventory from public.inventories where owner_citizen_id=buyer_id and resource_id=order_row.resource_id for update;
  update public.accounts set balance_cents=balance_cents-buyer_debit where id=buyer_account.id; update public.accounts set balance_cents=balance_cents+net where id=seller_account.id; if tax<>subsidy then update public.accounts set balance_cents=balance_cents+tax-subsidy where id=treasury.id; end if;
  update public.inventories set reserved_quantity=reserved_quantity-p_quantity where id=seller_inventory.id; update public.inventories set quantity=quantity+p_quantity where id=buyer_inventory.id;
  update public.market_orders set remaining_quantity=remaining_quantity-p_quantity,status=case when remaining_quantity=p_quantity then 'filled' else 'open' end,closed_at=case when remaining_quantity=p_quantity then now() end where id=order_row.id;
  if subsidy>0 then update public.essential_subsidy_usage esu set subsidized_quantity=esu.subsidized_quantity+v_subsidized_quantity,subsidy_cents=esu.subsidy_cents+subsidy,updated_at=now() where esu.citizen_id=buyer_id and esu.resource_id=resource_row.id and esu.usage_day=v_usage_day; end if;
  transaction_id:=private.new_ledger_transaction(buyer_row.world_id,buyer_row.nation_id,'market_trade',case when subsidy>0 then 'Purchased essential food with treasury subsidy' else 'Purchased resource listing' end,'market_order',order_row.id,'trade:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,buyer_account.id,-buyer_debit,buyer_account.balance_cents-buyer_debit),(transaction_id,seller_account.id,net,seller_account.balance_cents+net);
  if tax<>subsidy then insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,treasury.id,tax-subsidy,treasury.balance_cents+tax-subsidy); end if;
  insert into public.market_trades(order_id,buyer_citizen_id,seller_citizen_id,seller_business_id,resource_id,quantity,unit_price_cents,gross_cents,tax_cents,subsidy_cents,transaction_id) values(order_row.id,buyer_id,order_row.seller_citizen_id,order_row.seller_business_id,order_row.resource_id,p_quantity,order_row.unit_price_cents,gross,tax,subsidy,transaction_id) returning id into trade_id;
  insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(buyer_inventory.id,'market_purchase',p_quantity,buyer_inventory.quantity+p_quantity,'market_trade',trade_id);
  result:=jsonb_build_object('trade_id',trade_id,'order_id',order_row.id,'quantity',p_quantity,'gross_cents',gross,'tax_cents',tax,'subsidy_cents',subsidy,'buyer_paid_cents',buyer_debit,'transaction_id',transaction_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.get_personal_context(p_since timestamptz)
returns jsonb language plpgsql security definer set search_path='' stable as $$
declare me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; since_at timestamptz:=greatest(coalesce(p_since,now()-interval '7 days'),now()-interval '14 days'); result jsonb;
begin
  select * into citizen from public.citizens where id=me;
  with activity as (
    select 'ledger:'||le.id as id,lt.transaction_type as event_type,case lt.transaction_type when 'wage' then 'Wages settled' when 'welfare_payment' then 'Welfare received' else 'Market transaction settled' end headline,lt.description body,le.created_at,case lt.transaction_type when 'wage' then 'employment' when 'welfare_payment' then 'government' else 'marketplace' end target,2 priority
    from public.ledger_entries le join public.ledger_transactions lt on lt.id=le.transaction_id join public.accounts a on a.id=le.account_id where a.owner_citizen_id=me and le.created_at>=since_at and lt.transaction_type in('wage','market_trade','welfare_payment')
    union all
    select 'movement:'||im.id,'business_production',b.name||' completed production',abs(im.quantity_delta)||' '||r.name||' entered business inventory.',im.created_at,'businesses',1
    from public.inventory_movements im join public.inventories i on i.id=im.inventory_id join public.businesses b on b.id=i.owner_business_id join public.resources r on r.id=i.resource_id where b.owner_citizen_id=me and im.created_at>=since_at and im.movement_type in('production_output','scheduled_production_output')
    union all
    select 'event:'||we.id,we.event_type,we.headline,we.body,we.created_at,case when we.category='government' then 'government' when we.category='economy' then 'marketplace' else 'news' end,3
    from public.world_events we where we.nation_id=citizen.nation_id and we.visibility='public' and we.created_at>=since_at and (we.event_type in('president_elected','policy_enacted','party_formed','business_founded') or (we.metadata->>'citizen_id')::bigint=me)
    union all
    select 'party:'||pm.id,'party_membership','Party membership changed','You joined '||pp.name||'.',pm.joined_at,'society',2 from public.party_memberships pm join public.political_parties pp on pp.id=pm.party_id where pm.citizen_id=me and pm.joined_at>=since_at
  )
  select jsonb_build_object(
    'since',since_at,
    'items',(select coalesce(jsonb_agg(a order by a.priority desc,a.created_at desc),'[]'::jsonb) from (select * from activity order by priority desc,created_at desc limit 12) a),
    'blocked_citizen_ids',(select coalesce(jsonb_agg(cb.blocked_citizen_id),'[]'::jsonb) from public.citizen_blocks cb where cb.blocker_citizen_id=me),
    'managed_party',(select jsonb_build_object('id',pp.id,'name',pp.name,'members',(select coalesce(jsonb_agg(jsonb_build_object('citizen_id',pm.citizen_id,'username',cp.username,'role',pm.role,'joined_at',pm.joined_at) order by case pm.role when 'founder' then 0 when 'officer' then 1 else 2 end,cp.username),'[]'::jsonb) from public.party_memberships pm join public.citizen_profiles cp on cp.citizen_id=pm.citizen_id where pm.party_id=pp.id and pm.status='active')) from public.political_parties pp join public.party_memberships mine on mine.party_id=pp.id where mine.citizen_id=me and mine.status='active' and mine.role='founder'),
    'programs',(select jsonb_build_object('welfare_payment_cents',g.welfare_payment_cents,'welfare_eligibility_wellbeing',g.welfare_eligibility_wellbeing,'welfare_effective_at',g.welfare_effective_at,'welfare_eligible',c.wellbeing<=g.welfare_eligibility_wellbeing,'welfare_claimed_today',exists(select 1 from public.government_payments gp where gp.citizen_id=me and gp.payment_type='welfare' and gp.benefit_day=(now() at time zone 'utc')::date),'food_subsidy_bps',g.food_subsidy_bps,'food_subsidy_effective_at',g.food_subsidy_effective_at,'food_subsidy_daily_unit_limit',g.food_subsidy_daily_unit_limit,'food_subsidy_max_unit_price_cents',g.food_subsidy_max_unit_price_cents,'food_subsidized_units_today',coalesce((select sum(esu.subsidized_quantity) from public.essential_subsidy_usage esu where esu.citizen_id=me and esu.usage_day=(now() at time zone 'utc')::date),0)) from public.government_institutions g join public.citizens c on c.id=me where g.nation_id=c.nation_id)
  ) into result;
  return result;
end $$;

revoke execute on function public.manage_party_member(bigint,text,text),public.hide_own_content(bigint,bigint,text),public.claim_welfare(text),public.get_personal_context(timestamptz) from public,anon;
grant execute on function public.manage_party_member(bigint,text,text),public.hide_own_content(bigint,bigint,text),public.claim_welfare(text),public.get_personal_context(timestamptz) to authenticated;
revoke execute on function public.buy_market_order(bigint,bigint,text),public.propose_policy(text,text,text,integer,text) from public,anon;
grant execute on function public.buy_market_order(bigint,bigint,text),public.propose_policy(text,text,text,integer,text) to authenticated;
revoke execute on function private.finalize_government_windows() from public,anon,authenticated;
