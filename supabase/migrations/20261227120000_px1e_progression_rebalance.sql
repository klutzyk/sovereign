-- PX-1E: preserve ownership and balances while making early progression
-- compatible with irregular play. Paid work remains employer-funded and bounded.

update public.home_catalog set price_cents=case code
  when 'garden_cottage' then 400000
  when 'family_home' then 1400000
  when 'hilltop_villa' then 5200000
  when 'aster_mansion' then 18000000
  else price_cents end
where code in ('garden_cottage','family_home','hilltop_villa','aster_mansion');

update public.vehicle_catalog set price_cents=case code
  when 'aster_pedal_1' then 25000
  when 'wren_city_scooter' then 90000
  when 'morrow_c2' then 350000
  when 'hearthline_estate' then 850000
  else price_cents end
where code in ('aster_pedal_1','wren_city_scooter','morrow_c2','hearthline_estate');

alter table public.work_shifts drop constraint work_shifts_citizen_id_work_day_key;
alter table public.work_shifts add column shift_number smallint not null default 1
  check (shift_number between 1 and 2);
alter table public.work_shifts add constraint work_shifts_citizen_day_number_key
  unique(citizen_id,work_day,shift_number);
create index work_shifts_citizen_week_idx on public.work_shifts(citizen_id,work_day);

create or replace function private.work_allowance(p_citizen_id bigint)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'shifts_today',count(*) filter(where work_day=(now() at time zone 'UTC')::date),
    'shifts_this_week',count(*) filter(where work_day>=date_trunc('week',now() at time zone 'UTC')::date),
    'daily_limit',2,'weekly_limit',8,
    'available',count(*) filter(where work_day=(now() at time zone 'UTC')::date)<2
      and count(*) filter(where work_day>=date_trunc('week',now() at time zone 'UTC')::date)<8)
  from public.work_shifts
  where citizen_id=p_citizen_id
    and work_day>=date_trunc('week',now() at time zone 'UTC')::date
$$;

create or replace function public.work_shift(p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype;
  contract_row public.employment_contracts%rowtype; business_account public.accounts%rowtype; citizen_account public.accounts%rowtype;
  treasury public.accounts%rowtype; tax_bps integer; tax_cents bigint; net_cents bigint; transaction_id bigint;
  next_experience integer; next_level integer; promoted boolean:=false; next_wage bigint; result jsonb;
  v_day date:=(now() at time zone 'UTC')::date; v_today integer; v_week integer;
begin
  action:=private.start_action('work_shift',p_idempotency_key,5);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  select * into citizen_row from public.citizens where id=me;
  select * into contract_row from public.employment_contracts where citizen_id=me and status='active' for update;
  if contract_row.id is null then raise exception 'no active employment contract'; end if;
  select count(*) filter(where work_day=v_day),count(*) into v_today,v_week from public.work_shifts
    where citizen_id=me and work_day>=date_trunc('week',now() at time zone 'UTC')::date;
  if v_today>=2 then raise exception 'Both paid shifts for today are complete'; end if;
  if v_week>=8 then raise exception 'This week''s eight paid shifts are complete'; end if;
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
  transaction_id:=private.new_ledger_transaction(citizen_row.world_id,citizen_row.nation_id,'wage','Flexible wage settlement','employment_contract',contract_row.id,'work:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,business_account.id,-contract_row.wage_cents,business_account.balance_cents-contract_row.wage_cents),
    (transaction_id,citizen_account.id,net_cents,citizen_account.balance_cents+net_cents);
  if tax_cents>0 then insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents)
    values(transaction_id,treasury.id,tax_cents,treasury.balance_cents+tax_cents); end if;
  insert into public.work_shifts(contract_id,citizen_id,business_id,work_day,shift_number,gross_cents,tax_cents,transaction_id)
  values(contract_row.id,me,contract_row.business_id,v_day,v_today+1,contract_row.wage_cents,tax_cents,transaction_id);
  next_experience:=contract_row.experience_points+10;
  next_level:=case when next_experience>=150 then 3 when next_experience>=50 then 2 else 1 end;
  promoted:=next_level>contract_row.career_level;
  next_wage:=case when promoted then (contract_row.wage_cents*105+99)/100 else contract_row.wage_cents end;
  update public.employment_contracts set experience_points=next_experience,career_level=next_level,wage_cents=next_wage where id=contract_row.id;
  perform private.award_achievement(me,'first_salary','First payday','Earned a first employer-funded salary.','career',0);
  if promoted then perform private.award_achievement(me,'career_level_'||next_level,'Career progress','Earned a promotion through reliable work.','career',next_level); end if;
  result:=jsonb_build_object('gross_cents',contract_row.wage_cents,'tax_cents',tax_cents,'net_cents',net_cents,'transaction_id',transaction_id,
    'experience_points',next_experience,'career_level',next_level,'promoted',promoted,'next_wage_cents',next_wage,
    'shifts_today',v_today+1,'shifts_this_week',v_week+1,'daily_limit',2,'weekly_limit',8);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.get_workplace() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'professions',private.work_professions(b.business_type),'system',b.is_system_operated,
    'skills',coalesce((select jsonb_object_agg(s.profession,jsonb_build_object('craft',s.craft,'pace',s.pace)) from private.work_skills s where s.citizen_id=c.citizen_id),'{}'::jsonb),
    'paid',not coalesce((private.work_allowance(c.citizen_id)->>'available')::boolean,false),
    'shifts_today',(private.work_allowance(c.citizen_id)->>'shifts_today')::integer,
    'shifts_this_week',(private.work_allowance(c.citizen_id)->>'shifts_this_week')::integer,
    'daily_limit',2,'weekly_limit',8,
    'pay_slip',(select jsonb_build_object('gross_cents',w.gross_cents,'tax_cents',w.tax_cents,'net_cents',w.gross_cents-w.tax_cents)
      from public.work_shifts w where w.citizen_id=c.citizen_id and w.work_day=(now() at time zone 'UTC')::date order by w.shift_number desc limit 1),
    'assignment',case when a.expires_at>now() or a.receipt->>'work_day'=(now() at time zone 'UTC')::date::text then to_jsonb(a)-'citizen_id'-'contract_id' end)
  from public.employment_contracts c join public.businesses b on b.id=c.business_id
  left join private.work_assignments a on a.citizen_id=c.citizen_id and a.contract_id=c.id
  where c.citizen_id=private.current_citizen_id() and c.status='active'
