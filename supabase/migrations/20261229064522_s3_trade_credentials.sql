-- Career evidence is recorded only alongside an employer-funded assignment.
alter table private.work_assignments add column brief text check (brief in ('care','pace'));

create table private.career_evidence (
  citizen_id bigint not null references public.citizens(id) on delete cascade,
  profession text not null check (profession in ('farm','wood','retail')),
  brief text not null check (brief in ('care','pace')),
  shift_id bigint not null unique references public.work_shifts(id) on delete restrict,
  work_day date not null,
  primary key (citizen_id,profession,brief),
  unique (citizen_id,profession,work_day)
);
alter table private.career_evidence enable row level security;
revoke all on private.career_evidence from public,anon,authenticated;

create function private.career_briefs()
returns table(profession text,credential text,brief text,title text,instruction text)
language sql immutable set search_path='' as $$
  values
    ('farm','Field Steward','care','Save the seed bed','Water at least two beds and save at least one seed bed.'),
    ('farm','Field Steward','pace','Bring in the harvest','Harvest three rows before the end of the shift.'),
    ('wood','Certified Joiner','care','Finish to measure','Measure first and sand the edges last.'),
    ('wood','Certified Joiner','pace','Keep the bench moving','Saw first to get the rough cuts underway, then sand last.'),
    ('retail','Market Specialist','care','Pack the fragile order','Pack two fragile jars and use at least one protective wrap.'),
    ('retail','Market Specialist','pace','Clear the pickup shelf','Fill all three spaces, including two dry parcels.')
$$;

create function private.career_portfolio(p_citizen bigint) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_object_agg(track.profession,jsonb_build_object(
    'title',track.credential,'qualified',track.qualified,
    'public_award_id',case when coalesce(s.show_recognition,true) then r.id::text end,
    'briefs',track.briefs))
  from (
    select b.profession,b.credential,count(e.shift_id)=2 as qualified,jsonb_agg(jsonb_build_object(
      'id',b.brief,'title',b.title,'instruction',b.instruction,'completed_on',e.work_day,
      'ready_on',case when e.work_day is null and exists (
        select 1 from private.career_evidence today where today.citizen_id=p_citizen
          and today.profession=b.profession and today.work_day=(now() at time zone 'UTC')::date
      ) then (now() at time zone 'UTC')::date+1 end) order by b.brief) as briefs
    from private.career_briefs() b left join private.career_evidence e
      on e.citizen_id=p_citizen and e.profession=b.profession and e.brief=b.brief
    group by b.profession,b.credential
  ) track left join private.recognition r
    on r.citizen_id=p_citizen and r.code='career_credential_'||track.profession
  left join private.s1_profile_settings s on s.citizen_id=p_citizen
$$;

create or replace function public.get_workplace() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'professions',private.work_professions(b.business_type),'system',b.is_system_operated,
    'skills',coalesce((select jsonb_object_agg(s.profession,jsonb_build_object('craft',s.craft,'pace',s.pace))
      from private.work_skills s where s.citizen_id=me.id),'{}'::jsonb),
    'paid',not (allowance.data->>'available')::boolean,
    'shifts_today',allowance.data->'shifts_today','shifts_this_week',allowance.data->'shifts_this_week',
    'daily_limit',allowance.data->'daily_limit','weekly_limit',allowance.data->'weekly_limit',
    'pay_slip',(select jsonb_build_object('gross_cents',w.gross_cents,'tax_cents',w.tax_cents,'net_cents',w.gross_cents-w.tax_cents)
      from public.work_shifts w where w.citizen_id=me.id and w.work_day=(now() at time zone 'UTC')::date
      order by w.shift_number desc limit 1),
    'assignment',case when a.expires_at>now() or a.receipt->>'work_day'=(now() at time zone 'UTC')::date::text
      then to_jsonb(a)-'citizen_id'-'contract_id' end,
    'career',private.career_portfolio(me.id))
  from (select private.current_citizen_id() id) me
  cross join lateral (select private.work_allowance(me.id) data) allowance
  left join public.employment_contracts c on c.citizen_id=me.id and c.status='active'
  left join public.businesses b on b.id=c.business_id and b.status='active'
  left join private.work_assignments a on a.citizen_id=me.id and a.contract_id=c.id
  where me.id is not null
$$;

