-- Optional early settlement uses the same locked accounts and weekly obligation
-- record as scheduled rent processing. This gives tenants a clear way to avoid
-- a missed payment while keeping Cron authoritative for unattended settlement.
create or replace function public.pay_rent(p_agreement_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); agreement public.rental_agreements%rowtype; tenant public.accounts%rowtype; landlord public.accounts%rowtype; citizen public.citizens%rowtype; transaction_id bigint; result jsonb;
begin
  action:=private.start_action('pay_rent',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into agreement from public.rental_agreements where id=p_agreement_id for update; if agreement.id is null or agreement.tenant_citizen_id<>me or agreement.status not in ('active','delinquent') then raise exception 'active rental obligation not found'; end if;
  if exists(select 1 from public.rental_payments where agreement_id=agreement.id and due_at=agreement.next_due_at) then raise exception 'this rental obligation is already settled'; end if;
  select * into tenant from public.accounts where owner_citizen_id=me; select * into landlord from public.accounts where owner_citizen_id=agreement.landlord_citizen_id; perform 1 from public.accounts where id in(tenant.id,landlord.id) order by id for update; select * into tenant from public.accounts where id=tenant.id; select * into landlord from public.accounts where id=landlord.id;
  if tenant.balance_cents<agreement.weekly_rent_cents then raise exception 'insufficient funds for the upcoming rent'; end if;
  select * into citizen from public.citizens where id=me; update public.accounts set balance_cents=balance_cents-agreement.weekly_rent_cents where id=tenant.id; update public.accounts set balance_cents=balance_cents+agreement.weekly_rent_cents where id=landlord.id;
  transaction_id:=private.new_ledger_transaction(citizen.world_id,citizen.nation_id,'rental_payment','Weekly rent paid early','rental_agreement',agreement.id,'rent-manual:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values(transaction_id,tenant.id,-agreement.weekly_rent_cents,tenant.balance_cents-agreement.weekly_rent_cents),(transaction_id,landlord.id,agreement.weekly_rent_cents,landlord.balance_cents+agreement.weekly_rent_cents);
  insert into public.rental_payments(agreement_id,due_at,amount_cents,status,transaction_id) values(agreement.id,agreement.next_due_at,agreement.weekly_rent_cents,'paid',transaction_id);
  update public.rental_agreements set status='active',missed_attempts=0,next_due_at=agreement.next_due_at+interval '7 days' where id=agreement.id;
  perform private.award_achievement(me,'first_rent_payment','Rent Paid','Made a first legitimate rental payment.','lifestyle',agreement.id); perform private.award_achievement(agreement.landlord_citizen_id,'first_rental_income','A Paying Tenant','Received a first legitimate rental payment.','business',agreement.id);
  result:=jsonb_build_object('agreement_id',agreement.id,'amount_cents',agreement.weekly_rent_cents,'transaction_id',transaction_id,'next_due_at',agreement.next_due_at+interval '7 days'); return private.finish_action(request_id,result);
end $$;

revoke execute on function public.pay_rent(bigint,text) from public,anon;
grant execute on function public.pay_rent(bigint,text) to authenticated;
