-- Read RPCs need no elevated privileges: their source tables already have RLS.
alter function public.get_player_state() security invoker;
alter function public.get_world_state() security invoker;
