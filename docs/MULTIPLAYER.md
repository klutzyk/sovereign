# Multiplayer operations

## S3A career verification

Apply `20261229064522_s3_trade_credentials.sql` after S2. Ordinary and interactive shift RPCs use their existing arguments. The additional `begin_career_assignment` RPC requires a trade and brief, validates the caller and shares the existing action allowance. Its definer access is intentional for locked assignment and payroll orchestration. `get_workplace` provides the active citizen's own portfolio and evidence dates. The evidence table and internal wage function are restricted to database authority.

Run `node scripts/room-sql-check.mjs <embedded-postgres-install>` for the full forward migration chain, wage and career scenarios under distinct authenticated callers, and ledger and proof invariants. For the browser scenario, use the isolated fixture on port 5176 and the real Vite app on port 5177 as described below. Run `scripts/s3-career-browser-check.js` in a fresh Playwright browser and context with `docs/s3-screenshots` present. The script uses isolated `visitor` and `angler` fixture accounts. It records a new credit and a credential, so start a fresh fixture for each run. [S3 implementation report](S3_IMPLEMENTATION_REPORT.md)

[S1 operations](S1_OPERATIONS.md) covers the forward identity and recognition migration, public projections, optional X sign-in and the social metadata server.

[The S2 implementation report](S2_IMPLEMENTATION_REPORT.md) records local, isolated and hosted verification separately. Apply the S2 migrations in filename order after S1. Verify `sovereign-civic-windows` in Supabase Cron. It processes elections and referendums every five minutes, independently of economic catch-up. The action functions check their UTC deadlines directly between ticks.

The S2 transition retains historical ballots, certified results, current terms, balances and active tax and welfare rules. Pending legacy elections are cancelled and pending legacy proposals withdrawn. Aster opens a new campaign when the charter roll qualifies. The metadata server additionally serves `/campaigns/:id`, `/elections/:id` and `/decisions/:id` through anonymous read-only projections.

Run the isolated PostgreSQL chain with `node scripts/room-sql-check.mjs <embedded-postgres-install>`. It applies pre-S2 migrations before exercising the S1 actions, then applies S2 in order and tests the upgrade against real PostgreSQL roles with distinct fixture identities. For browser verification, set `SOVEREIGN_BROWSER_FIXTURE_PORT` to an available loopback port and point Vite at that fixture using `VITE_SUPABASE_URL` and the `local-browser-fixture` publishable key. The fixture controls time windows only in the isolated cluster.

## PX-1D room verification

Run `node scripts/room-sql-check.mjs <directory-containing-embedded-postgres>` against a temporary PostgreSQL cluster. The check uses `embedded-postgres@17.12.0-beta.19`, installed outside the project. It loads the full migration chain, uses isolated Auth and Cron stand-ins, switches to the authenticated role with fixture caller IDs, and runs the multiplayer invariant SQL. Two PostgreSQL connections verify that a competing save waits and then rejects the stale revision. An optional second path exports isolated public and rental projections for visual checks.

With Vite on port 5173, pass `scripts/room-browser-check.js` to the Playwright MCP code runner as a filename. It makes an isolated preview character and checks the work, buy, decorate and save loop, followed by hit-testing fishing controls at the four review widths.

After applying pending migrations to the confirmed project, run hosted invariant SQL and security, performance and health advisors. Verify editing, rentals and visits with confirmed QA citizens. Room RPCs use explicit authenticated-only grants and empty search paths. Their definer execution keeps private placement and transfer records behind checked RPCs.

## Target project

The configured development project reference is `nlnazhnuqsyigmqisrco`. Confirm the URL before applying migrations. Never apply this repository's schema to another project by assumption.

## Migration order

Apply every file in `supabase/migrations` by filename order. They establish the schema, deterministic founding world, action RPCs, government and ticks, then runtime hardening discovered through authenticated-role verification. With the Supabase CLI:

```bash
supabase link --project-ref nlnazhnuqsyigmqisrco
supabase db push
```

Do not edit an already-applied migration. Add a new migration, review it, apply it, and rerun security, performance, and health advisors.

## Auth configuration

