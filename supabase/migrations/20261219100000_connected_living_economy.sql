-- Milestone 6: a connected consumer economy, legitimate personal transfers,
-- friendships, and privacy-aware home visits.

-- Economic rebalance. Existing money and ownership are intentionally preserved.
-- The lower grant applies only to future citizens; existing founders keep their
-- original endowment. Price changes apply only to future purchases.
update public.home_catalog set price_cents=case code
  when 'garden_cottage' then 750000
  when 'family_home' then 2500000
  when 'hilltop_villa' then 7500000
  when 'aster_mansion' then 25000000
  else price_cents end
where code in ('garden_cottage','family_home','hilltop_villa','aster_mansion');

update public.business_recipes set default_wage_cents=case business_type
  when 'farm' then 6500 when 'timber' then 8000
  when 'quarry' then 9500 when 'ironworks' then 11000
  else default_wage_cents end;
update public.businesses b set wage_cents=br.default_wage_cents
from public.business_recipes br
where br.business_type=b.business_type and b.is_system_operated=false;
update public.businesses set wage_cents=6500 where business_type='public_works';

alter table public.businesses drop constraint businesses_recipe_or_system;
alter table public.businesses add constraint businesses_recipe_or_system check (
  is_system_operated or business_type in
  ('farm','timber','quarry','ironworks','furniture_maker','clothier','decorator')
);

alter table public.citizen_profiles
  add column home_access text not null default 'public'
  check (home_access in ('public','friends','private'));

alter table public.employment_contracts
  add column experience_points integer not null default 0 check (experience_points>=0),
  add column career_level integer not null default 1 check (career_level between 1 and 3);

alter table public.citizen_achievements drop constraint citizen_achievements_source_type_check;
alter table public.citizen_achievements add constraint citizen_achievements_source_type_check
  check (source_type in ('citizenship','business','election','government','economy','lifestyle','social','career'));

create table public.consumer_business_types (
  business_type text primary key check (business_type in ('furniture_maker','clothier','decorator')),
  display_name text not null,
  description text not null,
  default_wage_cents bigint not null check (default_wage_cents>0)
);

create table public.consumer_recipes (
  id bigint generated always as identity primary key,
  code text not null unique check (code ~ '^[a-z0-9_]{3,40}$'),
  business_type text not null references public.consumer_business_types(business_type),
  possession_catalog_id bigint not null references public.possession_catalog(id) on delete restrict,
  output_quantity bigint not null check (output_quantity>0),
  duration_minutes integer not null check (duration_minutes between 5 and 1440),
  operating_cost_cents bigint not null check (operating_cost_cents>=0),
  is_active boolean not null default true,
  unique (business_type,possession_catalog_id)
);

create table public.consumer_recipe_inputs (
  recipe_id bigint not null references public.consumer_recipes(id) on delete cascade,
  resource_id bigint not null references public.resources(id) on delete restrict,
  quantity bigint not null check (quantity>0),
  primary key (recipe_id,resource_id)
);
create index consumer_recipe_inputs_resource_idx on public.consumer_recipe_inputs(resource_id);

create table public.business_product_stock (
  business_id bigint not null references public.businesses(id) on delete cascade,
  possession_catalog_id bigint not null references public.possession_catalog(id) on delete restrict,
  quantity bigint not null default 0 check (quantity>=0),
  reserved_quantity bigint not null default 0 check (reserved_quantity>=0 and reserved_quantity<=quantity),
  updated_at timestamptz not null default now(),
  primary key (business_id,possession_catalog_id)
);
create index business_product_stock_catalog_idx on public.business_product_stock(possession_catalog_id);

create table public.consumer_production_runs (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete restrict,
  recipe_id bigint not null references public.consumer_recipes(id) on delete restrict,
  quantity_produced bigint not null check (quantity_produced>0),
  operating_cost_cents bigint not null check (operating_cost_cents>=0),
  produced_at timestamptz not null default now(),
  ledger_transaction_id bigint not null unique references public.ledger_transactions(id) on delete restrict
);
create index consumer_production_runs_business_idx on public.consumer_production_runs(business_id,produced_at desc);

create table public.shop_listings (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete restrict,
  possession_catalog_id bigint not null references public.possession_catalog(id) on delete restrict,
  initial_quantity bigint not null check (initial_quantity>0),
  remaining_quantity bigint not null check (remaining_quantity>=0),
  unit_price_cents bigint not null check (unit_price_cents>0),
  status text not null default 'open' check (status in ('open','filled','cancelled')),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  check (remaining_quantity<=initial_quantity)
);
create index shop_listings_open_idx on public.shop_listings(possession_catalog_id,unit_price_cents,id) where status='open';
create index shop_listings_business_idx on public.shop_listings(business_id,created_at desc);

