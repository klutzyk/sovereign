# Economy

## Exact currency and conservation

The Sovereign Crown uses integer cents (`1 SC = 100 cents`). PostgreSQL `bigint` stores all balances and settlement amounts. The UI only formats those integers for display.

Currency exists in citizen, business, national treasury, and founding reserve accounts. Every mutation writes a named ledger transaction and entries whose signed amounts sum to zero. A deferred constraint trigger rejects an unbalanced transaction. Account checks and locked updates prevent negative balances.

The initial money supply is allocated explicitly at genesis. A new citizen's 15,000 SC grant moves from the founding reserve exactly once. Registering a business moves 12,000 SC from the citizen: 3,500 SC becomes business operating cash and the remainder enters the treasury. No work or production action creates money.

## Resources and production

Inventories store available and reserved whole units. Creation and destruction are explicit movements. The founding grant includes six food, three wood, one stone, and zero iron.

| Producer | Input | Output | Operating expense |
| --- | --- | --- | --- |
| Farm | extraction rule | 3 food | 1.15 SC |
| Timber company | extraction rule | 2 wood | 1.40 SC |
| Quarry | extraction rule | 2 stone | 1.75 SC |
| Ironworks | 2 stone | 1 iron | 2.60 SC |

Manual production is limited to once per hour. Scheduled hourly settlement uses the same stored recipes and debits business cash into the treasury. Daily settlement consumes citizen food and records wellbeing consequences when food is unavailable.

## Marketplace

Every sell order reserves real citizen or business stock transactionally. Buying locks the order, buyer and seller accounts, and both inventories; validates ownership, remaining stock, and funds; then transfers goods, seller proceeds, and market tax in one transaction. A buyer cannot purchase their own listing. Cancellation releases only the remaining reserved stock.

The cold-start market is the explicitly labelled `Founding Market Reserve`, a system-operated business with finite seeded inventory and cash. It does not impersonate a human. As player liquidity grows, reserve orders can be reduced or retired through a future reviewed migration; they are never replenished by a hidden client action.

## Labour and tax

A citizen has at most one active employment contract and may settle one shift per UTC day. The employer business pays the gross wage. Income tax moves directly to the treasury and the net wage enters the citizen account. A unique work-day constraint and idempotency key prevent duplicate payment.

Market, income, and corporate tax rates are stored as integer basis points. Only an elected, in-term president may introduce a bounded tax proposal; it must remain open to citizen voting for at least 24 hours and is applied only by server-side window finalization.

## Treasury spending

An in-term president may also propose a daily welfare amount or essential-food subsidy rate. The same 24-hour citizen vote and majority rule applies. Approved programs become effective at finalization and produce a public policy event.

Welfare is available once per UTC day to citizens whose wellbeing is at or below 45. The configured payment moves from the national treasury account to the citizen account in one balanced ledger transaction; a unique citizen/program/day record and caller idempotency prevent duplicate settlement. An empty treasury rejects the claim.

Food subsidy is applied automatically at market settlement to at most five food units per citizen per UTC day. The subsidisable price is capped at 10 SC per unit and the policy rate is capped at 50%. The buyer pays gross price less subsidy, the seller still receives after-tax proceeds, and the treasury receives tax less subsidy. If the treasury cannot fund the subsidy, the purchase may continue at full price; balances never go negative and no currency is created.

## Homes and personal goods

Every citizen receives the basic Starter Apartment at no charge. Better homes are deliberate savings goals paid to the treasury: Garden Cottage 2,500 SC, Family Home 8,000 SC, Hilltop Villa 24,000 SC, and Aster Mansion 75,000 SC. The cottage is attainable from the 15,000 SC founding grant or ordinary work, the family home represents sustained progress, and the two prestige homes require longer-term earnings or successful enterprise. Existing balances and wages were left unchanged.

The initial town shop contains nine fixed furniture, decoration, clothing, accessory, and collectible items priced from 18 SC to 120 SC. These accessible purchases make the first earned wage visibly useful without trivialising housing. The shop is explicitly system-provided during the low-population phase; purchases move money from the citizen to the national treasury and do not create money or industrial resources. Duplicate ownership is rejected.

Homes have a fixed set of furnishing slots. Furnishing changes ownership presentation only: it neither creates goods nor grants passive income. The catalogue is intentionally small so a future migration can connect consumer-good recipes and player sellers without replacing the ownership model.

## Verification invariants

`supabase/tests/multiplayer_invariants.sql` also rejects duplicate benefits, malformed government transfers, subsidy amounts outside their trade gross, daily subsidy-cap violations, multiple primary homes, unbacked paid homes, and cross-owner or invalid-slot furnishings. `scripts/multiplayer-smoke.mjs` checks anonymous denial and, with three confirmed test accounts, genuine social interaction plus home and personal-item affordability, persistence, concurrency, ownership, privacy, and idempotency behavior.
