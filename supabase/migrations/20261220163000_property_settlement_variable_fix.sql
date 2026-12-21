-- Disambiguate the local ledger id from same-named table columns.
create or replace function public.buy_property_listing(p_listing_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); listing public.property_listings%rowtype; home public.citizen_homes%rowtype; citizen public.citizens%rowtype; buyer public.accounts%rowtype; seller public.accounts%rowtype; treasury public.accounts%rowtype; tax_bps integer; tax_cents bigint; proceeds bigint; v_transaction_id bigint; home_name text; result jsonb;
begin
  action:=private.start_action('buy_property_listing',p_idempotency_key,12); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into listing from public.property_listings where id=p_listing_id for update; if listing.id is null or listing.status<>'open' then raise exception 'property listing is no longer available'; end if;
  if listing.seller_citizen_id=me then raise exception 'you cannot buy your own property'; end if;
  select * into home from public.citizen_homes where id=listing.citizen_home_id for update; if home.citizen_id<>listing.seller_citizen_id then raise exception 'listing ownership changed'; end if;
  if exists(select 1 from public.citizen_homes where citizen_id=me and home_catalog_id=home.home_catalog_id) then raise exception 'you already own this property type'; end if;
  if exists(select 1 from public.rental_agreements where citizen_home_id=home.id and status in ('active','delinquent')) then raise exception 'occupied property cannot settle'; end if;
  select * into citizen from public.citizens where id=me; select market_tax_bps into tax_bps from public.government_institutions where nation_id=citizen.nation_id;
  tax_cents:=(listing.asking_price_cents*tax_bps)/10000; proceeds:=listing.asking_price_cents-tax_cents;
  select * into buyer from public.accounts where owner_citizen_id=me; select * into seller from public.accounts where owner_citizen_id=listing.seller_citizen_id; select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury';
  perform 1 from public.accounts where id in(buyer.id,seller.id,treasury.id) order by id for update; select * into buyer from public.accounts where id=buyer.id; select * into seller from public.accounts where id=seller.id; select * into treasury from public.accounts where id=treasury.id;
  if buyer.balance_cents<listing.asking_price_cents then raise exception 'you cannot afford this property'; end if;
  update public.accounts set balance_cents=balance_cents-listing.asking_price_cents where id=buyer.id; update public.accounts set balance_cents=balance_cents+proceeds where id=seller.id; update public.accounts set balance_cents=balance_cents+tax_cents where id=treasury.id;
  v_transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'property_resale','Citizen property settlement','property_listing',listing.id,'property-resale:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(v_transaction_id,buyer.id,-listing.asking_price_cents,buyer.balance_cents-listing.asking_price_cents),(v_transaction_id,seller.id,proceeds,seller.balance_cents+proceeds),(v_transaction_id,treasury.id,tax_cents,treasury.balance_cents+tax_cents);
  update public.citizen_homes set citizen_id=me,is_primary=false,acquired_at=now(),purchase_transaction_id=v_transaction_id where id=home.id;
  update public.property_listings set status='sold',buyer_citizen_id=me,transaction_id=v_transaction_id,closed_at=now() where id=listing.id;
  insert into public.property_sales(citizen_home_id,listing_id,seller_citizen_id,buyer_citizen_id,sale_type,gross_cents,tax_cents,transaction_id) values(home.id,listing.id,listing.seller_citizen_id,me,'resale',listing.asking_price_cents,tax_cents,v_transaction_id);
  select name into home_name from public.home_catalog where id=home.home_catalog_id;
  perform private.award_achievement(listing.seller_citizen_id,'first_property_sale','Signed and Settled','Completed a first citizen property sale.','lifestyle',listing.id);
  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata) values(citizen.world_id,citizen.nation_id,'property_sale','lifestyle','A home changes hands',home_name||' was sold between two real citizens.',jsonb_build_object('property_listing_id',listing.id));
  result:=jsonb_build_object('listing_id',listing.id,'home_id',home.id,'gross_cents',listing.asking_price_cents,'tax_cents',tax_cents,'transaction_id',v_transaction_id); return private.finish_action(request_id,result);
end $$;

revoke execute on function public.buy_property_listing(bigint,text) from public,anon;
grant execute on function public.buy_property_listing(bigint,text) to authenticated;
