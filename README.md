# Sovereign

Sovereign is a persistent, player-driven online society. Become somebody in Aster by building a business, earning respect at work, setting a fishing record, collecting rare possessions or seeking public office. Multiplayer runs on Supabase. The playable preview and deterministic sandbox use separate simulated state.

See the [S1 implementation report](docs/S1_IMPLEMENTATION_REPORT.md) and [S1 operations guide](docs/S1_OPERATIONS.md) for public profiles, X sign-in configuration, crawler metadata and verification.

## Quick start

Requirements: Node.js 20+ and npm.

```bash
npm install
copy .env.example .env.local
npm run dev
```

Set these public browser variables in `.env.local`:

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
```

Keep database credentials and server secrets outside Vite variables. Local environment files are ignored by Git. With public Supabase configuration, the app opens shared-world sign-in. Without it, the app offers the separate local preview. The preview is also available at `?mode=preview`.

## Commands

```bash
npm test                  # deterministic local-domain tests
npm run qa:bootstrap      # create or reuse ignored A/B/C multiplayer QA identities
npm run test:multiplayer  # live Supabase security smoke test; optional three-player suite
npm run build             # strict TypeScript and production bundle
npm run serve             # production bundle plus public share metadata
npm run preview           # serve the production bundle
```

For the authenticated concurrency suite, create and confirm three dedicated test accounts, onboard each citizen, then set `SOVEREIGN_TEST_A_EMAIL`, `SOVEREIGN_TEST_A_PASSWORD` through the corresponding `B` and `C` variables. Do not commit those values. The test creates a one-unit listing and proves that only one of two concurrent buyers settles it.

## Persistent systems

- Supabase Auth registration, login, persisted sessions, logout, and unique citizen onboarding.
- Exactly-once founding grants from an explicit reserve account.
- Integer-cent accounts, balanced ledger entries, inventories, land, businesses, jobs, orders, trades, government, elections, policies, ticks, and public events.
- Transactional RPCs for every economic and civic mutation; the browser submits intent only.
- Player listings with reserved stock, concurrent-purchase locking, cancellation, tax settlement, and a labelled founding market reserve.
- Player-owned businesses, recipe production, operating expenses, vacancies, employer-funded wages, and income tax.
- Persistent personal profiles, housing, possessions, room furnishing, privacy-aware public collections, and action-derived goals.
- Parties, public discussions, reactions, reporting, blocking, candidate endorsements, treasury-funded welfare, and food subsidies.
- Human candidacy, one ballot per citizen, bounded presidential tax proposals, and citizen policy voting.
- UTC hourly/daily catch-up through Supabase Cron with advisory locks, unique tick keys, and bounded batches.
- RLS, explicit grants, rate limits, fixed function search paths, idempotency keys, and private simulation functions.
- Responsive multiplayer and local-demo interfaces with an unmistakable mode indicator.

Database setup, migration order, authentication configuration, verification, and limitations are documented in [docs/MULTIPLAYER.md](docs/MULTIPLAYER.md). See the rest of [docs/](docs/) for design, architecture, economy, and roadmap details.

## Important boundary

`src/App.tsx`, `src/domain`, and `src/adapters/localSimulation.ts` implement the isolated local demo. Multiplayer authority lives in PostgreSQL functions under `supabase/migrations`; editing React state cannot change authoritative balances, assets, votes, or time.
