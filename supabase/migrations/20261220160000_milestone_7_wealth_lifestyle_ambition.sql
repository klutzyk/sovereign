-- Milestone 7: finite property exchange, weekly rentals, luxury collections,
-- branded business expansion, and privacy-aware public showcases.

alter table public.home_catalog add column founding_supply integer;
alter table public.home_catalog add column remaining_supply integer;
update public.home_catalog set
  founding_supply=case code when 'garden_cottage' then 24 when 'family_home' then 14 when 'hilltop_villa' then 6 when 'aster_mansion' then 2 end,
  remaining_supply=case code when 'garden_cottage' then 24 when 'family_home' then 14 when 'hilltop_villa' then 6 when 'aster_mansion' then 2 end
    -(select count(*) from public.citizen_homes ch where ch.home_catalog_id=home_catalog.id)
where price_cents>0;
alter table public.home_catalog add constraint home_catalog_supply_check check (
  (price_cents=0 and founding_supply is null and remaining_supply is null)
  or (price_cents>0 and founding_supply>0 and remaining_supply between 0 and founding_supply)
);

alter table public.home_furnishings add column placed_by_citizen_id bigint references public.citizens(id) on delete cascade;
update public.home_furnishings hf set placed_by_citizen_id=cp.citizen_id
from public.citizen_possessions cp where cp.id=hf.citizen_possession_id;
alter table public.home_furnishings alter column placed_by_citizen_id set not null;

create table public.property_listings (
  id bigint generated always as identity primary key,
  citizen_home_id bigint not null references public.citizen_homes(id) on delete restrict,
  seller_citizen_id bigint not null references public.citizens(id) on delete restrict,
  asking_price_cents bigint not null check (asking_price_cents between 10000 and 1000000000),
  status text not null default 'open' check (status in ('open','sold','cancelled')),
  buyer_citizen_id bigint references public.citizens(id) on delete restrict,
  transaction_id bigint unique references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  check ((status='open' and buyer_citizen_id is null and transaction_id is null and closed_at is null)
    or (status='sold' and buyer_citizen_id is not null and transaction_id is not null and closed_at is not null)
    or (status='cancelled' and buyer_citizen_id is null and transaction_id is null and closed_at is not null))
);
create unique index property_listings_one_open_home_idx on public.property_listings(citizen_home_id) where status='open';
create index property_listings_open_idx on public.property_listings(status,created_at desc);

