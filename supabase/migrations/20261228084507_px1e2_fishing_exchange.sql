
-- Catch history remains immutable. A kept catch gains one transferable owner.
alter table private.fishing_catches
  add column owner_citizen_id bigint references public.citizens(id) on delete restrict,
  add column length_mm integer check (length_mm > 0),
  add column weight_g integer check (weight_g > 0);

update private.fishing_catches set owner_citizen_id=citizen_id where kept;

do $$
begin
  if exists (
    (select citizen_id,species_id,quantity::bigint from private.fish_inventory where quantity>0
      except select owner_citizen_id,species_id,count(*) from private.fishing_catches where kept group by 1,2)
    union all
    (select owner_citizen_id,species_id,count(*) from private.fishing_catches where kept group by 1,2
      except select citizen_id,species_id,quantity::bigint from private.fish_inventory where quantity>0)
  ) then raise exception 'Retained fishing quantities and catch history disagree'; end if;
end $$;

alter table private.fishing_catches
  add constraint fishing_kept_owner check (kept=(owner_citizen_id is not null)),
  add constraint fishing_measurement_pair check ((length_mm is null)=(weight_g is null));
create index fishing_catches_owner_idx on private.fishing_catches(owner_citizen_id,caught_at desc) where kept;
create index fishing_catches_citizen_species_idx on private.fishing_catches(citizen_id,species_id);
drop table private.fish_inventory;
create view private.fish_inventory as
  select owner_citizen_id as citizen_id,species_id,count(*) as quantity
  from private.fishing_catches where kept group by 1,2;
revoke all on private.fish_inventory from public,anon,authenticated;

alter table public.resale_listings
  alter column possession_id drop not null,
  add column fish_catch_id bigint references private.fishing_catches(id) on delete restrict,
  add column fish_region_id bigint references public.regions(id) on delete restrict,
  add constraint resale_single_asset check (num_nonnulls(possession_id,fish_catch_id)=1),
  add constraint fish_listing_region check ((fish_catch_id is null)=(fish_region_id is null));
create index fish_resale_catch_idx on public.resale_listings(fish_catch_id) where fish_catch_id is not null;
create index fish_resale_region_idx on public.resale_listings(fish_region_id,created_at desc,id desc) where status='open' and fish_catch_id is not null;
create unique index fish_resale_one_open_idx on public.resale_listings(fish_catch_id) where status='open' and fish_catch_id is not null;

alter table public.possession_gifts
  alter column possession_id drop not null,
  add column fish_catch_id bigint references private.fishing_catches(id) on delete restrict,
  add constraint gift_single_asset check (num_nonnulls(possession_id,fish_catch_id)=1);
create index fish_gift_catch_idx on public.possession_gifts(fish_catch_id) where fish_catch_id is not null;
create unique index fish_gift_one_pending_idx on public.possession_gifts(fish_catch_id) where status='pending' and fish_catch_id is not null;

create function private.fish_peer(p_me bigint,p_peer bigint) returns boolean
language sql stable set search_path='' as $$
  select exists(select 1 from public.citizens a join public.citizens b on b.nation_id=a.nation_id and b.world_id=a.world_id
    where a.id=p_me and b.id=p_peer and a.status='active' and b.status='active')
    and not exists(select 1 from public.citizen_blocks
      where (blocker_citizen_id=p_me and blocked_citizen_id=p_peer) or (blocker_citizen_id=p_peer and blocked_citizen_id=p_me))
$$;

create function private.lock_fish_region(p_citizen bigint) returns bigint
language plpgsql set search_path='' as $$
declare v_region bigint;
begin
  select current_region_id into v_region from public.citizen_locations where citizen_id=p_citizen for update;
  if v_region is null or exists(select 1 from public.travel_journeys where citizen_id=p_citizen and status='travelling')
    then raise exception 'Arrive in a region before exchanging or settling fish'; end if;
  return v_region;
end $$;

