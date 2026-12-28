
-- Small, caller-filtered index of places and actions backed by live player records.
create function public.get_town_discovery() returns jsonb
language sql stable security definer set search_path='' as $$
  with viewer as (
    select id,nation_id,world_id from public.citizens where id=private.current_citizen_id()
  ), peers as (
    select p.citizen_id,p.display_name,p.home_access,p.show_possessions_publicly
    from viewer v
    join public.citizens c on c.world_id=v.world_id and c.nation_id=v.nation_id and c.status='active'
    join public.citizen_profiles p on p.citizen_id=c.id
    where c.id<>v.id and private.fish_peer(v.id,c.id)
  ), enterprises as (
    select b.*,p.display_name from peers p join public.businesses b on b.owner_citizen_id=p.citizen_id
    where b.status='active' and not b.is_system_operated
  ), activities as (
    select 'enterprise' as kind,b.id,b.owner_citizen_id as citizen_id,b.region_id,b.display_name,
      b.name::text as title,b.created_at as happened_at
    from enterprises b where b.created_at >= now()-interval '30 days'
    union all
    select 'shop',l.id,b.owner_citizen_id,b.region_id,b.display_name,pc.name::text,l.created_at
    from enterprises b join public.shop_listings l on l.business_id=b.id
    join public.possession_catalog pc on pc.id=l.possession_catalog_id
    where l.status='open' and l.remaining_quantity>0
    union all
    select 'work',b.id,b.owner_citizen_id,b.region_id,b.display_name,b.name::text,b.updated_at
    from enterprises b where b.job_slots>(select count(*) from public.employment_contracts e where e.business_id=b.id and e.status='active')
    union all
    select 'home',p.citizen_id,p.citizen_id,null,p.display_name,'Furnished home',max(f.placed_at)
    from peers p join public.home_furnishings f on f.citizen_home_id=private.primary_room(p.citizen_id) and f.placed_by_citizen_id=p.citizen_id
    cross join viewer v
    where (p.home_access='public' or (p.home_access='friends' and private.are_friends(v.id,p.citizen_id)))
    group by p.citizen_id,p.display_name
    union all
    select 'collection',p.citizen_id,p.citizen_id,null,p.display_name,a.title,a.awarded_at
    from peers p join public.citizen_achievements a on a.citizen_id=p.citizen_id
    where a.awarded_at>=now()-interval '30 days' and
      ((p.show_possessions_publicly and a.achievement_code like 'collection\_%')
      or (a.achievement_code like 'fishing\_region\_%' and exists(
        select 1 from private.fishing_preferences fp where fp.citizen_id=p.citizen_id and fp.show_collection_publicly)))
    union all
    select 'event',e.id,p.citizen_id,e.region_id,p.display_name,e.title,e.created_at
    from peers p join public.community_events e on e.organiser_citizen_id=p.citizen_id
    where e.status in('scheduled','open') and e.ends_at>now()
    union all
    select 'transport',s.id,b.owner_citizen_id,b.region_id,b.display_name,b.name::text,s.updated_at
    from enterprises b join public.logistics_services s on s.business_id=b.id
    where s.advertised and exists(select 1 from public.business_vehicles cv where cv.business_id=b.id and cv.is_active)
  ), ranked as (
    select *,row_number() over(partition by kind order by happened_at desc,id desc) as kind_rank from activities
  )
  select coalesce(jsonb_agg(to_jsonb(a)-'kind_rank' order by kind_rank,happened_at desc,id desc),'[]'::jsonb)
  from (select * from ranked where kind_rank<=2 order by kind_rank,happened_at desc,id desc limit 10) a
$$;
revoke all on function public.get_town_discovery() from public,anon,authenticated;
grant execute on function public.get_town_discovery() to authenticated;
