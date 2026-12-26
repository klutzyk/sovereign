-- A citizen whose tenancy ends must fall back to the permanent starter home.
create or replace function private.ensure_primary_residence(p_citizen_id bigint)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_citizen_id is null then return; end if;
 if not exists(select 1 from public.citizen_homes where citizen_id=p_citizen_id and is_primary)
    and not exists(select 1 from public.rental_agreements where tenant_citizen_id=p_citizen_id and status in ('active','delinquent') and is_primary) then
  update public.citizen_homes ch set is_primary=true
  from public.home_catalog hc
  where ch.home_catalog_id=hc.id and ch.citizen_id=p_citizen_id and hc.code='starter_apartment';
 end if;
end $$;
revoke all on function private.ensure_primary_residence(bigint) from public,anon,authenticated;

create or replace function private.maintain_primary_residence()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform private.ensure_primary_residence(case when tg_op='DELETE' then old.tenant_citizen_id else new.tenant_citizen_id end);
 if tg_op='UPDATE' and old.tenant_citizen_id is distinct from new.tenant_citizen_id then perform private.ensure_primary_residence(old.tenant_citizen_id); end if;
 return case when tg_op='DELETE' then old else new end;
end $$;
revoke all on function private.maintain_primary_residence() from public,anon,authenticated;
create trigger rental_agreements_primary_fallback after insert or update or delete on public.rental_agreements for each row execute function private.maintain_primary_residence();

do $$ declare citizen_id bigint; begin
 for citizen_id in select id from public.citizens loop perform private.ensure_primary_residence(citizen_id); end loop;
end $$;
