-- Read-only production invariant check. Run with:
--   supabase db query --linked --file supabase/tests/multiplayer_invariants.sql

do $$
begin
  if exists (select 1 from public.accounts where balance_cents < 0) then
    raise exception 'negative account balance detected';
  end if;
  if exists (select 1 from public.inventories where quantity < 0 or reserved_quantity < 0) then
    raise exception 'negative inventory detected';
  end if;
  if exists (select 1 from public.ledger_entries group by transaction_id having sum(amount_cents) <> 0) then
    raise exception 'unbalanced ledger transaction detected';
  end if;
  if exists (
    select c.id from public.citizens c left join public.accounts a on a.owner_citizen_id=c.id
    group by c.id having count(a.id) <> 1
  ) then raise exception 'citizen without exactly one currency account detected'; end if;
  if exists (
    select citizen_id from public.employment_contracts where status='active'
    group by citizen_id having count(*) > 1
  ) then raise exception 'citizen with multiple active jobs detected'; end if;
  if exists (
    select mo.id from public.market_orders mo
    where mo.status='open' and (mo.remaining_quantity <= 0 or mo.remaining_quantity > mo.original_quantity)
  ) then raise exception 'invalid open market order detected'; end if;
  if exists (
    select table_name from information_schema.tables t
    where t.table_schema='public' and t.table_type='BASE TABLE'
      and not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t.table_name and c.relrowsecurity)
  ) then raise exception 'public table without RLS detected'; end if;
  if exists (
    select citizen_id from public.party_memberships where status='active'
    group by citizen_id having count(*) > 1
  ) then raise exception 'citizen with multiple active party memberships detected'; end if;
  if exists (select id from public.public_statements where status='published' and (char_length(body)>600 or body ~ '[<>]')) then
    raise exception 'unsafe or oversized public statement detected';
  end if;
  if exists (select id from public.statement_comments where status='published' and (char_length(body)>400 or body ~ '[<>]')) then
    raise exception 'unsafe or oversized public comment detected';
  end if;
end $$;

select 'multiplayer invariants passed' as result;
