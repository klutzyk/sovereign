# Economy

## Units and exactness

The currency is the Sovereign Crown (`SC`). Balances are integer cents: `1 SC = 100 cents`. Resources use whole units in the prototype. Display formatting occurs only in the UI.

## Accounts

The prototype tracks currency in four places:

- Citizen wallet.
- Business cash accounts.
- National treasury.
- National exchange settlement account.

The sum is the prototype money supply. Market purchases move citizen funds to the exchange. Sales move exchange funds to the seller. Wages move business funds to the citizen and treasury. Fees and operating costs move funds to the treasury. No implemented action creates or destroys currency.

## Resource rules

| Producer | Input per hour | Output per hour | Operating cost |
| --- | --- | --- | --- |
| Farm | Land/extraction rule | 3 food | 1.15 SC |
| Timber camp | Land/extraction rule | 2 wood | 1.40 SC |
| Quarry | Land/extraction rule | 2 stone | 1.75 SC |
| Ironworks | 2 stone | 1 iron | 2.60 SC |

Extraction businesses model renewable or geological land yield without depleting plots in this milestone. Plot depletion, soil fertility, tool durability, energy, logistics, and construction demand are planned balancing layers.

Citizens consume one food ration every 24 simulated hours. Missing food reduces wellbeing and creates a public event.

## Market

The exchange quotes a current unit price and holds settlement cash and inventory. Buying decreases exchange inventory and nudges price upward. Selling increases inventory and nudges price downward. Sellers receive 94% of the displayed price, representing spread/slippage. Player businesses settle finished stock at 90% of market price, then pay corporate tax.

This is a deterministic market maker for rapid local playtesting, not the final player order book.

## Labour and tax

A citizen may complete one shift per simulation day. The employer pays the gross wage. Income tax moves directly to the treasury and the citizen receives net pay. Changing employers updates both companies’ headcount and vacancies.

## Tested invariants

Automated tests cover:

- Currency conservation through buys, sells, and wages.
- Insufficient-funds rejection.
- Hourly production and operating-cost settlement.
- Daily resource consumption.
- One shift per day.
- Deterministic multi-cycle advancement.

Before a production launch, add double-entry constraints in PostgreSQL, concurrency tests, property-based inventory tests, and reconciliation jobs.
