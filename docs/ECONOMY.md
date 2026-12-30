# Economy

## Exact currency and conservation

The Sovereign Crown uses integer cents (`1 SC = 100 cents`). PostgreSQL `bigint` stores all balances and settlement amounts. The UI only formats those integers for display.

Currency exists in citizen, business, national treasury, founding reserve and explicitly linked escrow accounts. Every mutation writes a named ledger transaction and entries whose signed amounts sum to zero. A deferred constraint trigger rejects an unbalanced transaction. Account checks and locked updates prevent negative balances.

S2 project pledges move from the citizen account to the project escrow. An appropriation reserves the eligible gap and any historical pledges still in treasury by transferring that amount from treasury to the same escrow. Citizens see the exact reservation and remaining balance before approving. On approval, escrow transfers the project’s unspent funding to the founding reserve. On rejection, only the treasury-funded reservation returns to treasury. The balance invariants include every escrow account.

A project can draw at most 2,500 SC in new treasury spending, and a reservation must leave 10,000 SC plus other earlier project pledges available. Existing benefits and essential transactions retain their rules. The cap is 0.5% of the 500,000 SC genesis treasury. At that scale the three-decision allowance and competition among projects constrain the agenda more than the default balance. Tight treasury cases still prevent reservations without affecting balances already committed.

The initial money supply is allocated explicitly at genesis. Citizens who joined during the founding milestones keep their original 15,000 SC endowment and every asset bought with it. New citizens receive a 3,000 SC starting fund from the founding reserve exactly once. This is enough to make personal choices without immediately buying an upgraded home or enterprise. Registering a business still moves 12,000 SC from the citizen: 3,500 SC becomes business operating cash and the remainder enters the treasury. No work or production action creates money.

PX-1A character appearance and aspiration are explicitly non-economic. Updating them writes no ledger entry, creates no resource and changes no wage, price, tax, reputation or political authority. Preview Auth metadata contains only bounded identity preferences. Changed player-facing price, rent, contribution and service forms accept SC decimals and convert their string representation exactly to integer cents before calling the existing authoritative RPCs; the database continues to validate integer-cent bounds.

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

PX-1B assignments settle through the same shift and ledger path. Across both work modes, the business funds the contract wage, the treasury receives integer-rounded income tax, and the citizen receives the net. Practice results produce zero inventory units and zero sale proceeds. Scheduled production, manual manufacturing, input costs and staffing capacity continue to govern player-owned firms.

The simulated 28-shift Public Works scenario with a 65 SC base and 12% tax debits 1,939.21 SC from the employer, pays 1,706.38 SC net and transfers 232.83 SC to the treasury. A worker who takes eight shifts in the same period receives 466.18 SC net. Both totals include the applicable contract promotions and are identical between work modes. At base pay, one, three and twelve workers cost 65, 195 and 780 SC per day respectively. The original finite 500,000 SC payroll seed covers roughly 7,692, 2,564 or 641 days in that base-only illustration. Actual runway depends on the current balance, promotion mix and participation. Assignment specialisation has no cash value and the daily settlement cap bounds automation.

Market, income, and corporate tax rates are stored as integer basis points. Only an elected, in-term president may introduce a bounded tax proposal; it must remain open to citizen voting for at least 24 hours and is applied only by server-side window finalization.

## Treasury spending

An in-term president may also propose a daily welfare amount or essential-food subsidy rate. The same 24-hour citizen vote and majority rule applies. Approved programs become effective at finalization and produce a public policy event.

Welfare is available once per UTC day to citizens whose wellbeing is at or below 45. The configured payment moves from the national treasury account to the citizen account in one balanced ledger transaction; a unique citizen/program/day record and caller idempotency prevent duplicate settlement. An empty treasury rejects the claim.

Food subsidy is applied automatically at market settlement to at most five food units per citizen per UTC day. The subsidisable price is capped at 10 SC per unit and the policy rate is capped at 50%. The buyer pays gross price less subsidy, the seller still receives after-tax proceeds, and the treasury receives tax less subsidy. If the treasury cannot fund the subsidy, the purchase may continue at full price; balances never go negative and no currency is created.

