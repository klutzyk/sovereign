# Roadmap

## S1 and S2

S1 introduces public citizen identities, earned recognition, national news, rankings and shareable accomplishments. See the [S1 implementation report](S1_IMPLEMENTATION_REPORT.md).

[S2, The Player Government](S2_PLAYER_GOVERNMENT.md), extends the existing elections and institutions into constrained, consequential roles in a society where participation remains optional.

[The S2 implementation report](S2_IMPLEMENTATION_REPORT.md) tracks the initial charter, playable roles and verification before shared-world rollout.

## Milestone 1 — Playable local founding era (complete)

Responsive deterministic demo with citizen, resource, labour, company, exchange, land, treasury, election, news, hourly/daily advancement, invariant tests, and browser QA.

## Milestone 2 — Persistent multiplayer foundation (complete)

- Supabase Auth client and citizen onboarding with exactly-once grants.
- Shared persistent schema, balanced ledger, inventory movements, assets, employment, order book, government, ticks, events, constraints, and indexes.
- Transactional, locked, idempotent economic and civic RPCs.
- Real player ownership and orders plus a finite labelled founding reserve.
- Player business production, employer-funded wages, and tax settlement.
- Human candidates and ballots, presidential terms, bounded tax proposals, and citizen votes.
- RLS, explicit grants, fixed search paths, rate limits, protected simulation helpers, Cron catch-up, and read-only invariant checks.
- Persistent responsive UI with explicit separation from local demo mode.

Verified server-side with one dedicated QA identity: onboarding and replay, business registration and replay, production, listing and reservation, taxed purchase, self-purchase rejection, employment and wage tax, second-shift rejection, candidacy, one ballot, duplicate-ballot rejection, unauthorized policy rejection, RLS visibility, direct-write denial, tick access denial, and hourly/daily idempotency.

Milestone 2.1 completed the exit gate with reusable confirmed QA identities, the credentialed concurrency suite, three isolated browser sessions, election and policy settlement, post-policy tax verification, database reconciliation, simulation replay checks, and responsive authenticated-page inspection.

## Milestone 4.1 — Complete the living society (complete)

- Public citizen profiles, accomplishments, party formation and membership, founder succession, officer controls, and presidential endorsements.
- Attributable campaign and public statements, comments, reactions, reports, personal blocks, and author removal controls.
- Majority-authorized daily welfare and essential-food subsidies, with UTC eligibility windows, treasury backing, balanced ledgers, caps, and idempotency.
- Consequential personal activity summaries and richer national stories linked to their relevant destinations.
- Genuine three-account QA for social interaction, concurrency and permissions, plus authenticated-role rollback verification for government settlement.

## Milestone 5 — Build a life (complete vertical slice)

- Five-destination life-sim navigation, player-centred home, plain-language actions, and optional contextual first-day guidance.
- Persistent display name, avatar, biography, privacy, home, possessions, achievements, reputation, work, business and affiliation presentation.
- A free starter apartment, four aspirational homes, server-authoritative purchases, primary-residence selection and a lightweight furnished room.
- Nine system-labelled personal goods, permanent ownership, privacy-aware public collections and genuine record-derived goals.
- Balanced citizen-to-treasury transactions, stable account locking, affordability and ownership checks, idempotency, rate limits, RLS and explicit grants.
- Three-account live verification for persistence, concurrent purchase safety, unauthorized changes, public projection and existing multiplayer compatibility.

Next deepen the life loop with player-produced consumer goods, gifting/resale, more expressive avatar and clothing choices, social relationships, location-aware property supply, and a dedicated fresh-account browser fixture. Keep government as a powerful optional ambition beneath the approachable life experience.

## Milestone 5.1 — Society operations and depth

- Dedicated staging world/test-data lifecycle for destructive election and concurrency scenarios.
- Negotiated jobs, applications, hiring decisions, recurring payroll, layoffs, and unions.
- Order-book pagination, aggregated price candles, selective Realtime invalidation, and reconciliation observability.
- Multi-input production, tools, construction, logistics, business failure, loans, equity, and bankruptcy.
- President-facing public announcements and configurable welfare eligibility/cap proposals.

## Milestone 6 — Constitutional government

Parties, configurable offices, budgets, broader binding legislation, constitutions, courts, contracts, journalism, moderation, and durable archives.

## Milestone 7 — Wealth, lifestyle and ambition (in progress)

- Complete vehicle vertical slice: seven original models, finite dealership supply, persistent garages, active vehicle, resale, transaction history, public privacy and record-derived accomplishments.
- Remaining: property resale and rental agreements, luxury collection expansion, business expansion and the wider lifestyle-profile pass.

## Milestone 8 — A world of nations

Migration, citizenship, multiple currencies, trade agreements, tariffs, diplomacy, national founding and collapse, and long-horizon history.
