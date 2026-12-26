-- Payroll, taxation and production retain their existing settlement paths.
create table private.work_skills (
  citizen_id bigint references public.citizens(id) on delete cascade,
  profession text check (profession in ('farm','wood','retail')),
  craft integer not null check (craft between 0 and 100),
  pace integer not null check (pace between 0 and 100),
  primary key (citizen_id,profession)
);

create table private.work_assignments (
  citizen_id bigint primary key references public.citizens(id) on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  contract_id bigint not null references public.employment_contracts(id) on delete cascade,
  profession text not null check (profession in ('farm','wood','retail')),
  advanced boolean not null,
  expires_at timestamptz not null,
  receipt jsonb
);
create index work_assignments_contract_idx on private.work_assignments(contract_id);
alter table private.work_skills enable row level security;
alter table private.work_assignments enable row level security;
revoke all on private.work_skills, private.work_assignments from public, anon, authenticated;

create function private.work_professions(p_business_type text) returns text[]
language sql immutable set search_path='' as $$
  select case
    when p_business_type='public_works' then array['farm','wood','retail']
    when p_business_type in ('farm','fibre_farm') then array['farm']
    when p_business_type in ('timber','furniture_maker') then array['wood']
    when p_business_type in ('clothier','decorator','retail') then array['retail']
    else array[]::text[] end
$$;

create function public.get_workplace() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'professions',private.work_professions(b.business_type),
    'system',b.is_system_operated,
    'skills',coalesce((select jsonb_object_agg(s.profession,jsonb_build_object('craft',s.craft,'pace',s.pace))
      from private.work_skills s where s.citizen_id=c.citizen_id),'{}'::jsonb),
    'paid',exists(select 1 from public.work_shifts w where w.citizen_id=c.citizen_id and w.work_day=(now() at time zone 'UTC')::date),
    'pay_slip',(select jsonb_build_object('gross_cents',w.gross_cents,'tax_cents',w.tax_cents,
      'net_cents',w.gross_cents-w.tax_cents)
      from public.work_shifts w where w.citizen_id=c.citizen_id and w.work_day=(now() at time zone 'UTC')::date),
    'assignment',case when a.expires_at>now() or a.receipt->>'work_day'=(now() at time zone 'UTC')::date::text
      then to_jsonb(a)-'citizen_id'-'contract_id' end
  )
  from public.employment_contracts c join public.businesses b on b.id=c.business_id
  left join private.work_assignments a on a.citizen_id=c.citizen_id and a.contract_id=c.id
  where c.citizen_id=private.current_citizen_id() and c.status='active'
$$;

