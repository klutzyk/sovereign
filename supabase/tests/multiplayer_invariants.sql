-- Read-only production invariant check. Run with:
--   supabase db query --linked --file supabase/tests/multiplayer_invariants.sql

do $$
begin
  if exists (select 1 from public.accounts where balance_cents < 0) then
    raise exception 'negative account balance detected';
  end if;
  if exists (select 1 from public.inventories where quantity < 0 or reserved_quantity < 0) then
    raise exception 'negative inventory detected';
  end if;
  if exists (select 1 from public.ledger_entries group by transaction_id having sum(amount_cents) <> 0) then
    raise exception 'unbalanced ledger transaction detected';
  end if;
  if exists (
    select c.id from public.citizens c left join public.accounts a on a.owner_citizen_id=c.id
    group by c.id having count(a.id) <> 1
  ) then raise exception 'citizen without exactly one currency account detected'; end if;
  if exists (
    select citizen_id from public.employment_contracts where status='active'
    group by citizen_id having count(*) > 1
  ) then raise exception 'citizen with multiple active jobs detected'; end if;
  if exists (
    select mo.id from public.market_orders mo
    where mo.status='open' and (mo.remaining_quantity <= 0 or mo.remaining_quantity > mo.original_quantity)
  ) then raise exception 'invalid open market order detected'; end if;
  if exists (
    select table_name from information_schema.tables t
    where t.table_schema='public' and t.table_type='BASE TABLE'
      and not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t.table_name and c.relrowsecurity)
  ) then raise exception 'public table without RLS detected'; end if;
  if exists (
    select citizen_id from public.party_memberships where status='active'
    group by citizen_id having count(*) > 1
  ) then raise exception 'citizen with multiple active party memberships detected'; end if;
  if exists (select id from public.public_statements where status='published' and (char_length(body)>600 or body ~ '[<>]')) then
    raise exception 'unsafe or oversized public statement detected';
  end if;
  if exists (select id from public.statement_comments where status='published' and (char_length(body)>400 or body ~ '[<>]')) then
    raise exception 'unsafe or oversized public comment detected';
  end if;
  if exists (
    select gp.id from public.government_payments gp
    left join public.ledger_entries le on le.transaction_id=gp.transaction_id
    group by gp.id,gp.amount_cents
    having coalesce(sum(le.amount_cents),0)<>0
      or count(*) filter(where le.amount_cents=-gp.amount_cents)<>1
      or count(*) filter(where le.amount_cents=gp.amount_cents)<>1
  ) then raise exception 'government payment is not a balanced two-sided treasury transfer'; end if;
  if exists (
    select gp.citizen_id,gp.payment_type,gp.benefit_day from public.government_payments gp
    group by gp.citizen_id,gp.payment_type,gp.benefit_day having count(*)>1
  ) then raise exception 'duplicate government benefit detected'; end if;
  if exists (
    select mt.id from public.market_trades mt
    where mt.subsidy_cents<0 or mt.subsidy_cents>mt.gross_cents
  ) then raise exception 'invalid market subsidy detected'; end if;
  if exists (
    select esu.citizen_id,esu.resource_id,esu.usage_day
    from public.essential_subsidy_usage esu
    join public.government_institutions gi on gi.nation_id=(select c.nation_id from public.citizens c where c.id=esu.citizen_id)
    where esu.subsidized_quantity>gi.food_subsidy_daily_unit_limit or esu.subsidy_cents<0
  ) then raise exception 'essential subsidy daily cap exceeded'; end if;
  if exists (
    select c.id from public.citizens c
    left join public.citizen_homes ch on ch.citizen_id=c.id and ch.is_primary
    left join public.rental_agreements ra on ra.tenant_citizen_id=c.id and ra.is_primary and ra.status in ('active','delinquent')
    where c.status='active' group by c.id having count(distinct ch.id)+count(distinct ra.id)<>1
  ) then raise exception 'active citizen without exactly one primary residence detected'; end if;
  if exists (
    select ch.id from public.citizen_homes ch join public.home_catalog hc on hc.id=ch.home_catalog_id
    where (hc.price_cents=0 and ch.purchase_transaction_id is not null)
       or (hc.price_cents>0 and ch.purchase_transaction_id is null)
  ) then raise exception 'home deed has an invalid purchase transaction shape'; end if;
  if exists (
    select hf.citizen_home_id,hf.slot_type from public.home_furnishings hf
    join public.citizen_homes ch on ch.id=hf.citizen_home_id
    join public.citizen_possessions cp on cp.id=hf.citizen_possession_id
    join public.possession_catalog pc on pc.id=cp.possession_catalog_id
    join public.home_catalog hc on hc.id=ch.home_catalog_id
    where hf.placed_by_citizen_id<>cp.citizen_id or pc.slot_type is distinct from hf.slot_type
      or (to_regclass('private.room_footprints') is null and not (hf.slot_type=any(hc.allowed_slots)))
      or (ch.citizen_id<>cp.citizen_id and not exists(select 1 from public.rental_agreements ra where ra.citizen_home_id=ch.id and ra.tenant_citizen_id=cp.citizen_id and ra.status in ('active','delinquent')))
  ) then raise exception 'invalid or cross-owner home furnishing detected'; end if;
  if to_regclass('private.room_footprints') is not null then
    if exists (
      select 1 from public.home_furnishings hf
      join public.citizen_homes ch on ch.id=hf.citizen_home_id
      join public.home_catalog hc on hc.id=ch.home_catalog_id
      join public.citizen_possessions cp on cp.id=hf.citizen_possession_id
      join public.possession_catalog pc on pc.id=cp.possession_catalog_id
      left join private.room_footprints f on f.possession_catalog_id=pc.id
      where f.possession_catalog_id is null or hf.room_x+f.width > case when hc.tier>=3 then 14 when hc.tier>=1 then 13 else 12 end
        or (f.surface='wall' and hf.room_y+f.depth>2)
        or (f.surface<>'wall' and (hf.room_y<2 or hf.room_y+f.depth>case when hc.tier>=2 then 9 else 8 end))
    ) then raise exception 'room placement outside its footprint bounds or surface'; end if;
    if exists (
      with placed as (
        select hf.*,f.width,f.depth,f.surface from public.home_furnishings hf
        join public.citizen_possessions cp on cp.id=hf.citizen_possession_id
        join public.possession_catalog pc on pc.id=cp.possession_catalog_id
        join private.room_footprints f on f.possession_catalog_id=pc.id
      )
      select 1 from placed a join placed b on a.citizen_home_id=b.citizen_home_id and a.citizen_possession_id<b.citizen_possession_id
      where a.surface<>'rug' and b.surface<>'rug'
        and a.room_x<b.room_x+b.width and b.room_x<a.room_x+a.width
        and a.room_y<b.room_y+b.depth and b.room_y<a.room_y+a.depth
    ) then raise exception 'room furniture overlaps'; end if;
  end if;
  if exists (
    select business_id,possession_catalog_id from public.business_product_stock
    where quantity<0 or reserved_quantity<0 or reserved_quantity>quantity
  ) then raise exception 'invalid business product stock detected'; end if;
  if exists (
    select bps.business_id,bps.possession_catalog_id
    from public.business_product_stock bps
    left join public.shop_listings sl on sl.business_id=bps.business_id
      and sl.possession_catalog_id=bps.possession_catalog_id and sl.status='open'
    group by bps.business_id,bps.possession_catalog_id,bps.reserved_quantity
    having coalesce(sum(sl.remaining_quantity),0)<>bps.reserved_quantity
  ) then raise exception 'shop listing reservation does not match product stock'; end if;
  if exists (
    select rl.id from public.resale_listings rl
    join public.citizen_possessions cp on cp.id=rl.possession_id
    where rl.status='open' and (cp.citizen_id<>rl.seller_citizen_id
      or exists(select 1 from public.home_furnishings hf where hf.citizen_possession_id=rl.possession_id)
      or exists(select 1 from public.possession_gifts pg where pg.possession_id=rl.possession_id and pg.status='pending'))
  ) then raise exception 'open resale listing has incompatible ownership state'; end if;
  if exists (
    select pg.id from public.possession_gifts pg
    join public.citizen_possessions cp on cp.id=pg.possession_id
    where pg.status='pending' and (cp.citizen_id<>pg.sender_citizen_id
      or exists(select 1 from public.home_furnishings hf where hf.citizen_possession_id=pg.possession_id)
      or exists(select 1 from public.resale_listings rl where rl.possession_id=pg.possession_id and rl.status='open'))
  ) then raise exception 'pending gift has incompatible ownership state'; end if;
  if exists (select 1 from public.citizen_friendships where citizen_low_id>=citizen_high_id) then
    raise exception 'friendship ordering invariant failed';
  end if;
  if exists (
    select nation_id,vehicle_catalog_id from public.vehicle_dealership_stock where remaining_quantity<0
  ) then raise exception 'negative vehicle dealership stock detected'; end if;
  if exists (
    select citizen_id from public.citizen_vehicles where is_active group by citizen_id having count(*)>1
  ) then raise exception 'citizen has multiple active vehicles'; end if;
  if exists (
    select vrl.id from public.vehicle_resale_listings vrl
    join public.citizen_vehicles cv on cv.id=vrl.vehicle_id
    where vrl.status='open' and (cv.citizen_id<>vrl.seller_citizen_id or cv.is_active)
  ) then raise exception 'open vehicle listing has incompatible ownership state'; end if;
  if exists (
    select vs.id from public.vehicle_sales vs
    left join public.ledger_entries le on le.transaction_id=vs.transaction_id
    group by vs.id having coalesce(sum(le.amount_cents),0)<>0
  ) then raise exception 'vehicle sale is not ledger balanced'; end if;
  if exists (select 1 from public.home_catalog where remaining_supply<0 or remaining_supply>founding_supply) then
    raise exception 'invalid finite property supply detected'; end if;
  if exists (
    select pl.id from public.property_listings pl join public.citizen_homes ch on ch.id=pl.citizen_home_id
    where pl.status='open' and (pl.seller_citizen_id<>ch.citizen_id or ch.is_primary
      or exists(select 1 from public.rental_agreements ra where ra.citizen_home_id=ch.id and ra.status in ('active','delinquent')))
  ) then raise exception 'open property listing has incompatible ownership or occupancy'; end if;
  if exists (
    select ps.id from public.property_sales ps left join public.ledger_entries le on le.transaction_id=ps.transaction_id
    group by ps.id having coalesce(sum(le.amount_cents),0)<>0
  ) then raise exception 'property sale is not ledger balanced'; end if;
  if exists (
    select ra.citizen_home_id from public.rental_agreements ra where ra.status in ('active','delinquent') group by ra.citizen_home_id having count(*)>1
  ) then raise exception 'property has overlapping occupancy'; end if;
  if exists (
    select rp.id from public.rental_payments rp left join public.ledger_entries le on le.transaction_id=rp.transaction_id
    where rp.status='paid' group by rp.id having coalesce(sum(le.amount_cents),0)<>0
  ) then raise exception 'rental payment is not ledger balanced'; end if;
  if exists (select 1 from public.possession_catalog where remaining_quantity<0 or remaining_quantity>edition_size) then
    raise exception 'invalid limited possession supply detected'; end if;
  if exists (
    select cs.citizen_id,cs.citizen_possession_id from public.citizen_showcases cs join public.citizen_possessions cp on cp.id=cs.citizen_possession_id where cs.citizen_id<>cp.citizen_id
  ) then raise exception 'public showcase contains an unowned possession'; end if;
  if exists (
    select be.id from public.business_expansions be left join public.ledger_entries le on le.transaction_id=be.transaction_id
    group by be.id having coalesce(sum(le.amount_cents),0)<>0
  ) then raise exception 'business expansion is not ledger balanced'; end if;
  if exists (
    select n.id from public.nations n left join public.regions r on r.nation_id=n.id
    group by n.id having count(r.id)<>5
  ) then raise exception 'nation does not have exactly five founding regions'; end if;
  if exists (
    select cl.citizen_id from public.citizen_locations cl
    join public.citizens c on c.id=cl.citizen_id
    join public.regions current_region on current_region.id=cl.current_region_id
    join public.regions residence_region on residence_region.id=cl.residence_region_id
    where current_region.nation_id<>c.nation_id or residence_region.nation_id<>c.nation_id
  ) then raise exception 'citizen location crosses a national boundary'; end if;
  if exists (
    select j.id from public.travel_journeys j join public.region_connections rc on rc.id=j.connection_id
    where not ((j.origin_region_id=rc.origin_region_id and j.destination_region_id=rc.destination_region_id)
      or (j.origin_region_id=rc.destination_region_id and j.destination_region_id=rc.origin_region_id))
      or (j.status='arrived' and j.arrived_at is null)
  ) then raise exception 'journey route or arrival state is inconsistent'; end if;
  if exists (
    select s.source_inventory_id from public.shipments s where s.status='in_transit'
    group by s.source_inventory_id
    having sum(s.quantity)>(select i.reserved_quantity from public.inventories i where i.id=s.source_inventory_id)
  ) then raise exception 'shipment reservations exceed reserved inventory'; end if;
  if exists (
    select s.id from public.shipments s
    join public.inventories source on source.id=s.source_inventory_id
    join public.inventories destination on destination.id=s.destination_inventory_id
    where source.resource_id<>s.resource_id or destination.resource_id<>s.resource_id
      or (s.status='delivered' and s.delivered_at is null)
  ) then raise exception 'shipment inventory or delivery state is inconsistent'; end if;
  if exists (
    select p.id from public.public_projects p
    where p.citizen_funding_cents+p.government_funding_cents>p.target_cents
      or (p.status='complete' and p.completed_at is null)
  ) then raise exception 'public project funding state is inconsistent'; end if;
  if exists (
    select pc.id from public.public_project_contributions pc
    left join public.ledger_entries le on le.transaction_id=pc.transaction_id
    group by pc.id having coalesce(sum(le.amount_cents),0)<>0
  ) then raise exception 'public project contribution is not ledger balanced'; end if;
  if exists (
    select e.id from public.community_events e where e.ends_at<=e.starts_at
      or e.ends_at>e.starts_at+interval '2 days'
  ) then raise exception 'community event schedule is invalid'; end if;
  if exists (
    select d.id from public.delivery_contracts d
    join public.accounts escrow on escrow.id=d.escrow_account_id
    where (d.status in ('requested','in_transit') and escrow.balance_cents<>d.delivery_price_cents)
      or (d.status in ('delivered','cancelled','expired') and escrow.balance_cents<>0)
      or (d.status='delivered' and (d.delivered_at is null or d.settlement_transaction_id is null))
  ) then raise exception 'delivery contract escrow or lifecycle state is inconsistent'; end if;
  if exists (
    select d.source_inventory_id from public.delivery_contracts d where d.status in ('requested','in_transit')
    group by d.source_inventory_id
    having sum(d.quantity)>(select i.reserved_quantity from public.inventories i where i.id=d.source_inventory_id)
  ) then raise exception 'delivery contract reservations exceed reserved inventory'; end if;
  if exists (
    select reserved.source_inventory_id
    from (
      select source_inventory_id,quantity from public.shipments where status='in_transit'
      union all
      select source_inventory_id,quantity from public.delivery_contracts where status in ('requested','in_transit')
    ) reserved
    join public.inventories inventory on inventory.id=reserved.source_inventory_id
    group by reserved.source_inventory_id,inventory.reserved_quantity
    having sum(reserved.quantity)>inventory.reserved_quantity
  ) then raise exception 'combined shipment and delivery contract reservations exceed reserved inventory'; end if;
  if exists (
    select vehicle_id from public.delivery_contracts where status='in_transit'
    group by vehicle_id having count(*)>1
  ) then raise exception 'a commercial vehicle is assigned to overlapping deliveries'; end if;
  if exists (
    select d.id from public.delivery_contracts d
    join public.inventories source on source.id=d.source_inventory_id
    join public.inventories destination on destination.id=d.destination_inventory_id
    join public.business_vehicles vehicle on vehicle.id=d.vehicle_id
    join public.commercial_vehicle_catalog catalog on catalog.id=vehicle.catalog_id
    where source.resource_id<>d.resource_id or destination.resource_id<>d.resource_id
      or d.quantity>d.cargo_capacity or d.quantity>catalog.capacity_units
  ) then raise exception 'delivery contract inventory or capacity is inconsistent'; end if;
  if exists (
    select d.id from public.delivery_contracts d
    left join public.ledger_entries request_entry on request_entry.transaction_id=d.request_transaction_id
    group by d.id having coalesce(sum(request_entry.amount_cents),0)<>0
  ) then raise exception 'delivery contract escrow funding is not ledger balanced'; end if;
