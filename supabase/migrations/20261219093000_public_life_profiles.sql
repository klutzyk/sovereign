-- Fixed public lifestyle projection. Financial details and private purchase
-- records never leave the caller-independent definer boundary.
create or replace function public.get_public_life_profile(p_citizen_id bigint)
returns jsonb language plpgsql security definer set search_path='' stable as $$
declare viewer bigint:=private.current_citizen_id(); result jsonb;
begin
  if viewer is null then raise exception 'authentication required'; end if;
  select jsonb_build_object(
    'citizen_id',c.id,
    'display_name',cp.display_name,
    'avatar_style',cp.avatar_style,
    'primary_home',(select jsonb_build_object('name',hc.name,'location',hc.location,'visual_style',hc.visual_style,'prestige',hc.prestige) from public.citizen_homes ch join public.home_catalog hc on hc.id=ch.home_catalog_id where ch.citizen_id=c.id and ch.is_primary),
    'possessions',case when cp.show_possessions_publicly then (select coalesce(jsonb_agg(jsonb_build_object('name',pc.name,'category',pc.category,'visual_style',pc.visual_style,'prestige',pc.prestige) order by owned.acquired_at desc),'[]'::jsonb) from public.citizen_possessions owned join public.possession_catalog pc on pc.id=owned.possession_catalog_id where owned.citizen_id=c.id) else null end,
    'collection_is_public',cp.show_possessions_publicly
  ) into result
  from public.citizens c join public.citizen_profiles cp on cp.citizen_id=c.id
  where c.id=p_citizen_id and c.status='active';
  if result is null then raise exception 'citizen is unavailable'; end if;
  return result;
end $$;

revoke execute on function public.get_public_life_profile(bigint) from public,anon;
grant execute on function public.get_public_life_profile(bigint) to authenticated;
