-- Sovereign Milestone 2: persistent multiplayer core schema.
-- Currency is stored as exact integer cents; resource quantities are whole units.

create extension if not exists citext with schema extensions;
create extension if not exists pg_cron;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.worlds (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  name text not null check (char_length(name) between 3 and 80),
  seed bigint not null,
  status text not null default 'active' check (status in ('active', 'paused', 'archived')),
  simulation_time timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.nations (
  id bigint generated always as identity primary key,
  world_id bigint not null references public.worlds(id) on delete restrict,
  slug text not null,
  name text not null check (char_length(name) between 3 and 100),
  currency_code text not null default 'SC' check (currency_code ~ '^[A-Z]{2,5}$'),
  charter_status text not null default 'founding_charter' check (charter_status in ('founding_charter', 'constitutional')),
  created_at timestamptz not null default now(),
  unique (world_id, slug)
);
create index nations_world_id_idx on public.nations(world_id);

create table public.resources (
  id bigint generated always as identity primary key,
  code text not null unique check (code ~ '^[a-z][a-z0-9_]{1,30}$'),
  name text not null unique,
  description text not null,
  is_tradeable boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.citizens (
  id bigint generated always as identity primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  world_id bigint not null references public.worlds(id) on delete restrict,
  nation_id bigint not null references public.nations(id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'suspended', 'departed')),
  wellbeing integer not null default 80 check (wellbeing between 0 and 100),
  reputation integer not null default 0 check (reputation >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index citizens_world_id_idx on public.citizens(world_id);
create index citizens_nation_id_idx on public.citizens(nation_id);

create table public.citizen_profiles (
  citizen_id bigint primary key references public.citizens(id) on delete cascade,
  username extensions.citext not null unique,
  title text not null default 'Founding Citizen',
  district text not null default 'Crown Ward',
  biography text not null default '' check (char_length(biography) <= 500),
  campaign_statement text not null default '' check (char_length(campaign_statement) <= 800),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint citizen_profiles_username_format check (username::text ~ '^[A-Za-z][A-Za-z0-9_]{2,23}$')
);

create table public.land_plots (
  id bigint generated always as identity primary key,
  world_id bigint not null references public.worlds(id) on delete restrict,
  nation_id bigint not null references public.nations(id) on delete restrict,
  plot_key text not null,
  name text not null,
  terrain text not null check (terrain in ('farmland', 'residential', 'industrial', 'forest', 'mountain', 'river', 'wildland')),
  resource_id bigint references public.resources(id) on delete restrict,
  yield_index integer not null check (yield_index between 1 and 200),
  price_cents bigint not null check (price_cents >= 0),
  owner_citizen_id bigint references public.citizens(id) on delete set null,
  public_trust boolean not null default false,
  created_at timestamptz not null default now(),
  unique (world_id, plot_key)
);
create index land_plots_world_id_idx on public.land_plots(world_id);
create index land_plots_nation_id_idx on public.land_plots(nation_id);
create index land_plots_resource_id_idx on public.land_plots(resource_id);
create index land_plots_owner_citizen_id_idx on public.land_plots(owner_citizen_id) where owner_citizen_id is not null;

create table public.business_recipes (
  business_type text primary key,
  display_name text not null,
  output_resource_id bigint not null references public.resources(id) on delete restrict,
  output_quantity bigint not null check (output_quantity > 0),
  input_resource_id bigint references public.resources(id) on delete restrict,
  input_quantity bigint check (input_quantity is null or input_quantity > 0),
  operating_cost_cents bigint not null check (operating_cost_cents >= 0),
  default_wage_cents bigint not null check (default_wage_cents > 0),
  constraint business_recipes_input_pair check ((input_resource_id is null) = (input_quantity is null))
);
create index business_recipes_output_resource_id_idx on public.business_recipes(output_resource_id);
create index business_recipes_input_resource_id_idx on public.business_recipes(input_resource_id) where input_resource_id is not null;

create table public.businesses (
  id bigint generated always as identity primary key,
  nation_id bigint not null references public.nations(id) on delete restrict,
  owner_citizen_id bigint references public.citizens(id) on delete restrict,
  plot_id bigint unique references public.land_plots(id) on delete restrict,
  name extensions.citext not null,
  business_type text not null,
  status text not null default 'active' check (status in ('active', 'paused', 'closed')),
  is_system_operated boolean not null default false,
  job_slots integer not null default 2 check (job_slots between 0 and 10000),
  wage_cents bigint not null check (wage_cents > 0),
  last_produced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (nation_id, name),
  constraint businesses_owner_or_system check ((owner_citizen_id is not null) <> is_system_operated),
  constraint businesses_recipe_or_system check (is_system_operated or business_type in ('farm', 'timber', 'quarry', 'ironworks'))
);
create index businesses_nation_id_idx on public.businesses(nation_id);
create index businesses_owner_citizen_id_idx on public.businesses(owner_citizen_id) where owner_citizen_id is not null;
create index businesses_status_type_idx on public.businesses(status, business_type);

create table public.government_institutions (
  id bigint generated always as identity primary key,
  nation_id bigint not null unique references public.nations(id) on delete restrict,
  president_citizen_id bigint references public.citizens(id) on delete set null,
  income_tax_bps integer not null default 1200 check (income_tax_bps between 0 and 5000),
  corporate_tax_bps integer not null default 1800 check (corporate_tax_bps between 0 and 5000),
  market_tax_bps integer not null default 200 check (market_tax_bps between 0 and 1000),
  presidential_term_days integer not null default 14 check (presidential_term_days between 1 and 90),
  president_term_ends_at timestamptz,
  updated_at timestamptz not null default now()
);
create index government_president_citizen_id_idx on public.government_institutions(president_citizen_id) where president_citizen_id is not null;

create table public.accounts (
  id bigint generated always as identity primary key,
  nation_id bigint references public.nations(id) on delete restrict,
  owner_citizen_id bigint references public.citizens(id) on delete restrict,
  owner_business_id bigint references public.businesses(id) on delete restrict,
  account_type text not null check (account_type in ('citizen', 'business', 'treasury', 'founding_reserve')),
  balance_cents bigint not null default 0 check (balance_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint accounts_owner_shape check (
    (account_type = 'citizen' and owner_citizen_id is not null and owner_business_id is null and nation_id is null) or
    (account_type = 'business' and owner_business_id is not null and owner_citizen_id is null and nation_id is null) or
    (account_type in ('treasury', 'founding_reserve') and nation_id is not null and owner_citizen_id is null and owner_business_id is null)
  )
);
create unique index accounts_citizen_unique on public.accounts(owner_citizen_id) where account_type = 'citizen';
create unique index accounts_business_unique on public.accounts(owner_business_id) where account_type = 'business';
create unique index accounts_nation_type_unique on public.accounts(nation_id, account_type) where account_type in ('treasury', 'founding_reserve');
create index accounts_nation_id_idx on public.accounts(nation_id) where nation_id is not null;

create table public.ledger_transactions (
  id bigint generated always as identity primary key,
  world_id bigint not null references public.worlds(id) on delete restrict,
  nation_id bigint not null references public.nations(id) on delete restrict,
  transaction_type text not null,
  reference_type text,
  reference_id bigint,
  description text not null,
  idempotency_key text,
  created_at timestamptz not null default now()
);
create unique index ledger_transactions_idempotency_unique on public.ledger_transactions(idempotency_key) where idempotency_key is not null;
create index ledger_transactions_nation_created_idx on public.ledger_transactions(nation_id, created_at desc, id desc);
create index ledger_transactions_world_id_idx on public.ledger_transactions(world_id);

create table public.ledger_entries (
  id bigint generated always as identity primary key,
  transaction_id bigint not null references public.ledger_transactions(id) on delete restrict,
  account_id bigint not null references public.accounts(id) on delete restrict,
  amount_cents bigint not null check (amount_cents <> 0),
  balance_after_cents bigint not null check (balance_after_cents >= 0),
  created_at timestamptz not null default now(),
  unique (transaction_id, account_id)
);
create index ledger_entries_account_created_idx on public.ledger_entries(account_id, created_at desc, id desc);
create index ledger_entries_transaction_id_idx on public.ledger_entries(transaction_id);

create table public.inventories (
  id bigint generated always as identity primary key,
  owner_citizen_id bigint references public.citizens(id) on delete cascade,
  owner_business_id bigint references public.businesses(id) on delete cascade,
  resource_id bigint not null references public.resources(id) on delete restrict,
  quantity bigint not null default 0 check (quantity >= 0),
  reserved_quantity bigint not null default 0 check (reserved_quantity >= 0),
  updated_at timestamptz not null default now(),
  constraint inventories_one_owner check ((owner_citizen_id is not null) <> (owner_business_id is not null))
);
create unique index inventories_citizen_resource_unique on public.inventories(owner_citizen_id, resource_id) where owner_citizen_id is not null;
create unique index inventories_business_resource_unique on public.inventories(owner_business_id, resource_id) where owner_business_id is not null;
create index inventories_resource_id_idx on public.inventories(resource_id);

create table public.inventory_movements (
  id bigint generated always as identity primary key,
  inventory_id bigint not null references public.inventories(id) on delete restrict,
  movement_type text not null,
  quantity_delta bigint not null check (quantity_delta <> 0),
  quantity_after bigint not null check (quantity_after >= 0),
  reference_type text,
  reference_id bigint,
  created_at timestamptz not null default now()
);
create index inventory_movements_inventory_created_idx on public.inventory_movements(inventory_id, created_at desc, id desc);

create table public.employment_contracts (
  id bigint generated always as identity primary key,
  business_id bigint not null references public.businesses(id) on delete restrict,
  citizen_id bigint not null references public.citizens(id) on delete restrict,
  wage_cents bigint not null check (wage_cents > 0),
  status text not null default 'active' check (status in ('active', 'resigned', 'terminated')),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index employment_contracts_active_citizen_unique on public.employment_contracts(citizen_id) where status = 'active';
create index employment_contracts_business_status_idx on public.employment_contracts(business_id, status);
create index employment_contracts_citizen_id_idx on public.employment_contracts(citizen_id);

create table public.work_shifts (
  id bigint generated always as identity primary key,
  contract_id bigint not null references public.employment_contracts(id) on delete restrict,
  citizen_id bigint not null references public.citizens(id) on delete restrict,
  business_id bigint not null references public.businesses(id) on delete restrict,
  work_day date not null,
  gross_cents bigint not null check (gross_cents > 0),
  tax_cents bigint not null check (tax_cents >= 0),
  transaction_id bigint not null unique references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (citizen_id, work_day)
);
create index work_shifts_contract_id_idx on public.work_shifts(contract_id);
create index work_shifts_business_id_idx on public.work_shifts(business_id);

create table public.market_orders (
  id bigint generated always as identity primary key,
  nation_id bigint not null references public.nations(id) on delete restrict,
  resource_id bigint not null references public.resources(id) on delete restrict,
  seller_citizen_id bigint references public.citizens(id) on delete restrict,
  seller_business_id bigint references public.businesses(id) on delete restrict,
  original_quantity bigint not null check (original_quantity > 0),
  remaining_quantity bigint not null check (remaining_quantity >= 0),
  unit_price_cents bigint not null check (unit_price_cents > 0),
  status text not null default 'open' check (status in ('open', 'filled', 'cancelled')),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint market_orders_one_seller check ((seller_citizen_id is not null) <> (seller_business_id is not null)),
  constraint market_orders_remaining_lte_original check (remaining_quantity <= original_quantity)
);
create index market_orders_book_idx on public.market_orders(nation_id, resource_id, status, unit_price_cents, created_at, id);
create index market_orders_seller_citizen_idx on public.market_orders(seller_citizen_id, status) where seller_citizen_id is not null;
create index market_orders_seller_business_idx on public.market_orders(seller_business_id, status) where seller_business_id is not null;

create table public.market_trades (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.market_orders(id) on delete restrict,
  buyer_citizen_id bigint not null references public.citizens(id) on delete restrict,
  seller_citizen_id bigint references public.citizens(id) on delete restrict,
  seller_business_id bigint references public.businesses(id) on delete restrict,
  resource_id bigint not null references public.resources(id) on delete restrict,
  quantity bigint not null check (quantity > 0),
  unit_price_cents bigint not null check (unit_price_cents > 0),
  gross_cents bigint not null check (gross_cents > 0),
  tax_cents bigint not null check (tax_cents >= 0),
  transaction_id bigint not null unique references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index market_trades_resource_created_idx on public.market_trades(resource_id, created_at desc, id desc);
create index market_trades_buyer_citizen_id_idx on public.market_trades(buyer_citizen_id);
create index market_trades_order_id_idx on public.market_trades(order_id);

create table public.elections (
  id bigint generated always as identity primary key,
  nation_id bigint not null references public.nations(id) on delete restrict,
  title text not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'open', 'closed', 'cancelled')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  winner_candidate_id bigint,
  created_at timestamptz not null default now(),
  constraint elections_window check (ends_at >= starts_at + interval '24 hours')
);
create index elections_nation_status_idx on public.elections(nation_id, status, starts_at, ends_at);

create table public.candidates (
  id bigint generated always as identity primary key,
  election_id bigint not null references public.elections(id) on delete cascade,
  citizen_id bigint not null references public.citizens(id) on delete restrict,
  party_name text not null default 'Independent' check (char_length(party_name) between 2 and 60),
  statement text not null check (char_length(statement) between 20 and 800),
  created_at timestamptz not null default now(),
  unique (election_id, citizen_id)
);
create index candidates_citizen_id_idx on public.candidates(citizen_id);
alter table public.elections add constraint elections_winner_candidate_id_fkey foreign key (winner_candidate_id) references public.candidates(id) on delete set null;

create table public.ballots (
  id bigint generated always as identity primary key,
  election_id bigint not null references public.elections(id) on delete cascade,
  candidate_id bigint not null references public.candidates(id) on delete restrict,
  citizen_id bigint not null references public.citizens(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (election_id, citizen_id)
);
create index ballots_candidate_id_idx on public.ballots(candidate_id);
create index ballots_citizen_id_idx on public.ballots(citizen_id);

create table public.policy_proposals (
  id bigint generated always as identity primary key,
  nation_id bigint not null references public.nations(id) on delete restrict,
  proposer_citizen_id bigint not null references public.citizens(id) on delete restrict,
  title text not null check (char_length(title) between 5 and 100),
  summary text not null check (char_length(summary) between 20 and 1000),
  policy_type text not null check (policy_type in ('market_tax', 'income_tax', 'corporate_tax')),
  proposed_value integer not null,
  status text not null default 'voting' check (status in ('voting', 'enacted', 'rejected', 'withdrawn')),
  opens_at timestamptz not null default now(),
  closes_at timestamptz not null,
  enacted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint policy_proposals_window check (closes_at >= opens_at + interval '24 hours'),
  constraint policy_proposals_value_limits check (
    (policy_type = 'market_tax' and proposed_value between 0 and 1000) or
    (policy_type in ('income_tax', 'corporate_tax') and proposed_value between 0 and 5000)
  )
);
create index policy_proposals_nation_status_idx on public.policy_proposals(nation_id, status, closes_at);
create index policy_proposals_proposer_citizen_id_idx on public.policy_proposals(proposer_citizen_id);

create table public.policy_votes (
  id bigint generated always as identity primary key,
  proposal_id bigint not null references public.policy_proposals(id) on delete cascade,
  citizen_id bigint not null references public.citizens(id) on delete restrict,
  support boolean not null,
  created_at timestamptz not null default now(),
  unique (proposal_id, citizen_id)
);
create index policy_votes_citizen_id_idx on public.policy_votes(citizen_id);

create table public.simulation_ticks (
  id bigint generated always as identity primary key,
  world_id bigint not null references public.worlds(id) on delete restrict,
  tick_type text not null check (tick_type in ('hourly', 'daily')),
  scheduled_for timestamptz not null,
  status text not null default 'running' check (status in ('running', 'completed', 'failed')),
  processed_count integer not null default 0 check (processed_count >= 0),
  error_message text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (world_id, tick_type, scheduled_for)
);
create index simulation_ticks_status_scheduled_idx on public.simulation_ticks(status, scheduled_for);

create table public.world_events (
  id bigint generated always as identity primary key,
  world_id bigint not null references public.worlds(id) on delete restrict,
  nation_id bigint references public.nations(id) on delete restrict,
  event_type text not null,
  category text not null check (category in ('economy', 'government', 'society', 'world')),
  headline text not null check (char_length(headline) between 5 and 160),
  body text not null check (char_length(body) between 10 and 2000),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index world_events_public_feed_idx on public.world_events(world_id, visibility, created_at desc, id desc);
create index world_events_nation_id_idx on public.world_events(nation_id) where nation_id is not null;

create table private.action_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  action_name text not null,
  idempotency_key text not null,
  status text not null default 'processing' check (status in ('processing', 'completed')),
  result jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, idempotency_key)
);
create index action_requests_created_idx on private.action_requests(user_id, created_at desc);

create table private.action_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  action_name text not null,
  window_start timestamptz not null,
  request_count integer not null check (request_count > 0),
  primary key (user_id, action_name)
);

create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger citizens_set_updated_at before update on public.citizens for each row execute function private.set_updated_at();
create trigger citizen_profiles_set_updated_at before update on public.citizen_profiles for each row execute function private.set_updated_at();
create trigger businesses_set_updated_at before update on public.businesses for each row execute function private.set_updated_at();
create trigger government_set_updated_at before update on public.government_institutions for each row execute function private.set_updated_at();
create trigger accounts_set_updated_at before update on public.accounts for each row execute function private.set_updated_at();
create trigger inventories_set_updated_at before update on public.inventories for each row execute function private.set_updated_at();

create or replace function private.ensure_balanced_ledger()
returns trigger language plpgsql set search_path = '' as $$
declare
  target_transaction_id bigint := coalesce(new.transaction_id, old.transaction_id);
  entry_total bigint;
begin
  select coalesce(sum(amount_cents), 0) into entry_total
  from public.ledger_entries where transaction_id = target_transaction_id;
  if entry_total <> 0 then
    raise exception 'ledger transaction % is unbalanced by % cents', target_transaction_id, entry_total using errcode = '23514';
  end if;
  return null;
end;
$$;

create constraint trigger ledger_entries_must_balance
after insert or update or delete on public.ledger_entries
deferrable initially deferred for each row execute function private.ensure_balanced_ledger();

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