end $$;

select 'multiplayer invariants passed' as result;

-- S2: a charter ballot must belong to its frozen roll and race. The sum held
-- for a funding project is its citizen escrow plus its one open reservation.
do $$
begin
  if exists (
    select 1 from public.ballots b join public.elections e on e.id=b.election_id
    join public.candidates c on c.id=b.candidate_id
    left join private.civic_election_roll r on r.election_id=b.election_id and r.citizen_id=b.citizen_id
    where e.voting_starts_at is not null and (r.citizen_id is null or c.election_id<>b.election_id)
  ) then raise exception 'civic election ballot falls outside its roll or race'; end if;
  if exists (
    select 1 from public.policy_votes v join private.civic_decisions d on d.proposal_id=v.proposal_id
    left join private.civic_decision_roll r on r.proposal_id=v.proposal_id and r.citizen_id=v.citizen_id
    where r.citizen_id is null
  ) then raise exception 'civic referendum ballot falls outside its roll'; end if;
  if exists (
    select 1 from public.public_projects p join public.regions r on r.id=p.region_id
    join public.accounts a on a.id=p.civic_escrow_id
    left join private.civic_decisions d on d.project_id=p.id and d.decided_at is null
    where a.account_type<>'escrow' or a.nation_id<>r.nation_id
      or a.balance_cents<>(case when p.status='funding' then p.civic_pledges_cents+coalesce(d.reserved_cents,0) else 0 end)
  ) then raise exception 'civic project escrow differs from active commitments'; end if;
