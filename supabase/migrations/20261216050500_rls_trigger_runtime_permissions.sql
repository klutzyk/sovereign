-- RLS policies need this identity lookup, while the deferred ledger trigger must
-- reconcile every entry in a transaction rather than the caller's RLS subset.

create or replace function private.ensure_balanced_ledger()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target_transaction_id bigint := coalesce(new.transaction_id, old.transaction_id);
  entry_total bigint;
begin
  select coalesce(sum(le.amount_cents), 0) into entry_total
  from public.ledger_entries le where le.transaction_id = target_transaction_id;
  if entry_total <> 0 then
    raise exception 'ledger transaction % is unbalanced by % cents', target_transaction_id, entry_total using errcode = '23514';
  end if;
  return null;
end;
$$;

revoke all on function private.current_citizen_id() from public, anon;
grant execute on function private.current_citizen_id() to authenticated;