create table public.property_sales (
  id bigint generated always as identity primary key,
  citizen_home_id bigint not null references public.citizen_homes(id) on delete restrict,
  listing_id bigint unique references public.property_listings(id) on delete restrict,
  seller_citizen_id bigint references public.citizens(id) on delete restrict,
  buyer_citizen_id bigint not null references public.citizens(id) on delete restrict,
  sale_type text not null check (sale_type in ('system','resale')),
  gross_cents bigint not null check (gross_cents>0),
  tax_cents bigint not null check (tax_cents>=0 and tax_cents<=gross_cents),
  transaction_id bigint not null unique references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.rental_listings (
  id bigint generated always as identity primary key,
  citizen_home_id bigint not null references public.citizen_homes(id) on delete restrict,
  landlord_citizen_id bigint not null references public.citizens(id) on delete restrict,
  weekly_rent_cents bigint not null check (weekly_rent_cents between 100 and 10000000),
  status text not null default 'open' check (status in ('open','rented','cancelled')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index rental_listings_one_open_home_idx on public.rental_listings(citizen_home_id) where status='open';
create index rental_listings_open_idx on public.rental_listings(status,created_at desc);

create table public.rental_agreements (
  id bigint generated always as identity primary key,
  rental_listing_id bigint not null unique references public.rental_listings(id) on delete restrict,
  citizen_home_id bigint not null references public.citizen_homes(id) on delete restrict,
  landlord_citizen_id bigint not null references public.citizens(id) on delete restrict,
  tenant_citizen_id bigint not null references public.citizens(id) on delete restrict,
  weekly_rent_cents bigint not null check (weekly_rent_cents>0),
  status text not null default 'active' check (status in ('active','delinquent','ended')),
  is_primary boolean not null default true,
  started_at timestamptz not null default now(),
  next_due_at timestamptz not null,
  missed_attempts integer not null default 0 check (missed_attempts between 0 and 2),
  ended_at timestamptz,
  ended_by_citizen_id bigint references public.citizens(id) on delete restrict,
  end_reason text,
  check (landlord_citizen_id<>tenant_citizen_id),
  check ((status in ('active','delinquent') and ended_at is null) or (status='ended' and ended_at is not null))
);
create unique index rental_agreements_one_occupancy_idx on public.rental_agreements(citizen_home_id) where status in ('active','delinquent');
create unique index rental_agreements_one_tenant_idx on public.rental_agreements(tenant_citizen_id) where status in ('active','delinquent');
create unique index rental_agreements_one_primary_idx on public.rental_agreements(tenant_citizen_id) where is_primary and status in ('active','delinquent');
create index rental_agreements_due_idx on public.rental_agreements(next_due_at) where status in ('active','delinquent');

create table public.rental_payments (
  id bigint generated always as identity primary key,
  agreement_id bigint not null references public.rental_agreements(id) on delete restrict,
  due_at timestamptz not null,
  amount_cents bigint not null check (amount_cents>0),
  status text not null check (status in ('paid','missed')),
  transaction_id bigint unique references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (agreement_id,due_at),
  check ((status='paid' and transaction_id is not null) or (status='missed' and transaction_id is null))
);

alter table public.possession_catalog drop constraint possession_catalog_category_check;
alter table public.possession_catalog add constraint possession_catalog_category_check check (
  category in ('furniture','decoration','clothing','accessory','collectible','watch','jewellery','artwork','antique','memorabilia')
);
alter table public.possession_catalog add column collection_code text;
alter table public.possession_catalog add column edition_size integer;
alter table public.possession_catalog add column remaining_quantity integer;
alter table public.possession_catalog add constraint possession_catalog_edition_check check (
  (edition_size is null and remaining_quantity is null) or (edition_size>0 and remaining_quantity between 0 and edition_size)
);

insert into public.possession_catalog(code,name,description,category,slot_type,price_cents,prestige,visual_style,collection_code,edition_size,remaining_quantity) values
  ('meridian_watch','Meridian No. 4','A hand-finished brass watch from fictional Aster maker Orison & Vale.','watch','display',180000,16,'meridian_watch','aster_atelier',18,18),
  ('larkspur_brooch','Larkspur Brooch','An enamel and silver brooch shaped after the flower of Crown Ward.','jewellery','display',95000,12,'larkspur_brooch','aster_atelier',28,28),
  ('silverrun_canvas','Silverrun at Dusk','An original numbered landscape by fictional painter Mara Venn.','artwork','wall',420000,24,'silverrun_canvas','aster_atelier',10,10),
  ('crown_evening_coat','Crown Evening Coat','A tailored formal coat from the fictional house Bellweather.','clothing',null,260000,18,'crown_coat','evening_set',16,16),
  ('foundry_compass','Old Foundry Compass','A restored brass surveyor compass with an Aster workshop provenance card.','antique','display',310000,21,'foundry_compass','founding_curios',8,8),
  ('first_ball_programme','First Ball Programme','A preserved illustrated programme from Aster Hall, issued in a numbered run.','memorabilia','display',70000,10,'ball_programme','founding_curios',32,32),
  ('solstice_cabinet','Solstice Display Cabinet','A walnut and inlaid-brass cabinet for a carefully built collection.','furniture','display',540000,26,'solstice_cabinet','evening_set',8,8),
  ('harbour_glass','Harbour Glass Sculpture','A blown-glass decorative piece in sea green and harvest gold.','decoration','display',145000,14,'harbour_glass','evening_set',20,20);

create table public.citizen_showcases (
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  citizen_possession_id bigint not null references public.citizen_possessions(id) on delete cascade,
  position integer not null check (position between 1 and 6),
  created_at timestamptz not null default now(),
  primary key (citizen_id,citizen_possession_id),
  unique (citizen_id,position)
);

create table public.business_brands (
  id bigint generated always as identity primary key,
  owner_citizen_id bigint not null references public.citizens(id) on delete restrict,
  name text not null check (char_length(name) between 3 and 60 and name !~ '[<>]'),
  description text not null default '' check (char_length(description)<=240 and description !~ '[<>]'),
  emblem text not null default 'wheat' check (emblem in ('wheat','oak','hammer','loom','sun','river')),
  colour text not null default '#2f7668' check (colour ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  unique (owner_citizen_id,name)
);
alter table public.businesses add column brand_id bigint references public.business_brands(id) on delete set null;
alter table public.businesses add column public_description text not null default '' check (char_length(public_description)<=240 and public_description !~ '[<>]');
alter table public.businesses add column emblem text not null default 'wheat' check (emblem in ('wheat','oak','hammer','loom','sun','river'));
alter table public.businesses add column production_level integer not null default 0 check (production_level between 0 and 3);
alter table public.businesses add column retail_level integer not null default 0 check (retail_level between 0 and 3);
alter table public.businesses add column staffing_level integer not null default 0 check (staffing_level between 0 and 3);
alter table public.businesses add column specialisation text;

create table public.business_expansions (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete restrict,
  expansion_type text not null check (expansion_type in ('production','retail','staffing')),
  level integer not null check (level between 1 and 3),
  cost_cents bigint not null check (cost_cents>0),
  transaction_id bigint not null unique references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (business_id,expansion_type,level)
);

do $$ declare table_name text; begin
  foreach table_name in array array['property_listings','property_sales','rental_listings','rental_agreements','rental_payments','citizen_showcases','business_brands','business_expansions']
  loop execute format('alter table public.%I enable row level security',table_name); end loop;
end $$;
create policy property_listings_read on public.property_listings for select to authenticated using (true);
create policy property_sales_read on public.property_sales for select to authenticated using (seller_citizen_id=private.current_citizen_id() or buyer_citizen_id=private.current_citizen_id());
create policy rental_listings_read on public.rental_listings for select to authenticated using (true);
create policy rental_agreements_participant_read on public.rental_agreements for select to authenticated using (landlord_citizen_id=private.current_citizen_id() or tenant_citizen_id=private.current_citizen_id());
create policy rental_payments_participant_read on public.rental_payments for select to authenticated using (exists(select 1 from public.rental_agreements ra where ra.id=agreement_id and (ra.landlord_citizen_id=private.current_citizen_id() or ra.tenant_citizen_id=private.current_citizen_id())));
create policy own_showcases_read on public.citizen_showcases for select to authenticated using (citizen_id=private.current_citizen_id());
create policy business_brands_read on public.business_brands for select to authenticated using (true);
create policy business_expansions_owner_read on public.business_expansions for select to authenticated using (exists(select 1 from public.businesses b where b.id=business_id and b.owner_citizen_id=private.current_citizen_id()));
revoke all on public.property_listings,public.property_sales,public.rental_listings,public.rental_agreements,public.rental_payments,public.citizen_showcases,public.business_brands,public.business_expansions from anon,authenticated;
grant select on public.property_listings,public.property_sales,public.rental_listings,public.rental_agreements,public.rental_payments,public.citizen_showcases,public.business_brands,public.business_expansions to authenticated;

create or replace function public.purchase_home(p_home_catalog_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; home_type public.home_catalog%rowtype; buyer public.accounts%rowtype; treasury public.accounts%rowtype; transaction_id bigint; home_id bigint; result jsonb;
begin
  action:=private.start_action('purchase_home',p_idempotency_key,10); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen from public.citizens where id=me;
  select * into home_type from public.home_catalog where id=p_home_catalog_id and is_available for update;
  if home_type.id is null or home_type.price_cents<=0 or coalesce(home_type.remaining_supply,0)<1 then raise exception 'this system-owned property is sold out'; end if;
  if exists(select 1 from public.citizen_homes where citizen_id=me and home_catalog_id=home_type.id) then raise exception 'you already own this property type'; end if;
  select * into buyer from public.accounts where owner_citizen_id=me; select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury';
  perform 1 from public.accounts where id in(buyer.id,treasury.id) order by id for update; select * into buyer from public.accounts where id=buyer.id; select * into treasury from public.accounts where id=treasury.id;
  if buyer.balance_cents<home_type.price_cents then raise exception 'you cannot afford this property yet'; end if;
  update public.accounts set balance_cents=balance_cents-home_type.price_cents where id=buyer.id; update public.accounts set balance_cents=balance_cents+home_type.price_cents where id=treasury.id;
  update public.home_catalog set remaining_supply=remaining_supply-1 where id=home_type.id;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'property_purchase','Bought system-owned '||home_type.name,'home_catalog',home_type.id,'home:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values (transaction_id,buyer.id,-home_type.price_cents,buyer.balance_cents-home_type.price_cents),(transaction_id,treasury.id,home_type.price_cents,treasury.balance_cents+home_type.price_cents);
  update public.citizen_homes set is_primary=false where citizen_id=me and is_primary;
  update public.rental_agreements set is_primary=false where tenant_citizen_id=me and status in ('active','delinquent');
  insert into public.citizen_homes(citizen_id,home_catalog_id,purchase_transaction_id,is_primary) values(me,home_type.id,transaction_id,true) returning id into home_id;
  insert into public.property_sales(citizen_home_id,buyer_citizen_id,sale_type,gross_cents,tax_cents,transaction_id) values(home_id,me,'system',home_type.price_cents,0,transaction_id);
  perform private.award_achievement(me,'first_home','A Place of Your Own','Bought a first home in Aster.','lifestyle',home_id);
  result:=jsonb_build_object('home_id',home_id,'name',home_type.name,'price_cents',home_type.price_cents,'transaction_id',transaction_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.list_property_for_sale(p_home_id bigint,p_asking_price_cents bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); home public.citizen_homes%rowtype; listing_id bigint; result jsonb;
begin
  action:=private.start_action('list_property_for_sale',p_idempotency_key,12); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into home from public.citizen_homes where id=p_home_id for update;
  if home.id is null or home.citizen_id<>me then raise exception 'property not found or not owned by you'; end if;
  if home.is_primary then raise exception 'choose another primary residence before selling this property'; end if;
  if exists(select 1 from public.rental_agreements where citizen_home_id=home.id and status in ('active','delinquent')) then raise exception 'an occupied property cannot be sold'; end if;
  if exists(select 1 from public.rental_listings where citizen_home_id=home.id and status='open') then raise exception 'cancel the rental listing first'; end if;
  if exists(select 1 from public.home_catalog where id=home.home_catalog_id and price_cents=0) then raise exception 'starter accommodation is always available and cannot be sold'; end if;
  delete from public.home_furnishings where citizen_home_id=home.id;
  insert into public.property_listings(citizen_home_id,seller_citizen_id,asking_price_cents) values(home.id,me,p_asking_price_cents) returning id into listing_id;
  result:=jsonb_build_object('listing_id',listing_id,'home_id',home.id,'asking_price_cents',p_asking_price_cents); return private.finish_action(request_id,result);
end $$;

create or replace function public.cancel_property_listing(p_listing_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('cancel_property_listing',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  update public.property_listings set status='cancelled',closed_at=now() where id=p_listing_id and seller_citizen_id=me and status='open';
  if not found then raise exception 'open property listing not found or not owned by you'; end if;
  result:=jsonb_build_object('listing_id',p_listing_id,'status','cancelled'); return private.finish_action(request_id,result);
end $$;

create or replace function public.buy_property_listing(p_listing_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); listing public.property_listings%rowtype; home public.citizen_homes%rowtype; citizen public.citizens%rowtype; buyer public.accounts%rowtype; seller public.accounts%rowtype; treasury public.accounts%rowtype; tax_bps integer; tax_cents bigint; proceeds bigint; transaction_id bigint; home_name text; result jsonb;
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
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'property_resale','Citizen property settlement','property_listing',listing.id,'property-resale:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values (transaction_id,buyer.id,-listing.asking_price_cents,buyer.balance_cents-listing.asking_price_cents),(transaction_id,seller.id,proceeds,seller.balance_cents+proceeds),(transaction_id,treasury.id,tax_cents,treasury.balance_cents+tax_cents);
  update public.citizen_homes set citizen_id=me,is_primary=false,acquired_at=now(),purchase_transaction_id=transaction_id where id=home.id;
  update public.property_listings set status='sold',buyer_citizen_id=me,transaction_id=transaction_id,closed_at=now() where id=listing.id;
  insert into public.property_sales(citizen_home_id,listing_id,seller_citizen_id,buyer_citizen_id,sale_type,gross_cents,tax_cents,transaction_id) values(home.id,listing.id,listing.seller_citizen_id,me,'resale',listing.asking_price_cents,tax_cents,transaction_id);
  select name into home_name from public.home_catalog where id=home.home_catalog_id;
  perform private.award_achievement(listing.seller_citizen_id,'first_property_sale','Signed and Settled','Completed a first citizen property sale.','lifestyle',listing.id);
  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata) values(citizen.world_id,citizen.nation_id,'property_sale','lifestyle','A home changes hands',home_name||' was sold between two real citizens.',jsonb_build_object('property_listing_id',listing.id));
  result:=jsonb_build_object('listing_id',listing.id,'home_id',home.id,'gross_cents',listing.asking_price_cents,'tax_cents',tax_cents,'transaction_id',transaction_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.list_property_for_rent(p_home_id bigint,p_weekly_rent_cents bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); home public.citizen_homes%rowtype; listing_id bigint; result jsonb;
begin
  action:=private.start_action('list_property_for_rent',p_idempotency_key,12); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into home from public.citizen_homes where id=p_home_id for update;
  if home.id is null or home.citizen_id<>me then raise exception 'property not found or not owned by you'; end if;
  if home.is_primary then raise exception 'choose another primary residence before renting this property'; end if;
  if exists(select 1 from public.home_catalog where id=home.home_catalog_id and price_cents=0) then raise exception 'starter accommodation cannot be rented out'; end if;
  if exists(select 1 from public.property_listings where citizen_home_id=home.id and status='open') then raise exception 'cancel the sale listing first'; end if;
  if exists(select 1 from public.rental_agreements where citizen_home_id=home.id and status in ('active','delinquent')) then raise exception 'property is already occupied'; end if;
  insert into public.rental_listings(citizen_home_id,landlord_citizen_id,weekly_rent_cents) values(home.id,me,p_weekly_rent_cents) returning id into listing_id;
  result:=jsonb_build_object('listing_id',listing_id,'home_id',home.id,'weekly_rent_cents',p_weekly_rent_cents); return private.finish_action(request_id,result);
end $$;

create or replace function public.cancel_rental_listing(p_listing_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin action:=private.start_action('cancel_rental_listing',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  update public.rental_listings set status='cancelled',closed_at=now() where id=p_listing_id and landlord_citizen_id=me and status='open'; if not found then raise exception 'open rental listing not found or not owned by you'; end if;
  result:=jsonb_build_object('listing_id',p_listing_id,'status','cancelled'); return private.finish_action(request_id,result); end $$;

create or replace function public.rent_property(p_listing_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); listing public.rental_listings%rowtype; home public.citizen_homes%rowtype; agreement_id bigint; result jsonb;
begin
  action:=private.start_action('rent_property',p_idempotency_key,12); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into listing from public.rental_listings where id=p_listing_id for update; if listing.id is null or listing.status<>'open' then raise exception 'rental is no longer available'; end if;
  if listing.landlord_citizen_id=me then raise exception 'you cannot rent your own property'; end if;
  if exists(select 1 from public.rental_agreements where tenant_citizen_id=me and status in ('active','delinquent')) then raise exception 'end your current rental agreement first'; end if;
  select * into home from public.citizen_homes where id=listing.citizen_home_id for update; if home.citizen_id<>listing.landlord_citizen_id then raise exception 'rental ownership changed'; end if;
  update public.citizen_homes set is_primary=false where citizen_id=me and is_primary;
  insert into public.rental_agreements(rental_listing_id,citizen_home_id,landlord_citizen_id,tenant_citizen_id,weekly_rent_cents,next_due_at) values(listing.id,home.id,listing.landlord_citizen_id,me,listing.weekly_rent_cents,date_trunc('minute',now())+interval '7 days') returning id into agreement_id;
  update public.rental_listings set status='rented',closed_at=now() where id=listing.id;
  perform private.award_achievement(me,'first_rental','A Home for Now','Entered a first genuine rental agreement.','lifestyle',agreement_id);
  result:=jsonb_build_object('agreement_id',agreement_id,'home_id',home.id,'weekly_rent_cents',listing.weekly_rent_cents,'next_due_at',date_trunc('minute',now())+interval '7 days'); return private.finish_action(request_id,result);
end $$;

create or replace function public.set_primary_residence(p_residence_type text,p_residence_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('set_primary_residence',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_residence_type='owned' then
    if not exists(select 1 from public.citizen_homes where id=p_residence_id and citizen_id=me) then raise exception 'owned residence not found'; end if;
    update public.rental_agreements set is_primary=false where tenant_citizen_id=me and status in ('active','delinquent'); update public.citizen_homes set is_primary=(id=p_residence_id) where citizen_id=me;
  elsif p_residence_type='rental' then
    if not exists(select 1 from public.rental_agreements where id=p_residence_id and tenant_citizen_id=me and status in ('active','delinquent')) then raise exception 'active rental not found'; end if;
    update public.citizen_homes set is_primary=false where citizen_id=me; update public.rental_agreements set is_primary=(id=p_residence_id) where tenant_citizen_id=me and status in ('active','delinquent');
  else raise exception 'residence type must be owned or rental'; end if;
  result:=jsonb_build_object('residence_type',p_residence_type,'residence_id',p_residence_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.end_rental_agreement(p_agreement_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); agreement public.rental_agreements%rowtype; reason text; result jsonb;
begin
  action:=private.start_action('end_rental_agreement',p_idempotency_key,12); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into agreement from public.rental_agreements where id=p_agreement_id for update;
  if agreement.id is null or agreement.status not in ('active','delinquent') or me not in (agreement.landlord_citizen_id,agreement.tenant_citizen_id) then raise exception 'active rental agreement not found'; end if;
  if me=agreement.landlord_citizen_id and agreement.status<>'delinquent' and now()<agreement.started_at+interval '7 days' then raise exception 'landlords may end an up-to-date agreement after its first seven days'; end if;
  reason:=case when me=agreement.tenant_citizen_id then 'tenant_ended' when agreement.status='delinquent' then 'missed_payment' else 'landlord_ended' end;
  update public.rental_agreements set status='ended',is_primary=false,ended_at=now(),ended_by_citizen_id=me,end_reason=reason where id=agreement.id;
  delete from public.home_furnishings where citizen_home_id=agreement.citizen_home_id and placed_by_citizen_id=agreement.tenant_citizen_id;
  if agreement.is_primary then update public.citizen_homes ch set is_primary=true where ch.id=(select ch2.id from public.citizen_homes ch2 join public.home_catalog hc on hc.id=ch2.home_catalog_id where ch2.citizen_id=agreement.tenant_citizen_id order by (hc.price_cents=0) desc,ch2.acquired_at limit 1); end if;
  result:=jsonb_build_object('agreement_id',agreement.id,'status','ended','reason',reason); return private.finish_action(request_id,result);
end $$;

create or replace function private.process_due_rents(p_as_of timestamptz default now())
returns jsonb language plpgsql security definer set search_path='' as $$
declare agreement public.rental_agreements%rowtype; tenant public.accounts%rowtype; landlord public.accounts%rowtype; citizen public.citizens%rowtype; transaction_id bigint; processed integer:=0; paid integer:=0; missed integer:=0;
begin
  if not pg_try_advisory_xact_lock(hashtext('sovereign_due_rents')) then return jsonb_build_object('status','locked'); end if;
  for agreement in select * from public.rental_agreements where status in ('active','delinquent') and next_due_at<=p_as_of order by next_due_at,id for update skip locked loop
    if exists(select 1 from public.rental_payments where agreement_id=agreement.id and due_at=agreement.next_due_at) then continue; end if;
    select * into tenant from public.accounts where owner_citizen_id=agreement.tenant_citizen_id; select * into landlord from public.accounts where owner_citizen_id=agreement.landlord_citizen_id;
    perform 1 from public.accounts where id in (tenant.id,landlord.id) order by id for update; select * into tenant from public.accounts where id=tenant.id; select * into landlord from public.accounts where id=landlord.id;
    if tenant.balance_cents>=agreement.weekly_rent_cents then
      select * into citizen from public.citizens where id=agreement.tenant_citizen_id;
      update public.accounts set balance_cents=balance_cents-agreement.weekly_rent_cents where id=tenant.id; update public.accounts set balance_cents=balance_cents+agreement.weekly_rent_cents where id=landlord.id;
      transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'rental_payment','Weekly rent paid','rental_agreement',agreement.id,'rent:'||agreement.id||':'||agreement.next_due_at::text);
      insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,tenant.id,-agreement.weekly_rent_cents,tenant.balance_cents-agreement.weekly_rent_cents),(transaction_id,landlord.id,agreement.weekly_rent_cents,landlord.balance_cents+agreement.weekly_rent_cents);
      insert into public.rental_payments(agreement_id,due_at,amount_cents,status,transaction_id) values(agreement.id,agreement.next_due_at,agreement.weekly_rent_cents,'paid',transaction_id);
      update public.rental_agreements set status='active',missed_attempts=0,next_due_at=agreement.next_due_at+interval '7 days' where id=agreement.id;
      perform private.award_achievement(agreement.tenant_citizen_id,'first_rent_payment','Rent Paid','Made a first legitimate rental payment.','lifestyle',agreement.id);
      perform private.award_achievement(agreement.landlord_citizen_id,'first_rental_income','A Paying Tenant','Received a first legitimate rental payment.','business',agreement.id); paid:=paid+1;
    else
      insert into public.rental_payments(agreement_id,due_at,amount_cents,status) values(agreement.id,agreement.next_due_at,agreement.weekly_rent_cents,'missed');
      if agreement.missed_attempts=0 then update public.rental_agreements set status='delinquent',missed_attempts=1,next_due_at=agreement.next_due_at+interval '1 day' where id=agreement.id;
      else
        update public.rental_agreements set status='ended',is_primary=false,missed_attempts=2,ended_at=p_as_of,end_reason='missed_payment' where id=agreement.id;
        delete from public.home_furnishings where citizen_home_id=agreement.citizen_home_id and placed_by_citizen_id=agreement.tenant_citizen_id;
        update public.citizen_homes ch set is_primary=true where ch.id=(select ch2.id from public.citizen_homes ch2 join public.home_catalog hc on hc.id=ch2.home_catalog_id where ch2.citizen_id=agreement.tenant_citizen_id order by (hc.price_cents=0) desc,ch2.acquired_at limit 1);
      end if; missed:=missed+1;
    end if; processed:=processed+1;
  end loop;
  return jsonb_build_object('status','completed','processed',processed,'paid',paid,'missed',missed);
end $$;
revoke all on function private.process_due_rents(timestamptz) from public,anon,authenticated;

create or replace function public.purchase_possession(p_possession_catalog_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; item public.possession_catalog%rowtype; buyer public.accounts%rowtype; treasury public.accounts%rowtype; transaction_id bigint; possession_id bigint; result jsonb; collection_count integer;
begin
  action:=private.start_action('purchase_possession',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen from public.citizens where id=me; select * into item from public.possession_catalog where id=p_possession_catalog_id and is_available for update;
  if item.id is null or (item.edition_size is not null and item.remaining_quantity<1) then raise exception 'item is unavailable or its edition is sold out'; end if;
  if exists(select 1 from public.citizen_possessions where citizen_id=me and possession_catalog_id=item.id) then raise exception 'you already own this item'; end if;
  select * into buyer from public.accounts where owner_citizen_id=me; select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury'; perform 1 from public.accounts where id in(buyer.id,treasury.id) order by id for update; select * into buyer from public.accounts where id=buyer.id; select * into treasury from public.accounts where id=treasury.id;
  if buyer.balance_cents<item.price_cents then raise exception 'you cannot afford this item yet'; end if;
  update public.accounts set balance_cents=balance_cents-item.price_cents where id=buyer.id; update public.accounts set balance_cents=balance_cents+item.price_cents where id=treasury.id;
  if item.edition_size is not null then update public.possession_catalog set remaining_quantity=remaining_quantity-1 where id=item.id; end if;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'possession_purchase','Bought '||item.name,'possession_catalog',item.id,'possession:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,buyer.id,-item.price_cents,buyer.balance_cents-item.price_cents),(transaction_id,treasury.id,item.price_cents,treasury.balance_cents+item.price_cents);
  insert into public.citizen_possessions(citizen_id,possession_catalog_id,purchase_transaction_id) values(me,item.id,transaction_id) returning id into possession_id;
  perform private.award_achievement(me,'first_possession','Made It Yours','Bought a first personal item.','lifestyle',possession_id);
  if item.collection_code is not null then
    perform private.award_achievement(me,'first_luxury_purchase','Something Exceptional','Bought a first limited luxury or collectible item.','lifestyle',possession_id);
    select count(*) into collection_count from public.citizen_possessions cp join public.possession_catalog pc on pc.id=cp.possession_catalog_id where cp.citizen_id=me and pc.collection_code=item.collection_code;
    if collection_count=(select count(*) from public.possession_catalog where collection_code=item.collection_code) then perform private.award_achievement(me,'collection_'||item.collection_code,'Collection Complete','Completed the '||replace(item.collection_code,'_',' ')||' collection through genuine ownership.','lifestyle',possession_id); end if;
  end if;
  result:=jsonb_build_object('possession_id',possession_id,'name',item.name,'price_cents',item.price_cents,'transaction_id',transaction_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.set_possession_showcase(p_possession_id bigint,p_position integer,p_show boolean,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('set_possession_showcase',p_idempotency_key,30); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if not exists(select 1 from public.citizen_possessions where id=p_possession_id and citizen_id=me) then raise exception 'possession not found or not owned by you'; end if;
  if p_show then delete from public.citizen_showcases where citizen_id=me and position=p_position; insert into public.citizen_showcases(citizen_id,citizen_possession_id,position) values(me,p_possession_id,p_position) on conflict(citizen_id,citizen_possession_id) do update set position=excluded.position;
  else delete from public.citizen_showcases where citizen_id=me and citizen_possession_id=p_possession_id; end if;
  result:=jsonb_build_object('possession_id',p_possession_id,'shown',p_show,'position',case when p_show then p_position else null end); return private.finish_action(request_id,result);
end $$;

create or replace function public.configure_business_identity(p_business_id bigint,p_brand_name text,p_description text,p_emblem text,p_colour text,p_specialisation text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); v_brand_id bigint; result jsonb;
begin
  action:=private.start_action('configure_business_identity',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if not exists(select 1 from public.businesses where id=p_business_id and owner_citizen_id=me and status='active') then raise exception 'business not found or not controlled by you'; end if;
  insert into public.business_brands(owner_citizen_id,name,description,emblem,colour) values(me,trim(p_brand_name),trim(p_description),p_emblem,p_colour)
  on conflict(owner_citizen_id,name) do update set description=excluded.description,emblem=excluded.emblem,colour=excluded.colour returning id into v_brand_id;
  update public.businesses set brand_id=v_brand_id,public_description=trim(p_description),emblem=p_emblem,specialisation=nullif(trim(p_specialisation),'') where id=p_business_id;
  result:=jsonb_build_object('business_id',p_business_id,'brand_id',v_brand_id,'brand_name',trim(p_brand_name)); return private.finish_action(request_id,result);
end $$;

create or replace function public.expand_business(p_business_id bigint,p_expansion_type text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); business public.businesses%rowtype; business_account public.accounts%rowtype; treasury public.accounts%rowtype; citizen public.citizens%rowtype; current_level integer; next_level integer; cost_cents bigint; transaction_id bigint; result jsonb;
begin
  action:=private.start_action('expand_business',p_idempotency_key,8); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into business from public.businesses where id=p_business_id for update; if business.id is null or business.owner_citizen_id<>me or business.status<>'active' then raise exception 'business not found or not controlled by you'; end if;
  current_level:=case p_expansion_type when 'production' then business.production_level when 'retail' then business.retail_level when 'staffing' then business.staffing_level else null end; if current_level is null then raise exception 'expansion type must be production, retail, or staffing'; end if;
  if current_level>=3 then raise exception 'this capability is fully expanded'; end if; next_level:=current_level+1; cost_cents:=(case p_expansion_type when 'production' then 250000 when 'retail' then 180000 else 140000 end)*next_level;
  select * into business_account from public.accounts where owner_business_id=business.id; select * into citizen from public.citizens where id=me; select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury'; perform 1 from public.accounts where id in(business_account.id,treasury.id) order by id for update; select * into business_account from public.accounts where id=business_account.id; select * into treasury from public.accounts where id=treasury.id;
  if business_account.balance_cents<cost_cents then raise exception 'business operating cash cannot cover this expansion'; end if;
  update public.accounts set balance_cents=balance_cents-cost_cents where id=business_account.id; update public.accounts set balance_cents=balance_cents+cost_cents where id=treasury.id;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'business_expansion','Expanded '||p_expansion_type||' capability','business',business.id,'business-expansion:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,business_account.id,-cost_cents,business_account.balance_cents-cost_cents),(transaction_id,treasury.id,cost_cents,treasury.balance_cents+cost_cents);
  if p_expansion_type='production' then update public.businesses set production_level=next_level where id=business.id; elsif p_expansion_type='retail' then update public.businesses set retail_level=next_level where id=business.id; else update public.businesses set staffing_level=next_level,job_slots=job_slots+1 where id=business.id; end if;
  insert into public.business_expansions(business_id,expansion_type,level,cost_cents,transaction_id) values(business.id,p_expansion_type,next_level,cost_cents,transaction_id);
  perform private.award_achievement(me,'business_expansion','Growing with Purpose','Funded a real business capability expansion.','business',business.id);
  if (select count(*) from public.businesses where owner_citizen_id=me)>=2 then perform private.award_achievement(me,'multiple_establishments','Aster Enterprise Group','Operates multiple genuine establishments.','business',business.id); end if;
  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata) values(citizen.world_id,citizen.nation_id,'business_expansion','economy',business.name||' expands',business.name||' added genuine '||p_expansion_type||' capacity.',jsonb_build_object('business_id',business.id,'expansion_type',p_expansion_type,'level',next_level));
  result:=jsonb_build_object('business_id',business.id,'expansion_type',p_expansion_type,'level',next_level,'cost_cents',cost_cents,'transaction_id',transaction_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.get_wealth_state()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me bigint:=private.current_citizen_id(); result jsonb;
begin
  select jsonb_build_object(
    'system_properties',(select coalesce(jsonb_agg(jsonb_build_object('id',hc.id,'name',hc.name,'description',hc.description,'location',hc.location,'tier',hc.tier,'price_cents',hc.price_cents,'prestige',hc.prestige,'visual_style',hc.visual_style,'allowed_slots',hc.allowed_slots,'founding_supply',hc.founding_supply,'remaining_supply',hc.remaining_supply) order by hc.tier),'[]'::jsonb) from public.home_catalog hc where hc.price_cents>0 and hc.is_available),
    'property_listings',(select coalesce(jsonb_agg(jsonb_build_object('id',pl.id,'home_id',ch.id,'seller_citizen_id',pl.seller_citizen_id,'seller_name',cp.display_name,'asking_price_cents',pl.asking_price_cents,'created_at',pl.created_at,'name',hc.name,'description',hc.description,'location',hc.location,'prestige',hc.prestige,'visual_style',hc.visual_style,'allowed_slots',hc.allowed_slots) order by pl.created_at desc),'[]'::jsonb) from public.property_listings pl join public.citizen_homes ch on ch.id=pl.citizen_home_id join public.home_catalog hc on hc.id=ch.home_catalog_id join public.citizen_profiles cp on cp.citizen_id=pl.seller_citizen_id where pl.status='open'),
    'property_history',(select coalesce(jsonb_agg(jsonb_build_object('id',ps.id,'home_id',ps.citizen_home_id,'name',hc.name,'sale_type',ps.sale_type,'gross_cents',ps.gross_cents,'tax_cents',ps.tax_cents,'created_at',ps.created_at,'purchased',ps.buyer_citizen_id=me,'counterparty',case when ps.buyer_citizen_id=me then coalesce(seller.display_name,'Aster Deed Office') else buyer.display_name end) order by ps.created_at desc),'[]'::jsonb) from public.property_sales ps join public.citizen_homes ch on ch.id=ps.citizen_home_id join public.home_catalog hc on hc.id=ch.home_catalog_id left join public.citizen_profiles seller on seller.citizen_id=ps.seller_citizen_id join public.citizen_profiles buyer on buyer.citizen_id=ps.buyer_citizen_id where ps.buyer_citizen_id=me or ps.seller_citizen_id=me),
    'rental_listings',(select coalesce(jsonb_agg(jsonb_build_object('id',rl.id,'home_id',ch.id,'landlord_citizen_id',rl.landlord_citizen_id,'landlord_name',cp.display_name,'weekly_rent_cents',rl.weekly_rent_cents,'created_at',rl.created_at,'name',hc.name,'description',hc.description,'location',hc.location,'prestige',hc.prestige,'visual_style',hc.visual_style,'allowed_slots',hc.allowed_slots) order by rl.weekly_rent_cents,rl.created_at),'[]'::jsonb) from public.rental_listings rl join public.citizen_homes ch on ch.id=rl.citizen_home_id join public.home_catalog hc on hc.id=ch.home_catalog_id join public.citizen_profiles cp on cp.citizen_id=rl.landlord_citizen_id where rl.status='open'),
    'rental_agreements',(select coalesce(jsonb_agg(jsonb_build_object('id',ra.id,'home_id',ra.citizen_home_id,'landlord_citizen_id',ra.landlord_citizen_id,'landlord_name',landlord.display_name,'tenant_citizen_id',ra.tenant_citizen_id,'tenant_name',tenant.display_name,'weekly_rent_cents',ra.weekly_rent_cents,'status',ra.status,'is_primary',ra.is_primary,'started_at',ra.started_at,'next_due_at',ra.next_due_at,'missed_attempts',ra.missed_attempts,'ended_at',ra.ended_at,'end_reason',ra.end_reason,'name',hc.name,'location',hc.location,'prestige',hc.prestige,'visual_style',hc.visual_style,'allowed_slots',hc.allowed_slots) order by ra.started_at desc),'[]'::jsonb) from public.rental_agreements ra join public.citizen_homes ch on ch.id=ra.citizen_home_id join public.home_catalog hc on hc.id=ch.home_catalog_id join public.citizen_profiles landlord on landlord.citizen_id=ra.landlord_citizen_id join public.citizen_profiles tenant on tenant.citizen_id=ra.tenant_citizen_id where ra.landlord_citizen_id=me or ra.tenant_citizen_id=me),
    'rental_payments',(select coalesce(jsonb_agg(jsonb_build_object('id',rp.id,'agreement_id',rp.agreement_id,'due_at',rp.due_at,'amount_cents',rp.amount_cents,'status',rp.status,'created_at',rp.created_at) order by rp.due_at desc),'[]'::jsonb) from public.rental_payments rp join public.rental_agreements ra on ra.id=rp.agreement_id where ra.landlord_citizen_id=me or ra.tenant_citizen_id=me),
    'rental_furnishings',(select coalesce(jsonb_agg(jsonb_build_object('home_id',hf.citizen_home_id,'slot_type',hf.slot_type,'possession_id',hf.citizen_possession_id,'name',pc.name,'visual_style',pc.visual_style)),'[]'::jsonb) from public.home_furnishings hf join public.rental_agreements ra on ra.citizen_home_id=hf.citizen_home_id join public.citizen_possessions owned on owned.id=hf.citizen_possession_id join public.possession_catalog pc on pc.id=owned.possession_catalog_id where ra.tenant_citizen_id=me and ra.status in ('active','delinquent') and hf.placed_by_citizen_id=me),
    'showcases',(select coalesce(jsonb_agg(jsonb_build_object('possession_id',cs.citizen_possession_id,'position',cs.position) order by cs.position),'[]'::jsonb) from public.citizen_showcases cs where cs.citizen_id=me),
    'businesses',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'brand_id',b.brand_id,'brand_name',bb.name,'brand_colour',bb.colour,'description',b.public_description,'emblem',b.emblem,'specialisation',b.specialisation,'production_level',b.production_level,'retail_level',b.retail_level,'staffing_level',b.staffing_level,'establishment_count',(select count(*) from public.businesses sibling where sibling.brand_id=b.brand_id and b.brand_id is not null)) order by b.id),'[]'::jsonb) from public.businesses b left join public.business_brands bb on bb.id=b.brand_id where b.owner_citizen_id=me),
    'collections',(select coalesce(jsonb_agg(row_data order by collection_code),'[]'::jsonb) from (select pc.collection_code,count(*) filter(where cp.citizen_id=me) owned_count,count(*) item_count,array_agg(pc.name order by pc.price_cents) item_names from public.possession_catalog pc left join public.citizen_possessions cp on cp.possession_catalog_id=pc.id and cp.citizen_id=me where pc.collection_code is not null group by pc.collection_code) row_data)
  ) into result;
  return result;
end $$;

create or replace function public.get_public_life_profile(p_citizen_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare viewer bigint:=private.current_citizen_id(); result jsonb; can_visit boolean; blocked boolean; residence_id bigint;
begin
  if viewer is null then raise exception 'authentication required'; end if;
  blocked:=exists(select 1 from public.citizen_blocks where (blocker_citizen_id=viewer and blocked_citizen_id=p_citizen_id) or (blocker_citizen_id=p_citizen_id and blocked_citizen_id=viewer)); if blocked then raise exception 'citizen is unavailable because of a privacy control'; end if;
  select viewer=p_citizen_id or cp.home_access='public' or (cp.home_access='friends' and private.are_friends(viewer,p_citizen_id)) into can_visit from public.citizen_profiles cp where cp.citizen_id=p_citizen_id;
  select coalesce((select ra.citizen_home_id from public.rental_agreements ra where ra.tenant_citizen_id=p_citizen_id and ra.is_primary and ra.status in ('active','delinquent')),(select ch.id from public.citizen_homes ch where ch.citizen_id=p_citizen_id and ch.is_primary)) into residence_id;
  select jsonb_build_object(
    'citizen_id',c.id,'display_name',cp.display_name,'avatar_style',cp.avatar_style,'home_access',cp.home_access,'can_visit',coalesce(can_visit,false),
    'primary_home',case when can_visit then (select jsonb_build_object('id',ch.id,'name',hc.name,'location',hc.location,'visual_style',hc.visual_style,'prestige',hc.prestige,'allowed_slots',hc.allowed_slots) from public.citizen_homes ch join public.home_catalog hc on hc.id=ch.home_catalog_id where ch.id=residence_id) else null end,
    'furnishings',case when can_visit then (select coalesce(jsonb_agg(jsonb_build_object('slot_type',hf.slot_type,'name',pc.name,'visual_style',pc.visual_style) order by hf.slot_type),'[]'::jsonb) from public.home_furnishings hf join public.citizen_possessions owned on owned.id=hf.citizen_possession_id join public.possession_catalog pc on pc.id=owned.possession_catalog_id where hf.citizen_home_id=residence_id and hf.placed_by_citizen_id=p_citizen_id) else null end,
    'possessions',case when cp.show_possessions_publicly then (select coalesce(jsonb_agg(jsonb_build_object('name',pc.name,'category',pc.category,'visual_style',pc.visual_style,'prestige',pc.prestige) order by cs.position),'[]'::jsonb) from public.citizen_showcases cs join public.citizen_possessions owned on owned.id=cs.citizen_possession_id and owned.citizen_id=cs.citizen_id join public.possession_catalog pc on pc.id=owned.possession_catalog_id where cs.citizen_id=c.id) else null end,
    'collection_is_public',cp.show_possessions_publicly
  ) into result from public.citizens c join public.citizen_profiles cp on cp.citizen_id=c.id where c.id=p_citizen_id and c.status='active';
  if result is null then raise exception 'citizen is unavailable'; end if; return result;
end $$;

-- Tenant furnishings are valid while an agreement is active; every placed item
-- records its owner so departure can remove the placement without moving ownership.
create or replace function public.furnish_home(p_home_id bigint,p_slot_type text,p_citizen_possession_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); home public.citizen_homes%rowtype; item record; result jsonb;
begin
  action:=private.start_action('furnish_home',p_idempotency_key,30); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into home from public.citizen_homes where id=p_home_id for update;
  if home.id is null or (home.citizen_id<>me and not exists(select 1 from public.rental_agreements where citizen_home_id=home.id and tenant_citizen_id=me and status in ('active','delinquent'))) then raise exception 'home not found or unavailable to you'; end if;
  select cp.id,pc.slot_type,pc.name into item from public.citizen_possessions cp join public.possession_catalog pc on pc.id=cp.possession_catalog_id where cp.id=p_citizen_possession_id and cp.citizen_id=me for update of cp;
  if item.id is null then raise exception 'possession not found or not owned by you'; end if;
  if not exists(select 1 from public.home_catalog hc where hc.id=home.home_catalog_id and p_slot_type=any(hc.allowed_slots)) or item.slot_type is distinct from p_slot_type then raise exception 'this item does not fit that space'; end if;
  if exists(select 1 from public.resale_listings where possession_id=item.id and status='open') or exists(select 1 from public.possession_gifts where possession_id=item.id and status='pending') then raise exception 'resolve the pending transfer before furnishing this item'; end if;
  delete from public.home_furnishings where citizen_possession_id=item.id;
  insert into public.home_furnishings(citizen_home_id,slot_type,citizen_possession_id,placed_by_citizen_id) values(home.id,p_slot_type,item.id,me) on conflict(citizen_home_id,slot_type) do update set citizen_possession_id=excluded.citizen_possession_id,placed_by_citizen_id=excluded.placed_by_citizen_id,placed_at=now();
  result:=jsonb_build_object('home_id',home.id,'slot_type',p_slot_type,'possession_id',item.id,'item_name',item.name); return private.finish_action(request_id,result);
end $$;

create or replace function public.unfurnish_home(p_home_id bigint,p_slot_type text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); removed_id bigint; result jsonb;
begin
  action:=private.start_action('unfurnish_home',p_idempotency_key,30); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if not exists(select 1 from public.citizen_homes ch where ch.id=p_home_id and (ch.citizen_id=me or exists(select 1 from public.rental_agreements ra where ra.citizen_home_id=ch.id and ra.tenant_citizen_id=me and ra.status in ('active','delinquent')))) then raise exception 'home not found or unavailable to you'; end if;
  delete from public.home_furnishings where citizen_home_id=p_home_id and slot_type=p_slot_type and placed_by_citizen_id=me returning citizen_possession_id into removed_id; if removed_id is null then raise exception 'this space is empty or contains another resident''s possession'; end if;
  result:=jsonb_build_object('home_id',p_home_id,'slot_type',p_slot_type,'possession_id',removed_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.list_consumer_product(p_business_id bigint,p_possession_catalog_id bigint,p_quantity bigint,p_unit_price_cents bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); stock public.business_product_stock%rowtype; business public.businesses%rowtype; listing_id bigint; result jsonb;
begin
  action:=private.start_action('list_consumer_product',p_idempotency_key,30); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_quantity<1 or p_unit_price_cents<100 or p_unit_price_cents>100000000 then raise exception 'quantity and price are outside the allowed range'; end if;
  select * into business from public.businesses where id=p_business_id and owner_citizen_id=me and status='active' for update; if business.id is null then raise exception 'business not found or not controlled by you'; end if;
  if (select count(*) from public.shop_listings where business_id=p_business_id and status='open')>=2+(business.retail_level*2) then raise exception 'shop listing capacity is full; close a listing or expand retail capacity'; end if;
  select * into stock from public.business_product_stock where business_id=p_business_id and possession_catalog_id=p_possession_catalog_id for update; if stock.business_id is null or stock.quantity-stock.reserved_quantity<p_quantity then raise exception 'insufficient unlisted product stock'; end if;
  update public.business_product_stock set reserved_quantity=reserved_quantity+p_quantity,updated_at=now() where business_id=p_business_id and possession_catalog_id=p_possession_catalog_id;
  insert into public.shop_listings(business_id,possession_catalog_id,initial_quantity,remaining_quantity,unit_price_cents) values(p_business_id,p_possession_catalog_id,p_quantity,p_quantity,p_unit_price_cents) returning id into listing_id;
  result:=jsonb_build_object('listing_id',listing_id,'quantity',p_quantity,'unit_price_cents',p_unit_price_cents,'open_listing_capacity',2+(business.retail_level*2)); return private.finish_action(request_id,result);
end $$;

create or replace function public.manufacture_consumer_product(p_business_id bigint,p_recipe_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); business_row public.businesses%rowtype; recipe public.consumer_recipes%rowtype; input_row record; inventory_row public.inventories%rowtype; business_account public.accounts%rowtype; treasury public.accounts%rowtype; stock public.business_product_stock%rowtype; transaction_id bigint; run_id bigint; result jsonb; item_name text; world_id bigint; batch_size integer; total_output bigint; total_cost bigint;
begin
  action:=private.start_action('manufacture_consumer_product',p_idempotency_key,12); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into business_row from public.businesses where id=p_business_id and owner_citizen_id=me and status='active' for update; if business_row.id is null then raise exception 'business not found or not controlled by you'; end if;
  select * into recipe from public.consumer_recipes where id=p_recipe_id and business_type=business_row.business_type and is_active for share; if recipe.id is null then raise exception 'recipe is unavailable for this business'; end if;
  if exists(select 1 from public.consumer_production_runs where business_id=p_business_id and recipe_id=p_recipe_id and produced_at>now()-(recipe.duration_minutes||' minutes')::interval) then raise exception 'this recipe is still in its production window'; end if;
  batch_size:=1+business_row.production_level; total_output:=recipe.output_quantity*batch_size; total_cost:=recipe.operating_cost_cents*batch_size;
  perform 1 from public.inventories i join public.consumer_recipe_inputs cri on cri.resource_id=i.resource_id where i.owner_business_id=p_business_id and cri.recipe_id=p_recipe_id order by i.id for update of i;
  for input_row in select cri.*,r.name from public.consumer_recipe_inputs cri join public.resources r on r.id=cri.resource_id where cri.recipe_id=p_recipe_id order by cri.resource_id loop
    select * into inventory_row from public.inventories where owner_business_id=p_business_id and resource_id=input_row.resource_id; if inventory_row.quantity<input_row.quantity*batch_size then raise exception 'insufficient % input for expanded batch',input_row.name; end if;
  end loop;
  select * into business_account from public.accounts where owner_business_id=p_business_id; select * into treasury from public.accounts where nation_id=business_row.nation_id and account_type='treasury'; perform 1 from public.accounts where id in (business_account.id,treasury.id) order by id for update; select * into business_account from public.accounts where id=business_account.id; select * into treasury from public.accounts where id=treasury.id;
  if business_account.balance_cents<total_cost then raise exception 'business cannot cover expanded production costs'; end if;
  for input_row in select * from public.consumer_recipe_inputs where recipe_id=p_recipe_id order by resource_id loop
    update public.inventories set quantity=quantity-(input_row.quantity*batch_size) where owner_business_id=p_business_id and resource_id=input_row.resource_id returning * into inventory_row;
    insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id) values(inventory_row.id,'consumer_production_input',-(input_row.quantity*batch_size),inventory_row.quantity,'consumer_recipe',recipe.id);
  end loop;
  insert into public.business_product_stock(business_id,possession_catalog_id,quantity) values(p_business_id,recipe.possession_catalog_id,total_output) on conflict(business_id,possession_catalog_id) do update set quantity=public.business_product_stock.quantity+excluded.quantity,updated_at=now();
  select * into stock from public.business_product_stock where business_id=p_business_id and possession_catalog_id=recipe.possession_catalog_id;
  update public.accounts set balance_cents=balance_cents-total_cost where id=business_account.id; update public.accounts set balance_cents=balance_cents+total_cost where id=treasury.id; select n.world_id into world_id from public.nations n where n.id=business_row.nation_id;
  transaction_id:=private.new_ledger_transaction(world_id,business_row.nation_id,'consumer_production','Manufactured expanded consumer batch','consumer_recipe',recipe.id,'manufacture:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,business_account.id,-total_cost,business_account.balance_cents-total_cost),(transaction_id,treasury.id,total_cost,treasury.balance_cents+total_cost);
  insert into public.consumer_production_runs(business_id,recipe_id,quantity_produced,operating_cost_cents,ledger_transaction_id) values(p_business_id,p_recipe_id,total_output,total_cost,transaction_id) returning id into run_id;
  select name into item_name from public.possession_catalog where id=recipe.possession_catalog_id; perform private.award_achievement(me,'first_product','Made in Aster','Manufactured a first consumer product.','business',0);
  result:=jsonb_build_object('run_id',run_id,'business_id',p_business_id,'product_id',recipe.possession_catalog_id,'product_name',item_name,'batch_size',batch_size,'quantity_produced',total_output,'quantity_in_stock',stock.quantity,'operating_cost_cents',total_cost); return private.finish_action(request_id,result);
end $$;

revoke execute on function public.list_property_for_sale(bigint,bigint,text),public.cancel_property_listing(bigint,text),public.buy_property_listing(bigint,text),public.list_property_for_rent(bigint,bigint,text),public.cancel_rental_listing(bigint,text),public.rent_property(bigint,text),public.set_primary_residence(text,bigint,text),public.end_rental_agreement(bigint,text),public.set_possession_showcase(bigint,integer,boolean,text),public.configure_business_identity(bigint,text,text,text,text,text,text),public.expand_business(bigint,text,text),public.get_wealth_state() from public,anon;
grant execute on function public.list_property_for_sale(bigint,bigint,text),public.cancel_property_listing(bigint,text),public.buy_property_listing(bigint,text),public.list_property_for_rent(bigint,bigint,text),public.cancel_rental_listing(bigint,text),public.rent_property(bigint,text),public.set_primary_residence(text,bigint,text),public.end_rental_agreement(bigint,text),public.set_possession_showcase(bigint,integer,boolean,text),public.configure_business_identity(bigint,text,text,text,text,text,text),public.expand_business(bigint,text,text),public.get_wealth_state() to authenticated;

select cron.schedule('sovereign-rent-settlement','7 * * * *','select private.process_due_rents(now());')
where not exists(select 1 from cron.job where jobname='sovereign-rent-settlement');
