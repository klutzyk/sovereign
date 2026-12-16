# Architecture

## Current local prototype

```text
React views
    ↓ domain actions / read models
Pure TypeScript simulation (`src/domain`)
    ↓ complete GameState snapshots
Local simulation adapter (`localStorage`)
```

React owns navigation and transient UI state. Domain functions accept a `GameState`, validate an action, clone the state, perform the complete transition, and return `{ state, message }`. Components do not calculate prices, taxes, wages, production, or settlement.

The world generator uses a seeded PRNG. Resetting creates the same map, population baseline, market, companies, and time, making bugs and balance changes reproducible.

## Security boundary

There is no security boundary in the local prototype. `localStorage` can be edited and all simulation code ships to the browser. This is intentional for the first milestone and must never be presented as authoritative multiplayer.

## Target Supabase architecture

```text
React / Cloudflare Pages
    ↓ Supabase Auth + typed RPC / reads
Row-level-secured PostgreSQL read models
    ↓ transactional PostgreSQL functions
Ledger, inventory, orders, employment, elections
    ↑ scheduled invocation
Supabase Cron → Edge Function coordinator → idempotent DB functions
```

Recommended production boundaries:

- PostgreSQL is the source of truth for balances, resources, ownership, jobs, orders, votes, and schedules.
- Clients submit intent (`buy 3 food`), never outcomes (`new_balance = ...`).
- Transactional SQL functions lock affected accounts/stock, validate state, write balanced ledger entries, and return a safe result.
- Every mutation receives an idempotency key.
- Append-only ledgers support audits and rebuilding derived balances.
- RLS restricts private citizen data and mutation surfaces; security-definer functions are narrow and explicitly granted.
- Realtime is reserved for market books, election totals, and news—not high-frequency simulation ticks.
- Cron invokes hourly/daily batches. Jobs claim work using database locks and record cycle IDs so retries are safe.

## Suggested initial schema

- `nations`, `citizens`, `citizen_profiles`
- `accounts`, `ledger_transactions`, `ledger_entries`
- `resources`, `inventories`, `inventory_movements`
- `land_plots`, `land_ownership`
- `businesses`, `business_recipes`, `employment_contracts`
- `market_orders`, `market_trades`
- `simulation_cycles`, `production_runs`
- `elections`, `candidates`, `ballots`
- `proposals`, `proposal_votes`, `laws`
- `news_events`

## Deployment

The frontend is a static Vite build suitable for Cloudflare Pages. Supabase configuration should be injected through public environment variables; service-role secrets belong only in server-side functions. No deployment configuration or credentials are committed in this milestone.
