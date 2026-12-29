# Architecture

## Two explicit modes

```text
Persistent multiplayer                     Isolated local demo
React multiplayer views                    React demo views
  ↓ authenticated intent RPCs                ↓ pure TypeScript actions
RLS-protected PostgreSQL                    deterministic GameState
  ↓ locked, idempotent transactions           ↓ snapshots
ledger / inventory / world records          localStorage
  ↑
Supabase Cron catch-up
```

`SovereignRoot` selects persistent mode by default. It never falls back to local state after a network or backend error. The user must explicitly open demo mode.

## Browser boundary

`src/multiplayer/supabase.ts` creates the official Supabase client from public Vite configuration. `MultiplayerApp.tsx` manages Auth, onboarding, safe read RPCs, navigation, and intent forms. It formats currency but never calculates or applies authoritative outcomes. Sessions use the Supabase client's persisted, refreshed browser session.

S1 adds private records for recognition and national fishing records. Row triggers run in the same transactions as authoritative gameplay. Read RPCs shape public profiles, individual accomplishments, The Aster Times and national standings. An authenticated viewer's two-way blocks apply to those projections. The Vite client renders `/citizens/<id>` and `/accomplishments/<id>`. The optional Node entry point serves the same build and supplies crawler metadata using anonymous RPCs and server-side escaping. See [S1 operations](S1_OPERATIONS.md).

The local prototype remains in `src/App.tsx`, `src/domain`, and `src/adapters/localSimulation.ts`. It is useful for seeded design experiments and is not a security boundary.

## Database boundary

Versioned migrations under `supabase/migrations` define:

- Identity and world: `worlds`, `nations`, `citizens`, `citizen_profiles`.
- Economy: `accounts`, `ledger_transactions`, `ledger_entries`, `resources`, `inventories`, `inventory_movements`.
- Assets and work: `land_plots`, `business_recipes`, `businesses`, `employment_contracts`, `work_shifts`.
- Exchange: `market_orders`, `market_trades`, including recorded treasury subsidy amounts.
- Republic: `government_institutions`, `elections`, `candidates`, `ballots`, `policy_proposals`, `policy_votes`.
- Civic charter: private population and roll checks, fixed terms, appointments, escrow commitments and referendum receipts. Browser clients read civic projections or submit intents through restricted action RPCs.
- Time and history: `simulation_ticks`, `world_events`.
- Society: `citizen_achievements`, `political_parties`, memberships, endorsements, public statements, comments, reactions, reports, and citizen blocks.
- Personal life: fixed `home_catalog` and `possession_catalog` records plus citizen-owned homes, possessions, primary residence, room furnishings, profile privacy and onboarding state.
- Connected economy: normalized consumer recipes and inputs, locked business product stock, shop listings and sales, second-hand listings, consent-based gifts, friendships and home-access rules.
- Vehicles: a fixed illustrated catalogue, nation-scoped finite dealership stock, canonical citizen ownership, one active vehicle per citizen, resale listings, immutable sale history and independent garage privacy.
- Wealth and lifestyle: finite property supply, canonical deeds, resale history, rental listings/agreements/payments, limited premium editions, curated public showcases, business brands and paid capability expansions.
- Public spending: `government_payments` and `essential_subsidy_usage`, tied to ledger transactions and UTC benefit windows.
- Private control records: action idempotency and rate-limit tables in the non-exposed `private` schema.

Public tables deny mutation to browser roles. Narrow `SECURITY DEFINER` action functions authenticate with `auth.uid()`, validate ownership and limits, lock affected rows, mutate all related records atomically, and complete a caller-scoped idempotency record. Search paths are empty and object names are schema-qualified. Read RPCs are `SECURITY INVOKER` and therefore remain under RLS.

`get_society_state`, `get_personal_context`, `get_life_state`, `get_vehicle_state`, `get_wealth_state`, `get_public_life_profile`, and `get_public_vehicle_profile` are deliberate exceptions to the invoker-read rule. They relate public profiles, employment, caller-owned activity, blocks, party controls, program eligibility, personal ownership, and public lifestyle presentation while the underlying records remain private under RLS. They use definer rights, an empty search path, authenticated-only execution and fixed projections that exclude user IDs, email, other players' balances, inventories and private ledgers. Public possession and vehicle projections honour separate explicit privacy settings; possession profiles expose only the owner's six selected showcase slots.

