# Sovereign

Sovereign is a persistent, player-driven society simulation. This repository contains the first playable local prototype: one founding nation, a deterministic economy, government, world map, employment, businesses, news, and citizen progression.

The prototype is deliberately local and single-player. Other citizens, candidates, votes, and historical activity are clearly marked as simulated demo data. Browser state is useful for playtesting, but it is not secure or authoritative multiplayer state.

## Quick start

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, normally `http://localhost:5173`.

Useful commands:

```bash
npm test          # economic and simulation invariants
npm run build     # strict TypeScript check + production bundle
npm run preview   # serve the production bundle locally
```

## Playable systems

- Citizen dashboard with balance, food reserves, employment, wellbeing, assets, ledger, and actions.
- Deterministic SVG world map generated from seed `ASTER-14827`, with purchasable territories and terrain/resource metadata.
- Four-resource economy: food, wood, stone, and iron.
- Market orders that update balances, inventory, exchange stock, and prices.
- Employment switching, one work shift per day, gross wages, and income tax.
- Player-founded farms, timber companies, quarries, and ironworks.
- Hourly business production and operating costs; daily food consumption.
- Corporate settlement tax when player businesses sell finished stock.
- National treasury and explicit currency accounts to preserve money conservation.
- Presidential ballot and policy vote interactions.
- Event-driven national news and public-history foundation.
- Development controls to advance one hour, one day, or one week.
- Responsive desktop/mobile navigation and layouts.
- Local persistence through `localStorage`, with a deliberate reset control.

## Architecture at a glance

The simulation is framework-independent and lives in `src/domain`. UI components call domain actions and receive a new immutable state plus a player-facing result message. `src/adapters/localSimulation.ts` is the only browser-persistence boundary. This is intended to be replaced by a Supabase adapter and server-authoritative PostgreSQL functions without rewriting the UI or economic rules.

Read the detailed documents in [`docs/`](docs/):

- [`GAME_DESIGN.md`](docs/GAME_DESIGN.md)
- [`ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- [`ECONOMY.md`](docs/ECONOMY.md)
- [`ROADMAP.md`](docs/ROADMAP.md)

## Prototype warning

Do not use local balances or actions as the basis for real multiplayer. A player can edit browser storage. Production multiplayer must validate every mutation on the server, use database transactions and idempotency keys, and expose only safe read models to clients.