end $$;

-- PX-1C fishing catalogue and settled ownership invariants.
do $$
begin
  if (select count(*) from public.fishing_species) <> 15 then
    raise exception 'fishing catalogue must contain exactly 15 stable species';
  end if;
  if exists(select 1 from public.fishing_species where cardinality(habitat_codes)<1 or cardinality(reel_pattern) not between 2 and 4) then
    raise exception 'fishing species habitat or reel pattern is malformed';
  end if;
  if exists(select citizen_id from private.fishing_sessions where status in ('bite','reeling','caught') group by citizen_id having count(*)>1) then
    raise exception 'citizen has concurrent fishing sessions';
  end if;
  if exists(select session_id from private.fishing_catches group by session_id having count(*)>1) then
    raise exception 'fishing session settled more than once';
  end if;
  if exists(select 1 from private.fish_inventory where quantity<0) then
    raise exception 'fish inventory is negative';
  end if;
  if exists(select 1 from private.fishing_catches c where not exists(select 1 from private.fishing_discoveries d where d.citizen_id=c.citizen_id and d.species_id=c.species_id)) then
    raise exception 'settled catch lacks permanent discovery';
  end if;
end $$;

-- PX-1E2 specimens and transfer reservations. Run after migrations.
do $$
begin
  if exists(select 1 from private.fishing_catches c join public.fishing_species s on s.id=c.species_id
    join public.regions r on r.id=c.region_id where not r.code=any(s.habitat_codes))
  then raise exception 'fish was caught outside its habitat'; end if;
  if exists(select 1 from private.fishing_catches where kept group by citizen_id,(caught_at at time zone 'UTC')::date having count(*)>6)
  then raise exception 'daily fish retention exceeded six catches'; end if;
  if exists(select 1 from public.resale_listings l join private.fishing_catches c on c.id=l.fish_catch_id
    where l.status='open' and c.owner_citizen_id is distinct from l.seller_citizen_id)
    or exists(select 1 from public.possession_gifts g join private.fishing_catches c on c.id=g.fish_catch_id
    where g.status='pending' and c.owner_citizen_id is distinct from g.sender_citizen_id)
    or exists(select 1 from public.resale_listings l join public.possession_gifts g on g.fish_catch_id=l.fish_catch_id
    where l.status='open' and g.status='pending')
  then raise exception 'fish reservation conflicts with canonical ownership'; end if;
  if exists(select 1 from public.resale_listings l left join public.ledger_transactions t on t.id=l.transaction_id
    where l.fish_catch_id is not null and l.status='sold'
      and (t.transaction_type is distinct from 'fish_resale' or t.reference_id is distinct from l.id))
  then raise exception 'fish sale lacks its ledger transaction'; end if;
