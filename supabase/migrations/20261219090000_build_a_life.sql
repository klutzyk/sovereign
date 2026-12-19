-- Milestone 5 vertical slice: personal identity, housing, possessions,
-- lightweight room furnishing, and genuine action-derived goals.

alter table public.citizen_profiles
  add column display_name text,
  add column avatar_style text not null default 'sunrise',
  add column show_possessions_publicly boolean not null default true,
  add column onboarding_dismissed boolean not null default false;

update public.citizen_profiles set display_name=username::text where display_name is null;
alter table public.citizen_profiles alter column display_name set not null;
alter table public.citizen_profiles add constraint citizen_profiles_display_name_check
  check (char_length(display_name) between 3 and 32 and display_name !~ '[<>]');
alter table public.citizen_profiles add constraint citizen_profiles_avatar_style_check
  check (avatar_style in ('sunrise','forest','ocean','orchid','ember','midnight'));

create or replace function private.default_profile_display_name()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  new.display_name:=coalesce(new.display_name,new.username::text);
  return new;
end $$;
revoke all on function private.default_profile_display_name() from public,anon,authenticated;
create trigger citizen_profiles_default_display_name before insert on public.citizen_profiles
for each row execute function private.default_profile_display_name();

alter table public.citizen_achievements drop constraint citizen_achievements_source_type_check;
alter table public.citizen_achievements add constraint citizen_achievements_source_type_check
  check (source_type in ('citizenship','business','election','government','economy','lifestyle'));

create table public.home_catalog (
  id bigint generated always as identity primary key,
  code text not null unique check (code ~ '^[a-z0-9_]{3,40}$'),
  name text not null check (char_length(name) between 3 and 60),
  description text not null check (char_length(description) between 12 and 280),
  location text not null check (char_length(location) between 3 and 80),
  tier integer not null unique check (tier between 0 and 10),
  price_cents bigint not null check (price_cents >= 0),
  prestige integer not null check (prestige between 0 and 100),
  visual_style text not null check (visual_style in ('apartment','cottage','family','villa','mansion')),
  allowed_slots text[] not null,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  check (allowed_slots <@ array['bed','sofa','table','lighting','wall','plant','display']::text[])
);

create table public.citizen_homes (
  id bigint generated always as identity primary key,
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  home_catalog_id bigint not null references public.home_catalog(id) on delete restrict,
  purchase_transaction_id bigint unique references public.ledger_transactions(id) on delete restrict,
  is_primary boolean not null default false,
  acquired_at timestamptz not null default now(),
  unique (citizen_id,home_catalog_id)
);
create unique index citizen_homes_one_primary_idx on public.citizen_homes(citizen_id) where is_primary;
create index citizen_homes_catalog_idx on public.citizen_homes(home_catalog_id);