create table public.consumer_sales (
  id bigint generated always as identity primary key,
  listing_id bigint not null references public.shop_listings(id) on delete restrict,
  buyer_citizen_id bigint not null references public.citizens(id) on delete restrict,
  seller_business_id bigint not null references public.businesses(id) on delete restrict,
  citizen_possession_id bigint not null unique references public.citizen_possessions(id) on delete restrict,
  gross_cents bigint not null check (gross_cents>0),
  tax_cents bigint not null check (tax_cents>=0 and tax_cents<=gross_cents),
  transaction_id bigint not null unique references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index consumer_sales_buyer_idx on public.consumer_sales(buyer_citizen_id,created_at desc);
create index consumer_sales_seller_idx on public.consumer_sales(seller_business_id,created_at desc);

create table public.resale_listings (
  id bigint generated always as identity primary key,
  possession_id bigint not null references public.citizen_possessions(id) on delete restrict,
  seller_citizen_id bigint not null references public.citizens(id) on delete restrict,
  buyer_citizen_id bigint references public.citizens(id) on delete restrict,
  price_cents bigint not null check (price_cents>0),
  status text not null default 'open' check (status in ('open','sold','cancelled')),
  transaction_id bigint unique references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index resale_listings_one_open_possession_idx on public.resale_listings(possession_id) where status='open';
create index resale_listings_open_idx on public.resale_listings(created_at desc) where status='open';

create table public.possession_gifts (
  id bigint generated always as identity primary key,
  possession_id bigint not null references public.citizen_possessions(id) on delete restrict,
  sender_citizen_id bigint not null references public.citizens(id) on delete restrict,
  recipient_citizen_id bigint not null references public.citizens(id) on delete restrict,
  message text not null default '' check (char_length(message)<=160 and message !~ '[<>]'),
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (sender_citizen_id<>recipient_citizen_id)
);
create unique index possession_gifts_one_pending_possession_idx on public.possession_gifts(possession_id) where status='pending';
create index possession_gifts_recipient_idx on public.possession_gifts(recipient_citizen_id,created_at desc);

create table public.friend_requests (
  id bigint generated always as identity primary key,
  sender_citizen_id bigint not null references public.citizens(id) on delete cascade,
  recipient_citizen_id bigint not null references public.citizens(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (sender_citizen_id<>recipient_citizen_id)
);
create unique index friend_requests_pair_pending_idx on public.friend_requests
  (least(sender_citizen_id,recipient_citizen_id),greatest(sender_citizen_id,recipient_citizen_id)) where status='pending';
create index friend_requests_recipient_idx on public.friend_requests(recipient_citizen_id,created_at desc);

create table public.citizen_friendships (
  citizen_low_id bigint not null references public.citizens(id) on delete cascade,
  citizen_high_id bigint not null references public.citizens(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (citizen_low_id,citizen_high_id),
  check (citizen_low_id<citizen_high_id)
);
create index citizen_friendships_high_idx on public.citizen_friendships(citizen_high_id,created_at desc);

do $policies$
declare table_name text;
begin
  foreach table_name in array array[
    'consumer_business_types','consumer_recipes','consumer_recipe_inputs','business_product_stock',
    'consumer_production_runs','shop_listings','consumer_sales','resale_listings','possession_gifts',
    'friend_requests','citizen_friendships'
  ] loop
    execute format('alter table public.%I enable row level security',table_name);
  end loop;
end $policies$;

revoke all on public.consumer_business_types,public.consumer_recipes,public.consumer_recipe_inputs,
  public.business_product_stock,public.consumer_production_runs,public.shop_listings,public.consumer_sales,
  public.resale_listings,public.possession_gifts,public.friend_requests,public.citizen_friendships
from anon,authenticated;

insert into public.consumer_business_types(business_type,display_name,description,default_wage_cents) values
  ('furniture_maker','Furniture workshop','Turns timber and iron into useful home furnishings.',9000),
  ('clothier','Clothing studio','Makes wearable goods from agricultural fibres.',7500),
  ('decorator','Home decoration studio','Creates lamps and decorations from local materials.',8500);

insert into public.resources(code,name,description) values
  ('fibre','Fibre','Agricultural fibre for clothing and household textiles')
on conflict (code) do nothing;
insert into public.inventories(owner_citizen_id,resource_id)
select c.id,r.id from public.citizens c join public.resources r on r.code='fibre' on conflict do nothing;
insert into public.inventories(owner_business_id,resource_id)
select b.id,r.id from public.businesses b join public.resources r on r.code='fibre' on conflict do nothing;

insert into public.business_recipes(business_type,display_name,output_resource_id,output_quantity,input_resource_id,input_quantity,operating_cost_cents,default_wage_cents)
select 'fibre_farm','Fibre agriculture',r.id,3,null,null,500,7000 from public.resources r where r.code='fibre'
on conflict (business_type) do nothing;
alter table public.businesses drop constraint businesses_recipe_or_system;
alter table public.businesses add constraint businesses_recipe_or_system check (
  is_system_operated or business_type in
  ('farm','fibre_farm','timber','quarry','ironworks','furniture_maker','clothier','decorator')
);

with recipe_data(code,business_type,item_code,output_quantity,duration_minutes,operating_cost_cents) as (values
  ('make_pine_table','furniture_maker','pine_table',2::bigint,60,1800::bigint),
  ('make_green_sofa','furniture_maker','green_sofa',1::bigint,120,3200::bigint),
  ('weave_market_scarf','clothier','market_scarf',2::bigint,60,1200::bigint),
  ('make_reading_lamp','decorator','reading_lamp',2::bigint,60,1500::bigint),
  ('print_aster_skyline','decorator','aster_print',2::bigint,90,1700::bigint)
)
insert into public.consumer_recipes(code,business_type,possession_catalog_id,output_quantity,duration_minutes,operating_cost_cents)
select d.code,d.business_type,pc.id,d.output_quantity,d.duration_minutes,d.operating_cost_cents
from recipe_data d join public.possession_catalog pc on pc.code=d.item_code;

with input_data(recipe_code,resource_code,quantity) as (values
  ('make_pine_table','wood',3::bigint),('make_pine_table','iron',1::bigint),
  ('make_green_sofa','wood',4::bigint),('make_green_sofa','fibre',3::bigint),
  ('weave_market_scarf','fibre',2::bigint),
  ('make_reading_lamp','iron',1::bigint),('make_reading_lamp','stone',1::bigint),
  ('print_aster_skyline','wood',1::bigint),('print_aster_skyline','fibre',1::bigint)
)
insert into public.consumer_recipe_inputs(recipe_id,resource_id,quantity)
select cr.id,r.id,d.quantity from input_data d
join public.consumer_recipes cr on cr.code=d.recipe_code
join public.resources r on r.code=d.resource_code;

-- Finite, higher-priced system fallback stock. It is not replenished by ticks.
insert into public.business_product_stock(business_id,possession_catalog_id,quantity,reserved_quantity)
select b.id,pc.id,6,6 from public.businesses b cross join public.possession_catalog pc
where b.business_type='founding_reserve' and pc.code in ('pine_table','green_sofa','market_scarf','reading_lamp','aster_print')
on conflict do nothing;
insert into public.shop_listings(business_id,possession_catalog_id,initial_quantity,remaining_quantity,unit_price_cents)
select s.business_id,s.possession_catalog_id,s.quantity,s.quantity,
  case pc.code when 'pine_table' then 36000 when 'green_sofa' then 62000 when 'market_scarf' then 24000
  when 'reading_lamp' then 19000 else 26000 end
from public.business_product_stock s join public.businesses b on b.id=s.business_id
join public.possession_catalog pc on pc.id=s.possession_catalog_id
where b.business_type='founding_reserve' and s.quantity>0;

create or replace function private.award_achievement(p_citizen_id bigint,p_code text,p_title text,p_description text,p_source_type text,p_source_id bigint)
returns void language plpgsql security definer set search_path='' as $$
begin
  insert into public.citizen_achievements(citizen_id,achievement_code,title,description,source_type,source_id)
  values(p_citizen_id,p_code,p_title,p_description,p_source_type,coalesce(p_source_id,0))
  on conflict do nothing;
end $$;

create or replace function public.list_consumer_product(p_business_id bigint,p_possession_catalog_id bigint,p_quantity bigint,p_unit_price_cents bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); stock public.business_product_stock%rowtype;
  listing_id bigint; result jsonb;
begin
  action:=private.start_action('list_consumer_product',p_idempotency_key,30);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_quantity<1 or p_unit_price_cents<100 or p_unit_price_cents>100000000 then raise exception 'quantity and price are outside the allowed range'; end if;
  if not exists(select 1 from public.businesses where id=p_business_id and owner_citizen_id=me and status='active') then raise exception 'business not found or not controlled by you'; end if;
  select * into stock from public.business_product_stock where business_id=p_business_id and possession_catalog_id=p_possession_catalog_id for update;
  if stock.business_id is null or stock.quantity-stock.reserved_quantity<p_quantity then raise exception 'insufficient unlisted product stock'; end if;
  update public.business_product_stock set reserved_quantity=reserved_quantity+p_quantity,updated_at=now()
  where business_id=p_business_id and possession_catalog_id=p_possession_catalog_id;
  insert into public.shop_listings(business_id,possession_catalog_id,initial_quantity,remaining_quantity,unit_price_cents)
  values(p_business_id,p_possession_catalog_id,p_quantity,p_quantity,p_unit_price_cents) returning id into listing_id;
  result:=jsonb_build_object('listing_id',listing_id,'quantity',p_quantity,'unit_price_cents',p_unit_price_cents);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.cancel_consumer_listing(p_listing_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); listing public.shop_listings%rowtype; result jsonb;
begin
  action:=private.start_action('cancel_consumer_listing',p_idempotency_key,30);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select sl.* into listing from public.shop_listings sl join public.businesses b on b.id=sl.business_id
  where sl.id=p_listing_id and b.owner_citizen_id=me and sl.status='open' for update of sl;
  if listing.id is null then raise exception 'open listing not found or not controlled by you'; end if;
  update public.business_product_stock set reserved_quantity=reserved_quantity-listing.remaining_quantity,updated_at=now()
  where business_id=listing.business_id and possession_catalog_id=listing.possession_catalog_id;
  update public.shop_listings set status='cancelled',closed_at=now() where id=listing.id;
  result:=jsonb_build_object('listing_id',listing.id,'released_quantity',listing.remaining_quantity);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.buy_consumer_product(p_listing_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype;
  listing public.shop_listings%rowtype; seller public.businesses%rowtype; stock public.business_product_stock%rowtype;
  buyer_account public.accounts%rowtype; seller_account public.accounts%rowtype; treasury public.accounts%rowtype;
  tax_bps integer; tax_cents bigint; proceeds bigint; transaction_id bigint; possession_id bigint; sale_id bigint;
  item_name text; result jsonb;
begin
  action:=private.start_action('buy_consumer_product',p_idempotency_key,30);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen from public.citizens where id=me;
  select * into listing from public.shop_listings where id=p_listing_id and status='open' for update;
  if listing.id is null or listing.remaining_quantity<1 then raise exception 'product is sold out'; end if;
  select * into seller from public.businesses where id=listing.business_id;
  if seller.owner_citizen_id=me then raise exception 'cannot purchase your own product'; end if;
  if exists(select 1 from public.citizen_possessions where citizen_id=me and possession_catalog_id=listing.possession_catalog_id) then raise exception 'you already own this item'; end if;
  select * into stock from public.business_product_stock where business_id=listing.business_id and possession_catalog_id=listing.possession_catalog_id for update;
  if stock.quantity<1 or stock.reserved_quantity<1 then raise exception 'listed stock is inconsistent'; end if;
  select * into buyer_account from public.accounts where owner_citizen_id=me;
  select * into seller_account from public.accounts where owner_business_id=listing.business_id;
  select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury';
  perform 1 from public.accounts where id in (buyer_account.id,seller_account.id,treasury.id) order by id for update;
  select * into buyer_account from public.accounts where id=buyer_account.id;
  select * into seller_account from public.accounts where id=seller_account.id;
  select * into treasury from public.accounts where id=treasury.id;
  if buyer_account.balance_cents<listing.unit_price_cents then raise exception 'insufficient funds'; end if;
  select market_tax_bps into tax_bps from public.government_institutions where nation_id=citizen.nation_id;
  tax_cents:=(listing.unit_price_cents*tax_bps+9999)/10000; proceeds:=listing.unit_price_cents-tax_cents;
  update public.accounts set balance_cents=balance_cents-listing.unit_price_cents where id=buyer_account.id;
  update public.accounts set balance_cents=balance_cents+proceeds where id=seller_account.id;
  if tax_cents>0 then update public.accounts set balance_cents=balance_cents+tax_cents where id=treasury.id; end if;
  update public.business_product_stock set quantity=quantity-1,reserved_quantity=reserved_quantity-1,updated_at=now()
  where business_id=listing.business_id and possession_catalog_id=listing.possession_catalog_id;
  update public.shop_listings set remaining_quantity=remaining_quantity-1,
    status=case when remaining_quantity=1 then 'filled' else 'open' end,
    closed_at=case when remaining_quantity=1 then now() else null end where id=listing.id;
  select name into item_name from public.possession_catalog where id=listing.possession_catalog_id;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'consumer_sale','Bought '||item_name||' from '||seller.name,'shop_listing',listing.id,'consumer-sale:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,buyer_account.id,-listing.unit_price_cents,buyer_account.balance_cents-listing.unit_price_cents),
    (transaction_id,seller_account.id,proceeds,seller_account.balance_cents+proceeds);
  if tax_cents>0 then insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents)
    values(transaction_id,treasury.id,tax_cents,treasury.balance_cents+tax_cents); end if;
  insert into public.citizen_possessions(citizen_id,possession_catalog_id,purchase_transaction_id)
  values(me,listing.possession_catalog_id,transaction_id) returning id into possession_id;
  insert into public.consumer_sales(listing_id,buyer_citizen_id,seller_business_id,citizen_possession_id,gross_cents,tax_cents,transaction_id)
  values(listing.id,me,listing.business_id,possession_id,listing.unit_price_cents,tax_cents,transaction_id) returning id into sale_id;
  perform private.award_achievement(me,'first_player_purchase','Support local','Bought a product made or stocked by another citizen business.','economy',0);
  if seller.owner_citizen_id is not null then
    perform private.award_achievement(seller.owner_citizen_id,'first_consumer_sale','First customer','Sold a consumer good to another citizen.','business',0);
  end if;
  result:=jsonb_build_object('sale_id',sale_id,'possession_id',possession_id,'item_name',item_name,'gross_cents',listing.unit_price_cents,'tax_cents',tax_cents,'seller_business_id',listing.business_id,'transaction_id',transaction_id);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.list_possession_for_resale(p_possession_id bigint,p_price_cents bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); listing_id bigint; result jsonb;
begin
  action:=private.start_action('list_possession_for_resale',p_idempotency_key,20);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_price_cents<100 or p_price_cents>100000000 then raise exception 'resale price is outside the allowed range'; end if;
  perform 1 from public.citizen_possessions where id=p_possession_id and citizen_id=me for update;
  if not found then raise exception 'possession not found or not owned by you'; end if;
  if exists(select 1 from public.home_furnishings where citizen_possession_id=p_possession_id) then raise exception 'remove this item from your home before listing it'; end if;
  if exists(select 1 from public.possession_gifts where possession_id=p_possession_id and status='pending') then raise exception 'this item already has a pending gift'; end if;
  insert into public.resale_listings(possession_id,seller_citizen_id,price_cents) values(p_possession_id,me,p_price_cents) returning id into listing_id;
  result:=jsonb_build_object('listing_id',listing_id,'possession_id',p_possession_id,'price_cents',p_price_cents);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.cancel_resale_listing(p_listing_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('cancel_resale_listing',p_idempotency_key,20);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  update public.resale_listings set status='cancelled',closed_at=now()
  where id=p_listing_id and seller_citizen_id=me and status='open' returning jsonb_build_object('listing_id',id,'possession_id',possession_id) into result;
  if result is null then raise exception 'open resale listing not found or not controlled by you'; end if;
  return private.finish_action(request_id,result);
end $$;

revoke all on function private.award_achievement(bigint,text,text,text,text,bigint) from public,anon,authenticated;

create or replace function private.are_friends(p_a bigint,p_b bigint)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.citizen_friendships f
    where f.citizen_low_id=least(p_a,p_b) and f.citizen_high_id=greatest(p_a,p_b));
$$;
revoke all on function private.are_friends(bigint,bigint) from public,anon,authenticated;

create or replace function public.onboard_citizen(p_username text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; caller uuid:=(select auth.uid()); world_row public.worlds%rowtype;
  nation_row public.nations%rowtype; v_citizen_id bigint; citizen_account_id bigint;
  reserve_account_id bigint; reserve_balance bigint; transaction_id bigint;
  grant_cents constant bigint:=300000; result jsonb;
begin
  action:=private.start_action('onboard_citizen',p_idempotency_key,5);
  if (action->>'replay')::boolean then return action->'result'; end if;
  request_id:=(action->>'request_id')::bigint;
  if caller is null then raise exception 'authentication required'; end if;
  if char_length(trim(p_username))<3 or char_length(trim(p_username))>24 or trim(p_username)!~'^[A-Za-z0-9_]+$' then
    raise exception 'username must be 3 to 24 letters, numbers, or underscores';
  end if;
  select c.id into v_citizen_id from public.citizens c where c.user_id=caller;
  if v_citizen_id is not null then
    select jsonb_build_object('citizen_id',c.id,'username',p.username,'already_onboarded',true)
    into result from public.citizens c join public.citizen_profiles p on p.citizen_id=c.id where c.id=v_citizen_id;
    return private.finish_action(request_id,result);
  end if;
  select * into world_row from public.worlds where slug='aster' and status='active';
  select * into nation_row from public.nations where world_id=world_row.id and slug='republic-of-aster';
  if world_row.id is null or nation_row.id is null then raise exception 'founding world is unavailable'; end if;
  select id,balance_cents into reserve_account_id,reserve_balance from public.accounts
  where nation_id=nation_row.id and account_type='founding_reserve' for update;
  if reserve_balance<grant_cents then raise exception 'founding grant reserve is exhausted'; end if;
  insert into public.citizens(user_id,world_id,nation_id) values(caller,world_row.id,nation_row.id) returning id into v_citizen_id;
  insert into public.citizen_profiles(citizen_id,username) values(v_citizen_id,trim(p_username));
  insert into public.accounts(owner_citizen_id,account_type,balance_cents) values(v_citizen_id,'citizen',grant_cents) returning id into citizen_account_id;
  update public.accounts set balance_cents=balance_cents-grant_cents where id=reserve_account_id;
  insert into public.inventories(owner_citizen_id,resource_id,quantity)
  select v_citizen_id,r.id,case r.code when 'food' then 6 when 'wood' then 3 when 'stone' then 1 else 0 end from public.resources r;
  transaction_id:=private.new_ledger_transaction(world_row.id,nation_row.id,'founding_grant','New citizen starting fund','citizen',v_citizen_id,'onboard:'||caller::text);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,reserve_account_id,-grant_cents,reserve_balance-grant_cents),(transaction_id,citizen_account_id,grant_cents,grant_cents);
  insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id)
  select i.id,'founding_grant',i.quantity,i.quantity,'citizen',v_citizen_id from public.inventories i where i.owner_citizen_id=v_citizen_id and i.quantity>0;
  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata)
  values(world_row.id,nation_row.id,'citizen_joined','society',trim(p_username)||' joins the republic','A new real citizen has made a home in Aster.',jsonb_build_object('citizen_id',v_citizen_id));
  result:=jsonb_build_object('citizen_id',v_citizen_id,'username',trim(p_username),'balance_cents',grant_cents,'already_onboarded',false);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.register_business(p_name text,p_business_type text,p_plot_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype;
  raw_recipe public.business_recipes%rowtype; consumer_type public.consumer_business_types%rowtype; plot_row public.land_plots%rowtype;
  citizen_account public.accounts%rowtype; treasury_account public.accounts%rowtype; business_id bigint;
  business_account_id bigint; transaction_id bigint; result jsonb; display_name text; default_wage bigint;
  registration_cost constant bigint:=1200000; opening_cash constant bigint:=350000;
begin
  action:=private.start_action('register_business',p_idempotency_key,5);
  if (action->>'replay')::boolean then return action->'result'; end if;
  request_id:=(action->>'request_id')::bigint;
  if citizen_id is null then raise exception 'complete citizen onboarding first'; end if;
  if char_length(trim(p_name))<3 or char_length(trim(p_name))>80 then raise exception 'business name must be 3 to 80 characters'; end if;
  select * into citizen_row from public.citizens where id=citizen_id;
  select * into raw_recipe from public.business_recipes where business_type=p_business_type;
  if raw_recipe.business_type is not null then display_name:=raw_recipe.display_name; default_wage:=raw_recipe.default_wage_cents;
  else
    select * into consumer_type from public.consumer_business_types where business_type=p_business_type;
    if consumer_type.business_type is null then raise exception 'unsupported business type'; end if;
    display_name:=consumer_type.display_name; default_wage:=consumer_type.default_wage_cents;
  end if;
  if p_plot_id is null then
    select * into plot_row from public.land_plots lp where lp.nation_id=citizen_row.nation_id and not lp.public_trust
      and lp.owner_citizen_id is null and not exists(select 1 from public.businesses b where b.plot_id=lp.id)
      order by lp.price_cents,lp.id for update skip locked limit 1;
  else select * into plot_row from public.land_plots lp where lp.id=p_plot_id and lp.nation_id=citizen_row.nation_id for update; end if;
  if plot_row.id is null or plot_row.public_trust or plot_row.owner_citizen_id is not null
    or exists(select 1 from public.businesses b where b.plot_id=plot_row.id) then raise exception 'plot is not available'; end if;
  select * into citizen_account from public.accounts where owner_citizen_id=citizen_id for update;
  select * into treasury_account from public.accounts where nation_id=citizen_row.nation_id and account_type='treasury' for update;
  if citizen_account.balance_cents<registration_cost then raise exception 'insufficient funds'; end if;
  insert into public.businesses(nation_id,owner_citizen_id,plot_id,name,business_type,wage_cents)
  values(citizen_row.nation_id,citizen_id,plot_row.id,trim(p_name),p_business_type,default_wage) returning id into business_id;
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
  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata)
  values(citizen_row.world_id,citizen_row.nation_id,'business_founded','economy',trim(p_name)||' opens',trim(p_name)||' is a real player-owned '||display_name||'.',jsonb_build_object('business_id',business_id,'citizen_id',citizen_id));
  perform private.award_achievement(citizen_id,'first_business','Independent spirit','Established a first player-run business.','business',0);
  result:=jsonb_build_object('business_id',business_id,'plot_id',plot_row.id,'opening_cash_cents',opening_cash);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.manufacture_consumer_product(p_business_id bigint,p_recipe_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); business_row public.businesses%rowtype;
  recipe public.consumer_recipes%rowtype; input_row record; inventory_row public.inventories%rowtype;
  business_account public.accounts%rowtype; treasury public.accounts%rowtype; stock public.business_product_stock%rowtype;
  transaction_id bigint; run_id bigint; result jsonb; item_name text; world_id bigint;
begin
  action:=private.start_action('manufacture_consumer_product',p_idempotency_key,12);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into business_row from public.businesses where id=p_business_id and owner_citizen_id=me and status='active' for update;
  if business_row.id is null then raise exception 'business not found or not controlled by you'; end if;
  select * into recipe from public.consumer_recipes where id=p_recipe_id and business_type=business_row.business_type and is_active for share;
  if recipe.id is null then raise exception 'recipe is unavailable for this business'; end if;
  if exists(select 1 from public.consumer_production_runs where business_id=p_business_id and recipe_id=p_recipe_id
    and produced_at>now()-(recipe.duration_minutes||' minutes')::interval) then raise exception 'this recipe is still in its production window'; end if;
  perform 1 from public.inventories i join public.consumer_recipe_inputs cri on cri.resource_id=i.resource_id
    where i.owner_business_id=p_business_id and cri.recipe_id=p_recipe_id order by i.id for update of i;
  for input_row in select cri.*,r.name from public.consumer_recipe_inputs cri join public.resources r on r.id=cri.resource_id
    where cri.recipe_id=p_recipe_id order by cri.resource_id loop
    select * into inventory_row from public.inventories where owner_business_id=p_business_id and resource_id=input_row.resource_id;
    if inventory_row.quantity< input_row.quantity then raise exception 'insufficient % input',input_row.name; end if;
  end loop;
  select * into business_account from public.accounts where owner_business_id=p_business_id;
  select * into treasury from public.accounts where nation_id=business_row.nation_id and account_type='treasury';
  perform 1 from public.accounts where id in (business_account.id,treasury.id) order by id for update;
  select * into business_account from public.accounts where id=business_account.id;
  select * into treasury from public.accounts where id=treasury.id;
  if business_account.balance_cents<recipe.operating_cost_cents then raise exception 'business cannot cover production costs'; end if;
  for input_row in select * from public.consumer_recipe_inputs where recipe_id=p_recipe_id order by resource_id loop
    update public.inventories set quantity=quantity-input_row.quantity where owner_business_id=p_business_id and resource_id=input_row.resource_id
    returning * into inventory_row;
    insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id)
    values(inventory_row.id,'consumer_production_input',-input_row.quantity,inventory_row.quantity,'consumer_recipe',recipe.id);
  end loop;
  insert into public.business_product_stock(business_id,possession_catalog_id,quantity)
  values(p_business_id,recipe.possession_catalog_id,recipe.output_quantity)
  on conflict (business_id,possession_catalog_id) do update set quantity=public.business_product_stock.quantity+excluded.quantity,updated_at=now();
  select * into stock from public.business_product_stock where business_id=p_business_id and possession_catalog_id=recipe.possession_catalog_id;
  update public.accounts set balance_cents=balance_cents-recipe.operating_cost_cents where id=business_account.id;
  update public.accounts set balance_cents=balance_cents+recipe.operating_cost_cents where id=treasury.id;
  select n.world_id into world_id from public.nations n where n.id=business_row.nation_id;
  transaction_id:=private.new_ledger_transaction(world_id,business_row.nation_id,'consumer_production','Manufactured consumer goods','consumer_recipe',recipe.id,'manufacture:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,business_account.id,-recipe.operating_cost_cents,business_account.balance_cents-recipe.operating_cost_cents),
    (transaction_id,treasury.id,recipe.operating_cost_cents,treasury.balance_cents+recipe.operating_cost_cents);
  insert into public.consumer_production_runs(business_id,recipe_id,quantity_produced,operating_cost_cents,ledger_transaction_id)
  values(p_business_id,p_recipe_id,recipe.output_quantity,recipe.operating_cost_cents,transaction_id) returning id into run_id;
  select name into item_name from public.possession_catalog where id=recipe.possession_catalog_id;
  if not exists(select 1 from public.consumer_production_runs where business_id=p_business_id and id<>run_id) then
    insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata)
    values(world_id,business_row.nation_id,'new_product','economy',business_row.name||' releases its first product',item_name||' is now being made by a real player business.',jsonb_build_object('business_id',p_business_id,'product_id',recipe.possession_catalog_id));
  end if;
  perform private.award_achievement(me,'first_product','Made in Aster','Manufactured a first consumer product.','business',0);
  result:=jsonb_build_object('run_id',run_id,'business_id',p_business_id,'product_id',recipe.possession_catalog_id,'product_name',item_name,'quantity_produced',recipe.output_quantity,'quantity_in_stock',stock.quantity,'operating_cost_cents',recipe.operating_cost_cents);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.transfer_resources_to_business(p_business_id bigint,p_resource_code text,p_quantity bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); v_resource_id bigint;
  citizen_inventory public.inventories%rowtype; business_inventory public.inventories%rowtype; result jsonb;
begin
  action:=private.start_action('transfer_resources_to_business',p_idempotency_key,30);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_quantity<1 then raise exception 'quantity must be positive'; end if;
  if not exists(select 1 from public.businesses where id=p_business_id and owner_citizen_id=me and status='active') then raise exception 'business not found or not controlled by you'; end if;
  select id into v_resource_id from public.resources where code=p_resource_code and is_tradeable;
  if v_resource_id is null then raise exception 'resource is unavailable'; end if;
  perform 1 from public.inventories where (owner_citizen_id=me or owner_business_id=p_business_id) and resource_id=v_resource_id order by id for update;
  select * into citizen_inventory from public.inventories where owner_citizen_id=me and resource_id=v_resource_id;
  select * into business_inventory from public.inventories where owner_business_id=p_business_id and resource_id=v_resource_id;
  if citizen_inventory.quantity-citizen_inventory.reserved_quantity<p_quantity then raise exception 'insufficient unlisted citizen resource stock'; end if;
  update public.inventories set quantity=quantity-p_quantity where id=citizen_inventory.id;
  update public.inventories set quantity=quantity+p_quantity where id=business_inventory.id;
  insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values
    (citizen_inventory.id,'business_deposit',-p_quantity,citizen_inventory.quantity-p_quantity,'business',p_business_id),
    (business_inventory.id,'owner_resource_deposit',p_quantity,business_inventory.quantity+p_quantity,'citizen',me);
  result:=jsonb_build_object('business_id',p_business_id,'resource_code',p_resource_code,'quantity',p_quantity);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.buy_resale_listing(p_listing_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype;
  listing public.resale_listings%rowtype; possession public.citizen_possessions%rowtype;
  buyer public.accounts%rowtype; seller public.accounts%rowtype; treasury public.accounts%rowtype;
  tax_bps integer; tax_cents bigint; proceeds bigint; v_transaction_id bigint; item_name text; result jsonb;
begin
  action:=private.start_action('buy_resale_listing',p_idempotency_key,20);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen from public.citizens where id=me;
  select * into listing from public.resale_listings where id=p_listing_id and status='open' for update;
  if listing.id is null then raise exception 'resale listing is unavailable'; end if;
  if listing.seller_citizen_id=me then raise exception 'cannot purchase your own listing'; end if;
  select * into possession from public.citizen_possessions where id=listing.possession_id for update;
  if possession.citizen_id<>listing.seller_citizen_id then raise exception 'listed ownership is inconsistent'; end if;
  if exists(select 1 from public.citizen_possessions where citizen_id=me and possession_catalog_id=possession.possession_catalog_id) then raise exception 'you already own this item'; end if;
  select * into buyer from public.accounts where owner_citizen_id=me;
  select * into seller from public.accounts where owner_citizen_id=listing.seller_citizen_id;
  select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury';
  perform 1 from public.accounts where id in (buyer.id,seller.id,treasury.id) order by id for update;
  select * into buyer from public.accounts where id=buyer.id; select * into seller from public.accounts where id=seller.id;
  select * into treasury from public.accounts where id=treasury.id;
  if buyer.balance_cents<listing.price_cents then raise exception 'insufficient funds'; end if;
  select market_tax_bps into tax_bps from public.government_institutions where nation_id=citizen.nation_id;
  tax_cents:=(listing.price_cents*tax_bps+9999)/10000; proceeds:=listing.price_cents-tax_cents;
  update public.accounts set balance_cents=balance_cents-listing.price_cents where id=buyer.id;
  update public.accounts set balance_cents=balance_cents+proceeds where id=seller.id;
  if tax_cents>0 then update public.accounts set balance_cents=balance_cents+tax_cents where id=treasury.id; end if;
  update public.citizen_possessions set citizen_id=me,acquired_at=now() where id=possession.id;
  select name into item_name from public.possession_catalog where id=possession.possession_catalog_id;
  v_transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'possession_resale','Bought second-hand '||item_name,'resale_listing',listing.id,'resale:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (v_transaction_id,buyer.id,-listing.price_cents,buyer.balance_cents-listing.price_cents),
    (v_transaction_id,seller.id,proceeds,seller.balance_cents+proceeds);
  if tax_cents>0 then insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents)
    values(v_transaction_id,treasury.id,tax_cents,treasury.balance_cents+tax_cents); end if;
  update public.resale_listings set status='sold',buyer_citizen_id=me,transaction_id=v_transaction_id,closed_at=now() where id=listing.id;
  result:=jsonb_build_object('listing_id',listing.id,'possession_id',possession.id,'item_name',item_name,'gross_cents',listing.price_cents,'tax_cents',tax_cents,'transaction_id',v_transaction_id);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.offer_possession_gift(p_possession_id bigint,p_recipient_citizen_id bigint,p_message text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); gift_id bigint; result jsonb;
begin
  action:=private.start_action('offer_possession_gift',p_idempotency_key,10);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_recipient_citizen_id=me then raise exception 'cannot gift an item to yourself'; end if;
  if char_length(coalesce(p_message,''))>160 or coalesce(p_message,'')~'[<>]' then raise exception 'gift message must be short plain text'; end if;
  if not exists(select 1 from public.citizens where id=p_recipient_citizen_id and status='active') then raise exception 'recipient is unavailable'; end if;
  if exists(select 1 from public.citizen_blocks where (blocker_citizen_id=me and blocked_citizen_id=p_recipient_citizen_id)
    or (blocker_citizen_id=p_recipient_citizen_id and blocked_citizen_id=me)) then raise exception 'gift cannot be offered because of a privacy control'; end if;
  if (select count(*) from public.possession_gifts where sender_citizen_id=me and status='pending')>=5 then raise exception 'resolve an existing gift before sending another'; end if;
  perform 1 from public.citizen_possessions where id=p_possession_id and citizen_id=me for update;
  if not found then raise exception 'possession not found or not owned by you'; end if;
  if exists(select 1 from public.home_furnishings where citizen_possession_id=p_possession_id) then raise exception 'remove this item from your home before gifting it'; end if;
  if exists(select 1 from public.resale_listings where possession_id=p_possession_id and status='open') then raise exception 'cancel the resale listing before gifting this item'; end if;
  insert into public.possession_gifts(possession_id,sender_citizen_id,recipient_citizen_id,message)
  values(p_possession_id,me,p_recipient_citizen_id,trim(coalesce(p_message,''))) returning id into gift_id;
  result:=jsonb_build_object('gift_id',gift_id,'possession_id',p_possession_id,'recipient_citizen_id',p_recipient_citizen_id);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.respond_to_possession_gift(p_gift_id bigint,p_accept boolean,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); gift public.possession_gifts%rowtype;
  possession public.citizen_possessions%rowtype; item_name text; result jsonb;
begin
  action:=private.start_action('respond_to_possession_gift',p_idempotency_key,15);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into gift from public.possession_gifts where id=p_gift_id and recipient_citizen_id=me and status='pending' for update;
  if gift.id is null then raise exception 'pending gift is unavailable'; end if;
  select * into possession from public.citizen_possessions where id=gift.possession_id for update;
  if possession.citizen_id<>gift.sender_citizen_id then raise exception 'gift ownership changed before acceptance'; end if;
  if p_accept then
    if exists(select 1 from public.citizen_possessions where citizen_id=me and possession_catalog_id=possession.possession_catalog_id) then raise exception 'you already own this item'; end if;
    update public.citizen_possessions set citizen_id=me,acquired_at=now() where id=possession.id;
    update public.possession_gifts set status='accepted',responded_at=now() where id=gift.id;
    select name into item_name from public.possession_catalog where id=possession.possession_catalog_id;
    perform private.award_achievement(gift.sender_citizen_id,'first_gift_given','Thoughtful neighbour','Gave a possession to another citizen.','social',0);
    perform private.award_achievement(me,'first_gift_received','A welcome gift','Accepted a possession from another citizen.','social',0);
  else update public.possession_gifts set status='declined',responded_at=now() where id=gift.id; end if;
  result:=jsonb_build_object('gift_id',gift.id,'accepted',p_accept,'possession_id',gift.possession_id,'item_name',item_name);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.send_friend_request(p_recipient_citizen_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); friend_request_id bigint; result jsonb;
begin
  action:=private.start_action('send_friend_request',p_idempotency_key,12);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_recipient_citizen_id=me then raise exception 'cannot send a friend request to yourself'; end if;
  if not exists(select 1 from public.citizens where id=p_recipient_citizen_id and status='active') then raise exception 'citizen is unavailable'; end if;
  if exists(select 1 from public.citizen_blocks where (blocker_citizen_id=me and blocked_citizen_id=p_recipient_citizen_id)
    or (blocker_citizen_id=p_recipient_citizen_id and blocked_citizen_id=me)) then raise exception 'friend request cannot be sent because of a privacy control'; end if;
  if private.are_friends(me,p_recipient_citizen_id) then raise exception 'you are already friends'; end if;
  if (select count(*) from public.friend_requests where sender_citizen_id=me and status='pending' and created_at>now()-interval '1 day')>=10 then raise exception 'friend request limit reached for today'; end if;
  insert into public.friend_requests(sender_citizen_id,recipient_citizen_id) values(me,p_recipient_citizen_id) returning id into friend_request_id;
  result:=jsonb_build_object('friend_request_id',friend_request_id,'recipient_citizen_id',p_recipient_citizen_id);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.respond_to_friend_request(p_request_id bigint,p_accept boolean,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); request_row public.friend_requests%rowtype; result jsonb;
begin
  action:=private.start_action('respond_to_friend_request',p_idempotency_key,15);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into request_row from public.friend_requests where id=p_request_id and recipient_citizen_id=me and status='pending' for update;
  if request_row.id is null then raise exception 'pending friend request is unavailable'; end if;
  if exists(select 1 from public.citizen_blocks where (blocker_citizen_id=me and blocked_citizen_id=request_row.sender_citizen_id)
    or (blocker_citizen_id=request_row.sender_citizen_id and blocked_citizen_id=me)) then raise exception 'friend request is blocked by a privacy control'; end if;
  if p_accept then
    insert into public.citizen_friendships(citizen_low_id,citizen_high_id)
    values(least(me,request_row.sender_citizen_id),greatest(me,request_row.sender_citizen_id)) on conflict do nothing;
    update public.friend_requests set status='accepted',responded_at=now() where id=request_row.id;
    perform private.award_achievement(me,'first_friend','Good company','Made a first friend in Aster.','social',0);
    perform private.award_achievement(request_row.sender_citizen_id,'first_friend','Good company','Made a first friend in Aster.','social',0);
  else update public.friend_requests set status='declined',responded_at=now() where id=request_row.id; end if;
  result:=jsonb_build_object('request_id',request_row.id,'accepted',p_accept,'citizen_id',request_row.sender_citizen_id);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.remove_friend(p_citizen_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('remove_friend',p_idempotency_key,10);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  delete from public.citizen_friendships where citizen_low_id=least(me,p_citizen_id) and citizen_high_id=greatest(me,p_citizen_id);
  if not found then raise exception 'friendship not found'; end if;
  result:=jsonb_build_object('removed_citizen_id',p_citizen_id);
  return private.finish_action(request_id,result);
end $$;

update public.possession_catalog set is_available=false
where code in ('pine_table','green_sofa','market_scarf','reading_lamp','aster_print');

create or replace function public.set_home_access(p_home_access text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('set_home_access',p_idempotency_key,12);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_home_access not in ('public','friends','private') then raise exception 'home access must be public, friends, or private'; end if;
  update public.citizen_profiles set home_access=p_home_access,updated_at=now() where citizen_id=me;
  result:=jsonb_build_object('home_access',p_home_access);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.furnish_home(p_home_id bigint,p_slot_type text,p_citizen_possession_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); home public.citizen_homes%rowtype;
  item record; result jsonb;
begin
  action:=private.start_action('furnish_home',p_idempotency_key,30);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into home from public.citizen_homes where id=p_home_id and citizen_id=me for update;
  if home.id is null then raise exception 'home not found or not owned by you'; end if;
  select cp.id,pc.slot_type,pc.name into item from public.citizen_possessions cp join public.possession_catalog pc on pc.id=cp.possession_catalog_id
  where cp.id=p_citizen_possession_id and cp.citizen_id=me for update of cp;
  if item.id is null then raise exception 'possession not found or not owned by you'; end if;
  if not exists(select 1 from public.home_catalog hc where hc.id=home.home_catalog_id and p_slot_type=any(hc.allowed_slots)) then raise exception 'this home does not have that space'; end if;
  if item.slot_type is distinct from p_slot_type then raise exception 'this item does not fit that space'; end if;
  if exists(select 1 from public.resale_listings where possession_id=item.id and status='open') then raise exception 'cancel the resale listing before furnishing this item'; end if;
  if exists(select 1 from public.possession_gifts where possession_id=item.id and status='pending') then raise exception 'resolve the pending gift before furnishing this item'; end if;
  delete from public.home_furnishings where citizen_possession_id=item.id;
  insert into public.home_furnishings(citizen_home_id,slot_type,citizen_possession_id)
  values(home.id,p_slot_type,item.id)
  on conflict (citizen_home_id,slot_type) do update set citizen_possession_id=excluded.citizen_possession_id,placed_at=now();
  result:=jsonb_build_object('home_id',home.id,'slot_type',p_slot_type,'possession_id',item.id,'item_name',item.name);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.unfurnish_home(p_home_id bigint,p_slot_type text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); removed_id bigint; result jsonb;
begin
  action:=private.start_action('unfurnish_home',p_idempotency_key,30);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if not exists(select 1 from public.citizen_homes where id=p_home_id and citizen_id=me) then raise exception 'home not found or not owned by you'; end if;
  delete from public.home_furnishings where citizen_home_id=p_home_id and slot_type=p_slot_type returning citizen_possession_id into removed_id;
  if removed_id is null then raise exception 'this space is already empty'; end if;
  result:=jsonb_build_object('home_id',p_home_id,'slot_type',p_slot_type,'possession_id',removed_id);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.get_life_state()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me bigint:=private.current_citizen_id(); result jsonb;
begin
  select jsonb_build_object(
    'profile',(select jsonb_build_object('display_name',cp.display_name,'biography',cp.biography,'avatar_style',cp.avatar_style,
      'show_possessions_publicly',cp.show_possessions_publicly,'home_access',cp.home_access,
      'onboarding_dismissed',cp.onboarding_dismissed,'reputation',c.reputation)
      from public.citizen_profiles cp join public.citizens c on c.id=cp.citizen_id where cp.citizen_id=me),
    'home_catalog',(select coalesce(jsonb_agg(to_jsonb(hc) order by hc.tier),'[]'::jsonb) from public.home_catalog hc where hc.is_available),
    'homes',(select coalesce(jsonb_agg(jsonb_build_object('id',ch.id,'home_catalog_id',hc.id,'code',hc.code,'name',hc.name,
      'description',hc.description,'location',hc.location,'tier',hc.tier,'prestige',hc.prestige,'visual_style',hc.visual_style,
      'allowed_slots',hc.allowed_slots,'is_primary',ch.is_primary,'acquired_at',ch.acquired_at) order by ch.is_primary desc,hc.tier desc),'[]'::jsonb)
      from public.citizen_homes ch join public.home_catalog hc on hc.id=ch.home_catalog_id where ch.citizen_id=me),
    'shop',(select coalesce(jsonb_agg(to_jsonb(pc) order by pc.category,pc.price_cents),'[]'::jsonb) from public.possession_catalog pc where pc.is_available),
    'possessions',(select coalesce(jsonb_agg(jsonb_build_object('id',owned.id,'possession_catalog_id',pc.id,'code',pc.code,'name',pc.name,
      'description',pc.description,'category',pc.category,'slot_type',pc.slot_type,'price_cents',pc.price_cents,'prestige',pc.prestige,
      'visual_style',pc.visual_style,'acquired_at',owned.acquired_at,'furnished',exists(select 1 from public.home_furnishings hf where hf.citizen_possession_id=owned.id),
      'transfer_locked',exists(select 1 from public.resale_listings rl where rl.possession_id=owned.id and rl.status='open')
        or exists(select 1 from public.possession_gifts pg where pg.possession_id=owned.id and pg.status='pending')) order by owned.acquired_at desc),'[]'::jsonb)
      from public.citizen_possessions owned join public.possession_catalog pc on pc.id=owned.possession_catalog_id where owned.citizen_id=me),
    'furnishings',(select coalesce(jsonb_agg(jsonb_build_object('home_id',hf.citizen_home_id,'slot_type',hf.slot_type,'possession_id',hf.citizen_possession_id,
      'name',pc.name,'visual_style',pc.visual_style)),'[]'::jsonb) from public.home_furnishings hf
      join public.citizen_homes ch on ch.id=hf.citizen_home_id join public.citizen_possessions owned on owned.id=hf.citizen_possession_id
      join public.possession_catalog pc on pc.id=owned.possession_catalog_id where ch.citizen_id=me),
    'consumer_recipes',(select coalesce(jsonb_agg(jsonb_build_object('id',cr.id,'code',cr.code,'business_type',cr.business_type,
      'product_id',pc.id,'product_name',pc.name,'product_description',pc.description,'visual_style',pc.visual_style,
      'output_quantity',cr.output_quantity,'duration_minutes',cr.duration_minutes,'operating_cost_cents',cr.operating_cost_cents,
      'inputs',(select coalesce(jsonb_agg(jsonb_build_object('resource_id',r.id,'code',r.code,'name',r.name,'quantity',cri.quantity) order by r.id),'[]'::jsonb)
        from public.consumer_recipe_inputs cri join public.resources r on r.id=cri.resource_id where cri.recipe_id=cr.id)) order by cr.business_type,cr.id),'[]'::jsonb)
      from public.consumer_recipes cr join public.possession_catalog pc on pc.id=cr.possession_catalog_id where cr.is_active),
    'shop_listings',(select coalesce(jsonb_agg(jsonb_build_object('id',sl.id,'business_id',b.id,'business_name',b.name,
      'owner_citizen_id',b.owner_citizen_id,'owner_username',owner.username,'system_operated',b.is_system_operated,
      'product_id',pc.id,'product_name',pc.name,'description',pc.description,'category',pc.category,'slot_type',pc.slot_type,
      'visual_style',pc.visual_style,'remaining_quantity',sl.remaining_quantity,'unit_price_cents',sl.unit_price_cents,'created_at',sl.created_at)
      order by b.is_system_operated,sl.unit_price_cents,sl.id),'[]'::jsonb)
      from public.shop_listings sl join public.businesses b on b.id=sl.business_id
      left join public.citizen_profiles owner on owner.citizen_id=b.owner_citizen_id
      join public.possession_catalog pc on pc.id=sl.possession_catalog_id where sl.status='open' and sl.remaining_quantity>0),
    'business_products',(select coalesce(jsonb_agg(jsonb_build_object('business_id',bps.business_id,'product_id',pc.id,'product_name',pc.name,
      'visual_style',pc.visual_style,'quantity',bps.quantity,'reserved_quantity',bps.reserved_quantity,
      'listings',(select coalesce(jsonb_agg(jsonb_build_object('id',sl.id,'remaining_quantity',sl.remaining_quantity,'unit_price_cents',sl.unit_price_cents,'status',sl.status)
        order by sl.created_at desc),'[]'::jsonb) from public.shop_listings sl where sl.business_id=bps.business_id and sl.possession_catalog_id=bps.possession_catalog_id))
      order by bps.business_id,pc.name),'[]'::jsonb) from public.business_product_stock bps join public.businesses b on b.id=bps.business_id
      join public.possession_catalog pc on pc.id=bps.possession_catalog_id where b.owner_citizen_id=me),
    'resale_market',(select coalesce(jsonb_agg(jsonb_build_object('id',rl.id,'possession_id',rl.possession_id,'seller_citizen_id',rl.seller_citizen_id,
      'seller_username',cp.username,'product_id',pc.id,'product_name',pc.name,'description',pc.description,'category',pc.category,
      'slot_type',pc.slot_type,'visual_style',pc.visual_style,'price_cents',rl.price_cents,'created_at',rl.created_at) order by rl.created_at desc),'[]'::jsonb)
      from public.resale_listings rl join public.citizen_profiles cp on cp.citizen_id=rl.seller_citizen_id
      join public.citizen_possessions owned on owned.id=rl.possession_id join public.possession_catalog pc on pc.id=owned.possession_catalog_id where rl.status='open'),
    'gifts',(select coalesce(jsonb_agg(jsonb_build_object('id',pg.id,'possession_id',pg.possession_id,'sender_citizen_id',pg.sender_citizen_id,
      'sender_username',sender.username,'recipient_citizen_id',pg.recipient_citizen_id,'recipient_username',recipient.username,
      'product_name',pc.name,'visual_style',pc.visual_style,'message',pg.message,'status',pg.status,'created_at',pg.created_at)
      order by pg.created_at desc),'[]'::jsonb) from public.possession_gifts pg
      join public.citizen_profiles sender on sender.citizen_id=pg.sender_citizen_id join public.citizen_profiles recipient on recipient.citizen_id=pg.recipient_citizen_id
      join public.citizen_possessions owned on owned.id=pg.possession_id join public.possession_catalog pc on pc.id=owned.possession_catalog_id
      where pg.sender_citizen_id=me or pg.recipient_citizen_id=me),
    'friends',(select coalesce(jsonb_agg(jsonb_build_object('citizen_id',c.id,'username',cp.username,'display_name',cp.display_name,'avatar_style',cp.avatar_style,
      'home_access',cp.home_access,'friends_since',f.created_at) order by cp.username),'[]'::jsonb)
      from public.citizen_friendships f join public.citizens c on c.id=case when f.citizen_low_id=me then f.citizen_high_id else f.citizen_low_id end
      join public.citizen_profiles cp on cp.citizen_id=c.id where f.citizen_low_id=me or f.citizen_high_id=me),
    'friend_requests',(select coalesce(jsonb_agg(jsonb_build_object('id',fr.id,'sender_citizen_id',fr.sender_citizen_id,'sender_username',sender.username,
      'recipient_citizen_id',fr.recipient_citizen_id,'recipient_username',recipient.username,'status',fr.status,'created_at',fr.created_at)
      order by fr.created_at desc),'[]'::jsonb) from public.friend_requests fr join public.citizen_profiles sender on sender.citizen_id=fr.sender_citizen_id
      join public.citizen_profiles recipient on recipient.citizen_id=fr.recipient_citizen_id
      where (fr.sender_citizen_id=me or fr.recipient_citizen_id=me) and fr.status='pending'),
    'purchase_history',(select coalesce(jsonb_agg(history order by created_at desc),'[]'::jsonb) from (
      select 'shop' kind,cs.id,pc.name product_name,b.name counterparty,cs.gross_cents,cs.tax_cents,cs.created_at
      from public.consumer_sales cs join public.citizen_possessions owned on owned.id=cs.citizen_possession_id
      join public.possession_catalog pc on pc.id=owned.possession_catalog_id join public.businesses b on b.id=cs.seller_business_id
      where cs.buyer_citizen_id=me
      union all select 'resale',rl.id,pc.name,cp.username,rl.price_cents,
        coalesce((select sum(le.amount_cents) from public.ledger_entries le join public.accounts a on a.id=le.account_id
          where le.transaction_id=rl.transaction_id and a.account_type='treasury'),0),rl.closed_at
      from public.resale_listings rl join public.citizen_possessions owned on owned.id=rl.possession_id
      join public.possession_catalog pc on pc.id=owned.possession_catalog_id join public.citizen_profiles cp on cp.citizen_id=rl.seller_citizen_id
      where rl.buyer_citizen_id=me and rl.status='sold' order by created_at desc limit 30) history),
    'goals',jsonb_build_array(
      jsonb_build_object('code','first_job','title','Get your first job','detail','Find work with a player or founding-era business.','target','employment','complete',exists(select 1 from public.employment_contracts where citizen_id=me)),
      jsonb_build_object('code','first_shift','title','Earn your first salary','detail','Complete a shift and receive an employer-funded wage.','target','employment','complete',exists(select 1 from public.work_shifts where citizen_id=me)),
      jsonb_build_object('code','first_product','title','Make your first product','detail','Manufacture a consumer good in your business.','target','businesses','complete',exists(select 1 from public.consumer_production_runs pr join public.businesses b on b.id=pr.business_id where b.owner_citizen_id=me)),
      jsonb_build_object('code','first_sale','title','Serve your first customer','detail','Sell a consumer good to another citizen.','target','businesses','complete',exists(select 1 from public.consumer_sales cs join public.businesses b on b.id=cs.seller_business_id where b.owner_citizen_id=me)),
      jsonb_build_object('code','first_item','title','Make your space yours','detail','Own one personal possession.','target','life','complete',exists(select 1 from public.citizen_possessions where citizen_id=me)),
      jsonb_build_object('code','furnished_room','title','Furnish a complete room','detail','Fill every supported space in your main home.','target','life','complete',(select count(*) from public.home_furnishings hf join public.citizen_homes ch on ch.id=hf.citizen_home_id where ch.citizen_id=me and ch.is_primary)>=(select cardinality(hc.allowed_slots) from public.citizen_homes ch join public.home_catalog hc on hc.id=ch.home_catalog_id where ch.citizen_id=me and ch.is_primary)),
      jsonb_build_object('code','first_home','title','Buy a better home','detail','Save for a home beyond your starter apartment.','target','life','complete',exists(select 1 from public.citizen_homes ch join public.home_catalog hc on hc.id=ch.home_catalog_id where ch.citizen_id=me and hc.price_cents>0)),
      jsonb_build_object('code','first_business','title','Start a business','detail','Turn savings and a plot into a player-run business.','target','businesses','complete',exists(select 1 from public.businesses where owner_citizen_id=me)),
      jsonb_build_object('code','first_friend','title','Make a friend','detail','Connect with another real citizen.','target','society','complete',exists(select 1 from public.citizen_friendships where citizen_low_id=me or citizen_high_id=me)),
      jsonb_build_object('code','first_gift','title','Share something meaningful','detail','Give or receive a personal possession.','target','society','complete',exists(select 1 from public.possession_gifts where status='accepted' and (sender_citizen_id=me or recipient_citizen_id=me)))
    )
  ) into result;
  return result;
end $$;

create or replace function public.get_public_life_profile(p_citizen_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare viewer bigint:=private.current_citizen_id(); result jsonb; can_visit boolean; blocked boolean;
begin
  if viewer is null then raise exception 'authentication required'; end if;
  blocked:=exists(select 1 from public.citizen_blocks where
    (blocker_citizen_id=viewer and blocked_citizen_id=p_citizen_id)
    or (blocker_citizen_id=p_citizen_id and blocked_citizen_id=viewer));
  if blocked then raise exception 'citizen is unavailable because of a privacy control'; end if;
  select viewer=p_citizen_id or cp.home_access='public' or (cp.home_access='friends' and private.are_friends(viewer,p_citizen_id))
  into can_visit from public.citizen_profiles cp where cp.citizen_id=p_citizen_id;
  select jsonb_build_object(
    'citizen_id',c.id,'display_name',cp.display_name,'avatar_style',cp.avatar_style,'home_access',cp.home_access,'can_visit',coalesce(can_visit,false),
    'primary_home',case when can_visit then (select jsonb_build_object('id',ch.id,'name',hc.name,'location',hc.location,'visual_style',hc.visual_style,
      'prestige',hc.prestige,'allowed_slots',hc.allowed_slots) from public.citizen_homes ch join public.home_catalog hc on hc.id=ch.home_catalog_id
      where ch.citizen_id=c.id and ch.is_primary) else null end,
    'furnishings',case when can_visit then (select coalesce(jsonb_agg(jsonb_build_object('slot_type',hf.slot_type,'name',pc.name,'visual_style',pc.visual_style)
      order by hf.slot_type),'[]'::jsonb) from public.home_furnishings hf join public.citizen_homes ch on ch.id=hf.citizen_home_id
      join public.citizen_possessions owned on owned.id=hf.citizen_possession_id join public.possession_catalog pc on pc.id=owned.possession_catalog_id
      where ch.citizen_id=c.id and ch.is_primary) else null end,
    'possessions',case when cp.show_possessions_publicly then (select coalesce(jsonb_agg(jsonb_build_object('name',pc.name,'category',pc.category,
      'visual_style',pc.visual_style,'prestige',pc.prestige) order by owned.acquired_at desc),'[]'::jsonb)
      from public.citizen_possessions owned join public.possession_catalog pc on pc.id=owned.possession_catalog_id where owned.citizen_id=c.id) else null end,
    'collection_is_public',cp.show_possessions_publicly
  ) into result from public.citizens c join public.citizen_profiles cp on cp.citizen_id=c.id
  where c.id=p_citizen_id and c.status='active';
  if result is null then raise exception 'citizen is unavailable'; end if;
  return result;
end $$;

create or replace function public.work_shift(p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype;
  contract_row public.employment_contracts%rowtype; business_account public.accounts%rowtype; citizen_account public.accounts%rowtype;
  treasury public.accounts%rowtype; tax_bps integer; tax_cents bigint; net_cents bigint; transaction_id bigint;
  next_experience integer; next_level integer; promoted boolean:=false; next_wage bigint; result jsonb;
begin
  action:=private.start_action('work_shift',p_idempotency_key,5);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen_row from public.citizens where id=me;
  select * into contract_row from public.employment_contracts where citizen_id=me and status='active' for update;
  if contract_row.id is null then raise exception 'no active employment contract'; end if;
  if exists(select 1 from public.work_shifts where citizen_id=me and work_day=(now() at time zone 'utc')::date) then raise exception 'today''s shift is already complete'; end if;
  select income_tax_bps into tax_bps from public.government_institutions where nation_id=citizen_row.nation_id;
  tax_cents:=(contract_row.wage_cents*tax_bps+9999)/10000; net_cents:=contract_row.wage_cents-tax_cents;
  select * into business_account from public.accounts where owner_business_id=contract_row.business_id;
  select * into citizen_account from public.accounts where owner_citizen_id=me;
  select * into treasury from public.accounts where nation_id=citizen_row.nation_id and account_type='treasury';
  perform 1 from public.accounts where id in (business_account.id,citizen_account.id,treasury.id) order by id for update;
  select * into business_account from public.accounts where id=business_account.id;
  select * into citizen_account from public.accounts where id=citizen_account.id;
  select * into treasury from public.accounts where id=treasury.id;
  if business_account.balance_cents<contract_row.wage_cents then raise exception 'employer cannot cover the wage'; end if;
  update public.accounts set balance_cents=balance_cents-contract_row.wage_cents where id=business_account.id;
  update public.accounts set balance_cents=balance_cents+net_cents where id=citizen_account.id;
  if tax_cents>0 then update public.accounts set balance_cents=balance_cents+tax_cents where id=treasury.id; end if;
  transaction_id:=private.new_ledger_transaction(citizen_row.world_id,citizen_row.nation_id,'wage','Daily wage settlement','employment_contract',contract_row.id,'work:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,business_account.id,-contract_row.wage_cents,business_account.balance_cents-contract_row.wage_cents),
    (transaction_id,citizen_account.id,net_cents,citizen_account.balance_cents+net_cents);
  if tax_cents>0 then insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents)
    values(transaction_id,treasury.id,tax_cents,treasury.balance_cents+tax_cents); end if;
  insert into public.work_shifts(contract_id,citizen_id,business_id,work_day,gross_cents,tax_cents,transaction_id)
  values(contract_row.id,me,contract_row.business_id,(now() at time zone 'utc')::date,contract_row.wage_cents,tax_cents,transaction_id);
  next_experience:=contract_row.experience_points+10;
  next_level:=case when next_experience>=150 then 3 when next_experience>=50 then 2 else 1 end;
  promoted:=next_level>contract_row.career_level;
  next_wage:=case when promoted then (contract_row.wage_cents*105+99)/100 else contract_row.wage_cents end;
  update public.employment_contracts set experience_points=next_experience,career_level=next_level,wage_cents=next_wage where id=contract_row.id;
  perform private.award_achievement(me,'first_salary','First payday','Earned a first employer-funded salary.','career',0);
  if promoted then perform private.award_achievement(me,'career_level_'||next_level,'Career progress','Earned a promotion through reliable work.','career',next_level); end if;
  result:=jsonb_build_object('gross_cents',contract_row.wage_cents,'tax_cents',tax_cents,'net_cents',net_cents,'transaction_id',transaction_id,
    'experience_points',next_experience,'career_level',next_level,'promoted',promoted,'next_wage_cents',next_wage);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.get_player_state()
returns jsonb language plpgsql stable set search_path='' as $$
declare me bigint:=private.current_citizen_id(); result jsonb;
begin
  if me is null then return null; end if;
  select jsonb_build_object(
    'citizen',jsonb_build_object('id',c.id,'username',cp.username,'title',cp.title,'district',cp.district,'wellbeing',c.wellbeing,'reputation',c.reputation,'nation_id',c.nation_id,'created_at',c.created_at),
    'account',(select to_jsonb(a)-'owner_citizen_id'-'owner_business_id'-'nation_id' from public.accounts a where a.owner_citizen_id=me),
    'inventory',coalesce((select jsonb_agg(jsonb_build_object('resource_id',r.id,'code',r.code,'name',r.name,'quantity',i.quantity,'reserved_quantity',i.reserved_quantity) order by r.id)
      from public.inventories i join public.resources r on r.id=i.resource_id where i.owner_citizen_id=me),'[]'::jsonb),
    'employment',(select jsonb_build_object('id',ec.id,'business_id',b.id,'business_name',b.name,'business_type',b.business_type,
      'occupation',case b.business_type when 'farm' then 'Farm worker' when 'fibre_farm' then 'Fibre grower' when 'timber' then 'Forestry worker'
        when 'quarry' then 'Quarry worker' when 'ironworks' then 'Metalworker' when 'furniture_maker' then 'Furniture maker'
        when 'clothier' then 'Clothing maker' when 'decorator' then 'Home decorator' when 'public_works' then 'Public works officer' else 'Retail worker' end,
      'wage_cents',ec.wage_cents,'experience_points',ec.experience_points,'career_level',ec.career_level,'started_at',ec.started_at)
      from public.employment_contracts ec join public.businesses b on b.id=ec.business_id where ec.citizen_id=me and ec.status='active'),
    'businesses',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'business_type',b.business_type,'status',b.status,
      'job_slots',b.job_slots,'wage_cents',b.wage_cents,'last_produced_at',b.last_produced_at,'plot_id',b.plot_id,
      'account',to_jsonb(ba)-'owner_business_id'-'owner_citizen_id'-'nation_id',
      'inventory',(select coalesce(jsonb_agg(jsonb_build_object('resource_id',r.id,'code',r.code,'name',r.name,'quantity',bi.quantity,'reserved_quantity',bi.reserved_quantity) order by r.id),'[]'::jsonb)
        from public.inventories bi join public.resources r on r.id=bi.resource_id where bi.owner_business_id=b.id)) order by b.id)
      from public.businesses b join public.accounts ba on ba.owner_business_id=b.id where b.owner_citizen_id=me),'[]'::jsonb),
    'ledger',coalesce((select jsonb_agg(row_data order by created_at desc,id desc) from (select le.id,le.amount_cents,le.balance_after_cents,le.created_at,lt.transaction_type,lt.description
      from public.ledger_entries le join public.ledger_transactions lt on lt.id=le.transaction_id join public.accounts a on a.id=le.account_id
      where a.owner_citizen_id=me order by le.created_at desc,le.id desc limit 30) row_data),'[]'::jsonb),
    'orders',coalesce((select jsonb_agg(to_jsonb(mo) order by mo.created_at desc) from public.market_orders mo where mo.seller_citizen_id=me
      or mo.seller_business_id in(select id from public.businesses where owner_citizen_id=me)),'[]'::jsonb),
    'government',(select to_jsonb(g) from public.government_institutions g where g.nation_id=c.nation_id),
    'world',(select jsonb_build_object('id',w.id,'name',w.name,'simulation_time',w.simulation_time,'seed',w.seed) from public.worlds w where w.id=c.world_id),
    'nation',(select jsonb_build_object('id',n.id,'name',n.name,'currency_code',n.currency_code,'charter_status',n.charter_status) from public.nations n where n.id=c.nation_id)
  ) into result from public.citizens c join public.citizen_profiles cp on cp.citizen_id=c.id where c.id=me;
  return result;
end $$;

-- Browser roles receive only reviewed intent and read RPCs. All tables above remain
-- non-mutable from the Data API.
revoke execute on function public.manufacture_consumer_product(bigint,bigint,text),
  public.transfer_resources_to_business(bigint,text,bigint,text),
  public.list_consumer_product(bigint,bigint,bigint,bigint,text),public.cancel_consumer_listing(bigint,text),
  public.buy_consumer_product(bigint,text),public.list_possession_for_resale(bigint,bigint,text),
  public.cancel_resale_listing(bigint,text),public.buy_resale_listing(bigint,text),
  public.offer_possession_gift(bigint,bigint,text,text),public.respond_to_possession_gift(bigint,boolean,text),
  public.send_friend_request(bigint,text),public.respond_to_friend_request(bigint,boolean,text),
  public.remove_friend(bigint,text),public.set_home_access(text,text)
  ,public.unfurnish_home(bigint,text,text)
from public,anon;
grant execute on function public.manufacture_consumer_product(bigint,bigint,text),
  public.transfer_resources_to_business(bigint,text,bigint,text),
  public.list_consumer_product(bigint,bigint,bigint,bigint,text),public.cancel_consumer_listing(bigint,text),
  public.buy_consumer_product(bigint,text),public.list_possession_for_resale(bigint,bigint,text),
  public.cancel_resale_listing(bigint,text),public.buy_resale_listing(bigint,text),
  public.offer_possession_gift(bigint,bigint,text,text),public.respond_to_possession_gift(bigint,boolean,text),
  public.send_friend_request(bigint,text),public.respond_to_friend_request(bigint,boolean,text),
  public.remove_friend(bigint,text),public.set_home_access(text,text)
  ,public.unfurnish_home(bigint,text,text)
to authenticated;

revoke execute on function public.onboard_citizen(text,text),public.register_business(text,text,bigint,text),
  public.furnish_home(bigint,text,bigint,text),public.get_life_state(),public.get_public_life_profile(bigint)
from public,anon;
grant execute on function public.onboard_citizen(text,text),public.register_business(text,text,bigint,text),
  public.furnish_home(bigint,text,bigint,text),public.get_life_state(),public.get_public_life_profile(bigint)
to authenticated;





