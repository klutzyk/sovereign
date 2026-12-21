-- Avoid transient unique-index collisions when changing between owned homes.
create or replace function public.set_primary_residence(p_residence_type text,p_residence_id bigint,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare action jsonb; request_id bigint; me bigint:=private.current_citizen_id(); result jsonb;
begin
  action:=private.start_action('set_primary_residence',p_idempotency_key,20); if (action->>'replay')::boolean then return action->'result'; end if; request_id:=(action->>'request_id')::bigint;
  if p_residence_type='owned' then
    if not exists(select 1 from public.citizen_homes where id=p_residence_id and citizen_id=me) then raise exception 'owned residence not found'; end if;
    update public.rental_agreements set is_primary=false where tenant_citizen_id=me and status in ('active','delinquent');
    update public.citizen_homes set is_primary=false where citizen_id=me and is_primary;
    update public.citizen_homes set is_primary=true where id=p_residence_id and citizen_id=me;
  elsif p_residence_type='rental' then
    if not exists(select 1 from public.rental_agreements where id=p_residence_id and tenant_citizen_id=me and status in ('active','delinquent')) then raise exception 'active rental not found'; end if;
    update public.citizen_homes set is_primary=false where citizen_id=me and is_primary;
    update public.rental_agreements set is_primary=false where tenant_citizen_id=me and status in ('active','delinquent') and is_primary;
    update public.rental_agreements set is_primary=true where id=p_residence_id and tenant_citizen_id=me;
  else raise exception 'residence type must be owned or rental'; end if;
  result:=jsonb_build_object('residence_type',p_residence_type,'residence_id',p_residence_id); return private.finish_action(request_id,result);
end $$;

revoke execute on function public.set_primary_residence(text,bigint,text) from public,anon;
grant execute on function public.set_primary_residence(text,bigint,text) to authenticated;