create function private.lock_unreserved_fish(p_catch bigint,p_owner bigint) returns void
language plpgsql set search_path='' as $$
begin
  perform 1 from private.fishing_catches where id=p_catch and owner_citizen_id=p_owner and kept for update;
  if not found then raise exception 'Retained fish is unavailable'; end if;
  if exists(select 1 from public.resale_listings where fish_catch_id=p_catch and status='open')
    or exists(select 1 from public.possession_gifts where fish_catch_id=p_catch and status='pending')
    then raise exception 'This fish is reserved by a listing or gift'; end if;
end $$;

create or replace function public.begin_fishing(p_spot_id text,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id(); v_region public.regions%rowtype; v_species bigint; v_rarity text;
begin
  v_action:=private.start_action('begin_fishing',p_idempotency_key,6);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  perform private.lock_fish_region(v_me);
  perform private.expire_fishing_session(v_me);
  if exists(select 1 from public.travel_journeys where citizen_id=v_me and status='travelling') then raise exception 'Arrive before fishing'; end if;
  if exists(select 1 from private.fishing_sessions where citizen_id=v_me and status in ('bite','reeling','caught')) then raise exception 'Finish the active fishing session first'; end if;
  select r.* into v_region from public.citizen_locations l join public.regions r on r.id=l.current_region_id where l.citizen_id=v_me for share of r;
  if v_region.id is null or p_spot_id is null or not p_spot_id=any(private.fishing_spots(v_region.code)) then raise exception 'That fishing spot is unavailable here'; end if;
  v_rarity:=case when random()<0.58 then 'common' when random()<0.72 then 'uncommon' else 'rare' end;
  select id into v_species from public.fishing_species where rarity=v_rarity and v_region.code=any(habitat_codes) order by md5(gen_random_uuid()::text||code) limit 1;
  insert into private.fishing_sessions(citizen_id,region_id,spot_id,species_id,status,expires_at) values(v_me,v_region.id,p_spot_id,v_species,'bite',now()+interval '10 minutes');
  return private.finish_action((v_action->>'request_id')::bigint,public.get_fishing_state());
end $$;

create or replace function public.hook_fish(p_session_id uuid,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id(); v_session private.fishing_sessions%rowtype; v_current_region bigint;
begin
  v_action:=private.start_action('hook_fish',p_idempotency_key,12); if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  v_current_region:=private.lock_fish_region(v_me);
  select * into v_session from private.fishing_sessions where citizen_id=v_me and id=p_session_id for update;
  if v_session.id is null or v_session.status<>'bite' or v_session.expires_at<=now() or v_session.region_id<>v_current_region then raise exception 'The bite is no longer available'; end if;
  update private.fishing_sessions set status='reeling' where id=v_session.id;
  return private.finish_action((v_action->>'request_id')::bigint,public.get_fishing_state());
end $$;

create or replace function public.reel_fish(p_session_id uuid,p_choice text,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id(); v_session private.fishing_sessions%rowtype; v_current_region bigint; v_pattern text[]; v_expected text; v_next integer; v_region text;
begin
  v_action:=private.start_action('reel_fish',p_idempotency_key,20); if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  if p_choice is null or p_choice not in ('ease','hold','lift') then raise exception 'Invalid reeling decision'; end if;
  v_current_region:=private.lock_fish_region(v_me);
  select * into v_session from private.fishing_sessions where citizen_id=v_me and id=p_session_id for update;
  if v_session.id is null or v_session.status<>'reeling' or v_session.expires_at<=now() or v_session.region_id<>v_current_region then raise exception 'Fishing session is not ready to reel'; end if;
  select reel_pattern into v_pattern from public.fishing_species where id=v_session.species_id;
  v_expected:=case v_pattern[v_session.reel_step+1] when 'left' then 'ease' when 'steady' then 'hold' else 'lift' end;
  v_next:=v_session.reel_step+1;
  update private.fishing_sessions set reel_step=v_next,quality=greatest(40,quality-case when p_choice=v_expected then 0 else 15 end),
    status=case when v_next>=cardinality(v_pattern) then 'caught' else 'reeling' end,
    new_discovery=case when v_next>=cardinality(v_pattern) then not exists(select 1 from private.fishing_discoveries where citizen_id=v_me and species_id=v_session.species_id) else new_discovery end
  where id=v_session.id;
  if v_next>=cardinality(v_pattern) then
    insert into private.fishing_discoveries(citizen_id,species_id) values(v_me,v_session.species_id) on conflict do nothing;
    perform private.award_achievement(v_me,'fishing_first_discovery','First water discovery','Identified a fish in Aster''s waters.','world',0);
    select code into v_region from public.regions where id=v_session.region_id;
    if (select count(*) from public.fishing_species where v_region=any(habitat_codes)) =
       (select count(*) from private.fishing_discoveries d join public.fishing_species s on s.id=d.species_id where d.citizen_id=v_me and v_region=any(s.habitat_codes)) then
      perform private.award_achievement(v_me,'fishing_region_'||v_region,'Regional water naturalist','Discovered every recorded species in '||(select name from public.regions where id=v_session.region_id)||'.','world',0);
    end if;
  end if;
  return private.finish_action((v_action->>'request_id')::bigint,public.get_fishing_state());
end $$;

create or replace function public.cancel_fishing(p_session_id uuid,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id();
begin
  v_action:=private.start_action('cancel_fishing',p_idempotency_key,8); if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  update private.fishing_sessions set status='cancelled',settled_at=now() where citizen_id=v_me and id=p_session_id and status in ('bite','reeling','caught');
  if not found then raise exception 'Fishing session cannot be cancelled'; end if;
  return private.finish_action((v_action->>'request_id')::bigint,public.get_fishing_state());
end $$;

create or replace function public.settle_fishing(p_session_id uuid,p_keep boolean,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_action jsonb; v_me bigint:=private.current_citizen_id(); v_session private.fishing_sessions%rowtype;
  v_region bigint; v_min integer; v_max integer; v_length integer; v_weight integer; v_factor numeric; v_code text;
begin
  v_action:=private.start_action('settle_fishing',p_idempotency_key,10);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  if p_keep is null then raise exception 'Choose whether to keep or release'; end if;
  v_region:=private.lock_fish_region(v_me);
  select * into v_session from private.fishing_sessions where citizen_id=v_me and id=p_session_id for update;
  if v_session.id is null or v_session.status<>'caught' or v_session.expires_at<=now() or v_session.region_id<>v_region
    then raise exception 'Catch is unavailable for settlement in this region'; end if;
  if p_keep and (select count(*) from private.fishing_catches where citizen_id=v_me and kept
      and caught_at>=(now() at time zone 'UTC')::date at time zone 'UTC')>=6
    then raise exception 'Today''s six economic catches are already kept; release this practice catch'; end if;

  select code into v_code from public.fishing_species where id=v_session.species_id;
  select min_mm,max_mm,grams_per_cm_cubed into strict v_min,v_max,v_factor
  from (values
    ('crown_dace',90,240,.011), ('lantern_carp',220,670,.021), ('archive_eel',370,950,.002),
    ('willow_roach',120,330,.014), ('orchard_perch',130,410,.018), ('moonpond_bream',200,540,.026),
    ('moss_minnow',45,115,.011), ('fernfin_trout',190,600,.015), ('ghostroot_char',270,700,.012),
    ('slate_gudgeon',80,210,.016), ('ember_pike',380,1000,.007), ('redcrag_salmon',420,940,.013),
    ('salt_sprat',70,160,.010), ('harbour_gurnard',170,480,.016), ('aster_ray',280,810,.018)
  ) as bounds(code,min_mm,max_mm,grams_per_cm_cubed) where code=v_code;
  v_length:=v_min+floor(random()*(v_max-v_min+1))::integer;
  v_weight:=greatest(1,round(v_factor*power(v_length::numeric/10,3)*(.9+random()::numeric*.2))::integer);
  insert into private.fishing_catches(session_id,citizen_id,species_id,region_id,quality,kept,owner_citizen_id,length_mm,weight_g)
    values(v_session.id,v_me,v_session.species_id,v_region,v_session.quality,p_keep,case when p_keep then v_me end,v_length,v_weight);
  update private.fishing_sessions set status='settled',settled_at=now() where id=v_session.id;
  return private.finish_action((v_action->>'request_id')::bigint,
    public.get_fishing_state() || jsonb_build_object('settled_specimen',jsonb_build_object(
      'species_id',v_code,'kept',p_keep,'length_mm',v_length,'weight_g',v_weight,'quality',v_session.quality,
      'length_record',not exists(select 1 from private.fishing_catches where citizen_id=v_me and species_id=v_session.species_id
        and session_id<>p_session_id and length_mm>=v_length),
      'weight_record',not exists(select 1 from private.fishing_catches where citizen_id=v_me and species_id=v_session.species_id
        and session_id<>p_session_id and weight_g>=v_weight))));
end $$;

create function public.list_fish_for_resale(p_catch_id bigint,p_price_cents bigint,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id(); v_region bigint; v_listing bigint;
begin
  v_action:=private.start_action('list_fish_for_resale',p_idempotency_key,20);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  if p_price_cents is null or p_price_cents not between 100 and 100000000 then raise exception 'Resale price is outside the allowed range'; end if;
  v_region:=private.lock_fish_region(v_me);
  perform private.lock_unreserved_fish(p_catch_id,v_me);
  insert into public.resale_listings(fish_catch_id,fish_region_id,seller_citizen_id,price_cents)
    values(p_catch_id,v_region,v_me,p_price_cents) returning id into v_listing;
  return private.finish_action((v_action->>'request_id')::bigint,jsonb_build_object('listing_id',v_listing,'catch_id',p_catch_id));
end $$;

alter function public.buy_resale_listing(bigint,text) set schema private;
revoke all on function private.buy_resale_listing(bigint,text) from public,anon,authenticated;

create function public.buy_resale_listing(p_listing_id bigint,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_action jsonb; v_me bigint:=private.current_citizen_id(); v_region bigint; v_listing public.resale_listings%rowtype;
  v_citizen public.citizens%rowtype; v_buyer public.accounts%rowtype; v_seller public.accounts%rowtype;
  v_treasury public.accounts%rowtype; v_tax bigint; v_proceeds bigint; v_tx bigint; v_name text;
begin
  if not exists(select 1 from public.resale_listings where id=p_listing_id and fish_catch_id is not null) then
    return private.buy_resale_listing(p_listing_id,p_idempotency_key);
  end if;
  v_action:=private.start_action('buy_resale_listing',p_idempotency_key,20);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  v_region:=private.lock_fish_region(v_me);
  select * into v_listing from public.resale_listings where id=p_listing_id and status='open' for update;
  if v_listing.id is null or v_listing.seller_citizen_id=v_me or not private.fish_peer(v_me,v_listing.seller_citizen_id)
    then raise exception 'Fish listing is unavailable'; end if;
  if v_listing.fish_region_id<>v_region then raise exception 'Travel to the listing region to buy this fish'; end if;
  select s.name into v_name from private.fishing_catches c join public.fishing_species s on s.id=c.species_id
    where c.id=v_listing.fish_catch_id and c.owner_citizen_id=v_listing.seller_citizen_id for update of c;
  if v_name is null then raise exception 'Fish ownership changed'; end if;

  select * into strict v_citizen from public.citizens where id=v_me;
  select * into strict v_buyer from public.accounts where owner_citizen_id=v_me;
  select * into strict v_seller from public.accounts where owner_citizen_id=v_listing.seller_citizen_id;
  select * into strict v_treasury from public.accounts where nation_id=v_citizen.nation_id and account_type='treasury';
  perform 1 from public.accounts where id in (v_buyer.id,v_seller.id,v_treasury.id) order by id for update;
  select * into v_buyer from public.accounts where id=v_buyer.id;
  select * into v_seller from public.accounts where id=v_seller.id;
  select * into v_treasury from public.accounts where id=v_treasury.id;
  if v_buyer.balance_cents<v_listing.price_cents then raise exception 'Insufficient funds'; end if;
  select (v_listing.price_cents*market_tax_bps+9999)/10000 into strict v_tax
    from public.government_institutions where nation_id=v_citizen.nation_id;
  v_proceeds:=v_listing.price_cents-v_tax;

  v_tx:=private.new_ledger_transaction(v_citizen.world_id,v_citizen.nation_id,'fish_resale','Bought second-hand '||v_name,'resale_listing',v_listing.id,'fish-resale:'||(v_action->>'request_id'));
  update public.accounts set balance_cents=balance_cents-v_listing.price_cents where id=v_buyer.id;
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents)
    values(v_tx,v_buyer.id,-v_listing.price_cents,v_buyer.balance_cents-v_listing.price_cents);
  if v_proceeds>0 then
    update public.accounts set balance_cents=balance_cents+v_proceeds where id=v_seller.id;
    insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents)
      values(v_tx,v_seller.id,v_proceeds,v_seller.balance_cents+v_proceeds);
  end if;
  if v_tax>0 then
    update public.accounts set balance_cents=balance_cents+v_tax where id=v_treasury.id;
    insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents)
      values(v_tx,v_treasury.id,v_tax,v_treasury.balance_cents+v_tax);
  end if;
  update private.fishing_catches set owner_citizen_id=v_me where id=v_listing.fish_catch_id;
  update public.resale_listings set status='sold',buyer_citizen_id=v_me,transaction_id=v_tx,closed_at=now() where id=v_listing.id;
  return private.finish_action((v_action->>'request_id')::bigint,jsonb_build_object(
    'listing_id',v_listing.id,'catch_id',v_listing.fish_catch_id,'item_name',v_name,
    'gross_cents',v_listing.price_cents,'tax_cents',v_tax,'transaction_id',v_tx));
end $$;

create function public.offer_fish_gift(p_catch_id bigint,p_recipient_citizen_id bigint,p_message text,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id(); v_gift bigint;
begin
  v_action:=private.start_action('offer_fish_gift',p_idempotency_key,10);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  if p_recipient_citizen_id=v_me or not private.fish_peer(v_me,p_recipient_citizen_id) or not private.are_friends(v_me,p_recipient_citizen_id)
    then raise exception 'Choose an available friend'; end if;
  perform 1 from public.citizen_locations where citizen_id in(v_me,p_recipient_citizen_id) order by citizen_id for update;
  if private.lock_fish_region(v_me)<>private.lock_fish_region(p_recipient_citizen_id)
    then raise exception 'Meet in the same region to offer a fish'; end if;
  perform private.lock_unreserved_fish(p_catch_id,v_me);
  if (select count(*) from public.possession_gifts where sender_citizen_id=v_me and status='pending')>=5
    then raise exception 'Resolve an existing gift before sending another'; end if;
  insert into public.possession_gifts(fish_catch_id,sender_citizen_id,recipient_citizen_id,message)
    values(p_catch_id,v_me,p_recipient_citizen_id,trim(coalesce(p_message,''))) returning id into v_gift;
  return private.finish_action((v_action->>'request_id')::bigint,jsonb_build_object('gift_id',v_gift,'catch_id',p_catch_id));
end $$;

alter function public.respond_to_possession_gift(bigint,boolean,text) set schema private;
revoke all on function private.respond_to_possession_gift(bigint,boolean,text) from public,anon,authenticated;

create function public.respond_to_possession_gift(p_gift_id bigint,p_accept boolean,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id(); v_gift public.possession_gifts%rowtype; v_status text;
begin
  select * into v_gift from public.possession_gifts where id=p_gift_id and fish_catch_id is not null;
  if v_gift.id is null then return private.respond_to_possession_gift(p_gift_id,p_accept,p_idempotency_key); end if;
  v_action:=private.start_action('respond_to_possession_gift',p_idempotency_key,15);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  if p_accept is null or (v_gift.recipient_citizen_id is distinct from v_me and
      (p_accept or v_gift.sender_citizen_id is distinct from v_me)) then raise exception 'Pending gift is unavailable'; end if;
  if p_accept then
    perform 1 from public.citizen_locations where citizen_id in(v_me,v_gift.sender_citizen_id) order by citizen_id for update;
    if not private.fish_peer(v_me,v_gift.sender_citizen_id) or not private.are_friends(v_me,v_gift.sender_citizen_id)
      then raise exception 'Gift is unavailable because of a privacy control'; end if;
    if private.lock_fish_region(v_me)<>private.lock_fish_region(v_gift.sender_citizen_id)
      then raise exception 'Meet in the same region to accept the fish'; end if;
  end if;
  select * into v_gift from public.possession_gifts where id=p_gift_id and status='pending' for update;
  if v_gift.id is null then raise exception 'Pending gift is unavailable'; end if;
  if p_accept then
    update private.fishing_catches set owner_citizen_id=v_me where id=v_gift.fish_catch_id and owner_citizen_id=v_gift.sender_citizen_id;
    if not found then raise exception 'Gift ownership changed before acceptance'; end if;
  end if;
  v_status:=case when p_accept then 'accepted' when v_gift.sender_citizen_id=v_me then 'cancelled' else 'declined' end;
  update public.possession_gifts set status=v_status,responded_at=now() where id=p_gift_id;
  return private.finish_action((v_action->>'request_id')::bigint,jsonb_build_object('gift_id',p_gift_id,'status',v_status,'catch_id',v_gift.fish_catch_id));
end $$;

alter function public.get_fishing_state() set schema private;
revoke all on function private.get_fishing_state() from public,anon,authenticated;
create function public.get_fishing_state() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_me bigint:=private.current_citizen_id(); v_region bigint; v_base jsonb;
begin
  if v_me is null then return null; end if;
  select current_region_id into v_region from public.citizen_locations where citizen_id=v_me;
  v_base:=private.get_fishing_state();
  if jsonb_typeof(v_base->'session')='object' then
    v_base:=jsonb_set(v_base,'{session,location_id}',to_jsonb((
      select r.code from private.fishing_sessions active join public.regions r on r.id=active.region_id
      where active.id=(v_base->'session'->>'id')::uuid
    )));
  end if;
  return v_base || jsonb_build_object('collection' ,coalesce((
    select jsonb_agg(entry.value || jsonb_build_object('best_length_mm',best.length_mm,'best_weight_g',best.weight_g))
    from jsonb_array_elements(v_base->'collection') as entry(value)
    join public.fishing_species s on s.code=entry.value->>'species_id'
    left join lateral (select max(length_mm) as length_mm,max(weight_g) as weight_g
      from private.fishing_catches where citizen_id=v_me and species_id=s.id) best on true),'[]'::jsonb));
end $$;

create function public.get_fish_exchange(p_inventory_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_me bigint:=private.current_citizen_id(); v_region bigint;
begin
  if v_me is null then return null; end if;
  select current_region_id into v_region from public.citizen_locations where citizen_id=v_me;
  return jsonb_build_object(
    'inventory',coalesce((select jsonb_agg(to_jsonb(i)) from (
      select c.id,s.code as species_id,c.length_mm,c.weight_g,c.quality,c.citizen_id=v_me as caught_by_you,
        r.code as habitat,c.caught_at,rl.id as listing_id,pg.id as gift_id
      from private.fishing_catches c join public.fishing_species s on s.id=c.species_id join public.regions r on r.id=c.region_id
      left join public.resale_listings rl on rl.fish_catch_id=c.id and rl.status='open'
      left join public.possession_gifts pg on pg.fish_catch_id=c.id and pg.status='pending'
      where c.owner_citizen_id=v_me order by c.caught_at desc,c.id desc
      limit 13 offset greatest(0,coalesce(p_inventory_offset,0))
    ) i),'[]'::jsonb),
    'market',coalesce((select jsonb_agg(to_jsonb(m)) from (
      select l.id,s.code as species_id,c.length_mm,c.weight_g,c.quality,r.code as habitat,l.price_cents,p.display_name as seller,
        l.seller_citizen_id=v_me as mine
      from public.resale_listings l join private.fishing_catches c on c.id=l.fish_catch_id
      join public.fishing_species s on s.id=c.species_id join public.regions r on r.id=c.region_id
      join public.citizen_profiles p on p.citizen_id=l.seller_citizen_id
      where l.fish_region_id=v_region and l.status='open' and private.fish_peer(v_me,l.seller_citizen_id)
        and not exists(select 1 from public.travel_journeys where citizen_id=v_me and status='travelling')
      order by l.created_at desc,l.id desc limit 60
    ) m),'[]'::jsonb),
    'gifts',coalesce((select jsonb_agg(to_jsonb(g)) from (
      select pg.id,s.code as species_id,pg.message,pg.sender_citizen_id=v_me as outgoing,
        p.display_name as citizen,c.length_mm,c.weight_g,c.quality,r.code as habitat,
        private.fish_peer(v_me,p.citizen_id) and private.are_friends(v_me,p.citizen_id) as can_accept
      from public.possession_gifts pg join private.fishing_catches c on c.id=pg.fish_catch_id
      join public.fishing_species s on s.id=c.species_id join public.regions r on r.id=c.region_id
      join public.citizen_profiles p on p.citizen_id=case when pg.sender_citizen_id=v_me then pg.recipient_citizen_id else pg.sender_citizen_id end
      where pg.status='pending' and (pg.sender_citizen_id=v_me or pg.recipient_citizen_id=v_me)
        and (pg.sender_citizen_id=v_me or private.fish_peer(v_me,p.citizen_id))
      order by pg.created_at desc limit 30
    ) g),'[]'::jsonb),
    'history',coalesce((select jsonb_agg(to_jsonb(h)) from (
      select s.code as species_id,case when l.seller_citizen_id=v_me then 'sold' else 'bought' end as outcome,
        l.price_cents,l.closed_at
      from public.resale_listings l join private.fishing_catches c on c.id=l.fish_catch_id
      join public.fishing_species s on s.id=c.species_id
      where l.status='sold' and v_me in(l.seller_citizen_id,l.buyer_citizen_id)
      union all
      select s.code,case when g.sender_citizen_id=v_me then 'gifted' else 'received' end,null,g.responded_at
      from public.possession_gifts g join private.fishing_catches c on c.id=g.fish_catch_id
      join public.fishing_species s on s.id=c.species_id
      where g.status='accepted' and v_me in(g.sender_citizen_id,g.recipient_citizen_id)
      order by closed_at desc limit 30
    ) h),'[]'::jsonb)
  );
end $$;

create or replace function public.get_public_fishing_collection(p_citizen_id bigint) returns jsonb
language sql stable security definer set search_path='' as $$
  select case when private.fish_peer(private.current_citizen_id(),p_citizen_id)
    and coalesce((select show_collection_publicly from private.fishing_preferences where citizen_id=p_citizen_id),false)
    then coalesce((select jsonb_agg(jsonb_build_object('species_id',s.code,'name',s.name,'rarity',s.rarity) order by s.code)
      from private.fishing_discoveries d join public.fishing_species s on s.id=d.species_id where d.citizen_id=p_citizen_id),'[]'::jsonb)
    else null end
$$;

revoke all on function private.fish_peer(bigint,bigint),private.lock_fish_region(bigint),
  private.lock_unreserved_fish(bigint,bigint),public.list_fish_for_resale(bigint,bigint,text),public.buy_resale_listing(bigint,text),
  public.offer_fish_gift(bigint,bigint,text,text),public.respond_to_possession_gift(bigint,boolean,text),
  public.get_fishing_state(),public.get_fish_exchange(integer) from public,anon,authenticated;
grant execute on function public.list_fish_for_resale(bigint,bigint,text),public.buy_resale_listing(bigint,text),
  public.offer_fish_gift(bigint,bigint,text,text),public.respond_to_possession_gift(bigint,boolean,text),
  public.get_fishing_state(),public.get_fish_exchange(integer) to authenticated;