Life purchases use narrow action RPCs. They lock the citizen and treasury accounts in a stable order, validate fixed active catalogue records, reject duplicate ownership and insufficient funds, then write an exactly balanced citizen-to-treasury ledger transaction before recording ownership. Primary-home and furnishing actions prove ownership inside the same transaction. Caller-scoped idempotency and rate limits protect every mutation.

Player shop and resale settlement extend the same pattern: lock listing, stock or possession, and all accounts in stable order; validate ownership, availability and funds; write balanced buyer, seller and treasury entries; then change the canonical possession owner. Open resale listings and pending gifts exclude furnishing, and furnishing rejects either transfer state. Browser roles never mutate these tables directly.

Vehicle settlement follows that pattern with nation-scoped dealership stock and a single canonical `citizen_vehicles` owner. Dealership purchases lock stock plus citizen and treasury accounts. Resales lock the listing, vehicle and all three accounts before changing ownership. Partial unique indexes prevent multiple open listings for one vehicle and multiple active vehicles for one citizen; sale history points to the balanced ledger transaction.

Property resale locks the listing, deed and ordered account set before changing `citizen_homes.citizen_id`; a partial index prevents duplicate open listings and occupied/primary deeds are ineligible. Rental occupancy is a separate agreement rather than a change of deed ownership. Unique partial indexes prevent overlapping occupancy and multiple tenant agreements. Cron calls the private due-rent processor hourly; `(agreement,due_at)` uniqueness, advisory locking and account locks make settlement replay-safe. Tenant furnishings record the possession owner and are removed from the room—not transferred—when occupancy ends.

Business expansion stores explicit production, retail and staffing levels. Production level increases batch size while multiplying inputs and operating expense, retail level raises the simultaneous listing cap, and staffing adds a real vacancy. Expansion settlement moves business cash to the treasury before capability changes.

The deferred ledger trigger runs with definer rights so it reconciles the complete transaction rather than the caller's RLS-visible subset. Signed-in users receive schema resolution plus execute permission only for the identity lookup helper; all simulation and settlement helpers remain non-executable.

## Scheduling and scale

`pg_cron` invokes `private.catch_up_simulation()` every ten minutes and `private.process_due_rents(now())` at minute seven of every hour. Simulation catches up no more than 24 hourly and seven daily windows per invocation. Unique tick and rent-obligation keys plus transaction-scoped advisory locks make retries idempotent and prevent overlapping settlement. Business batches are capped and use `FOR UPDATE SKIP LOCKED`.

Reads are bounded: player ledgers, trades, events, and tick histories have limits. The client does not maintain a constant Realtime subscription or polling loop. At larger populations, likely bottlenecks are JSON aggregation read RPCs, event-table growth, order-book breadth, and simulation batches. The current design targets an early asynchronous population but makes no untested capacity claim.

## Deployment

The Vite output is a static Cloudflare Pages-compatible bundle. Supabase provides Auth, PostgreSQL, PostgREST RPCs, and Cron. No paid infrastructure or deployed frontend is included here.

## Living-world authority

Five deterministic `regions` and undirected `region_connections` locate plots, businesses, home catalogue entries and market listings. Private `citizen_locations` distinguish current location from residence. Persistent `travel_journeys`, reserved-inventory `shipments`, citizen-authored `community_events` with genuine attendance, and ledger-backed `public_projects` extend the existing canonical ownership records rather than duplicating them.

`get_geography_state` is a narrow authenticated definer projection. It exposes the caller's current location, residence, journeys, shipments and eligible inventories plus public regional opportunities, events and project totals. It never exposes another citizen's current location or travel history. Its definer rights, empty search path, fixed projection and authenticated-only grant are intentional; all underlying geography tables keep RLS enabled and no browser table grants.