create function private.open_work_assignment(p_profession text,p_brief text,p_idempotency_key text) returns jsonb
language plpgsql set search_path='' as $$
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
  if not (private.work_allowance(v_me)->>'available')::boolean then
    raise exception 'Your paid work allowance is complete';
  end if;
  if p_brief is not null then
    if p_brief not in ('care','pace') then raise exception 'Unknown career brief'; end if;
    if exists(select 1 from private.career_evidence where citizen_id=v_me and profession=p_profession and brief=p_brief) then
      raise exception 'You already completed this brief';
    end if;
    if exists(select 1 from private.career_evidence where citizen_id=v_me and profession=p_profession and work_day=v_day) then
      raise exception 'This trade has a credited brief today. The next brief opens on the next UTC day';
    end if;
  end if;
  select coalesce(max(craft+pace),0)>=30 into v_advanced
    from private.work_skills where citizen_id=v_me and profession=p_profession;
  v_advanced:=v_advanced or (select count(*)=2 from private.career_evidence
    where citizen_id=v_me and profession=p_profession);
  insert into private.work_assignments(citizen_id,contract_id,profession,brief,advanced,expires_at)
    values(v_me,v_contract.id,p_profession,p_brief,v_advanced,
      least(now()+interval '15 minutes',(v_day+1)::timestamp at time zone 'UTC'))
  on conflict (citizen_id) do update set id=gen_random_uuid(),contract_id=excluded.contract_id,
    profession=excluded.profession,brief=excluded.brief,advanced=excluded.advanced,expires_at=excluded.expires_at,receipt=null
  where work_assignments.expires_at<=now() or work_assignments.contract_id<>excluded.contract_id
    or work_assignments.profession<>excluded.profession or work_assignments.brief is distinct from excluded.brief
    or work_assignments.receipt is not null;
  return private.finish_action((v_action->>'request_id')::bigint,public.get_workplace());
end $$;

create or replace function public.begin_work_assignment(p_profession text,p_idempotency_key text) returns jsonb
language sql security definer set search_path='' as $$
  select private.open_work_assignment(p_profession,null,p_idempotency_key)
$$;

create function public.begin_career_assignment(p_profession text,p_brief text,p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if p_brief is null then raise exception 'Choose a career brief'; end if;
  return private.open_work_assignment(p_profession,p_brief,p_idempotency_key);
end $$;

create function private.credit_career_brief(p_session private.work_assignments,p_plan integer[],p_transaction bigint)
returns text language plpgsql set search_path='' as $$
declare
  v_met boolean; v_shift public.work_shifts%rowtype; v_title text;
begin
  select case p_session.profession
    when 'farm' then case p_session.brief when 'care' then p_plan[2]>=2 and p_plan[3]>=1 else p_plan[1]=3 end
    when 'wood' then p_plan[3]=2 and p_plan[1]=(case p_session.brief when 'care' then 0 else 1 end)
    when 'retail' then case p_session.brief when 'care' then p_plan[1]=2 and p_plan[3]>=1
      else p_plan[2]=2 and p_plan[1]+p_plan[2]=3 end
  end into v_met;
  if v_met is not true then return 'missed'; end if;

  select * into strict v_shift from public.work_shifts where transaction_id=p_transaction
    and citizen_id=p_session.citizen_id and contract_id=p_session.contract_id;
  insert into private.career_evidence(citizen_id,profession,brief,shift_id,work_day)
    values(v_shift.citizen_id,p_session.profession,p_session.brief,v_shift.id,v_shift.work_day);
  if (select count(*) from private.career_evidence where citizen_id=v_shift.citizen_id and profession=p_session.profession)<2 then
    return 'credited';
  end if;

  select credential into strict v_title from private.career_briefs()
    where profession=p_session.profession and brief=p_session.brief;
  perform private.s1_award(v_shift.citizen_id,'career_credential_'||p_session.profession,'career',v_title,
    'Earned a trade credential by meeting two distinct paid assignment briefs on separate UTC days.',v_shift.created_at,
    not exists(select 1 from private.recognition where citizen_id=v_shift.citizen_id and code like 'career\_credential\_%'));
  return 'qualified';
end $$;

revoke all on function private.career_briefs(),private.career_portfolio(bigint),
  private.open_work_assignment(text,text,text),private.credit_career_brief(private.work_assignments,integer[],bigint),
  public.begin_career_assignment(text,text,text) from public,anon,authenticated;
grant execute on function public.begin_career_assignment(text,text,text) to authenticated;

-- Standard and interactive payroll enter the same caller lock before taking
-- rate-limit or contract locks. This keeps the nested wage call in lock order.
create function private.lock_work_payroll(p_citizen bigint) returns void
language sql strict set search_path='' as $$
  select pg_advisory_xact_lock(hashtextextended('work-payroll:'||p_citizen,0))
$$;

alter function public.work_shift(text) set schema private;
revoke all on function private.work_shift(text),private.lock_work_payroll(bigint) from public,anon,authenticated;

create function public.work_shift(p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform private.lock_work_payroll(private.current_citizen_id());
  return private.work_shift(p_idempotency_key);
end $$;
revoke all on function public.work_shift(text) from public,anon,authenticated;
grant execute on function public.work_shift(text) to authenticated;

create or replace function public.finish_work_assignment(p_assignment_id uuid,p_plan integer[],p_idempotency_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_action jsonb; v_me bigint:=private.current_citizen_id(); v_contract bigint; v_type text;
  v_session private.work_assignments%rowtype; v_first integer; v_second integer; v_third integer;
  v_craft integer; v_pace integer; v_skill private.work_skills%rowtype; v_pay jsonb;
begin
  perform private.lock_work_payroll(v_me);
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
  v_pay:=private.work_shift(gen_random_uuid()::text);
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
  if v_session.brief is not null then
    v_pay:=v_pay||jsonb_build_object('brief_result',
      private.credit_career_brief(v_session,p_plan,(v_pay->>'transaction_id')::bigint));
  end if;
  update private.work_assignments set receipt=v_pay where citizen_id=v_me;
  return private.finish_action((v_action->>'request_id')::bigint,v_pay);
end $$;
