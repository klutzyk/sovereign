# Economy

## Exact currency and conservation

The Sovereign Crown uses integer cents (`1 SC = 100 cents`). PostgreSQL `bigint` stores all balances and settlement amounts. The UI only formats those integers for display.

Currency exists in citizen, business, national treasury, and founding reserve accounts. Every mutation writes a named ledger transaction and entries whose signed amounts sum to zero. A deferred constraint trigger rejects an unbalanced transaction. Account checks and locked updates prevent negative balances.

The initial money supply is allocated explicitly at genesis. Citizens who joined during the founding milestones keep their original 15,000 SC endowment and every asset bought with it. New citizens receive a 3,000 SC starting fund from the founding reserve exactly once. This is enough to make personal choices without immediately buying an upgraded home or enterprise. Registering a business still moves 12,000 SC from the citizen: 3,500 SC becomes business operating cash and the remainder enters the treasury. No work or production action creates money.

## Resources and production

Inventories store available and reserved whole units. Creation and destruction are explicit movements. The founding grant includes six food, three wood, one stone, and zero iron.

| Producer | Input | Output | Operating expense |
| --- | --- | --- | --- |
| Farm | extraction rule | 3 food | 1.15 SC |
| Timber company | extraction rule | 2 wood | 1.40 SC |
| Quarry | extraction rule | 2 stone | 1.75 SC |
| Ironworks | 2 stone | 1 iron | 2.60 SC |
| Fibre farm | extraction rule | 3 fibre | 5.00 SC |

Consumer production is a separate, explicit layer. It consumes business-owned raw-resource inventory, pays an operating expense to the treasury, and adds whole units to business product stock. The first complete recipes are:

| Workshop | Inputs | Output | Duration | Operating expense |
| --- | --- | --- | --- | --- |
| Furniture | 3 timber + 1 iron | 2 pine tables | 60 min | 18 SC |
| Furniture | 4 timber + 3 fibre | 1 green sofa | 120 min | 32 SC |
| Clothing | 2 fibre | 2 market scarves | 60 min | 12 SC |
| Decoration | 1 iron + 1 stone | 2 reading lamps | 60 min | 15 SC |
| Decoration | 1 timber + 1 fibre | 2 Aster prints | 90 min | 17 SC |

Production windows are enforced per business and recipe. Outputs enter locked product stock; opening a shop listing reserves real units, and settlement removes exactly one reserved unit for one authoritative possession.

Manual production is limited to once per hour. Scheduled hourly settlement uses the same stored recipes and debits business cash into the treasury. Daily settlement consumes citizen food and records wellbeing consequences when food is unavailable.

## Marketplace

Every sell order reserves real citizen or business stock transactionally. Buying locks the order, buyer and seller accounts, and both inventories; validates ownership, remaining stock, and funds; then transfers goods, seller proceeds, and market tax in one transaction. A buyer cannot purchase their own listing. Cancellation releases only the remaining reserved stock.

The cold-start market is the explicitly labelled `Founding Market Reserve`, a system-operated business with finite seeded inventory and cash. It does not impersonate a human. As player liquidity grows, reserve orders can be reduced or retired through a future reviewed migration; they are never replenished by a hidden client action.

## Labour and tax

A citizen has at most one active employment contract and may settle one optional shift per UTC day. Baseline gross wages now range from 65 SC in entry agriculture/public work to 110 SC in skilled industry; consumer manufacturing sits between 75 SC and 90 SC. The employer business pays the gross wage. Income tax moves directly to the treasury and the net wage enters the citizen account. A unique work-day constraint and idempotency key prevent duplicate payment.

Each completed shift adds ten occupation experience. Promotions at 50 and 150 experience raise the contract wage by 5%. Experience belongs to the current contract and supports meaningful progression without permanent character classes or mandatory streaks.

Market, income, and corporate tax rates are stored as integer basis points. Only an elected, in-term president may introduce a bounded tax proposal; it must remain open to citizen voting for at least 24 hours and is applied only by server-side window finalization.

## Treasury spending

An in-term president may also propose a daily welfare amount or essential-food subsidy rate. The same 24-hour citizen vote and majority rule applies. Approved programs become effective at finalization and produce a public policy event.

Welfare is available once per UTC day to citizens whose wellbeing is at or below 45. The configured payment moves from the national treasury account to the citizen account in one balanced ledger transaction; a unique citizen/program/day record and caller idempotency prevent duplicate settlement. An empty treasury rejects the claim.

