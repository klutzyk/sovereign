-- Transparent, bounded regional operating advantages.
create table public.regional_advantages (
  region_visual_style text not null,
  business_type text not null,
  rebate_bps integer not null check (rebate_bps between 0 and 2000),
  description text not null,
  primary key(region_visual_style,business_type)
);
insert into public.regional_advantages(region_visual_style,business_type,rebate_bps,description) values
 ('agricultural','farm',1000,'Suitable farmland returns 10% of operating cost.'),
 ('agricultural','fibre_farm',1000,'Local growing conditions return 10% of operating cost.'),
 ('forest','timber',1000,'Proximity to managed woodland returns 10% of operating cost.'),
 ('forest','furniture_maker',500,'Nearby timber supply returns 5% of workshop operating cost.'),
 ('industrial','quarry',1000,'Highland freight and extraction infrastructure returns 10% of operating cost.'),
 ('industrial','ironworks',1000,'Industrial infrastructure returns 10% of operating cost.'),
 ('coastal','logistics',1000,'Harbour access reduces commercial vehicle operating cost by 10%.');
alter table public.regional_advantages enable row level security;
revoke all on public.regional_advantages from anon,authenticated;

create or replace function private.apply_regional_rebate(p_business_id bigint,p_operating_cost_cents bigint,p_reference_type text,p_reference_id bigint,p_idempotency_key text)
returns bigint language plpgsql security definer set search_path='' as $$
declare business public.businesses%rowtype; advantage public.regional_advantages%rowtype; business_account public.accounts%rowtype; treasury public.accounts%rowtype; citizen public.citizens%rowtype; rebate bigint; transaction_id bigint;
begin
 select * into business from public.businesses where id=p_business_id;
 select a.* into advantage from public.regional_advantages a join public.regions r on r.visual_style=a.region_visual_style where r.id=business.region_id and a.business_type=business.business_type;
 if advantage.rebate_bps is null or p_operating_cost_cents<=0 then return 0; end if;
 rebate:=(p_operating_cost_cents*advantage.rebate_bps)/10000; if rebate<=0 then return 0; end if;
 select * into business_account from public.accounts where owner_business_id=business.id; select * into treasury from public.accounts where nation_id=business.nation_id and account_type='treasury'; perform 1 from public.accounts where id in(business_account.id,treasury.id) order by id for update; select * into business_account from public.accounts where id=business_account.id; select * into treasury from public.accounts where id=treasury.id;
 if treasury.balance_cents<rebate then return 0; end if;
 update public.accounts set balance_cents=balance_cents+rebate where id=business_account.id; update public.accounts set balance_cents=balance_cents-rebate where id=treasury.id;
 select * into citizen from public.citizens where id=business.owner_citizen_id;
 transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'regional_production_rebate',advantage.description,p_reference_type,p_reference_id,'regional-rebate:'||p_idempotency_key);
 insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,business_account.id,rebate,business_account.balance_cents+rebate),(transaction_id,treasury.id,-rebate,treasury.balance_cents-rebate);
 return rebate;
end $$;
revoke all on function private.apply_regional_rebate(bigint,bigint,text,bigint,text) from public,anon,authenticated;

alter function public.produce_business(bigint,text) rename to produce_business_unscoped;
alter function public.produce_business_unscoped(bigint,text) set schema private;
revoke all on function private.produce_business_unscoped(bigint,text) from public,anon,authenticated;
create or replace function public.produce_business(p_business_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare replay boolean; result jsonb; rebate bigint:=0;
begin
 replay:=exists(select 1 from private.action_requests where user_id=auth.uid() and action_name='produce_business' and idempotency_key=p_idempotency_key and status='completed');
 result:=private.produce_business_unscoped(p_business_id,p_idempotency_key);
 if not replay then rebate:=private.apply_regional_rebate(p_business_id,(result->>'operating_cost_cents')::bigint,'business',p_business_id,p_idempotency_key); end if;
 return result||jsonb_build_object('regional_rebate_cents',rebate);
end $$;

alter function public.manufacture_consumer_product(bigint,bigint,text) rename to manufacture_consumer_product_unscoped;
alter function public.manufacture_consumer_product_unscoped(bigint,bigint,text) set schema private;
revoke all on function private.manufacture_consumer_product_unscoped(bigint,bigint,text) from public,anon,authenticated;
create or replace function public.manufacture_consumer_product(p_business_id bigint,p_recipe_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare replay boolean; result jsonb; rebate bigint:=0;
begin
 replay:=exists(select 1 from private.action_requests where user_id=auth.uid() and action_name='manufacture_consumer_product' and idempotency_key=p_idempotency_key and status='completed');
 result:=private.manufacture_consumer_product_unscoped(p_business_id,p_recipe_id,p_idempotency_key);
 if not replay then rebate:=private.apply_regional_rebate(p_business_id,(result->>'operating_cost_cents')::bigint,'consumer_production_run',(result->>'run_id')::bigint,p_idempotency_key); end if;
 return result||jsonb_build_object('regional_rebate_cents',rebate);
end $$;

create or replace function private.apply_logistics_operating_advantage()
returns trigger language plpgsql set search_path='' as $$
declare rebate_bps integer:=0; improvement integer:=0;
begin
 if exists(select 1 from public.businesses b join public.regions r on r.id=b.region_id where b.id=new.logistics_business_id and r.visual_style='coastal') then rebate_bps:=1000; end if;
 select improvement_level into improvement from public.region_connections where (origin_region_id=new.origin_region_id and destination_region_id=new.destination_region_id) or (origin_region_id=new.destination_region_id and destination_region_id=new.origin_region_id);
 rebate_bps:=least(2000,rebate_bps+(coalesce(improvement,0)*500));
 new.operating_cost_cents:=(new.operating_cost_cents*(10000-rebate_bps))/10000;
 return new;
end $$;
create trigger delivery_contracts_operating_advantage before insert on public.delivery_contracts for each row execute function private.apply_logistics_operating_advantage();
revoke all on function private.apply_logistics_operating_advantage() from public,anon,authenticated;

revoke execute on function public.produce_business(bigint,text),public.manufacture_consumer_product(bigint,bigint,text) from public,anon;
grant execute on function public.produce_business(bigint,text),public.manufacture_consumer_product(bigint,bigint,text) to authenticated;