## Homes and personal goods

Every citizen receives the non-transferable Starter Apartment at no charge. The founding deed office has finite, non-replenishing supply: 24 Garden Cottages at 7,500 SC, 14 Family Homes at 25,000 SC, six Hilltop Villas at 75,000 SC, and two Aster Mansions at 250,000 SC. Existing ownership is untouched and deducted from opening supply. Citizen resale transfers the canonical deed and buyer money in one locked settlement; market tax goes to the treasury. Asking prices do not imply appreciation.

An owner may advertise a non-primary, unoccupied property for a seven-day UTC rent. A tenant may hold one active agreement, use the rented home as their primary residence and furnish it with personal possessions. Rent moves existing currency directly from tenant to landlord with a balanced ledger transaction. It is neither guaranteed nor system-funded. A missed due date records one failed attempt and a 24-hour grace retry; a second failure ends occupancy. Starter accommodation is restored and the tenant's possessions never change owner.

The town shop stocks starter and collector goods, including three finite craftable starter pieces. Producible furniture, clothing and decorations also enter through player-business listings. The Founding Market Reserve holds six fallback units of each initial product at higher prices, with no automatic replenishment.

Consumer purchases transfer gross funds from the citizen to the seller business, with market tax going to the treasury. Second-hand sales transfer funds from buyer to seller citizen under the same tax rule. Gifts never create currency. Shop settlement, resale and accepted gifts all update the same `citizen_possessions` ownership row used by home furnishing, preventing an item from being equipped and transferred at once.

Eight distinctive fictional premium goods cover watches, jewellery, artwork, clothing, antiques, memorabilia, furniture and decoration. Editions range from eight to 32 units and never replenish. Three intentionally small collection sets cost 3,800 SC, 6,950 SC and 9,450 SC in total. Collection achievements count canonical ownership; they create no reward currency or guaranteed resale value.

Business expansion is paid from business operating cash into the treasury. Level-one costs are 1,400 SC for one employee position, 1,800 SC for two additional simultaneous retail listings and 2,500 SC for one additional recipe batch. Later levels cost two and three times the base. Expanded production consumes proportional inputs and operating expense, so capacity does not create free resources or currency. Revenue still requires a genuine buyer.

## PX-1D furnishing affordability

The starter apartment and four finishes are included. A window plant (25 SC), patchwork bed (35 SC), clay vase (32 SC), oak chair (48 SC) or valley rug (56 SC) fits one reference net entry shift of 57.20 SC at 12% income tax. Together they cost 196 SC. The new finite stock pools start at 120 each for plants and beds and 60 each for vases, chairs and rugs across the current world. Existing shop reserves and limited collections retain their own counts.

Eight recipes add workshop supply. Five products enter through player manufacture and listings. Three craftable starter pieces have finite system competition. Workshops pay operating costs to the treasury, consume wood, fibre, iron or stone inputs and add product stock. A sale divides the buyer's payment between the workshop and treasury. Removing a piece makes it available for resale or gifting. Saves, finishes and accomplishments move zero currency and create zero stock. There is no system buyback.

`npm run analyze:economy` projects input costs, break-even asks, sold-out margins and expenses on unsold stock. A civic bookshelf costs 45.60 SC in the model, breaks even at 48 SC before overhead, and leaves 101.65 SC at an assumed 155 SC sale and 5% tax. The example excludes labour, freight and regional rebates. Prices and sell-through are sensitivity assumptions.

A reference 250 SC cottage rent consumes 62.4% of seven entry shifts and leaves 150.40 SC before food, travel and other spending. One to twelve citizens can buy any starter option from untouched stock. Depletion and thin demand remain risks. Existing deed prices keep larger housing a long-term ambition. PX-1E owns the broader wage, property and affordability rebalance.

## Progression assumptions and simulated results

### Vehicles

Aster Civic Motors begins with a finite, non-replenishing edition: 40 Aster Pedal bicycles at 350 SC, 25 Wren scooters at 1,600 SC, 16 Morrow compact cars at 6,000 SC, 10 Hearthline family cars at 12,500 SC, six Vesper premium sedans at 28,000 SC, three Kestrel sports cars at 65,000 SC, and two Auric luxury tourers at 140,000 SC. Prices are fixed only for the initial dealership sale. The system shows remaining stock; after an edition sells out, supply can return only through genuine citizen resale.

