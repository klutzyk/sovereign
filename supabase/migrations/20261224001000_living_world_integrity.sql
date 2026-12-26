-- A forward correction for the live Milestone 8.1 migrations.
-- Residence selection updates several rows before committing the new primary.
-- Only a tenancy which actually ends should trigger the starter-home fallback.
create or replace function private.maintain_primary_residence()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='DELETE' then
    perform private.ensure_primary_residence(old.tenant_citizen_id);
    return old;
  end if;
  if tg_op='UPDATE' and old.status in ('active','delinquent') and new.status='ended' then
    perform private.ensure_primary_residence(old.tenant_citizen_id);
  end if;
  return new;
end $$;

-- Serialize departures for each commercial vehicle. A requested contract does
-- not occupy the vehicle until acceptance and a delivered contract releases it.
create or replace function private.guard_commercial_vehicle_dispatch()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.status='in_transit' and old.status is distinct from new.status then
    perform 1 from public.business_vehicles where id=new.vehicle_id for update;
    if not found then raise exception 'commercial vehicle is unavailable'; end if;
    if exists(select 1 from public.delivery_contracts
      where vehicle_id=new.vehicle_id and id<>new.id and status='in_transit') then
      raise exception 'this commercial vehicle is already delivering another contract';
    end if;
  end if;
  return new;
end $$;
create trigger delivery_contracts_guard_dispatch before update of status on public.delivery_contracts
for each row execute function private.guard_commercial_vehicle_dispatch();
revoke all on function private.guard_commercial_vehicle_dispatch() from public,anon,authenticated;

-- Business capitalization transfers existing personal funds to an owned account.
-- It is necessary for commercial vehicles which cost more than opening capital.
create or replace function public.capitalize_business(p_business_id bigint,p_amount_cents bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  action jsonb; request_id bigint; me bigint:=private.current_citizen_id();
  citizen public.citizens%rowtype; business public.businesses%rowtype;
  payer public.accounts%rowtype; recipient public.accounts%rowtype;
  transaction_id bigint;
begin
  action:=private.start_action('capitalize_business',p_idempotency_key,15);
  if (action->>'replay')::boolean then return action->'result'; end if;
  request_id:=(action->>'request_id')::bigint;
  if p_amount_cents is null or p_amount_cents<100 or p_amount_cents>100000000 then
    raise exception 'capital contribution must be between 1 and 1,000,000 SC';
  end if;
  select * into citizen from public.citizens where id=me;
  select * into business from public.businesses where id=p_business_id and owner_citizen_id=me and status='active' and nation_id=citizen.nation_id for update;
  if business.id is null then raise exception 'active business not found or controlled by you'; end if;
  select * into payer from public.accounts where owner_citizen_id=me;
  select * into recipient from public.accounts where owner_business_id=business.id;
  perform 1 from public.accounts where id in(payer.id,recipient.id) order by id for update;
  select * into payer from public.accounts where id=payer.id;
  select * into recipient from public.accounts where id=recipient.id;
  if payer.balance_cents<p_amount_cents then raise exception 'insufficient personal funds'; end if;
  update public.accounts set balance_cents=balance_cents-p_amount_cents where id=payer.id;
  update public.accounts set balance_cents=balance_cents+p_amount_cents where id=recipient.id;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'business_capital_contribution','Owner capital contribution','business',business.id,'business-capital:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,payer.id,-p_amount_cents,payer.balance_cents-p_amount_cents),
    (transaction_id,recipient.id,p_amount_cents,recipient.balance_cents+p_amount_cents);
  return private.finish_action(request_id,jsonb_build_object('business_id',business.id,'amount_cents',p_amount_cents,'balance_cents',recipient.balance_cents+p_amount_cents));
end $$;
revoke execute on function public.capitalize_business(bigint,bigint,text) from public,anon;
grant execute on function public.capitalize_business(bigint,bigint,text) to authenticated;

alter function public.get_logistics_state() rename to get_logistics_state_base;
alter function public.get_logistics_state_base() set schema private;
revoke all on function private.get_logistics_state_base() from public,anon,authenticated;
create or replace function public.get_logistics_state()
returns jsonb language sql stable security definer set search_path='' as $$
  select private.get_logistics_state_base() || jsonb_build_object('capital_contributions_enabled',true)
$$;
revoke execute on function public.get_logistics_state() from public,anon;
grant execute on function public.get_logistics_state() to authenticated;

-- Personal deposits into a business must happen locally. Otherwise the old
-- transfer action bypasses the system-freight and player-delivery paths.
alter function public.transfer_resources_to_business(bigint,text,bigint,text) rename to transfer_resources_to_business_unscoped;
alter function public.transfer_resources_to_business_unscoped(bigint,text,bigint,text) set schema private;
revoke all on function private.transfer_resources_to_business_unscoped(bigint,text,bigint,text) from public,anon,authenticated;
create or replace function public.transfer_resources_to_business(p_business_id bigint,p_resource_code text,p_quantity bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me bigint:=private.current_citizen_id();
begin
  if not exists(select 1 from private.action_requests where user_id=auth.uid() and action_name='transfer_resources_to_business' and idempotency_key=p_idempotency_key and status='completed') then
    if not exists(select 1 from public.citizen_locations cl join public.businesses b on b.region_id=cl.current_region_id where cl.citizen_id=me and b.id=p_business_id and b.owner_citizen_id=me) then
      raise exception 'use regional freight to move resources to a business in another region';
    end if;
  end if;
  return private.transfer_resources_to_business_unscoped(p_business_id,p_resource_code,p_quantity,p_idempotency_key);
end $$;
revoke execute on function public.transfer_resources_to_business(bigint,text,bigint,text) from public,anon;
grant execute on function public.transfer_resources_to_business(bigint,text,bigint,text) to authenticated;