Travel and shipment arrival processors run every minute. They select only due rows, lock with `FOR UPDATE SKIP LOCKED`, change a one-way status exactly once and move canonical location/inventory state in the same transaction. The public finish RPCs invoke the same private processors for a responsive arrival button. Unique active-journey and action-idempotency constraints prevent incompatible concurrent travel or replayed dispatch.

Delivery contracts are authoritative aggregates. Browser roles have no direct table grants; `get_logistics_state` provides a caller-scoped projection. Request RPCs validate ownership, route, capacity and funds, lock inventory/accounts in stable ID order, and create a dedicated nation-scoped escrow account. Completion, cancellation and UTC expiry are one-way, idempotent, ledger-balanced transitions. Private release and regional-rebate helpers are not executable by browser roles.

Marketplace wrappers retain the established settlement functions in the private schema and add first-execution location checks. Completed idempotent replays remain available after travel.

## PX-1C fishing boundary

`src/domain/fishing.ts` owns stable locations, species, cue mapping and deterministic preview selection. `src/Fishing.tsx` renders the shared environment, accessible decisions, reveal and journal. Preview fishing is browser-local and non-transferable.

Persistent authority lives in `20261226110000_px1c_fishing.sql`. Private sessions hide species identity until a validated reel completes. RPCs validate caller, current region, active travel, ownership, status, expiry, choice, replay key and daily retention. PX-1E2 gives an owned specimen to each kept catch. Current inventory is projected from that canonical owner. The original angler, UTC retention, habitat and discovery history remain unchanged after a transfer. Browser roles use reviewed read and action RPCs.

## PX-1D room placement

`src/domain/homeLayout.ts` defines the client grid, floor and wall footprints, tier capacity and collision checks. The preview reducer uses these rules. The database derives its matching rules from a private footprint catalogue and the home tier. A save submits coordinates and possession IDs. The authoritative function derives each item's category and footprint from its owned catalogue record.

`src/home/HomeArt.tsx` maps stable visual keys to art sources, visual heights and normalised anchors. The renderer supports an inline SVG or an image URL. The clay vase uses a standalone SVG. To replace a piece with SVG, transparent WebP or PNG, preserve its key, align the transparent canvas to its anchor and compare scale and occlusion in the editor and room view. Changing a gameplay footprint requires a coordinated domain and SQL change and a review of saved layouts. Wall, rug and floor depth ordering is deterministic. CSS scales the illustrated scene and grid together.

The forward migration adds coordinates to `home_furnishings` and enforces one row per possession. The seven former slot names map to initial cells. Legacy slot RPCs delegate to the validated save. Workshop stock, purchases, deliveries, resale, gifting and tenancy procedures continue to reference canonical ownership and placement records.

The save locks the active agreement if present, then the deed and caller-owned possessions in stable ID order. It checks revision, size, finish, ownership, occupancy, overlap and transfer state. Placements, finish and the first-room accomplishment settle atomically with caller-scoped replay protection. Saves, tenancy departure and deed transfer advance the deed revision. The focused editor snapshots the revision when opened and batches local changes into one save.

The caller projection identifies editable pieces and fixed landlord pieces. Public visits use existing relationship and blocking checks. Their projection contains synthetic piece IDs and the resident's saved visual layout. Private inventory, funds and revisions stay behind authenticated owner reads. Drafts live in the editor. The primary room travels with the Life read and additional homes load on demand.

## Consumer preview boundary

PX-1B uses a private current-assignment row per citizen and a bounded skill row per citizen and profession. Assignment creation locks the active contract and snapshots the profession and available advanced option. An assignment can resume until 15 minutes or UTC rollover, whichever comes first. Opening a different profession replaces the current drill. Completion locks the contract before the assignment and invokes the existing payroll transaction. Payroll and the unique citizen/day key arbitrate standard versus interactive settlement. Receipts and caller-scoped idempotency cover retries, including a second key on an already settled assignment. The server validates the work plan and derives skill advances. Browser roles receive execute access to the three public RPCs and zero table privileges. Preview uses independent local state and mirrors the decision rules for immediate feedback.