Email/password Auth is used. Production should keep email confirmation enabled and configure a real SMTP sender and Site URL/redirect allowlist. For local multi-account QA, either use three inboxes you control or temporarily disable "Confirm email" in the development project's Authentication provider settings, create and onboard dedicated accounts, run the tests, then restore the intended setting. Never update `auth.users` directly to fake confirmation.

The current project has leaked-password protection disabled according to the security advisor. Enable it under Authentication password security when the project plan supports the feature. This is manual project configuration, not a database migration.

Browser-callable action RPCs cover manufacturing, shops, gifts, social controls, vehicles, property deeds, rentals, premium collections and business expansion. Their `SECURITY DEFINER` advisor findings are intentional API-surface warnings: each function authenticates through `private.current_citizen_id`, applies caller-scoped idempotency and rate limits, validates ownership and blocking, locks authoritative rows and has explicit authenticated-only grants. Private simulation and rent processors remain non-executable.

The `private.action_requests` and `private.action_rate_limits` control tables deliberately sit outside the exposed API schema. Browser roles have no table privileges; only reviewed definer-rights action functions use them. Supabase's broad-schema scanner may still flag their lack of RLS, so treat any future exposure or grant as a release blocker.

## Environment

Copy `.env.example` to ignored `.env.local` and set the project URL and active publishable key. Only these public values belong in the frontend. Test account variables are read by the Node smoke script and must remain uncommitted.

## Verification

```bash
npm test
npm run qa:bootstrap
npm run test:multiplayer
npm run test:milestone7
npm run analyze:economy
npm run build
```

Run `supabase/tests/multiplayer_invariants.sql` through a linked CLI or reviewed SQL runner. The anonymous portion of `test:multiplayer` always runs. `qa:bootstrap` creates or reuses three confirmed development identities and stores their credentials in ignored `.env.qa.local`. The Milestone 7 suite creates auditable property and rental fixtures, races two buyers for one deed, verifies replay and unauthorized mutation rejection, pays and ends a tenancy, checks insufficient funds and possession retention, completes and showcases a limited collection, and funds a business expansion.

For release browser QA, use three isolated Playwright contexts:

1. Player A registers, onboards, registers a producer, produces, and lists one unit.
2. Players B and C attempt that one-unit order concurrently; exactly one settles. Verify balances, inventory, ledger, tax, refresh persistence, and session restoration.
3. Verify idempotency by replaying the winner's key, insufficient funds, self-purchase, direct writes, and cross-account visibility.
4. Use a staging election (not the shared production election) for candidacy, one-ballot enforcement, finalization, presidential proposal, citizen policy voting, post-enactment tax settlement, welfare claims, and subsidised food purchases.
5. Inspect every affected screen at desktop and mobile sizes, screenshots, console errors, and failed requests.

The Milestone 5 schema is introduced by `20261219090000_build_a_life.sql` and `20261219093000_public_life_profiles.sql`. The first adds personal-life ownership and transactional actions; the second adds a deliberately narrow cross-player projection. Both were applied to the configured development project through the project-scoped Supabase MCP connection.

## Scheduling

The `sovereign-simulation-catchup` Cron job runs every ten minutes and `sovereign-rent-settlement` runs hourly at minute seven. Hourly, daily and rent processing functions are private and inaccessible to browser roles. Inspect `simulation_ticks`, `rental_payments` and Cron history when diagnosing missed cycles; unique due keys and locks make rent retries safe.

## Known limitations

- The founding reserve is finite but has no population-based retirement automation yet.
- Welfare and food-subsidy amounts are policy controlled, but the eligibility threshold and per-day subsidy caps remain constitutional defaults rather than separate proposals.
- Employment is immediate vacancy acceptance rather than employer-reviewed hiring.
- Read RPCs aggregate a bounded founding-world data set; pagination/aggregation must expand before a large order book or event history.
- No capacity claim has been established by load testing. Monitor database size, Auth email quotas, Cron duration, JSON read latency, and free-tier limits.
- Property has no mortgages, deposits, courts, upkeep or appreciation model. One tenant may hold one agreement and agreements use intentionally simple termination rules.
- Business brands are single-owner identities; there is no equity, franchising or shared corporate ownership yet.
- Premium goods use curated finite editions, but only the initial everyday consumer recipes are player-manufacturable in this milestone.
- Vehicles now alter regional travel time and eligible cargo capacity. They intentionally have no fuel, maintenance or driving simulation.
- The contextual guide is skippable and goals are record-derived, but there is not yet a dedicated multi-step onboarding quest or a fresh-account browser fixture beyond the existing confirmed QA identities.

