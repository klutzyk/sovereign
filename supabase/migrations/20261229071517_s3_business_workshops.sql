-- Real workshop jobs use existing recipes, stock, payroll, and regional rebates.
create table private.workshop_orders (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id),
  recipe_id bigint not null references public.consumer_recipes(id),
  batches smallint not null check (batches between 1 and 3),
  posted_at timestamptz not null default now(),
  cancelled_at timestamptz,
  run_id bigint unique references public.consumer_production_runs(id),
  shift_id bigint unique references public.work_shifts(id),
  check ((run_id is null) = (shift_id is null)),
  check (cancelled_at is null or run_id is null)
);
create unique index workshop_one_open_idx on private.workshop_orders(business_id)
  where run_id is null and cancelled_at is null;
create index workshop_orders_history_idx on private.workshop_orders(business_id,id desc);
create index workshop_orders_recipe_idx on private.workshop_orders(recipe_id);
alter table private.workshop_orders enable row level security;
revoke all on private.workshop_orders from public,anon,authenticated;

create function private.workshop_credential(p_type text) returns text
language sql immutable set search_path='' as $$
  select case p_type when 'furniture_maker' then 'wood'
    when 'clothier' then 'retail' when 'decorator' then 'retail' end;
$$;

create function private.workshop_qualified(p_citizen bigint,p_type text) returns boolean
language sql stable set search_path='' as $$
  select count(*)=2 from private.career_evidence e
  where e.citizen_id=p_citizen and e.profession=private.workshop_credential(p_type);
$$;

create function private.workshop_ready_at(p_business bigint) returns timestamptz
language sql stable set search_path='' as $$
  select run.produced_at+make_interval(mins=>recipe.duration_minutes)
  from private.workshop_orders job join public.consumer_production_runs run on run.id=job.run_id
  join public.consumer_recipes recipe on recipe.id=job.recipe_id
  where job.business_id=p_business
  order by run.produced_at desc,run.id desc limit 1;
$$;

-- Both production entry points hold the business row before taking inputs,
-- product stock, then accounts in ID order. Wages and output commit together.
create function private.settle_consumer_run(
  p_business public.businesses, p_recipe public.consumer_recipes, p_batches integer,
  p_key text, p_contract public.employment_contracts default null
) returns jsonb language plpgsql set search_path='' as $$
declare
  v_total bigint:=p_recipe.operating_cost_cents*p_batches;
  v_output bigint:=p_recipe.output_quantity*p_batches;
  v_business_cash public.accounts%rowtype;
  v_treasury public.accounts%rowtype;
  v_inventory public.inventories%rowtype;
  v_world bigint;
  v_input record;
  v_transaction bigint;
  v_run bigint;
  v_stock bigint;
  v_product text;
  v_pay jsonb;
  v_rebate bigint;
