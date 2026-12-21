-- Genuine public property and collection milestones use a dedicated lifestyle
-- news category; routine private purchases remain absent from world events.
alter table public.world_events drop constraint world_events_category_check;
alter table public.world_events add constraint world_events_category_check
  check (category in ('economy','government','politics','society','world','lifestyle'));