create table public.possession_catalog (
  id bigint generated always as identity primary key,
  code text not null unique check (code ~ '^[a-z0-9_]{3,40}$'),
  name text not null check (char_length(name) between 3 and 60),
  description text not null check (char_length(description) between 12 and 240),
  category text not null check (category in ('furniture','decoration','clothing','accessory','collectible')),
  slot_type text check (slot_type in ('bed','sofa','table','lighting','wall','plant','display')),
  price_cents bigint not null check (price_cents > 0),
  prestige integer not null default 0 check (prestige between 0 and 50),
  visual_style text not null,
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.citizen_possessions (
  id bigint generated always as identity primary key,
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  possession_catalog_id bigint not null references public.possession_catalog(id) on delete restrict,
  purchase_transaction_id bigint not null unique references public.ledger_transactions(id) on delete restrict,
  acquired_at timestamptz not null default now(),
  unique (citizen_id,possession_catalog_id)
);
create index citizen_possessions_catalog_idx on public.citizen_possessions(possession_catalog_id);

create table public.home_furnishings (
  citizen_home_id bigint not null references public.citizen_homes(id) on delete cascade,
  slot_type text not null check (slot_type in ('bed','sofa','table','lighting','wall','plant','display')),
  citizen_possession_id bigint not null references public.citizen_possessions(id) on delete cascade,
  placed_at timestamptz not null default now(),
  primary key (citizen_home_id,slot_type),
  unique (citizen_home_id,citizen_possession_id)
);
create index home_furnishings_possession_idx on public.home_furnishings(citizen_possession_id);

insert into public.home_catalog(code,name,description,location,tier,price_cents,prestige,visual_style,allowed_slots) values
  ('starter_apartment','Starter Apartment','A cheerful rented room with enough space to begin making it yours.','Crown Ward',0,0,0,'apartment',array['bed','table','lighting','wall']),
  ('garden_cottage','Garden Cottage','A modest home with a tiny garden and room for everyday comforts.','Old Quarter',1,250000,12,'cottage',array['bed','sofa','table','lighting','plant']),
  ('family_home','Family Home','A welcoming two-storey home with space to collect and entertain.','Willow Lane',2,800000,28,'family',array['bed','sofa','table','lighting','wall','plant']),
  ('hilltop_villa','Hilltop Villa','A spacious villa overlooking Aster, built for an established citizen.','Sunrise Hill',3,2400000,55,'villa',array['bed','sofa','table','lighting','wall','plant','display']),
  ('aster_mansion','Aster Mansion','A landmark residence for citizens who have built an extraordinary life.','Crown Heights',4,7500000,100,'mansion',array['bed','sofa','table','lighting','wall','plant','display']);

insert into public.possession_catalog(code,name,description,category,slot_type,price_cents,prestige,visual_style) values
  ('patchwork_bed','Patchwork Bed','A comfortable bed with a bright handmade quilt.','furniture','bed',3500,1,'patchwork'),
  ('reading_lamp','Reading Lamp','A warm lamp for quiet evenings at home.','decoration','lighting',1800,1,'amber_lamp'),
  ('pine_table','Pine Table','A sturdy local timber table for meals and projects.','furniture','table',6500,2,'pine_table'),
  ('green_sofa','Fern Green Sofa','A deep green sofa made for visitors and lazy afternoons.','furniture','sofa',12000,4,'green_sofa'),
  ('window_plant','Window Plant','A hardy little plant that brightens any room.','decoration','plant',2500,1,'window_plant'),
  ('aster_print','Aster Town Print','A colourful illustrated print of the town skyline.','decoration','wall',4200,2,'town_print'),
  ('founders_pin','Founders Pin','A small civic pin marking Aster''s founding era.','accessory',null,3000,3,'founders_pin'),
  ('market_scarf','Market Day Scarf','A cheerful scarf woven in the colours of the market.','clothing',null,5200,2,'market_scarf'),
  ('river_stone','Polished River Stone','A simple collectible from the banks of Silverrun.','collectible','display',9000,5,'river_stone');

insert into public.citizen_homes(citizen_id,home_catalog_id,is_primary)
select c.id,h.id,true from public.citizens c cross join public.home_catalog h
where h.code='starter_apartment'
on conflict (citizen_id,home_catalog_id) do nothing;

create or replace function private.assign_starter_home()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.citizen_homes(citizen_id,home_catalog_id,is_primary)
  select new.id,h.id,true from public.home_catalog h where h.code='starter_apartment';
  return new;
end $$;
revoke all on function private.assign_starter_home() from public,anon,authenticated;
create trigger citizens_assign_starter_home after insert on public.citizens
for each row execute function private.assign_starter_home();

do $$ declare table_name text; begin
  foreach table_name in array array['home_catalog','citizen_homes','possession_catalog','citizen_possessions','home_furnishings']
  loop execute format('alter table public.%I enable row level security',table_name); end loop;
end $$;
create policy home_catalog_read on public.home_catalog for select to authenticated using (is_available);
create policy own_homes_read on public.citizen_homes for select to authenticated using (citizen_id=private.current_citizen_id());
create policy possession_catalog_read on public.possession_catalog for select to authenticated using (is_available);
create policy own_possessions_read on public.citizen_possessions for select to authenticated using (citizen_id=private.current_citizen_id());
create policy own_furnishings_read on public.home_furnishings for select to authenticated using (
  exists(select 1 from public.citizen_homes ch where ch.id=citizen_home_id and ch.citizen_id=private.current_citizen_id())
);
revoke all on public.home_catalog,public.citizen_homes,public.possession_catalog,public.citizen_possessions,public.home_furnishings from anon,authenticated;
grant select on public.home_catalog,public.citizen_homes,public.possession_catalog,public.citizen_possessions,public.home_furnishings to authenticated;

create or replace function public.purchase_home(p_home_catalog_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; home_type public.home_catalog%rowtype; buyer public.accounts%rowtype; treasury public.accounts%rowtype; transaction_id bigint; home_id bigint; result jsonb;
begin
  action:=private.start_action('purchase_home',p_idempotency_key,10); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen from public.citizens where id=me;
  select * into home_type from public.home_catalog where id=p_home_catalog_id and is_available for share;
  if home_type.id is null or home_type.price_cents<=0 then raise exception 'home is unavailable'; end if;
  if exists(select 1 from public.citizen_homes where citizen_id=me and home_catalog_id=home_type.id) then raise exception 'you already own this home'; end if;
  select * into buyer from public.accounts where owner_citizen_id=me; select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury';
  perform 1 from public.accounts where id in(buyer.id,treasury.id) order by id for update;
  select * into buyer from public.accounts where id=buyer.id; select * into treasury from public.accounts where id=treasury.id;
  if buyer.balance_cents<home_type.price_cents then raise exception 'you cannot afford this home yet'; end if;
  update public.accounts set balance_cents=balance_cents-home_type.price_cents where id=buyer.id;
  update public.accounts set balance_cents=balance_cents+home_type.price_cents where id=treasury.id;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'home_purchase','Bought '||home_type.name,'home_catalog',home_type.id,'home:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,buyer.id,-home_type.price_cents,buyer.balance_cents-home_type.price_cents),(transaction_id,treasury.id,home_type.price_cents,treasury.balance_cents+home_type.price_cents);
  update public.citizen_homes set is_primary=false where citizen_id=me and is_primary;
  insert into public.citizen_homes(citizen_id,home_catalog_id,purchase_transaction_id,is_primary) values(me,home_type.id,transaction_id,true) returning id into home_id;
  insert into public.citizen_achievements(citizen_id,achievement_code,title,description,source_type,source_id)
  select me,'first_home','A Place of Your Own','Bought a first home in Aster.','lifestyle',home_id
  where not exists(select 1 from public.citizen_achievements where citizen_id=me and achievement_code='first_home');
  result:=jsonb_build_object('home_id',home_id,'name',home_type.name,'price_cents',home_type.price_cents,'transaction_id',transaction_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.purchase_possession(p_possession_catalog_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen public.citizens%rowtype; item public.possession_catalog%rowtype; buyer public.accounts%rowtype; treasury public.accounts%rowtype; transaction_id bigint; possession_id bigint; result jsonb;
begin
  action:=private.start_action('purchase_possession',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen from public.citizens where id=me; select * into item from public.possession_catalog where id=p_possession_catalog_id and is_available for share;
  if item.id is null then raise exception 'item is unavailable'; end if;
  if exists(select 1 from public.citizen_possessions where citizen_id=me and possession_catalog_id=item.id) then raise exception 'you already own this item'; end if;
  select * into buyer from public.accounts where owner_citizen_id=me; select * into treasury from public.accounts where nation_id=citizen.nation_id and account_type='treasury';
  perform 1 from public.accounts where id in(buyer.id,treasury.id) order by id for update;
  select * into buyer from public.accounts where id=buyer.id; select * into treasury from public.accounts where id=treasury.id;
  if buyer.balance_cents<item.price_cents then raise exception 'you cannot afford this item yet'; end if;
  update public.accounts set balance_cents=balance_cents-item.price_cents where id=buyer.id;
  update public.accounts set balance_cents=balance_cents+item.price_cents where id=treasury.id;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'possession_purchase','Bought '||item.name,'possession_catalog',item.id,'possession:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,buyer.id,-item.price_cents,buyer.balance_cents-item.price_cents),(transaction_id,treasury.id,item.price_cents,treasury.balance_cents+item.price_cents);
  insert into public.citizen_possessions(citizen_id,possession_catalog_id,purchase_transaction_id) values(me,item.id,transaction_id) returning id into possession_id;
  insert into public.citizen_achievements(citizen_id,achievement_code,title,description,source_type,source_id)
  select me,'first_possession','Made It Yours','Bought a first personal item.','lifestyle',possession_id
  where not exists(select 1 from public.citizen_achievements where citizen_id=me and achievement_code='first_possession');
  result:=jsonb_build_object('possession_id',possession_id,'name',item.name,'price_cents',item.price_cents,'transaction_id',transaction_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.set_primary_home(p_home_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('set_primary_home',p_idempotency_key,30); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if not exists(select 1 from public.citizen_homes where id=p_home_id and citizen_id=me) then raise exception 'home is unavailable'; end if;
  update public.citizen_homes set is_primary=(id=p_home_id) where citizen_id=me;
  result:=jsonb_build_object('home_id',p_home_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.furnish_home(p_home_id bigint,p_slot_type text,p_citizen_possession_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); home public.citizen_homes%rowtype; item record; result jsonb;
begin
  action:=private.start_action('furnish_home',p_idempotency_key,40); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into home from public.citizen_homes where id=p_home_id and citizen_id=me for update; if home.id is null then raise exception 'home is unavailable'; end if;
  select cp.id,pc.slot_type into item from public.citizen_possessions cp join public.possession_catalog pc on pc.id=cp.possession_catalog_id where cp.id=p_citizen_possession_id and cp.citizen_id=me;
  if item.id is null or item.slot_type is null or item.slot_type<>p_slot_type then raise exception 'item does not fit that space'; end if;
  if not exists(select 1 from public.home_catalog hc where hc.id=home.home_catalog_id and p_slot_type=any(hc.allowed_slots)) then raise exception 'this home does not have that space'; end if;
  delete from public.home_furnishings where citizen_possession_id=p_citizen_possession_id;
  insert into public.home_furnishings(citizen_home_id,slot_type,citizen_possession_id) values(home.id,p_slot_type,p_citizen_possession_id)
  on conflict(citizen_home_id,slot_type) do update set citizen_possession_id=excluded.citizen_possession_id,placed_at=now();
  result:=jsonb_build_object('home_id',home.id,'slot_type',p_slot_type,'possession_id',p_citizen_possession_id); return private.finish_action(request_id,result);
end $$;

create or replace function public.update_life_profile(p_display_name text,p_biography text,p_avatar_style text,p_show_possessions_publicly boolean,p_onboarding_dismissed boolean,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('update_life_profile',p_idempotency_key,10); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if char_length(trim(coalesce(p_display_name,''))) not between 3 and 32 or coalesce(p_display_name,'') ~ '[<>]' or char_length(trim(coalesce(p_biography,'')))>500 or coalesce(p_biography,'') ~ '[<>]' or p_avatar_style not in('sunrise','forest','ocean','orchid','ember','midnight') then raise exception 'profile details are invalid'; end if;
  update public.citizen_profiles set display_name=trim(p_display_name),biography=trim(coalesce(p_biography,'')),avatar_style=p_avatar_style,show_possessions_publicly=coalesce(p_show_possessions_publicly,true),onboarding_dismissed=coalesce(p_onboarding_dismissed,false),updated_at=now() where citizen_id=me;
  result:=jsonb_build_object('citizen_id',me); return private.finish_action(request_id,result);
end $$;

create or replace function public.get_life_state()
returns jsonb language plpgsql security definer set search_path='' stable as $$
declare me bigint:=private.current_citizen_id(); result jsonb;
begin
  select jsonb_build_object(
    'profile',(select jsonb_build_object('display_name',cp.display_name,'biography',cp.biography,'avatar_style',cp.avatar_style,'show_possessions_publicly',cp.show_possessions_publicly,'onboarding_dismissed',cp.onboarding_dismissed,'reputation',c.reputation) from public.citizen_profiles cp join public.citizens c on c.id=cp.citizen_id where cp.citizen_id=me),
    'home_catalog',(select coalesce(jsonb_agg(to_jsonb(hc) order by hc.tier),'[]'::jsonb) from public.home_catalog hc where hc.is_available),
    'homes',(select coalesce(jsonb_agg(jsonb_build_object('id',ch.id,'home_catalog_id',hc.id,'code',hc.code,'name',hc.name,'description',hc.description,'location',hc.location,'tier',hc.tier,'prestige',hc.prestige,'visual_style',hc.visual_style,'allowed_slots',hc.allowed_slots,'is_primary',ch.is_primary,'acquired_at',ch.acquired_at) order by ch.is_primary desc,hc.tier desc),'[]'::jsonb) from public.citizen_homes ch join public.home_catalog hc on hc.id=ch.home_catalog_id where ch.citizen_id=me),
    'shop',(select coalesce(jsonb_agg(to_jsonb(pc) order by pc.category,pc.price_cents),'[]'::jsonb) from public.possession_catalog pc where pc.is_available),
    'possessions',(select coalesce(jsonb_agg(jsonb_build_object('id',cp.id,'possession_catalog_id',pc.id,'code',pc.code,'name',pc.name,'description',pc.description,'category',pc.category,'slot_type',pc.slot_type,'price_cents',pc.price_cents,'prestige',pc.prestige,'visual_style',pc.visual_style,'acquired_at',cp.acquired_at) order by cp.acquired_at desc),'[]'::jsonb) from public.citizen_possessions cp join public.possession_catalog pc on pc.id=cp.possession_catalog_id where cp.citizen_id=me),
    'furnishings',(select coalesce(jsonb_agg(jsonb_build_object('home_id',hf.citizen_home_id,'slot_type',hf.slot_type,'possession_id',hf.citizen_possession_id,'name',pc.name,'visual_style',pc.visual_style)),'[]'::jsonb) from public.home_furnishings hf join public.citizen_homes ch on ch.id=hf.citizen_home_id join public.citizen_possessions cp on cp.id=hf.citizen_possession_id join public.possession_catalog pc on pc.id=cp.possession_catalog_id where ch.citizen_id=me),
    'goals',jsonb_build_array(
      jsonb_build_object('code','first_job','title','Get your first job','detail','Find work with a player or founding-era business.','target','employment','complete',exists(select 1 from public.employment_contracts where citizen_id=me)),
      jsonb_build_object('code','first_shift','title','Complete your first shift','detail','Work once and receive a real employer-funded wage.','target','employment','complete',exists(select 1 from public.work_shifts where citizen_id=me)),
      jsonb_build_object('code','first_item','title','Make your space yours','detail','Buy one personal item from the clearly labelled town shop.','target','life','complete',exists(select 1 from public.citizen_possessions where citizen_id=me)),
      jsonb_build_object('code','first_home','title','Buy your first home','detail','Save for a home beyond your starter apartment.','target','life','complete',exists(select 1 from public.citizen_homes ch join public.home_catalog hc on hc.id=ch.home_catalog_id where ch.citizen_id=me and hc.price_cents>0)),
      jsonb_build_object('code','meet_citizen','title','Meet another citizen','detail','Join a genuine conversation with another player.','target','society','complete',exists(select 1 from public.statement_comments sc join public.public_statements ps on ps.id=sc.statement_id where sc.author_citizen_id=me and ps.author_citizen_id<>me)),
      jsonb_build_object('code','first_business','title','Start a business','detail','Turn savings and a plot into a player-run business.','target','businesses','complete',exists(select 1 from public.businesses where owner_citizen_id=me))
    )
  ) into result;
  return result;
end $$;

revoke execute on function public.purchase_home(bigint,text),public.purchase_possession(bigint,text),public.set_primary_home(bigint,text),public.furnish_home(bigint,text,bigint,text),public.update_life_profile(text,text,text,boolean,boolean,text),public.get_life_state() from public,anon;
grant execute on function public.purchase_home(bigint,text),public.purchase_possession(bigint,text),public.set_primary_home(bigint,text),public.furnish_home(bigint,text,bigint,text),public.update_life_profile(text,text,text,boolean,boolean,text),public.get_life_state() to authenticated;
