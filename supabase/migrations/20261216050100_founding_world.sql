-- Deterministic founding world and explicitly labelled system liquidity.

insert into public.worlds (slug, name, seed, simulation_time)
values ('aster', 'World of Aster', 14827, now())
on conflict (slug) do nothing;

insert into public.nations (world_id, slug, name, currency_code)
select w.id, 'republic-of-aster', 'Republic of Aster', 'SC'
from public.worlds w where w.slug = 'aster'
on conflict (world_id, slug) do nothing;

insert into public.resources (code, name, description)
values
  ('food', 'Food', 'One daily citizen ration'),
  ('wood', 'Timber', 'Construction-grade lumber'),
  ('stone', 'Stone', 'Cut building stone'),
  ('iron', 'Iron', 'Refined iron ingot')
on conflict (code) do nothing;

insert into public.business_recipes (business_type, display_name, output_resource_id, output_quantity, input_resource_id, input_quantity, operating_cost_cents, default_wage_cents)
select recipe.business_type, recipe.display_name, output.id, recipe.output_quantity, input.id, recipe.input_quantity, recipe.operating_cost_cents, recipe.default_wage_cents
from (values
  ('farm', 'Agriculture', 'food', 3::bigint, null::text, null::bigint, 115::bigint, 1825::bigint),
  ('timber', 'Forestry', 'wood', 2::bigint, null::text, null::bigint, 140::bigint, 2100::bigint),
  ('quarry', 'Quarrying', 'stone', 2::bigint, null::text, null::bigint, 175::bigint, 2350::bigint),
  ('ironworks', 'Ironworks', 'iron', 1::bigint, 'stone'::text, 2::bigint, 260::bigint, 2850::bigint)
) as recipe(business_type, display_name, output_code, output_quantity, input_code, input_quantity, operating_cost_cents, default_wage_cents)
join public.resources output on output.code = recipe.output_code
left join public.resources input on input.code = recipe.input_code
on conflict (business_type) do nothing;

insert into public.government_institutions (nation_id)
select n.id from public.nations n where n.slug = 'republic-of-aster'
on conflict (nation_id) do nothing;

insert into public.land_plots (world_id, nation_id, plot_key, name, terrain, resource_id, yield_index, price_cents, public_trust)
select w.id, n.id, p.plot_key, p.name, p.terrain, r.id, p.yield_index, p.price_cents, p.public_trust
from public.worlds w
join public.nations n on n.world_id = w.id and n.slug = 'republic-of-aster'
join (values
  ('plot-1','Amber Fields','farmland','food',91,678024,false),
  ('plot-2','Northwood','forest','wood',102,741200,false),
  ('plot-3','Crown Ward','residential',null,83,920000,true),
  ('plot-4','Dawn March','wildland',null,78,510000,false),
  ('plot-5','Foundry Row','industrial','iron',88,850000,false),
  ('plot-6','Miller Reach','farmland','food',97,635000,false),
  ('plot-7','Greyspine','mountain','stone',109,885000,false),
  ('plot-8','Foxglove','forest','wood',94,713000,false),
  ('plot-9','South Commons','wildland',null,76,480000,false),
  ('plot-10','Silverrun','river',null,85,0,true),
  ('plot-11','Old Quarter','residential',null,76,630041,true),
  ('plot-12','Harvest Vale','farmland','food',111,790000,false),
  ('plot-13','Ironbank','industrial','iron',93,970000,false),
  ('plot-14','Pine Hollow','forest','wood',105,720000,false),
  ('plot-15','High Crag','mountain','stone',116,990000,false),
  ('plot-16','Westmere','wildland',null,72,495000,false),
  ('plot-17','Sunfield','farmland','food',99,680000,false),
  ('plot-18','Rivergate','river',null,82,0,true),
  ('plot-19','Mosswood','forest','wood',101,745000,false),
  ('plot-20','Frontier','wildland',null,70,490000,false)
) as p(plot_key,name,terrain,resource_code,yield_index,price_cents,public_trust) on true
left join public.resources r on r.code = p.resource_code
where w.slug = 'aster'
on conflict (world_id, plot_key) do nothing;