Dealership purchases move citizen money into the national treasury. Citizen resale moves gross payment from buyer to seller, with the current market tax moved to the treasury. Both paths use locked accounts, integer cents, a balanced ledger, an immutable sale record and caller-scoped idempotency. Listing a vehicle removes it from active use; cancellation restores it to the garage, while settlement transfers the canonical ownership row exactly once.

The 3,000 SC starting fund can buy a bicycle or scooter but not a compact car. At 12% income tax, the compact is approximately 53 ordinary-worker shifts or 31 skilled-worker shifts beyond the starting fund; the 12,500 SC family car is about 167 or 99; the 140,000 SC luxury vehicle is about 2,396 or 1,416. These are deterministic wage-only comparisons, not promises about player behaviour or investment returns. Vehicle resale prices are player-set between 100 SC and 1,000,000 SC and are never guaranteed to appreciate.

`npm run analyze:economy` deterministically evaluates the configured starting fund, reference wages and goal prices. At the current 12% income-tax assumption, net shift pay ranges from 57.20 SC to 96.80 SC. After the 3,000 SC starting fund, an ordinary 65 SC/day worker needs about 79 optional shifts for a cottage; a skilled 110 SC/day worker needs about 47. Business registration takes about 157 and 93 shifts respectively if funded only by wages. A family home is a substantially longer goal, intended to combine career and enterprise income.

The rental reference uses 250 SC per seven days for a cottage. Seven ordinary shifts net 400.40 SC, making reference rent 62.4% of that deliberately intensive wage-only week; manufacturing and skilled paths have more headroom. This is an affordability stress case, not a required work cadence. At populations of three and 12, 46 upgraded founding deeds provide cold-start choice; beyond that, resale and real-tenant rental become increasingly important while starter accommodation keeps entry viable.

The reference pine-table batch assumes founding-reserve input prices and a competitive 280 SC player price per table. Two tables produce 560 SC gross, 28 SC market tax and 56.40 SC of explicit input/operating costs, leaving 475.60 SC before wages and other business costs. This is an analytical scenario, not evidence of actual player demand or enjoyment. Prices remain configurable through versioned catalogue/recipe data and should be revisited after human playtesting.

Homes have bounded wall and floor placement space. Decorating changes the presentation of existing possessions and provides no passive income. Workshops and player sellers use the same ownership model.

## Verification invariants

`supabase/tests/multiplayer_invariants.sql` also rejects duplicate benefits, malformed transfers, invalid supply, overlapping occupancy, multiple primary residences, unbacked paid homes, unauthorized furnishings, mismatched listings/showcases and unbalanced property, rent, vehicle and expansion settlements. `scripts/milestone7-smoke.mjs` verifies three-player property concurrency, ownership transfer, rental creation/payment/replay/termination, insufficient funds, possession retention, luxury collection achievements, showcases and business expansion.

## Regional economy and transport

The founding economy has five deterministic specialisations: consumer and government demand in Aster Crown; food and fibre in Willowmere; wood and furniture in Greenweald; stone, iron and manufacturing in Ironvale; and logistics at Saltmere Coast. These are discoverability and production-context differences, not hidden price multipliers. Player supply, demand, asking prices and finite stock still determine whether a trade is worthwhile, so the geography does not hardcode an arbitrage profit.

Public coach fares are 8–11 SC on the four capital routes and take five to seven minutes before public improvements. The most expensive founding coach trip is about 19% of a 57.20 SC net entry-level shift, keeping every region accessible without a vehicle. Bicycles trade time for a zero fare. Personal vehicles cost 4.50–8 SC on founding routes and take three to five minutes; premium tiers can save at most one further minute.

System freight costs `500 + distance_km × units × 8` cents and carries up to 500 whole resource units. Eligible personal vehicles cost the route charge plus `distance_km × units × 3` cents, with real category capacities from 12 to 80 units. Goods move from available quantity into reserved quantity at dispatch and leave the reservation only on delivery. Consequently the same unit cannot remain for sale, consumption or another shipment. These costs can erase a thin regional price difference and therefore do not guarantee profitable hauling.

