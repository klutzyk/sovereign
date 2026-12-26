-- PX-1A: structured, cosmetic-only character identity and changeable aspirations.
alter table public.citizen_profiles
  add column skin_tone text not null default 'warm',
  add column hairstyle text not null default 'waves',
  add column hair_colour text not null default 'umber',
  add column facial_appearance text not null default 'soft',
  add column outfit text not null default 'teal',
  add column accessory text not null default 'none',
  add column background text not null default 'sun',
  add column aspiration text not null default 'home',
  add constraint citizen_profiles_skin_tone_check check (skin_tone in ('light','warm','deep','dark')),
  add constraint citizen_profiles_hairstyle_check check (hairstyle in ('crop','waves','coils','bob')),
  add constraint citizen_profiles_hair_colour_check check (hair_colour in ('umber','black','copper','silver')),
  add constraint citizen_profiles_facial_appearance_check check (facial_appearance in ('soft','bright','freckled','serene')),
  add constraint citizen_profiles_outfit_check check (outfit in ('teal','gold','red','blue')),
  add constraint citizen_profiles_accessory_check check (accessory in ('none','glasses','scarf')),
  add constraint citizen_profiles_background_check check (background in ('sun','sky','leaf','lilac')),
  add constraint citizen_profiles_aspiration_check check (aspiration in ('home','business','explore','friends','collect','influence'));

create or replace function public.update_character_profile(
  p_display_name text,
  p_biography text,
  p_skin_tone text,
  p_hairstyle text,
  p_hair_colour text,
  p_facial_appearance text,
  p_outfit text,
  p_accessory text,
  p_background text,
  p_aspiration text,
  p_show_possessions_publicly boolean,
  p_onboarding_dismissed boolean,
  p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('update_character_profile',p_idempotency_key,10);
  if (action->>'replay')::boolean then return action->'result'; end if;
  request_id:=(action->>'request_id')::bigint;
  if me is null then raise exception 'complete citizen onboarding first'; end if;
  if char_length(trim(coalesce(p_display_name,''))) not between 3 and 32
    or coalesce(p_display_name,'') ~ '[<>]'
    or char_length(trim(coalesce(p_biography,''))) > 500
    or coalesce(p_biography,'') ~ '[<>]'
    or p_skin_tone not in ('light','warm','deep','dark')
    or p_hairstyle not in ('crop','waves','coils','bob')
    or p_hair_colour not in ('umber','black','copper','silver')
    or p_facial_appearance not in ('soft','bright','freckled','serene')
    or p_outfit not in ('teal','gold','red','blue')
    or p_accessory not in ('none','glasses','scarf')
    or p_background not in ('sun','sky','leaf','lilac')
    or p_aspiration not in ('home','business','explore','friends','collect','influence') then
    raise exception 'character profile details are invalid';
  end if;
  update public.citizen_profiles set
    display_name=trim(p_display_name), biography=trim(coalesce(p_biography,'')),
    skin_tone=p_skin_tone, hairstyle=p_hairstyle, hair_colour=p_hair_colour,
    facial_appearance=p_facial_appearance, outfit=p_outfit, accessory=p_accessory,
    background=p_background, aspiration=p_aspiration,
    show_possessions_publicly=coalesce(p_show_possessions_publicly,true),
    onboarding_dismissed=coalesce(p_onboarding_dismissed,false), updated_at=now()
  where citizen_id=me;
  result:=jsonb_build_object('citizen_id',me,'aspiration',p_aspiration,'updated',true);
  return private.finish_action(request_id,result);
end $$;

create or replace function public.onboard_citizen_with_profile(
  p_username text,
  p_display_name text,
  p_biography text,
  p_skin_tone text,
  p_hairstyle text,
  p_hair_colour text,
  p_facial_appearance text,
  p_outfit text,
  p_accessory text,
  p_background text,
  p_aspiration text,
  p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; result jsonb;
begin
  action:=private.start_action('onboard_citizen_with_profile',p_idempotency_key,5);
  if (action->>'replay')::boolean then return action->'result'; end if;
  request_id:=(action->>'request_id')::bigint;
  result:=public.onboard_citizen(p_username,p_idempotency_key||':citizen');
  perform public.update_character_profile(
    p_display_name,p_biography,p_skin_tone,p_hairstyle,p_hair_colour,
    p_facial_appearance,p_outfit,p_accessory,p_background,p_aspiration,
    true,false,p_idempotency_key||':profile'
  );
  return private.finish_action(request_id,result||jsonb_build_object('profile_saved',true));
end $$;

-- Keep the mature projections intact and overlay the new bounded profile fields.
alter function public.get_life_state() rename to get_life_state_px0;
create function public.get_life_state()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me bigint:=private.current_citizen_id(); result jsonb; identity jsonb;
begin
  result:=public.get_life_state_px0();
  select jsonb_build_object(
    'skin_tone',skin_tone,'hairstyle',hairstyle,'hair_colour',hair_colour,
    'facial_appearance',facial_appearance,'outfit',outfit,'accessory',accessory,
    'background',background,'aspiration',aspiration
  ) into identity from public.citizen_profiles where citizen_id=me;
  return jsonb_set(result,'{profile}',coalesce(result->'profile','{}'::jsonb)||coalesce(identity,'{}'::jsonb));
end $$;

alter function public.get_public_life_profile(bigint) rename to get_public_life_profile_px0;
create function public.get_public_life_profile(p_citizen_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; identity jsonb;
begin
  result:=public.get_public_life_profile_px0(p_citizen_id);
  select jsonb_build_object(
    'skin_tone',skin_tone,'hairstyle',hairstyle,'hair_colour',hair_colour,
    'facial_appearance',facial_appearance,'outfit',outfit,'accessory',accessory,
    'background',background,'aspiration',aspiration
  ) into identity from public.citizen_profiles where citizen_id=p_citizen_id;
  return result||coalesce(identity,'{}'::jsonb);
end $$;

revoke execute on function public.update_character_profile(text,text,text,text,text,text,text,text,text,text,boolean,boolean,text), public.onboard_citizen_with_profile(text,text,text,text,text,text,text,text,text,text,text,text), public.get_life_state(), public.get_public_life_profile(bigint), public.get_life_state_px0(), public.get_public_life_profile_px0(bigint) from public,anon;
revoke execute on function public.get_life_state_px0(), public.get_public_life_profile_px0(bigint) from authenticated;
grant execute on function public.update_character_profile(text,text,text,text,text,text,text,text,text,text,boolean,boolean,text), public.onboard_citizen_with_profile(text,text,text,text,text,text,text,text,text,text,text,text), public.get_life_state(), public.get_public_life_profile(bigint) to authenticated;

comment on function public.update_character_profile(text,text,text,text,text,text,text,text,text,text,boolean,boolean,text) is 'Authoritative cosmetic identity and freely changeable aspiration update. No economic outcome is derived from these fields.';
comment on function public.onboard_citizen_with_profile(text,text,text,text,text,text,text,text,text,text,text,text) is 'Atomically creates a citizen through the established founding flow and saves validated non-economic preview preferences.';