insert into public.businesses (nation_id, name, business_type, is_system_operated, job_slots, wage_cents)
select n.id, system_business.name, system_business.business_type, true, system_business.job_slots, system_business.wage_cents
from public.nations n
cross join (values
  ('Aster Public Works'::extensions.citext, 'public_works'::text, 1000, 2000::bigint),
  ('Founding Market Reserve'::extensions.citext, 'founding_reserve'::text, 0, 2000::bigint)
) as system_business(name,business_type,job_slots,wage_cents)
where n.slug = 'republic-of-aster'
on conflict (nation_id, name) do nothing;

insert into public.accounts (nation_id, account_type, balance_cents)
select n.id, account_type, balance_cents
from public.nations n
cross join (values
  ('treasury'::text, 50000000::bigint),
  ('founding_reserve'::text, 2000000000::bigint)
) as genesis(account_type,balance_cents)
where n.slug = 'republic-of-aster'
on conflict (nation_id, account_type) where account_type in ('treasury', 'founding_reserve') do nothing;

insert into public.accounts (owner_business_id, account_type, balance_cents)
select b.id, 'business', case b.business_type when 'public_works' then 50000000::bigint else 5000000::bigint end
from public.businesses b
where b.is_system_operated
on conflict (owner_business_id) where account_type = 'business' do nothing;

insert into public.inventories (owner_business_id, resource_id, quantity, reserved_quantity)
select b.id, r.id, 0,
  case r.code when 'food' then 2000 when 'wood' then 1000 when 'stone' then 500 when 'iron' then 200 end
from public.businesses b
cross join public.resources r
where b.business_type = 'founding_reserve'
on conflict (owner_business_id, resource_id) where owner_business_id is not null do nothing;

insert into public.market_orders (nation_id, resource_id, seller_business_id, original_quantity, remaining_quantity, unit_price_cents)
select b.nation_id, r.id, b.id, stock.quantity, stock.quantity, stock.price_cents
from public.businesses b
join (values
  ('food'::text, 2000::bigint, 480::bigint),
  ('wood'::text, 1000::bigint, 720::bigint),
  ('stone'::text, 500::bigint, 940::bigint),
  ('iron'::text, 200::bigint, 1680::bigint)
) as stock(resource_code,quantity,price_cents) on true
join public.resources r on r.code = stock.resource_code
where b.business_type = 'founding_reserve'
  and not exists (select 1 from public.market_orders mo where mo.seller_business_id = b.id and mo.resource_id = r.id and mo.status = 'open');

insert into public.elections (nation_id, title, status, starts_at, ends_at)
select n.id, 'First Presidential Election', 'open', now(), now() + interval '2 days'
from public.nations n
where n.slug = 'republic-of-aster'
  and not exists (select 1 from public.elections e where e.nation_id = n.id and e.status in ('scheduled','open'));

insert into public.world_events (world_id, nation_id, event_type, category, headline, body, metadata)
select w.id, n.id, event_type, category, headline, body, metadata
from public.worlds w
join public.nations n on n.world_id = w.id and n.slug = 'republic-of-aster'
cross join (values
  ('world_founded','world','The world of Aster begins','The Republic of Aster has opened to its first real founding citizens.','{"system":true}'::jsonb),
  ('market_opened','economy','Founding reserve opens','A clearly labelled system reserve provides limited cold-start liquidity while player trade develops.','{"system":true,"temporary_liquidity":true}'::jsonb),
  ('election_opened','government','First presidential ballot opens','Real citizens may declare candidacy and vote. No simulated ballots will be added.','{"system":true}'::jsonb)
) as events(event_type,category,headline,body,metadata)
where w.slug = 'aster'
  and not exists (select 1 from public.world_events existing where existing.world_id = w.id and existing.event_type = events.event_type);