The deterministic analysis prints three illustrative freight margins, explicitly labelled as assumed prices rather than observed human behaviour. Low-population viability comes from public coaches, system freight and the existing finite founding services, not fake citizens or companies. The founding services create no free trade proceeds and do not replenish player stock.

Public-project contributions and government appropriations use integer cents and balanced ledger entries. Citizen funding moves voluntarily to the treasury as earmarked funding; authorised construction expenditure moves treasury money to the founding reserve as the system counterparty. Project totals cannot exceed their target. Transport completion improves a connected route by at most one minute and 1 SC per level rather than applying an opaque national multiplier.

Player carriers acquire commercial vehicles for 4,500 SC (120 units), 11,000 SC (400), or 26,000 SC (1,000). Quotes are `base + distance_km × per_km + units × per_unit`; the quote must cover at least twice the selected base operating cost. Settlement pays `price - market tax - effective operating cost` to the carrier and sends tax plus operating cost to the treasury. Funded escrow accounts remain part of total currency, so requests, refunds and settlement conserve money.

The deterministic analysis models carriers at 3, 12 and 50-player populations. Profit requires genuine demand and is never guaranteed. Three-player worlds have acute demand and concentration risk, so system freight remains necessary. Regional rebates are treasury-funded transfers: 10% for matched raw industries, 5% for forest furniture, and at most 20% for coastal logistics plus route improvements. Human demand and pricing remain outside the deterministic model.

## Fishing resources and sustainability

Fishing creates no currency. A free starter rod removes the entry-cost barrier. Completing a catch records discovery; keeping explicitly creates one owned specimen, while releasing adds no owned stock. A citizen may retain at most six economically useful catches per UTC day. Discovery and release practice continue after that bound. Sessions expire after ten minutes and one citizen may hold only one active session.

The analyser uses a 58% common, 30% uncommon and 12% rare distribution and sensitivity-only player asks of 4, 9 and 20 SC. If all six expected catches found real buyers, the model grosses 44.52 SC before tax and travel, below the 57.20 SC net entry shift. With no demand, proceeds are zero. These are projections, not observed behaviour or guaranteed value. There is no system buyer.

### PX-1E2 specimen exchange

Kept catches can be listed in the region where the seller is present. Buyers must be present in that region. Gifts require consent and a meeting between friends in the same region. An open listing or gift reserves the specimen. It can have only one owner, and permanent discovery and personal records stay with the original angler. Keeping or releasing generates no money. Historical specimens preserve their dimensions as unknown. Price, size, condition and rarity have no automatic cash value.

A fish sale divides existing buyer currency between the seller and treasury using the ordinary market tax in integer cents. The 5% tax below is a reference rate. At six retained catches and 58/30/12% modeled rarity, a zero-demand day yields zero sale proceeds. At 50% sell-through the expected seller receives about 21.15 SC before travel. At 100% the figure is 42.29 SC, compared with 57.20 SC for one net entry shift. An 8?11 SC coach fare each way can absorb most of a half-sold batch. The simulation includes all-common and all-rare batches as sensitivity bounds, alongside the mixed catch. A rare-only full batch could reach 114 SC at the assumed prices. This is a high-end selection case, conditional on six rare fish and buyers willing and able to pay.

At population one there is no eligible buyer. At three, a single buyer can account for all liquidity, and regional separation can eliminate it entirely. At 12 and above, greater potential demand may coexist with regional concentration and uneven purchasing power. The daily cap bounds new retained stock to six times the active anglers, while repeated sorting for rare fish or transfers among a small circle can still concentrate valuable specimens. There is no automated settlement or system buyer. Review actual listings, unique buyers, net trade volume, regional sell-through, and retention patterns before rebalancing; the current numbers are scenario inputs.

## PX-1E progression rebalance

PX-1E keeps the 3,000 SC future-citizen grant, all existing balances, canonical ownership and historical transactions. It does not retroactively compensate earlier buyers. Catalogue changes affect only future system sales; citizen resale prices remain player chosen, so existing owners receive no appreciation promise.