end $$;

-- S3A credentials must point to the worker's own paid shift on the recorded day.
do $$
begin
  if exists (
    select 1 from private.career_evidence e join public.work_shifts w on w.id=e.shift_id
    where e.citizen_id<>w.citizen_id or e.work_day<>w.work_day
  ) then raise exception 'career evidence is inconsistent with payroll'; end if;
  if exists (
    select 1 from private.recognition r
    where left(r.code,length('career_credential_'))='career_credential_' and 2<>(
      select count(*) from private.career_evidence e
      where e.citizen_id=r.citizen_id and r.code='career_credential_'||e.profession
    )
  ) then raise exception 'trade credential lacks two independent briefs'; end if;
end $$;

-- S3B output, inputs and payroll must describe the same real batch.
do $$
begin
  if exists (
    select 1 from private.workshop_orders w
    join public.consumer_production_runs p on p.id=w.run_id
    join public.consumer_recipes r on r.id=w.recipe_id
    join public.work_shifts s on s.id=w.shift_id
    join public.employment_contracts e on e.id=s.contract_id
    join public.businesses b on b.id=w.business_id
    where p.business_id<>w.business_id or s.business_id<>w.business_id or e.business_id<>w.business_id
      or p.recipe_id<>w.recipe_id or s.citizen_id<>e.citizen_id
      or p.quantity_produced<>r.output_quantity*w.batches or p.operating_cost_cents<>r.operating_cost_cents*w.batches
      or s.citizen_id=b.owner_citizen_id
  ) then raise exception 'workshop order has inconsistent production or payroll proof'; end if;
  if exists (
    select 1 from private.workshop_orders w join public.consumer_recipe_inputs x on x.recipe_id=w.recipe_id
    where w.run_id is not null and x.quantity*w.batches<>coalesce((
      select sum(-m.quantity_delta) from public.inventory_movements m join public.inventories i on i.id=m.inventory_id
      where m.reference_type='consumer_production_run' and m.reference_id=w.run_id
        and m.movement_type='consumer_production_input' and i.owner_business_id=w.business_id and i.resource_id=x.resource_id
    ),0)
  ) then raise exception 'workshop output lacks the required input movements'; end if;
  if has_table_privilege('anon','private.workshop_orders','SELECT')
    or has_table_privilege('authenticated','private.workshop_orders','UPDATE')
    or has_function_privilege('anon','public.complete_workshop_order(bigint,text)','EXECUTE')
    or has_function_privilege('authenticated',
      'private.settle_consumer_run(public.businesses,public.consumer_recipes,integer,text,public.employment_contracts)','EXECUTE')
  then raise exception 'workshop authority is exposed to browser roles'; end if;