create function public.begin_work_assignment(p_profession text,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_action jsonb; v_me bigint:=private.current_citizen_id();
  v_contract public.employment_contracts%rowtype; v_type text; v_advanced boolean;
  v_day date:=(now() at time zone 'UTC')::date;
begin
  v_action:=private.start_action('begin_work_assignment',p_idempotency_key,8);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  select * into v_contract from public.employment_contracts where citizen_id=v_me and status='active' for update;
  select business_type into v_type from public.businesses where id=v_contract.business_id and status='active';
  if p_profession is null or v_type is null or not (p_profession=any(private.work_professions(v_type))) then
    raise exception 'This assignment is unavailable under your current contract';
  end if;
  if exists(select 1 from public.work_shifts where citizen_id=v_me and work_day=v_day) then
    raise exception 'Your shift for today is already paid';
  end if;
  select coalesce(max(craft+pace),0)>=30 into v_advanced
    from private.work_skills where citizen_id=v_me and profession=p_profession;
  insert into private.work_assignments(citizen_id,contract_id,profession,advanced,expires_at)
    values(v_me,v_contract.id,p_profession,v_advanced,least(now()+interval '15 minutes',(v_day+1)::timestamp at time zone 'UTC'))
    on conflict (citizen_id) do update set id=gen_random_uuid(),contract_id=excluded.contract_id,
      profession=excluded.profession,advanced=excluded.advanced,expires_at=excluded.expires_at,receipt=null
    where work_assignments.expires_at<=now() or work_assignments.contract_id<>excluded.contract_id
      or work_assignments.profession<>excluded.profession;
  return private.finish_action((v_action->>'request_id')::bigint,public.get_workplace());
end $$;

create function public.finish_work_assignment(p_assignment_id uuid,p_plan integer[],p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_action jsonb; v_me bigint:=private.current_citizen_id(); v_contract bigint; v_type text;
  v_session private.work_assignments%rowtype; v_first integer; v_second integer; v_third integer;
  v_craft integer; v_pace integer; v_skill private.work_skills%rowtype; v_pay jsonb;
begin
  v_action:=private.start_action('finish_work_assignment',p_idempotency_key,8);
  if (v_action->>'replay')::boolean then return v_action->'result'; end if;
  select id into v_contract from public.employment_contracts where citizen_id=v_me and status='active' for update;
  select * into v_session from private.work_assignments where citizen_id=v_me and id=p_assignment_id for update;
  if v_session.id is null then raise exception 'Assignment unavailable'; end if;
  if v_session.receipt is not null then
    return private.finish_action((v_action->>'request_id')::bigint,v_session.receipt);
  end if;
  if v_contract is distinct from v_session.contract_id or v_session.expires_at<=clock_timestamp() then
    raise exception 'Your assignment expired or your contract changed';
  end if;
  select b.business_type into v_type from public.businesses b
    join public.employment_contracts c on c.business_id=b.id where c.id=v_contract and b.status='active';
  if v_type is null or not (v_session.profession=any(private.work_professions(v_type))) then
    raise exception 'This workplace is unavailable';
  end if;
  if array_ndims(p_plan) is distinct from 1 or array_lower(p_plan,1) is distinct from 1
    or cardinality(p_plan)<>3 or array_position(p_plan,null) is not null
    or not p_plan <@ array[0,1,2,3] then raise exception 'Invalid work plan'; end if;
  v_first:=p_plan[1]; v_second:=p_plan[2]; v_third:=p_plan[3];
  case v_session.profession
    when 'farm' then
      if v_first+v_second+v_third<>4 or v_third>(case when v_session.advanced then 2 else 1 end) then
        raise exception 'Allocate four effort within the task limits';
      end if;
      v_craft:=2*v_second+3*v_third;
      v_pace:=2*v_first;
    when 'wood' then
      if v_first=v_second or v_first=v_third or v_second=v_third or (not v_session.advanced and 3=any(p_plan)) then
        raise exception 'Choose three distinct available bench steps';
      end if;
      v_craft:=(case when v_third=2 then 4 else 1 end)
        +(case when v_first=0 then 2 else 0 end)+(case when 3=any(p_plan) then 3 else 0 end);
      v_pace:=case v_first when 1 then 8 when 0 then 6 else 4 end;
    when 'retail' then
      if v_first>2 or v_second>2 or v_first+v_second not between 1 and 3 or v_third>v_first+v_second
        or v_third>(case when v_session.advanced then 2 else 1 end) then raise exception 'Order exceeds the drill stock or wrap allowance'; end if;
      v_craft:=2*v_first+2*v_third;
      v_pace:=v_first+3*v_second-v_third;
  end case;
  v_pay:=public.work_shift(gen_random_uuid()::text);
  insert into private.work_skills as s(citizen_id,profession,craft,pace)
    values(v_me,v_session.profession,v_craft,v_pace)
    on conflict (citizen_id,profession) do update set craft=least(100,s.craft+excluded.craft),
      pace=least(100,s.pace+excluded.pace) returning * into v_skill;
  if v_skill.craft+v_skill.pace>=30 then
    perform private.award_achievement(v_me,'work_specialist_'||v_session.profession,
      'Workplace specialist','Unlocked an advanced workplace option.','career',0);
  end if;
  v_pay:=v_pay||jsonb_build_object('plan',p_plan,'work_day',(now() at time zone 'UTC')::date,
    'craft',v_skill.craft,'pace',v_skill.pace);
  update private.work_assignments set receipt=v_pay where citizen_id=v_me;
  return private.finish_action((v_action->>'request_id')::bigint,v_pay);
end $$;

revoke execute on function private.work_professions(text),public.get_workplace(),
  public.begin_work_assignment(text,text),public.finish_work_assignment(uuid,integer[],text) from public,anon,authenticated;
grant execute on function public.get_workplace(),public.begin_work_assignment(text,text),
  public.finish_work_assignment(uuid,integer[],text) to authenticated;