## Milestone 8 migration assumptions

`20261221021807_milestone_8_living_world.sql` preserves every existing row. The single founding nation receives exactly five deterministic regions. Existing citizens and starter homes begin in Aster Crown; farms and food plots move to Willowmere, forestry and furniture to Greenweald, quarry/iron industry to Ironvale, river plots to Saltmere, and other legacy civic assets remain in the capital. A visit never changes a primary residence. Existing market orders inherit the seller business region or seller current location. No asset is deleted, no deed changes owner, and no inventory or balance is reset.

Before applying, confirm the linked project URL is exactly `https://nlnazhnuqsyigmqisrco.supabase.co`. After applying, run all invariant SQL and credentialed Milestone 8 scenarios before relying on the new Town view. The new `get_geography_state` definer warning is intentional for the same reasons as the other reviewed aggregate read RPCs; private arrival processors must never receive browser execute grants.

The migration adds minute-level `sovereign-travel-arrivals` and `sovereign-shipment-arrivals` Cron jobs. Both private processors are replay-safe and inaccessible to browser roles.

## Fishing sessions

Fishing uses `begin_fishing`, `hook_fish`, `reel_fish`, `settle_fishing`, `cancel_fishing` and `set_fishing_collection_visibility`. Mutations use caller-scoped idempotency and rate limits. A partial unique index prevents active sessions across tabs. Sessions expire after ten minutes, and only the current reel cue is returned.

Fishing reads the citizen location from the database and blocks gameplay settlement during active travel. The catch record stores original angler, habitat and condition. New settlements include bounded specimen measurements, and only retained catches receive an owner. Public collection reads require opt-in and respect both directions of blocking.

This limits replay, multiple-tab settlement and catch manipulation. It does not claim bot-proof browser play: automation can follow exposed cues. Economic extraction is bounded while release play remains available.

## Repeatable QA reporting

`npm run test:milestone8` completes legitimately due travel and shipments through authenticated RPCs, uses run-specific action identifiers, verifies duplicate delivery processing is inert, and reports passed, failed and unavailable coverage separately. `npm run test:logistics` validates three-account access control and checks the forestry/carrier/furniture prerequisites. Unavailable coverage exits with code 2 and must not be described as verified.

The reusable A/B/C identities still inhabit the shared founding world. Their balances, finite catalogue ownership, production cooldowns and elections are explicit prerequisites; no browser reset, privileged fixture RPC or money mint exists. A dedicated QA world remains preferable but requires changing the current one-citizen-per-auth-user identity model or provisioning more confirmed accounts. Fixture setup is never granted to `authenticated`.

## PX-1E rollout

The PX-1E forward migration is `20261227120000_px1e_progression_rebalance.sql`. Confirm `https://nlnazhnuqsyigmqisrco.supabase.co` before applying it. It preserves every existing balance, transaction and owned object. Future system sales use the revised catalogue prices; no retroactive refund, revaluation or confiscation occurs.

After applying, run `scripts/employment-sql-check.mjs` in isolated PostgreSQL and repeat it under the hosted authenticated role. Verify two paid shifts may settle on one UTC day, a third is rejected, the eight-shift UTC-week bound is enforced, standard and interactive work share the allowance, concurrent attempts cannot claim the same numbered slot, and every wage transaction remains balanced. Then verify the 4,500 SC registration settlement divides into 3,500 SC business cash and 1,000 SC treasury income.

The repository environment used for local PX-1E implementation confirmed the target URL and completed the isolated migration chain, but had no Supabase CLI or project-scoped DDL/advisor channel. The migration therefore remains pending hosted application and advisor review; a passing credentialed smoke read is not evidence that pending DDL was applied.

