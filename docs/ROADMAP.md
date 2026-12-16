# Roadmap

## Milestone 1 — Playable local founding era (implemented)

- Responsive strategy-game interface and navigation.
- Deterministic founding scenario and procedural map.
- Citizen, resources, employment, companies, exchange, treasury, election, proposals, and news.
- Meaningful local actions with persistent consequences.
- Hourly/daily simulation advancement.
- Strict TypeScript, invariant tests, and production build.

Known limits: one playable local citizen; simulated population; simplified automated market maker; no authentication; no server authority; no concurrent actions; no policy mechanics; no business payroll for simulated employees; no land depletion; browser-local persistence only.

## Milestone 2 — Persistent multiplayer foundation (recommended next)

1. Create a Supabase project with local migrations and generated TypeScript types.
2. Add Auth and a one-citizen-per-user onboarding flow.
3. Implement double-entry accounts and inventory movements.
4. Move buy, sell, work, hire, create-business, buy-land, and vote actions into transactional PostgreSQL functions.
5. Add RLS policies and adversarial authorization tests.
6. Run hourly production and daily settlement with idempotent Cron cycles.
7. Add a durable public event stream and selective Realtime updates.
8. Replace demo citizens with unmistakable NPC fixtures in development and real player records in production.
9. Deploy the static frontend to Cloudflare Pages only after staging reconciliation tests pass.

Exit criteria: two authenticated players can safely trade and participate in the same persistent world; retries cannot duplicate money/resources/votes; server balances reconcile from ledgers; offline cycles run exactly once.

## Milestone 3 — Player labour and enterprise depth

- Negotiated employment contracts, recurring payroll, job applications, layoffs, and unions.
- Player-to-player market orders and price history.
- Multi-input production chains, tools, construction, logistics, and business failure.
- Loans, equity, investment, bankruptcy, and public financial statements.

## Milestone 4 — Constitutional government

- Parties, configurable offices and terms, binding legislation, budgets, and enacted tax/spending rules.
- Player-written constitutions, courts, contracts, civil cases, juries, and appeals.
- Public records, player journalism, moderation, and shareable history cards.

## Milestone 5 — A world of nations

- Migration, citizenship, multiple currencies, trade agreements, tariffs, diplomacy, and conflict constraints.
- National founding, collapse, union, and secession.
- Long-horizon historical archives and seasonal world governance.
