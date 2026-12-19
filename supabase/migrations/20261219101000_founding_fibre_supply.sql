-- Finite cold-start fibre supply for the initial clothing and upholstery chains.
-- Like the other founding reserve orders, this stock is explicit and is never
-- replenished by simulation ticks.

update public.inventories i
set quantity=120,reserved_quantity=120,updated_at=now()
from public.businesses b,public.resources r
where i.owner_business_id=b.id and i.resource_id=r.id
  and b.business_type='founding_reserve' and r.code='fibre'
  and i.quantity=0 and i.reserved_quantity=0;

insert into public.market_orders(nation_id,resource_id,seller_business_id,original_quantity,remaining_quantity,unit_price_cents)
select b.nation_id,r.id,b.id,120,120,600
from public.businesses b join public.resources r on r.code='fibre'
where b.business_type='founding_reserve'
  and not exists(select 1 from public.market_orders mo where mo.seller_business_id=b.id and mo.resource_id=r.id and mo.status='open');