## PX-1E2 verification and hosted rollout

The forward migrations are `20261228084507_px1e2_fishing_exchange.sql` and `20261228085213_px1e2_town_discovery.sql`. Their prerequisite is the full committed chain including the PX-1E progression migration. The current session has the project-scoped MCP entry configured for `nlnazhnuqsyigmqisrco`, but no database or advisor tools from that server were available. The Supabase CLI reached the target and returned `AccessTokenRequiredError` during its remote migration-list check. This session did not obtain hosted migration history or apply DDL.

### Restore the project connection

1. In Codex, check the existing entry with `codex mcp get supabase`. It must point at `https://mcp.supabase.com/mcp?project_ref=nlnazhnuqsyigmqisrco` with database, debugging and development capabilities. Run `codex mcp login supabase`, grant access in the browser to the organization that owns this project, then reload the Codex session and confirm `get_project_url` or the linked database target.
2. For the CLI path, run `npx supabase@3.8.0 login` in the operator's terminal, or provide the session with a scoped token that permits database, project and advisor access for this project. Keep the token in the local credential store or process environment. The public app key and QA citizen logins do not grant schema access.
3. Run `npx supabase@3.8.0 migration list --remote=nlnazhnuqsyigmqisrco`. Compare each version against `supabase/migrations`. Snapshot existing balances, deeds, possessions and ledger counts through the authorized database channel. Run `npx supabase@3.8.0 db push --remote=nlnazhnuqsyigmqisrco --dry-run --skip-vault` and compare the proposed IDs to the reviewed list. Resolve a history discrepancy before applying the migration.
4. Apply the reviewed list using project-scoped MCP or `npx supabase@3.8.0 db push --remote=nlnazhnuqsyigmqisrco --skip-vault`. Recompare migration history, constraints, indexes and function grants. Run `npx supabase@3.8.0 db query --remote=nlnazhnuqsyigmqisrco --read-only --file supabase/tests/multiplayer_invariants.sql`.
5. Run `npx supabase@3.8.0 db advisors --remote=nlnazhnuqsyigmqisrco --type all --level info` for security and performance. Inspect project health in the Supabase Dashboard or the project-scoped MCP health report. The authenticated-only read projections and action functions are intentional definer boundaries. Check unrelated advisor findings and verify snapshots, revised catalogue prices, two-shift daily settlement, the weekly cap, and the new flows using dedicated confirmed QA accounts.

See the [Supabase MCP connection guide](https://supabase.com/docs/guides/getting-started/mcp) and [migration guide](https://supabase.com/docs/guides/deployment/database-migrations).

### Isolated verification

Use a separate directory for the test dependency. With `embedded-postgres` installed there, run `node scripts/room-sql-check.mjs <directory>`. The test provisions a fresh PostgreSQL cluster on loopback and runs the complete migration chain, authenticated-role scenarios and invariant SQL. Auth claim lookup and Cron scheduling are local stand-ins. The suite exercises vehicle resale with founding stock, candidacy in a fixture election, co-located market buyers and new fish-exchange races. It also verifies a legacy catch and preserved balance, ownership and ledger records across migration. It never uses a linked project. The companion `scripts/fishing-sql-check.mjs` and `scripts/employment-sql-check.mjs` accept an isolated PGlite package path.

For browser QA, set `SOVEREIGN_BROWSER_FIXTURE_PORT=5176` in the shell running the PostgreSQL script. In a second shell set `VITE_SUPABASE_URL=http://127.0.0.1:5176` and `VITE_SUPABASE_PUBLISHABLE_KEY=local-browser-fixture`, then run `npm run dev -- --host 127.0.0.1 --port 5177` and visit `http://127.0.0.1:5177/?mode=multiplayer`. The loopback-only fixture accepts `angler@fixture.local`, `buyer@fixture.local` and `visitor@fixture.local` with the fixture password `local-fixture`. These are generated test identities. Gameplay runs through the actual isolated PostgreSQL RPCs under the matching role. The stand-in does not verify hosted Auth, PostgREST, or advisory behavior.
