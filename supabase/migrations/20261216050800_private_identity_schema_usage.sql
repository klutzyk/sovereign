-- Invoker read RPCs and RLS may resolve the identity helper only. No other
-- private function has EXECUTE permission for authenticated users.
grant usage on schema private to authenticated;
revoke all on all functions in schema private from authenticated;
grant execute on function private.current_citizen_id() to authenticated;