end $$;

-- S3C standings must refer to the settled firsthand specimen and its reserved cast.
do $$
begin
  if exists (
    select 1 from private.competition_entries e join private.fishing_catches f on f.id=e.catch_id
    left join private.competition_fishing_casts a on a.session_id=f.session_id
    where a.window_id is distinct from e.window_id or a.citizen_id is distinct from e.citizen_id
      or f.citizen_id<>e.citizen_id or a.score is distinct from e.score or f.quality<85
      or e.score is distinct from private.fishing_competition_score(f.species_id,f.length_um)
  ) then raise exception 'competition score has inconsistent catch provenance'; end if;
  if exists (
    select 1 from private.recognition a join private.competition_windows w on w.id=a.competition_id
    left join private.competition_entries e on e.window_id=w.id and e.citizen_id=a.citizen_id
    where a.nation_id<>w.nation_id or w.certified_at is null or w.outcome not in ('winner','shared')
      or e.final_rank is distinct from 1
  ) then raise exception 'competition award is missing a certified first place'; end if;
  if has_table_privilege('anon','private.competition_entries','SELECT')
    or has_table_privilege('authenticated','private.competition_fishing_casts','INSERT')
    or has_function_privilege('anon','public.join_s3_competition(bigint,text)','EXECUTE')
    or has_function_privilege('authenticated','private.certify_competition(bigint)','EXECUTE')
  then raise exception 'competition authority is exposed to browser roles'; end if;
end $$;