Food subsidy is applied automatically at market settlement to at most five food units per citizen per UTC day. The subsidisable price is capped at 10 SC per unit and the policy rate is capped at 50%. The buyer pays gross price less subsidy, the seller still receives after-tax proceeds, and the treasury receives tax less subsidy. If the treasury cannot fund the subsidy, the purchase may continue at full price; balances never go negative and no currency is created.

## Homes and personal goods

Every citizen receives the basic Starter Apartment at no charge. Future purchases use the rebalanced prices: Garden Cottage 7,500 SC, Family Home 25,000 SC, Hilltop Villa 75,000 SC, and Aster Mansion 250,000 SC. Existing ownership is untouched. The cottage is a medium worker goal, the family home represents sustained employment or a growing enterprise, and prestige homes are long-term ambitions.

The town shop retains only goods without a player recipe. Producible furniture, clothing and decorations are sold through player-business listings. A finite Founding Market Reserve holds six fallback units of each initial product at deliberately higher prices and is never replenished by a tick. This keeps the world usable at low population without permanently undercutting player shops.

Consumer purchases transfer gross funds from the citizen to the seller business, with market tax going to the treasury. Second-hand sales transfer funds from buyer to seller citizen under the same tax rule. Gifts never create currency. Shop settlement, resale and accepted gifts all update the same `citizen_possessions` ownership row used by home furnishing, preventing an item from being equipped and transferred at once.

## Progression assumptions and simulated results

### Vehicles

Aster Civic Motors begins with a finite, non-replenishing edition: 40 Aster Pedal bicycles at 350 SC, 25 Wren scooters at 1,600 SC, 16 Morrow compact cars at 6,000 SC, 10 Hearthline family cars at 12,500 SC, six Vesper premium sedans at 28,000 SC, three Kestrel sports cars at 65,000 SC, and two Auric luxury tourers at 140,000 SC. Prices are fixed only for the initial dealership sale. The system shows remaining stock; after an edition sells out, supply can return only through genuine citizen resale.

Dealership purchases move citizen money into the national treasury. Citizen resale moves gross payment from buyer to seller, with the current market tax moved to the treasury. Both paths use locked accounts, integer cents, a balanced ledger, an immutable sale record and caller-scoped idempotency. Listing a vehicle removes it from active use; cancellation restores it to the garage, while settlement transfers the canonical ownership row exactly once.

The 3,000 SC starting fund can buy a bicycle or scooter but not a compact car. At 12% income tax, the compact is approximately 53 ordinary-worker shifts or 31 skilled-worker shifts beyond the starting fund; the 12,500 SC family car is about 167 or 99; the 140,000 SC luxury vehicle is about 2,396 or 1,416. These are deterministic wage-only comparisons, not promises about player behaviour or investment returns. Vehicle resale prices are player-set between 100 SC and 1,000,000 SC and are never guaranteed to appreciate.

`npm run analyze:economy` deterministically evaluates the configured starting fund, reference wages and goal prices. At the current 12% income-tax assumption, net shift pay ranges from 57.20 SC to 96.80 SC. After the 3,000 SC starting fund, an ordinary 65 SC/day worker needs about 79 optional shifts for a cottage; a skilled 110 SC/day worker needs about 47. Business registration takes about 157 and 93 shifts respectively if funded only by wages. A family home is a substantially longer goal, intended to combine career and enterprise income.

The reference pine-table batch assumes founding-reserve input prices and a competitive 280 SC player price per table. Two tables produce 560 SC gross, 28 SC market tax and 56.40 SC of explicit input/operating costs, leaving 475.60 SC before wages and other business costs. This is an analytical scenario, not evidence of actual player demand or enjoyment. Prices remain configurable through versioned catalogue/recipe data and should be revisited after human playtesting.

Homes have a fixed set of furnishing slots. Furnishing changes ownership presentation only: it neither creates goods nor grants passive income. The catalogue is intentionally small so a future migration can connect consumer-good recipes and player sellers without replacing the ownership model.

## Verification invariants

`supabase/tests/multiplayer_invariants.sql` also rejects duplicate benefits, malformed government transfers, subsidy amounts outside their trade gross, daily subsidy-cap violations, multiple primary homes, unbacked paid homes, cross-owner furnishings, negative dealership stock, invalid active garages, mismatched resale ownership and unbalanced vehicle sales. `scripts/multiplayer-smoke.mjs` checks anonymous denial and, with three confirmed test accounts, genuine social interaction plus home, possession and vehicle affordability, persistence, concurrency, ownership, privacy, and idempotency behaviour.