Paid employment now uses a flexible allowance of two shifts per UTC day and eight per UTC week. Every shift still debits the real employer, pays income tax to the treasury, credits the citizen, advances the same contract and writes a balanced ledger transaction. The cap bounds automation while allowing a player who misses days to catch up in a few longer sessions.

| Goal | Before | PX-1E | Entry shifts after 3,000 SC |
| --- | ---: | ---: | ---: |
| Bicycle | 350 SC | 250 SC | 0 |
| Scooter | 1,600 SC | 900 SC | 0 |
| Compact car | 6,000 SC | 3,500 SC | 9 |
| Garden Cottage | 7,500 SC | 4,000 SC | 18 |
| First enterprise | 12,000 SC | 4,500 SC | 27 |
| Family car | 12,500 SC | 8,500 SC | 97 |
| Family Home | 25,000 SC | 14,000 SC | 193 |
| Hilltop Villa | 75,000 SC | 52,000 SC | 857 |
| Aster Mansion | 250,000 SC | 180,000 SC | 3,095 |

The enterprise price retains 3,500 SC as business operating cash and moves the remaining 1,000 SC to the treasury. It becomes plausible in three to four engaged weeks without becoming automatically profitable: inputs, operating costs, payroll, freight and genuine buyer demand still determine survival.

At 12% tax, the model reaches a cottage after 18 entry shifts and an enterprise after 27, down from 79 and 158. Casual three-shift participation reaches both within 90 days. These are simulated purchasing-power cases, not observed behaviour, retention evidence or promises of stock availability.

The analyser now reports 7-, 14-, 30- and 90-day cases for casual, regular and engaged participation; populations of one, three, 12, 50 and 100; rental stress, manufacturing sell-through, fishing demand sensitivity, finite stock and payroll runway. At 100 citizens taking the maximum allowance, the 500,000 SC Public Works payroll seed has about 9.6 weeks of base-wage runway. Larger populations therefore need player employment and circulation rather than an indefinitely extracting system employer.

## S1 recognition

Recognition, public profiles and national standings do not create, transfer or destroy currency or resources. Eligibility uses already settled actions. An established shop needs distinct eligible buyers and an employer milestone needs paid shifts on separate UTC dates. A national fishing length record requires a retained, measured specimen, subject to the existing daily retention limit. Public recognition is separate from balances, voting power, privileges and X follower counts.

## S3A trade credentials

The credential reward is an advanced workplace option and verified recognition. Wage payments transfer from the employer to the worker and Treasury in integer cents. The funded limits are two shifts per UTC day and eight per UTC week. A valid plan that misses its target and a qualifying plan draw identical wages for the same contract. Practice orders record skills, without producing saleable items.

At 12% income tax, two 65 SC Public Works briefs net 114.40 SC. A 65 SC brief followed by a 90 SC furniture workshop brief nets 136.40 SC, and two 90 SC briefs net 158.40 SC. The starting grant and reference catalogue keep modest furniture, bikes and scooters within reach. Larger property goals depend on sustained earnings and available stock. Progress follows the citizen when a better vacancy becomes available, while future gross pay comes from the new contract.

The deterministic workshop case assumes one civic bookshelf at a 155 SC asking price, 45.60 SC in inputs and operating costs, one 90 SC paid shift and 5% market tax. Expected cash flow ranges from −135.60 SC with zero sales to −61.97 SC at 50% sell-through and 11.65 SC if the item sells. Freight, other sales and overhead sit outside this calculation. Monitor actual sell-through, unique buyers, wage coverage and regional concentration before changing costs or adding business rewards.

The analysis also tests S2 appropriation headroom. The 2,500 SC project cap is 0.5% of the opening Treasury. The 10,000 SC floor constrains cash closer to depletion, and the exact eligible project gap constrains each vote. At 11,000 SC spendable, at most 1,000 SC in total can be newly reserved under the floor. Assess the mix of available projects and treasury usage before revisiting the cap. [Deterministic analysis](../scripts/economy-balance.mjs)

## S3B · Paid workshop batches