begin
  perform i.id from public.inventories i join public.consumer_recipe_inputs x on x.resource_id=i.resource_id
    where i.owner_business_id=p_business.id and x.recipe_id=p_recipe.id order by i.id for update of i;
  for v_input in
    select x.*,r.name,i.quantity as available from public.consumer_recipe_inputs x
    join public.resources r on r.id=x.resource_id
    left join public.inventories i on i.owner_business_id=p_business.id and i.resource_id=x.resource_id
    where x.recipe_id=p_recipe.id
  loop
    -- Raw inventory already keeps reserved units outside available quantity.
    if coalesce(v_input.available,0)<v_input.quantity*p_batches then
      raise exception 'Insufficient % for this batch',v_input.name;
    end if;
  end loop;

  insert into public.business_product_stock(business_id,possession_catalog_id)
    values(p_business.id,p_recipe.possession_catalog_id) on conflict do nothing;
  perform 1 from public.business_product_stock
    where business_id=p_business.id and possession_catalog_id=p_recipe.possession_catalog_id for update;

  perform id from public.accounts where owner_business_id=p_business.id
    or (nation_id=p_business.nation_id and account_type='treasury')
    or owner_citizen_id=p_contract.citizen_id order by id for update;
  select * into strict v_business_cash from public.accounts where owner_business_id=p_business.id;
  select * into strict v_treasury from public.accounts where nation_id=p_business.nation_id and account_type='treasury';
  if v_business_cash.balance_cents<v_total+coalesce(p_contract.wage_cents,0) then
    raise exception 'The business cannot cover operating costs and any shift wage';
  end if;
  if p_contract.id is not null then
    -- The caller already holds the payroll and contract locks.
    v_pay:=private.work_shift(gen_random_uuid()::text);
  end if;

  select world_id into strict v_world from public.nations where id=p_business.nation_id;
  v_transaction:=private.new_ledger_transaction(v_world,p_business.nation_id,'consumer_production',
    'Manufactured consumer goods','consumer_recipe',p_recipe.id,'manufacture:'||p_key);
  insert into public.consumer_production_runs(business_id,recipe_id,quantity_produced,operating_cost_cents,ledger_transaction_id)
    values(p_business.id,p_recipe.id,v_output,v_total,v_transaction) returning id into v_run;
  for v_input in select * from public.consumer_recipe_inputs where recipe_id=p_recipe.id order by resource_id loop
    update public.inventories set quantity=quantity-v_input.quantity*p_batches,updated_at=now()
      where owner_business_id=p_business.id and resource_id=v_input.resource_id returning * into v_inventory;
    insert into public.inventory_movements(inventory_id,movement_type,quantity_delta,quantity_after,reference_type,reference_id)
      values(v_inventory.id,'consumer_production_input',-v_input.quantity*p_batches,v_inventory.quantity,'consumer_production_run',v_run);
  end loop;
  update public.business_product_stock set quantity=quantity+v_output,updated_at=now()
    where business_id=p_business.id and possession_catalog_id=p_recipe.possession_catalog_id returning quantity into v_stock;
  if v_total>0 then
    update public.accounts set balance_cents=balance_cents-v_total where id=v_business_cash.id returning * into v_business_cash;
    update public.accounts set balance_cents=balance_cents+v_total where id=v_treasury.id returning * into v_treasury;
    insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents)
      values(v_transaction,v_business_cash.id,-v_total,v_business_cash.balance_cents),
        (v_transaction,v_treasury.id,v_total,v_treasury.balance_cents);
  end if;
  v_rebate:=private.apply_regional_rebate(p_business.id,v_total,'consumer_production_run',v_run,p_key);
  select name into strict v_product from public.possession_catalog where id=p_recipe.possession_catalog_id;
  perform private.award_achievement(p_business.owner_citizen_id,'first_product','Made in Aster',
    'Manufactured a first consumer product.','business',0);
  return jsonb_build_object('run_id',v_run,'business_id',p_business.id,'product_id',p_recipe.possession_catalog_id,
    'product_name',v_product,'batch_size',p_batches,'quantity_produced',v_output,'quantity_in_stock',v_stock,
    'operating_cost_cents',v_total,'regional_rebate_cents',v_rebate,'pay',v_pay);
end $$;

create or replace function public.manufacture_consumer_product(p_business_id bigint,p_recipe_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_business public.businesses%rowtype; v_recipe public.consumer_recipes%rowtype; v_action jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('manufacture:'||auth.uid(),0));
  v_action:=private.start_action('manufacture_consumer_product',p_idempotency_key,12);
  if (v_action->>'replay')::boolean then
    return jsonb_build_object('regional_rebate_cents',0)||(v_action->'result');
  end if;
  select * into v_business from public.businesses where id=p_business_id and status='active'
    and owner_citizen_id=private.current_citizen_id() for no key update;
  if v_business.id is null then raise exception 'Business not found or not controlled by you'; end if;
  select * into v_recipe from public.consumer_recipes where id=p_recipe_id and business_type=v_business.business_type and is_active;
  if v_recipe.id is null then raise exception 'Recipe is unavailable for this business'; end if;
  if exists(select 1 from public.consumer_production_runs r
    where r.business_id=p_business_id and r.recipe_id=p_recipe_id
      and r.produced_at>now()-make_interval(mins=>v_recipe.duration_minutes)
      and not exists(select 1 from private.workshop_orders w where w.run_id=r.id)) then
    raise exception 'This recipe is still in its production window';
  end if;
  return private.finish_action((v_action->>'request_id')::bigint,
    private.settle_consumer_run(v_business,v_recipe,1+v_business.production_level,'owner:'||(v_action->>'request_id'))-'pay');
end $$;

drop function private.manufacture_consumer_product_unscoped(bigint,bigint,text);

