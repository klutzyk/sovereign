-- Complete delivery cancellation/expiry and prevent inventory teleportation.

create or replace function private.release_delivery_contract(p_contract_id bigint,p_status text,p_as_of timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare contract public.delivery_contracts%rowtype; requester public.citizens%rowtype; source public.inventories%rowtype; escrow public.accounts%rowtype; payer public.accounts%rowtype; transaction_id bigint;
begin
 if p_status not in ('cancelled','expired') then raise exception 'invalid delivery release status'; end if;
 select * into contract from public.delivery_contracts where id=p_contract_id and status='requested' for update; if contract.id is null then return false; end if;
 select * into source from public.inventories where id=contract.source_inventory_id for update; if source.reserved_quantity<contract.quantity then raise exception 'reserved delivery inventory is inconsistent'; end if;
 if contract.requester_business_id is not null then select * into payer from public.accounts where owner_business_id=contract.requester_business_id; else select * into payer from public.accounts where owner_citizen_id=contract.requester_citizen_id; end if;
 select * into escrow from public.accounts where id=contract.escrow_account_id; perform 1 from public.accounts where id in(payer.id,escrow.id) order by id for update; select * into payer from public.accounts where id=payer.id; select * into escrow from public.accounts where id=escrow.id;
 if escrow.balance_cents<>contract.delivery_price_cents then raise exception 'delivery escrow balance is inconsistent'; end if;
 update public.inventories set quantity=quantity+contract.quantity,reserved_quantity=reserved_quantity-contract.quantity,updated_at=p_as_of where id=source.id;
 update public.accounts set balance_cents=0 where id=escrow.id; update public.accounts set balance_cents=balance_cents+contract.delivery_price_cents where id=payer.id;
 select * into requester from public.citizens where id=contract.requester_citizen_id;
 transaction_id:=private.new_ledger_transaction(requester.world_id,requester.nation_id,'delivery_escrow_refund','Released unaccepted delivery escrow','delivery_contract',contract.id,'delivery-release:'||contract.id);
 insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,escrow.id,-contract.delivery_price_cents,0),(transaction_id,payer.id,contract.delivery_price_cents,payer.balance_cents+contract.delivery_price_cents);
 insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(source.id,'delivery_contract_release',contract.quantity,source.quantity+contract.quantity,'delivery_contract',contract.id);
 update public.delivery_contracts set status=p_status,settlement_transaction_id=transaction_id where id=contract.id;
 return true;
end $$;
revoke all on function private.release_delivery_contract(bigint,text,timestamptz) from public,anon,authenticated;

create or replace function public.cancel_delivery_contract(p_contract_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); released boolean; result jsonb;
begin
 action:=private.start_action('cancel_delivery_contract',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
 if not exists(select 1 from public.delivery_contracts where id=p_contract_id and requester_citizen_id=me and status='requested') then raise exception 'only the requester may cancel an unaccepted delivery'; end if;
 released:=private.release_delivery_contract(p_contract_id,'cancelled',now()); if not released then raise exception 'delivery can no longer be cancelled'; end if;
 result:=jsonb_build_object('contract_id',p_contract_id,'status','cancelled'); return private.finish_action(request_id,result);
end $$;

create or replace function private.expire_delivery_contracts(p_as_of timestamptz default now(),p_limit bigint default 100)
returns integer language plpgsql security definer set search_path='' as $$
declare item record; completed integer:=0;
begin
 for item in select id from public.delivery_contracts where status='requested' and expires_at<=p_as_of order by expires_at,id for update skip locked limit p_limit loop
  if private.release_delivery_contract(item.id,'expired',p_as_of) then completed:=completed+1; end if;
 end loop; return completed;
end $$;
revoke all on function private.expire_delivery_contracts(timestamptz,bigint) from public,anon,authenticated;
select cron.schedule('sovereign-delivery-expiry','7 * * * *','select private.expire_delivery_contracts(now(),100);') where not exists(select 1 from cron.job where jobname='sovereign-delivery-expiry');

alter function public.buy_market_order(bigint,bigint,text) rename to buy_market_order_unscoped;
alter function public.buy_market_order_unscoped(bigint,bigint,text) set schema private;
revoke all on function private.buy_market_order_unscoped(bigint,bigint,text) from public,anon,authenticated;
create or replace function public.buy_market_order(p_order_id bigint,p_quantity bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me bigint:=private.current_citizen_id(); order_region bigint;
begin
 if not exists(select 1 from private.action_requests where user_id=auth.uid() and action_name='buy_market_order' and idempotency_key=p_idempotency_key and status='completed') then
  select origin_region_id into order_region from public.market_orders where id=p_order_id and status='open';
  if order_region is null or not exists(select 1 from public.citizen_locations where citizen_id=me and current_region_id=order_region) then raise exception 'travel to the listing region to collect physical resources, or arrange a delivery contract between controlled business inventories'; end if;
 end if;
 return private.buy_market_order_unscoped(p_order_id,p_quantity,p_idempotency_key);
end $$;

alter function public.buy_consumer_product(bigint,text) rename to buy_consumer_product_unscoped;
alter function public.buy_consumer_product_unscoped(bigint,text) set schema private;
revoke all on function private.buy_consumer_product_unscoped(bigint,text) from public,anon,authenticated;
create or replace function public.buy_consumer_product(p_listing_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me bigint:=private.current_citizen_id(); listing_region bigint;
begin
 if not exists(select 1 from private.action_requests where user_id=auth.uid() and action_name='buy_consumer_product' and idempotency_key=p_idempotency_key and status='completed') then
  select b.region_id into listing_region from public.shop_listings listing join public.businesses b on b.id=listing.business_id where listing.id=p_listing_id and listing.status='open';
  if listing_region is null or not exists(select 1 from public.citizen_locations where citizen_id=me and current_region_id=listing_region) then raise exception 'travel to the shop region to collect this physical product'; end if;
 end if;
 return private.buy_consumer_product_unscoped(p_listing_id,p_idempotency_key);
end $$;

revoke execute on function public.cancel_delivery_contract(bigint,text),public.buy_market_order(bigint,bigint,text),public.buy_consumer_product(bigint,text) from public,anon;
grant execute on function public.cancel_delivery_contract(bigint,text),public.buy_market_order(bigint,bigint,text),public.buy_consumer_product(bigint,text) to authenticated;