Owners can manufacture alone at the existing rate, or post one paid batch for an active employee. An entry-level employee can make one or two recipe batches per shift. A Certified Joiner can complete three in furniture production. Market Specialists can do the same at clothing and home decoration studios. Each additional batch uses the full recipe inputs and operating cost. The worker earns one normal contract wage and uses one of the same two daily and eight weekly paid shift slots. Their existing promotions and tax apply. Raw producers and carriers keep their existing operating and employment loops.

Each business has one open crew batch and a separate crew production interval driven by the last crew recipe. Posting is a revocable invitation. A batch waits for materials and cash until settlement. Finishing revalidates the recipe, employment, eligibility, stock and full operating cost plus gross pay in one transaction. The existing regional rebate still has its own ledger movement. Workers add finished units to the business inventory and owners reserve and price them through the existing shop. Shop purchases transfer one real possession, debit the buyer, credit the business and settle market tax. Citizens collect in the seller's region. The exchange continues to reserve and settle raw materials and provides links from regional listings and business profiles.

### Bookshelf sensitivity in SC

Use three timber per shelf at the founding reference ask of 7.20 SC per unit, 24.00 SC operating cost, a 155.00 SC asking price, 5% market tax and a 90.00 SC gross employee shift. One completed sale credits the business 147.25 SC. Inventory has zero cash value until sale. The example assumes an unexpanded workshop and leaves out travel fares, registration, expansion, future price changes and the value of the owner's time. Wages vary with industry and promotion. These are illustrative asks and sell-through scenarios.

| Route | Units made per run | None sold | One sold | Two sold | Three sold |
| --- | ---: | ---: | ---: | ---: | ---: |
| Owner only | 1 | −45.60 | 101.65 | | |
| One paid batch | 1 | −135.60 | 11.65 | | |
| Entry-level crew batch | 2 | −181.20 | −33.95 | 113.30 | |
| Credentialed crew batch | 3 | −226.80 | −79.55 | 67.70 | 214.95 |

The original S3A sensitivity still applies to one paid batch. Two or three lots spread one wage over more output without lowering the physical input cost per shelf. A two-unit batch needs both shelves sold at this price. Three units need at least two sales. Unsold units still tie up inventory and the cash spent producing them. A crew can run alongside the owner within separate production intervals. Compare that additional capacity with the cash available and the number of likely buyers.

Greenweald's existing rebate returns 1.20 SC of the 24.00 SC operating cost per shelf when the Treasury can cover the transfer. System freight on the unmodified Cedar Way route costs 13.16 SC for three timber, 21.32 SC for six and 29.48 SC for nine. At the reference prices, a single paid shelf with freight and the rebate leaves −0.31 SC even if it sells. A two-shelf freight batch leaves −52.87 SC if one sells and 94.38 SC if both sell. Coach fare and time can make buying away from home less attractive. These are existing route and rebate parameters.

Opening operating cash is 3,500 SC from the 4,500 SC registration payment. A two-shelf batch uses 181.20 SC including separately acquired inputs at the reference price. Nineteen such batches would use 3,442.80 SC from combined starter business funds and input expenditure. The inventory owner can source or pay for inputs separately, and unrelated shifts, expansions and stock accumulation change the actual runway. The private owner view displays cash, the cost of one shift per contract, and thirty-day realised shop and exchange receipts and cash outflows. Cash spent includes wages and other debits. The view has no mark-to-market inventory valuation.

### Population and competition

These stress cases use illustrative buyer pools. Each citizen can own one copy of a given durable good at a time. Purchase eligibility therefore depends on who already owns the item, has cash for it and can collect locally.