create function public.post_workshop_order(p_business_id bigint,p_recipe_id bigint,p_batches integer,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_business public.businesses%rowtype; v_order bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('workshop-owner:'||auth.uid(),0));
  v_action:=private.start_action('post_workshop_order',p_idempotency_key,12);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  select * into v_business from public.businesses where id=p_business_id and status='active'
    and owner_citizen_id=private.current_citizen_id() for no key update;
  if v_business.id is null then raise exception 'Business not found or not controlled by you'; end if;
  if p_batches is null or p_batches not between 1 and 3 then raise exception 'Choose one to three recipe batches'; end if;
  if private.workshop_credential(v_business.business_type) is null or not exists(
    select 1 from public.consumer_recipes r where r.id=p_recipe_id and r.business_type=v_business.business_type and r.is_active
  ) then raise exception 'Recipe is unavailable for this workshop'; end if;
  if exists(select 1 from private.workshop_orders w where w.business_id=p_business_id and w.run_id is null and w.cancelled_at is null)
  then raise exception 'Finish or cancel the open workshop order first'; end if;
  insert into private.workshop_orders(business_id,recipe_id,batches)
    values(p_business_id,p_recipe_id,p_batches) returning id into v_order;
  return private.finish_action((v_action->>'request_id')::bigint,jsonb_build_object('order_id',v_order));
end $$;

create function public.cancel_workshop_order(p_order_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_cancelled bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('workshop-owner:'||auth.uid(),0));
  v_action:=private.start_action('cancel_workshop_order',p_idempotency_key,12);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  update private.workshop_orders w set cancelled_at=now() from public.businesses b
    where w.id=p_order_id and w.business_id=b.id and b.owner_citizen_id=private.current_citizen_id()
      and w.run_id is null and w.cancelled_at is null returning w.id into v_cancelled;
  if v_cancelled is null then raise exception 'No open workshop order under your control'; end if;
  return private.finish_action((v_action->>'request_id')::bigint,jsonb_build_object('order_id',v_cancelled));
end $$;

