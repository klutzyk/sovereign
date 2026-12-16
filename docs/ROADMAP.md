# Roadmap

## Milestone 1 — Playable local founding era (complete)

Responsive deterministic demo with citizen, resource, labour, company, exchange, land, treasury, election, news, hourly/daily advancement, invariant tests, and browser QA.

## Milestone 2 — Persistent multiplayer foundation (implemented, browser-auth gate remains)

- Supabase Auth client and citizen onboarding with exactly-once grants.
- Shared persistent schema, balanced ledger, inventory movements, assets, employment, order book, government, ticks, events, constraints, and indexes.
- Transactional, locked, idempotent economic and civic RPCs.
- Real player ownership and orders plus a finite labelled founding reserve.
- Player business production, employer-funded wages, and tax settlement.
- Human candidates and ballots, presidential terms, bounded tax proposals, and citizen votes.
- RLS, explicit grants, fixed search paths, rate limits, protected simulation helpers, Cron catch-up, and read-only invariant checks.
- Persistent responsive UI with explicit separation from local demo mode.

Verified server-side with one dedicated QA identity: onboarding and replay, business registration and replay, production, listing and reservation, taxed purchase, self-purchase rejection, employment and wage tax, second-shift rejection, candidacy, one ballot, duplicate-ballot rejection, unauthorized policy rejection, RLS visibility, direct-write denial, tick access denial, and hourly/daily idempotency.

Remaining exit gate: Supabase email confirmation prevented issuing browser sessions to the generated test addresses, and the Auth email rate limit prevented creating all three accounts. After configuring confirmed test inboxes, run `npm run test:multiplayer` with the documented A/B/C variables and repeat the Playwright three-session scenario. Do not claim that unrun multi-account browser path as complete.

## Milestone 3 — Society operations and depth

- Complete the confirmed three-player browser gate and add it to repeatable release QA.
- Dedicated staging world/test-data lifecycle for destructive election and concurrency scenarios.
- Negotiated jobs, applications, hiring decisions, recurring payroll, layoffs, and unions.
- Order-book pagination, aggregated price candles, selective Realtime invalidation, and reconciliation observability.
- Multi-input production, tools, construction, logistics, business failure, loans, equity, and bankruptcy.
- President-facing public announcements and reviewed treasury spending programs.

## Milestone 4 — Constitutional government

Parties, configurable offices, budgets, broader binding legislation, constitutions, courts, contracts, journalism, moderation, and durable archives.

## Milestone 5 — A world of nations

Migration, citizenship, multiple currencies, trade agreements, tariffs, diplomacy, national founding and collapse, and long-horizon history.