| Active citizens | What happens to hiring, selling and entry |
| ---: | --- |
| 1 | The founding stock and Public Works support ordinary play, with no player-sale proceeds. A citizen can work, save for registration and manufacture solo. Crew slots and public commercial distinctions wait for other citizens. |
| 3 | One workshop, one employee and one outside buyer can complete the full loop. If that buyer wants one shelf, a two-shelf batch still loses 33.95 SC at the reference price before freight and one shelf remains. Trades between the owner and staff do not qualify for the commercial distinction. |
| 12 | Five regions can split a small audience, so one- and two-unit decisions matter. Freight, local inputs and working from an observed shelf shortage can affect a sale. A newcomer can enter at a standard wage without a credential. |
| 25 | A regional specialist can serve three qualifying buyers. Several shops can quickly saturate demand for the same durable good and face low sell-through despite many listings. Hire for a batch you can fund. |
| 100 | More buyers and employees can support specialisation and multiple viable routes. Regional statistics expose thin markets even when national activity looks healthy. Existing expansion increases capacity and cash exposure. |
| 500 | Business concentration can follow early reputation, location and staffed capacity. Finite land can also constrain entry. An owner can compete on a specific product or region without owning the most wealth. Watch listing age, stock availability, distinct buying and hiring concentration as real data becomes available. |

The thirty-day summary counts completed player-shop sales in the shop's region. It suppresses exact counts below three distinct buyers. The lowest asking price comes only from open shelf listings and has no clearing-price implication. The system reserves are finite and clearly labelled. The game offers no guaranteed buyer. [Deterministic analysis](../scripts/economy-balance.mjs)

## S3C · Fishing competition

The weekly Aster Anglers’ Cup transfers zero SC and creates zero reward stock. A verified caught fish may still enter stock through the existing keep decision, up to six retained fish per citizen per UTC day. A released catch may earn the same Cup points and produces no stock. The following estimates model the two scoring casts per UTC day and the existing 58% common, 30.24% uncommon and 11.76% rare distribution. The model assumes 90% of attempted casts meet the reeling and completion requirement. It assumes independent draws and tracks a citizen’s best qualifying score. These scenarios describe rules, with participation, behaviour and enjoyment still to be measured.

| Scoring casts in a week | Modelled best points if qualified | Chance of at least 900 points |
| ---: | ---: | ---: |
| 2, one visit | 636 | 17.3% |
| 6, three visits | 842 | 43.5% |
| 14, full allowance | 926 | 73.6% |
| 42, hypothetical uncapped | 975 | 98.2% |

The first two casts qualify at least once in 99.0% of one-visit cases under those assumptions. More days improve the best result without increasing effort per day. The same server length draw preserves the existing integer millimetre specimen and weight rules. Additional precision for scoring removes a regional advantage at the top of the scale. Each of the five regions rounds to a 1.2% chance of a perfect score over 14 casts. The free starter rod remains sufficient. The meaningful decisions are when to return, which catch to retain, and whether to specialise in a local species for the permanent records alongside the Cup.

| Active citizens | Expected qualifying anglers at 30% | Chance of two or more qualifying at 15% / 30% / 60% |
| ---: | ---: | --- |
| 1 | 0.3 | 0.0% / 0.0% / 0.0% |
| 3 | 0.9 | 6.1% / 21.6% / 64.8% |
| 12 | 3.6 | 55.7% / 91.5% / 100.0% |
| 25 | 7.5 | 90.7% / 99.8% / 100.0% |
| 100 | 30 | 100.0% / 100.0% / 100.0% |
| 500 | 150 | 100.0% / 100.0% / 100.0% |

At one active citizen, a genuine catch can stand as a personal or national record and an uncontested Cup result. At three, weekly turnout is likely the limiting factor. At 12 and 25, recurring fields of several anglers are plausible under the middle assumption. At 100 and 500, the top tail and shared titles matter more than entry volume. For example, with 500 active citizens, a 30% qualifying rate and 14 casts per qualifying citizen, the probability of two or more perfect scores is about 56%. The no-currency reward removes a repeat payout loop. An outright win generates at most one Cup headline a week, and shared results use the certified register. Shared-title frequency, repeat winners and participation are useful playtest observations before adding categories.

Professional and commercial evidence remains useful for distinctions based on craft, paid work and fulfilment. At low population markets lack enough independent demand for a recurring title. At higher population, historical capital, location and staffing networks still concentrate production and customer access. Authentic settlements can coexist with account coordination. A competitive sales metric would require stronger evidence of independent demand. The Cup uses an independent measured catch and bounds each account’s opportunities, while multiple controlled accounts remain possible.