$$;

create or replace function public.begin_work_assignment(p_profession text,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_action jsonb; v_me bigint:=private.current_citizen_id(); v_contract public.employment_contracts%rowtype;
  v_type text; v_advanced boolean; v_day date:=(now() at time zone 'UTC')::date; v_allowance jsonb;
begin
  v_action:=private.start_action('begin_work_assignment',p_idempotency_key,8);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  select * into v_contract from public.employment_contracts where citizen_id=v_me and status='active' for update;
  select business_type into v_type from public.businesses where id=v_contract.business_id and status='active';
  if p_profession is null or v_type is null or not (p_profession=any(private.work_professions(v_type))) then raise exception 'This assignment is unavailable under your current contract'; end if;
  v_allowance:=private.work_allowance(v_me);
  if not (v_allowance->>'available')::boolean then raise exception 'Your paid work allowance is complete'; end if;
  select coalesce(max(craft+pace),0)>=30 into v_advanced from private.work_skills where citizen_id=v_me and profession=p_profession;
  insert into private.work_assignments(citizen_id,contract_id,profession,advanced,expires_at)
    values(v_me,v_contract.id,p_profession,v_advanced,least(now()+interval '15 minutes',(v_day+1)::timestamp at time zone 'UTC'))
    on conflict (citizen_id) do update set id=gen_random_uuid(),contract_id=excluded.contract_id,profession=excluded.profession,
      advanced=excluded.advanced,expires_at=excluded.expires_at,receipt=null
    where work_assignments.expires_at<=now() or work_assignments.contract_id<>excluded.contract_id
      or work_assignments.profession<>excluded.profession or work_assignments.receipt is not null;
  return private.finish_action((v_action->>'request_id')::bigint,public.get_workplace());
end $$;

create or replace function public.register_business(p_name text,p_business_type text,p_plot_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; citizen_id bigint:=private.current_citizen_id(); citizen_row public.citizens%rowtype;
  raw_recipe public.business_recipes%rowtype; consumer_type public.consumer_business_types%rowtype; plot_row public.land_plots%rowtype;
  citizen_account public.accounts%rowtype; treasury_account public.accounts%rowtype; business_id bigint;
  business_account_id bigint; transaction_id bigint; result jsonb; display_name text; default_wage bigint;
  registration_cost constant bigint:=450000; opening_cash constant bigint:=350000;
begin
  action:=private.start_action('register_business',p_idempotency_key,5);
  if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if citizen_id is null then raise exception 'complete citizen onboarding first'; end if;
  if char_length(trim(p_name))<3 or char_length(trim(p_name))>80 then raise exception 'business name must be 3 to 80 characters'; end if;
  select * into citizen_row from public.citizens where id=citizen_id;
  select * into raw_recipe from public.business_recipes where business_type=p_business_type;
  if raw_recipe.business_type is not null then display_name:=raw_recipe.display_name; default_wage:=raw_recipe.default_wage_cents;
  else select * into consumer_type from public.consumer_business_types where business_type=p_business_type;
    if consumer_type.business_type is null then raise exception 'unsupported business type'; end if;
    display_name:=consumer_type.display_name; default_wage:=consumer_type.default_wage_cents; end if;
  if p_plot_id is null then select * into plot_row from public.land_plots lp where lp.nation_id=citizen_row.nation_id and not lp.public_trust
    and lp.owner_citizen_id is null and not exists(select 1 from public.businesses b where b.plot_id=lp.id) order by lp.price_cents,lp.id for update skip locked limit 1;
  else select * into plot_row from public.land_plots lp where lp.id=p_plot_id and lp.nation_id=citizen_row.nation_id for update; end if;
  if plot_row.id is null or plot_row.public_trust or plot_row.owner_citizen_id is not null or exists(select 1 from public.businesses b where b.plot_id=plot_row.id) then raise exception 'plot is not available'; end if;
  select * into citizen_account from public.accounts where owner_citizen_id=citizen_id for update;
  select * into treasury_account from public.accounts where nation_id=citizen_row.nation_id and account_type='treasury' for update;
  if citizen_account.balance_cents<registration_cost then raise exception 'insufficient funds'; end if;
  insert into public.businesses(nation_id,owner_citizen_id,plot_id,name,business_type,wage_cents) values(citizen_row.nation_id,citizen_id,plot_row.id,trim(p_name),p_business_type,default_wage) returning id into business_id;
  update public.land_plots set owner_citizen_id=citizen_id where id=plot_row.id;
  insert into public.accounts(owner_business_id,account_type,balance_cents) values(business_id,'business',opening_cash) returning id into business_account_id;
  insert into public.inventories(owner_business_id,resource_id) select business_id,id from public.resources;
  update public.accounts set balance_cents=balance_cents-registration_cost where id=citizen_account.id;
  update public.accounts set balance_cents=balance_cents+(registration_cost-opening_cash) where id=treasury_account.id;
  transaction_id:=private.new_ledger_transaction(citizen_row.world_id,citizen_row.nation_id,'business_registration','Registered '||trim(p_name),'business',business_id,'register:'||p_idempotency_key);
  insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents) values
    (transaction_id,citizen_account.id,-registration_cost,citizen_account.balance_cents-registration_cost),(transaction_id,business_account_id,opening_cash,opening_cash),
    (transaction_id,treasury_account.id,registration_cost-opening_cash,treasury_account.balance_cents+registration_cost-opening_cash);
  insert into public.world_events(world_id,nation_id,event_type,category,headline,body,metadata) values(citizen_row.world_id,citizen_row.nation_id,'business_founded','economy',trim(p_name)||' opens',trim(p_name)||' is a real player-owned '||display_name||'.',jsonb_build_object('business_id',business_id,'citizen_id',citizen_id));
  perform private.award_achievement(citizen_id,'first_business','Independent spirit','Established a first player-run business.','business',0);
  result:=jsonb_build_object('business_id',business_id,'plot_id',plot_row.id,'opening_cash_cents',opening_cash,'registration_cost_cents',registration_cost);
  return private.finish_action(request_id,result);
end $$;

revoke execute on function private.work_allowance(bigint) from public,anon,authenticated;
revoke execute on function public.work_shift(text),public.get_workplace(),public.begin_work_assignment(text,text),public.register_business(text,text,bigint,text) from public,anon;
grant execute on function public.work_shift(text),public.get_workplace(),public.begin_work_assignment(text,text),public.register_business(text,text,bigint,text) to authenticated;