`PreviewApp` is a bounded local experience. Its state is stored under a versioned browser key, and all economic transitions live in the pure `src/domain/preview.ts` reducer with integer-cent tests. It does not call multiplayer RPCs or reuse authoritative account identifiers. `SovereignRoot` owns the explicit preview, persistent multiplayer and development-sandbox boundary. The five consumer destinations share language with multiplayer, but no preview money, employment, possession or furnishing record is transferable.

PX-1A permits one narrow preview-to-registration bridge: bounded name, biography, aspiration and structured cosmetic identifiers may be stored in Supabase Auth user metadata during ordinary sign-up and are revalidated by `onboard_citizen_with_profile`. The wrapper runs the established founding onboarding and profile update within one database transaction. Economic preview state is neither written to Auth metadata nor accepted by the RPC. `update_character_profile` is caller-scoped, rate-limited and idempotent; browser roles still have no direct mutation grant on `citizen_profiles`.

## PX-1E progression and visual boundary

`src/domain/ambitions.ts` converts existing work, ownership, room, friendship, fishing, collection, business and reputation facts into presentation-only milestones. It creates no persistent score, reward account or economic outcome. Multiplayer facts remain authoritative at their existing sources; the client merely selects the current path and nearby incomplete steps. Changing aspiration continues through the reviewed profile RPC and carries no penalty.

`20261227120000_px1e_progression_rebalance.sql` changes future catalogue prices and the paid-work cadence without rewriting balances, deeds, vehicles, possessions or ledger history. A contract row lock serialises allowance checks. `(citizen_id, work_day, shift_number)` prevents duplicate daily slots, while the function counts the UTC week before settlement. Existing employer, citizen and treasury locks, balanced ledger entries, action idempotency and role grants remain the authority boundary.

`docs/VISUAL_ASSETS.md` and `public/game-assets/manifest.json` define presentation keys and replacement constraints independently of canonical economic IDs. Missing external art falls back to the existing procedural renderer. Asset replacement cannot change room footprints, ownership, supply or activity settlement.

## PX-1E2 fish resale and society reads

The exchange migration extends the existing resale and gift tables with a mutually exclusive catch reference. A migration check reconciles historical catch counts against the old aggregate before replacing it with an ownership view. Legacy catches retain unknown measurements. New settlements generate bounded species measurements on the server, preserve location and condition, and store the original angler for personal bests. The six-kept UTC-day limit applies to catches by that angler, independently of current ownership.

Listings and offers lock the catch and reject an existing reservation. Resale uses the current market tax, the listing's fixed region, locked buyer location, and stable account lock order. Acceptance moves the catch owner once in the same transaction as the balanced ledger, and caller-scoped replay prevents duplicate transfers. Gift acceptance requires mutual friendship, regional presence and consent. Browser roles cannot query private catch rows or mutate shared transfer records directly.

The Town discovery read projects live enterprises, stock, job vacancies, home sharing, collections, public events and transport offers. It requires an active citizen, scopes to the viewer's nation and world, filters both directions of blocking, and applies home friendship and collection visibility checks. Entries link to their existing views. The projection returns neither citizen travel history nor private economic records.

## S3A credential authority

`get_workplace` projects the caller's portfolio, including between contracts. `begin_career_assignment` shares the ordinary assignment rate limiter and validates the active contract, the trade and the current UTC allowance. The chosen brief is stored on the assignment. Switching briefs before settlement replaces the session identifier. Old clients can still begin ordinary practice with the existing signature.

Standard and interactive payroll take the same transaction-scoped caller lock before touching a wage rate-limit row or employment contract. The private wage settlement retains its ledger behaviour and limits. Interactive settlement validates the plan against the stored brief, then links qualifying evidence to the paid shift in the same transaction. The evidence keys bind distinct briefs and days to a citizen and a profession. Qualifications and the early advanced-tool unlock are derived from evidence. S1 recognition provides public presentation under the existing consent and blocking rules. Only the first credential is eligible for a career headline. The evidence table and private settlement functions are restricted to database authority.

The renderer reads stable visual IDs from the static art manifest. Raster overlays are decorative and cannot change hit targets or settlement. The Vite-only asset gallery uses fixture state and is excluded from the production bundle. See [Art production](ART_PRODUCTION.md) for the complete delivery contract.