create function public.complete_workshop_order(p_order_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_me bigint:=private.current_citizen_id();
  v_action jsonb;
  v_order private.workshop_orders%rowtype;
  v_business public.businesses%rowtype;
  v_recipe public.consumer_recipes%rowtype;
  v_contract public.employment_contracts%rowtype;
  v_result jsonb;
  v_shift bigint;
begin
  if v_me is null then raise exception 'Complete citizen onboarding first'; end if;
  perform private.lock_work_payroll(v_me);
  v_action:=private.start_action('complete_workshop_order',p_idempotency_key,8);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;

  select b.* into v_business from public.businesses b join private.workshop_orders w on w.business_id=b.id
    where w.id=p_order_id and b.status='active' and not b.is_system_operated for no key update of b;
  if v_business.owner_citizen_id is null or v_business.owner_citizen_id=v_me
     or not private.s1_visible(v_me,v_business.owner_citizen_id) then raise exception 'Workshop order unavailable'; end if;
  select * into v_contract from public.employment_contracts
    where citizen_id=v_me and business_id=v_business.id and status='active' for update;
  if v_contract.id is null then raise exception 'An active contract at this workshop is required'; end if;
  select * into v_order from private.workshop_orders where id=p_order_id and run_id is null and cancelled_at is null for update;
  if v_order.id is null then raise exception 'This workshop order has already been closed'; end if;
  if private.workshop_ready_at(v_business.id)>now() then raise exception 'The next crew production window has not opened'; end if;
  if v_order.batches=3 and not private.workshop_qualified(v_me,v_business.business_type)
    then raise exception 'This specialist batch requires the corresponding trade credential'; end if;
  select * into v_recipe from public.consumer_recipes where id=v_order.recipe_id and business_type=v_business.business_type and is_active;
  if v_recipe.id is null then raise exception 'Recipe is unavailable for this workshop'; end if;

  v_result:=private.settle_consumer_run(v_business,v_recipe,v_order.batches,
    'workshop:'||v_order.id,v_contract);
  select id into strict v_shift from public.work_shifts where transaction_id=(v_result->'pay'->>'transaction_id')::bigint;
  update private.workshop_orders set run_id=(v_result->>'run_id')::bigint,shift_id=v_shift where id=v_order.id;
  if (select count(distinct s.work_day) from public.work_shifts s join private.workshop_orders w on w.shift_id=s.id
      where s.citizen_id=v_me)>=2 then
    perform private.s1_award(v_me,'working_craft','career','Working Craft',
      'Completed paid batches of real shop goods on two separate UTC days.',now(),false);
  end if;
  return private.finish_action((v_action->>'request_id')::bigint,v_result||jsonb_build_object('order_id',v_order.id,
    'business_name',v_business.name));
end $$;

-- Contract changes share the employee-side lock with all three paid shift paths.
alter function public.take_job(bigint,text) set schema private;
alter function public.resign_job(text) set schema private;

create function public.take_job(p_business_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_me bigint:=private.current_citizen_id(); v_business public.businesses%rowtype;
begin
  perform private.lock_work_payroll(v_me);
  select * into v_business from public.businesses where id=p_business_id;
  if v_business.owner_citizen_id=v_me then raise exception 'You cannot take a paid contract at your own business'; end if;
  if v_business.owner_citizen_id is not null and not private.s1_visible(v_me,v_business.owner_citizen_id)
    then raise exception 'This vacancy is unavailable'; end if;
  if not exists(select 1 from public.citizens c where c.id=v_me and c.nation_id=v_business.nation_id)
    then raise exception 'This vacancy is unavailable'; end if;
  return private.take_job(p_business_id,p_idempotency_key);
end $$;

create function public.resign_job(p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform private.lock_work_payroll(private.current_citizen_id());
  return private.resign_job(p_idempotency_key);
end $$;

revoke all on function private.workshop_credential(text),private.workshop_qualified(bigint,text),
  private.workshop_ready_at(bigint),private.settle_consumer_run(public.businesses,public.consumer_recipes,integer,text,public.employment_contracts),
  private.take_job(bigint,text),private.resign_job(text) from public,anon,authenticated;
revoke all on function public.post_workshop_order(bigint,bigint,integer,text),public.cancel_workshop_order(bigint,text),
  public.complete_workshop_order(bigint,text),public.take_job(bigint,text),public.resign_job(text) from public,anon,authenticated;
grant execute on function public.post_workshop_order(bigint,bigint,integer,text),public.cancel_workshop_order(bigint,text),
  public.complete_workshop_order(bigint,text),public.take_job(bigint,text),public.resign_job(text) to authenticated;
-- Discovery uses settled sales and current shelf stock as separate signals.
create index consumer_sales_recent_idx on public.consumer_sales(created_at desc);
create index consumer_production_runs_recipe_idx on public.consumer_production_runs(business_id,recipe_id,produced_at desc);
create index shop_listings_open_business_idx on public.shop_listings(business_id,id) where status='open';

create function private.independent_shop_customers(p_business bigint,p_since timestamptz,p_limit integer)
returns integer language sql stable set search_path='' as $$
  select count(*)::integer from (
    select distinct s.buyer_citizen_id
    from public.consumer_sales s
    join public.businesses b on b.id=s.seller_business_id
    join public.citizens c on c.id=s.buyer_citizen_id
    where b.id=p_business and s.created_at>=p_since and not b.is_system_operated
      and c.id<>b.owner_citizen_id and c.status='active' and c.created_at<=s.created_at-interval '2 days'
      and not exists(select 1 from public.employment_contracts e where e.business_id=b.id and e.citizen_id=c.id and e.started_at<=s.created_at)
      and not exists(select 1 from public.consumer_sales other
        join public.businesses other_shop on other_shop.id=other.seller_business_id
        where other.buyer_citizen_id=b.owner_citizen_id and other_shop.owner_citizen_id=c.id)
    limit p_limit
  ) buyers;
$$;

alter table private.recognition add column business_id bigint references public.businesses(id);
create index recognition_business_idx on private.recognition(business_id) where business_id is not null;

create or replace function private.s1_business_milestone(p_business bigint,p_at timestamptz,p_employment boolean)
returns void language plpgsql set search_path='' as $$
declare v_business public.businesses%rowtype; v_code text;
begin
  select * into v_business from public.businesses where id=p_business and status='active' and not is_system_operated;
  if v_business.owner_citizen_id is null then return; end if;
  v_code:=case when p_employment then 'established_employer' else 'established_shop' end;
  perform pg_advisory_xact_lock(hashtextextended('s1_business:'||p_business,0));
  if exists(select 1 from private.recognition r where r.citizen_id=v_business.owner_citizen_id and r.code=v_code) then return; end if;
  if p_employment then
    if (select count(*) from (
      select s.citizen_id from public.work_shifts s join public.citizens c on c.id=s.citizen_id
      where s.business_id=p_business and s.citizen_id<>v_business.owner_citizen_id
        and c.status='active' and c.created_at<=s.created_at-interval '2 days'
      group by s.citizen_id having count(distinct s.work_day)>=3 limit 2
    ) eligible)<2 then return; end if;
    perform private.s1_award(v_business.owner_citizen_id,v_code,'commerce','Established employer',
      'Paid two independent citizens for work on at least three separate UTC days each.',p_at,true);
  else
    if private.independent_shop_customers(p_business,'-infinity',3)<3 then return; end if;
    perform private.s1_award(v_business.owner_citizen_id,v_code,'commerce','Established shop',
      'Sold goods to at least three established customers outside the business and direct reciprocal shop trades.',p_at,true);
  end if;
  update private.recognition set business_id=p_business
    where citizen_id=v_business.owner_citizen_id and code=v_code and business_id is null;
end $$;

create or replace function private.s1_award_json(p_award private.recognition) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',p_award.id::text,'category',p_award.category,'title',p_award.title,
    'detail',p_award.detail,'earned_at',p_award.earned_at,'business_id',p_award.business_id::text,
    'current_record',exists(select 1 from private.national_fishing_records n where n.catch_id=p_award.catch_id));
$$;

-- The registered establishment name remains the primary identity. Brand
-- labels can be shared by one owner and never replace the registered name.
create function private.commercial_copy_ok(p_text text) returns boolean
language sql immutable set search_path='' as $$
  select p_text is not null and p_text !~ '[[:cntrl:]<>@]'
    and p_text !~ U&'[\200B-\200F\202A-\202E\2060-\206F\FEFF]'
    and p_text !~* '(https?[:/]|www[.]|[[:alnum:]][.](com|net|org|io)([^[:alpha:]]|$))'
    and p_text !~* '\m(fuck|shit|cunt|nigger|faggot)\M';
$$;

create function private.guard_business_label() returns trigger
language plpgsql set search_path='' as $$
declare v_label text:=lower(regexp_replace(trim(new.name::text),'[[:space:][:punct:]]+',' ','g'));
begin
  if new.owner_citizen_id is null then return new; end if;
  if not private.commercial_copy_ok(new.name::text) or v_label !~ '[[:alnum:]]'
    or v_label ~ '\m(official|verified|admin|administrator|moderator|supabase)\M'
    or trim(v_label) in ('aster public works','public works','aster treasury','national treasury','the aster times','aster times','sovereign','government of aster') then
    raise exception 'Choose a distinct business name without official titles, handles or inappropriate wording';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('commercial-label:'||trim(v_label),0));
  if exists(select 1 from public.businesses b where b.owner_citizen_id is distinct from new.owner_citizen_id
      and trim(lower(regexp_replace(trim(b.name::text),'[[:space:][:punct:]]+',' ','g')))=trim(v_label))
    or exists(select 1 from public.business_brands b where b.owner_citizen_id<>new.owner_citizen_id
      and trim(lower(regexp_replace(trim(b.name),'[[:space:][:punct:]]+',' ','g')))=trim(v_label)) then
    raise exception 'That commercial name is already in use';
  end if;
  return new;
end $$;

create function private.guard_business_copy() returns trigger
language plpgsql set search_path='' as $$
begin
  if not private.commercial_copy_ok(new.public_description) or not private.commercial_copy_ok(coalesce(new.specialisation,''))
    or char_length(coalesce(new.specialisation,''))>60 then
    raise exception 'Use plain business text without links, handles or inappropriate wording';
  end if;
  return new;
end $$;

create function private.guard_brand_description() returns trigger
language plpgsql set search_path='' as $$
begin
  if not private.commercial_copy_ok(new.description) then
    raise exception 'Use plain business text without links, handles or inappropriate wording';
  end if;
  return new;
end $$;
create trigger business_label before insert or update of name on public.businesses
  for each row execute function private.guard_business_label();
create trigger business_copy before update of public_description,specialisation on public.businesses
  for each row execute function private.guard_business_copy();
create trigger brand_label before insert or update of name on public.business_brands
  for each row execute function private.guard_business_label();
create trigger brand_description before insert or update of description on public.business_brands
  for each row execute function private.guard_brand_description();

-- Use the existing moderation queue and reporter-only row policy.
alter table public.content_reports
  add column business_id bigint references public.businesses(id) on delete cascade,
  drop constraint content_reports_check,
  add constraint content_reports_one_subject
    check (num_nonnulls(statement_id,comment_id,business_id)=1);
create index content_reports_business_idx on public.content_reports(business_id) where business_id is not null;
create unique index content_reports_business_open_idx on public.content_reports(reporter_citizen_id,business_id)
  where business_id is not null and status='open';

create function public.report_business(p_business_id bigint,p_reason text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_me bigint:=private.current_citizen_id(); v_action jsonb; v_owner bigint;
begin
  v_action:=private.start_action('report_business',p_idempotency_key,8);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  select b.owner_citizen_id into v_owner from public.businesses b join public.citizens c on c.nation_id=b.nation_id
    where b.id=p_business_id and b.status='active' and c.id=v_me;
  if v_owner is null or v_owner=v_me or p_reason is null or p_reason not in ('harassment','hate','spam','unsafe','other') then
    raise exception 'Choose a report reason for another active business';
  end if;
  insert into public.content_reports(reporter_citizen_id,business_id,reason) values(v_me,p_business_id,p_reason)
    on conflict(reporter_citizen_id,business_id) where business_id is not null and status='open' do nothing;
  return private.finish_action((v_action->>'request_id')::bigint,jsonb_build_object('business_id',p_business_id));
end $$;

-- Buyer-scoped replay happens before region and stock checks. The existing
-- checkout still owns the shop reservation, debit, tax, credit and possession.
create or replace function public.buy_consumer_product(p_listing_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_me bigint:=private.current_citizen_id(); v_shop public.businesses%rowtype; v_receipt jsonb;
begin
  if v_me is null then raise exception 'Complete citizen onboarding first'; end if;
  perform pg_advisory_xact_lock(hashtextextended('shop-checkout:'||v_me,0));
  select result into v_receipt from private.action_requests where user_id=auth.uid()
    and action_name='buy_consumer_product' and idempotency_key=p_idempotency_key and status='completed';
  if found then return v_receipt; end if;
  select b.* into v_shop from public.businesses b join public.shop_listings sl on sl.business_id=b.id
    where sl.id=p_listing_id and sl.status='open' and b.status='active';
  if v_shop.id is null then raise exception 'Product is sold out or unavailable'; end if;
  if v_shop.owner_citizen_id is not null and not private.s1_visible(v_me,v_shop.owner_citizen_id) then
    raise exception 'Product is unavailable';
  end if;
  if not exists(select 1 from public.citizen_locations loc join public.citizens c on c.id=loc.citizen_id
    where c.id=v_me and loc.current_region_id=v_shop.region_id and c.nation_id=v_shop.nation_id) then
    raise exception 'Travel to the shop region to collect this physical product';
  end if;
  return private.buy_consumer_product_unscoped(p_listing_id,p_idempotency_key);
end $$;

create function private.workshop_order_json(p_order private.workshop_orders,p_wage bigint)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',p_order.id,'product_name',p.name,'batches',p_order.batches,
    'units',r.output_quantity*p_order.batches,'operating_cost_cents',r.operating_cost_cents*p_order.batches,
    'ready_at',private.workshop_ready_at(b.id),'requires_credential',p_order.batches=3,
    'cash_ready',a.balance_cents>=r.operating_cost_cents*p_order.batches+p_wage,
    'inputs_ready',not exists(select 1 from public.consumer_recipe_inputs x
      left join public.inventories i on i.owner_business_id=b.id and i.resource_id=x.resource_id
      where x.recipe_id=r.id and coalesce(i.quantity,0)<x.quantity*p_order.batches))
  from public.consumer_recipes r join public.possession_catalog p on p.id=r.possession_catalog_id
  join public.businesses b on b.id=p_order.business_id join public.accounts a on a.owner_business_id=b.id
  where r.id=p_order.recipe_id;
$$;

create function public.get_s3_commerce() returns jsonb
language sql stable security definer set search_path='' as $$
  with viewer as (
    select id,nation_id from public.citizens where id=private.current_citizen_id()
  ), owned as (
    select b.*,r.name as region_name,a.id as account_id
    from viewer v join public.businesses b on b.owner_citizen_id=v.id
    join public.regions r on r.id=b.region_id join public.accounts a on a.owner_business_id=b.id
  ), products as (
    select distinct r.possession_catalog_id as id,p.name
    from owned b join public.consumer_recipes r on r.business_type=b.business_type and r.is_active
    join public.possession_catalog p on p.id=r.possession_catalog_id
  ), completed as (
    select b.region_id,sl.possession_catalog_id,count(*) as sales,count(distinct s.buyer_citizen_id) as customers
    from viewer v join public.businesses b on b.nation_id=v.nation_id and not b.is_system_operated
    join public.consumer_sales s on s.seller_business_id=b.id and s.created_at>=now()-interval '30 days'
    join public.shop_listings sl on sl.id=s.listing_id join products p on p.id=sl.possession_catalog_id
    group by b.region_id,sl.possession_catalog_id
  ), shelves as (
    select b.region_id,sl.possession_catalog_id,sum(sl.remaining_quantity) as units,min(sl.unit_price_cents) as lowest_ask
    from viewer v join public.businesses b on b.nation_id=v.nation_id and not b.is_system_operated and b.status='active'
    join public.shop_listings sl on sl.business_id=b.id and sl.status='open'
    join products p on p.id=sl.possession_catalog_id
    where private.s1_visible(v.id,b.owner_citizen_id)
    group by b.region_id,sl.possession_catalog_id
  )
  select jsonb_build_object(
    'plots',coalesce((select jsonb_agg(to_jsonb(plot) order by plot.region) from (
      select distinct on (r.id) lp.id,r.name as region,lp.name
      from public.land_plots lp join public.regions r on r.id=lp.region_id
      where lp.nation_id=v.nation_id and lp.owner_citizen_id is null and not lp.public_trust
        and not exists(select 1 from public.businesses b where b.plot_id=lp.id)
      order by r.id,lp.price_cents,lp.id
    ) plot),'[]'::jsonb),
    'owned',coalesce((select jsonb_agg(jsonb_build_object(
      'id',b.id,'region',b.region_name,'employee_count',pay.workers,'one_shift_payroll_cents',pay.wages,
      'max_shift_wage_cents',coalesce(pay.max_wage,b.wage_cents),'sales_cents',cash.sales,'expenses_cents',cash.expenses,'payroll_cents',cash.payroll,
      'order',private.workshop_order_json(w,coalesce(pay.max_wage,b.wage_cents)),
      'latest_batch',(select jsonb_build_object('units',run.quantity_produced,'product_name',p.name)
        from private.workshop_orders finished join public.consumer_production_runs run on run.id=finished.run_id
        join public.consumer_recipes r on r.id=run.recipe_id join public.possession_catalog p on p.id=r.possession_catalog_id
        where finished.business_id=b.id order by run.produced_at desc,run.id desc limit 1)
      ) order by b.id) from owned b
      left join private.workshop_orders w on w.business_id=b.id and w.run_id is null and w.cancelled_at is null
      cross join lateral (select count(*) as workers,coalesce(sum(e.wage_cents),0) as wages,max(e.wage_cents) as max_wage
        from public.employment_contracts e where e.business_id=b.id and e.status='active') pay
      cross join lateral (select
        coalesce(sum(le.amount_cents) filter(where lt.transaction_type in ('consumer_sale','market_trade') and le.amount_cents>0),0) as sales,
        coalesce(sum(-le.amount_cents) filter(where le.amount_cents<0),0) as expenses,
        coalesce(sum(-le.amount_cents) filter(where lt.transaction_type='wage' and le.amount_cents<0),0) as payroll
        from public.ledger_entries le join public.ledger_transactions lt on lt.id=le.transaction_id
        where le.account_id=b.account_id and le.created_at>=now()-interval '30 days') cash),'[]'::jsonb),
    'employment',(select jsonb_build_object('order',private.workshop_order_json(w,e.wage_cents),
      'qualified',private.workshop_qualified(v.id,b.business_type))
      from public.employment_contracts e join public.businesses b on b.id=e.business_id and b.status='active'
      join private.workshop_orders w on w.business_id=b.id and w.run_id is null and w.cancelled_at is null
      where e.citizen_id=v.id and e.status='active' and b.owner_citizen_id<>v.id and private.s1_visible(v.id,b.owner_citizen_id)),
    'demand',coalesce((select jsonb_agg(jsonb_build_object('product_id',p.id,'product_name',p.name,
      'region',r.name,'region_id',r.id,'activity',case when c.sales is null then 'none' when c.customers<3 then 'thin' else 'observed' end,
      'sales',case when c.customers>=3 then c.sales end,'customers',case when c.customers>=3 then c.customers end,
      'listed_units',coalesce(s.units,0),'lowest_ask_cents',s.lowest_ask) order by p.name,r.id)
      from products p join public.regions r on r.nation_id=v.nation_id
      left join completed c on c.region_id=r.id and c.possession_catalog_id=p.id
      left join shelves s on s.region_id=r.id and s.possession_catalog_id=p.id),'[]'::jsonb)
  ) from viewer v;
$$;

create function public.get_s3_business(p_id bigint) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',b.id::text,'name',b.name,'world',w.name,'industry',b.business_type,
    'region',r.name,'founded_at',b.created_at,'brand',brand.name,'emblem',b.emblem,'colour',brand.colour,
    'description',nullif(b.public_description,''),'specialisation',b.specialisation,
    'vacancies',greatest(b.job_slots-(select count(*) from public.employment_contracts e where e.business_id=b.id and e.status='active'),0),
    'advertised_wage_cents',b.wage_cents,
    'owner',jsonb_build_object('id',c.id::text,'name',p.display_name,
      'x_handle',(select x.handle from private.s1_x_identity(c.user_id,settings.public_x_provider_id) x
        where settings.public_x_provider_id is not null),
      'avatar',jsonb_build_object('skin',p.skin_tone,'hair',p.hairstyle,'hairColour',p.hair_colour,
        'facial',p.facial_appearance,'outfit',p.outfit,'background',p.background,'accessory',p.accessory)),
    'products',coalesce((select jsonb_agg(to_jsonb(product) order by product.unit_price_cents,product.id) from (
      select sl.id::text,pc.name,pc.visual_style,sl.remaining_quantity as quantity,sl.unit_price_cents
      from public.shop_listings sl join public.possession_catalog pc on pc.id=sl.possession_catalog_id
      where sl.business_id=b.id and sl.status='open' and sl.remaining_quantity>0 order by sl.id limit 12
    ) product),'[]'::jsonb),
    'resource_offers',coalesce((select jsonb_agg(to_jsonb(offer) order by offer.unit_price_cents,offer.id) from (
      select o.id::text,resource.name,o.remaining_quantity as quantity,o.unit_price_cents
      from public.market_orders o join public.resources resource on resource.id=o.resource_id
      where o.seller_business_id=b.id and o.status='open' and o.remaining_quantity>0
      order by o.id limit 12
    ) offer),'[]'::jsonb),
    'milestones',case when coalesce(settings.show_recognition,true) then coalesce((
      select jsonb_agg(private.s1_award_json(rec) order by rec.earned_at,rec.id) from private.recognition rec where rec.business_id=b.id
    ),'[]'::jsonb) end,
    'customer_milestone',case when coalesce(settings.show_recognition,true) then
      (select case when n>=25 then 25 when n>=10 then 10 when n>=3 then 3 end
       from private.independent_shop_customers(b.id,'-infinity',25) n) end)
  from public.businesses b join public.citizens c on c.id=b.owner_citizen_id and c.status='active'
  join public.citizen_profiles p on p.citizen_id=c.id join public.worlds w on w.id=c.world_id
  join public.regions r on r.id=b.region_id
  left join public.business_brands brand on brand.id=b.brand_id and brand.owner_citizen_id=c.id
  left join private.s1_profile_settings settings on settings.citizen_id=c.id
  where b.id=p_id and b.status='active' and not b.is_system_operated
    and private.s1_visible(private.current_citizen_id(),c.id);
$$;

alter function public.get_s1_citizen(bigint,integer) set schema private;
revoke all on function private.get_s1_citizen(bigint,integer) from public,anon,authenticated;
create function public.get_s1_citizen(p_citizen bigint,p_offset integer default 0) returns jsonb
language sql stable security definer set search_path='' as $$
  select private.get_s1_citizen(p_citizen,p_offset)||jsonb_build_object('enterprises',
    coalesce((select jsonb_agg(jsonb_build_object('id',b.id::text,'name',b.name) order by b.id)
      from (select id,name from public.businesses where owner_citizen_id=p_citizen and status='active'
        and not is_system_operated order by id limit 20) b),'[]'::jsonb));
$$;

revoke all on function private.independent_shop_customers(bigint,timestamptz,integer),private.commercial_copy_ok(text),
  private.guard_business_label(),private.guard_business_copy(),private.guard_brand_description(),
  private.workshop_order_json(private.workshop_orders,bigint) from public,anon,authenticated;
revoke all on function public.report_business(bigint,text,text),public.get_s3_commerce(),
  public.get_s3_business(bigint),public.get_s1_citizen(bigint,integer) from public,anon,authenticated;
grant execute on function public.report_business(bigint,text,text),public.get_s3_commerce() to authenticated;
grant execute on function public.get_s3_business(bigint),public.get_s1_citizen(bigint,integer) to anon,authenticated;
