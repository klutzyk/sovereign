# Game Design

## The promise

Sovereign asks whether players can build a functioning society from scratch. It creates stories by connecting personal ambition to shared systems: a worker’s wage is a business expense, a business’s output changes market scarcity, scarcity motivates policy, policy changes opportunity, and voters decide who gets to intervene.

## Prototype experience

The founding scenario begins with one playable citizen, Alex Rowan, and a clearly labeled simulated population. The player can:

1. Work for a producer and receive a taxable wage.
2. Change jobs as better openings appear.
3. Trade resources whose prices respond to supply.
4. Buy land and accumulate a personal estate.
5. Charter a productive company and sell its output.
6. Advance the simulation to observe hourly production and daily consumption.
7. Vote in the presidential election and support policy proposals.
8. See actions become transactions and public news.

## Core loops

### Citizen loop

Work → earn → consume → trade/save → acquire assets → pursue a new role.

### Producer loop

Pay operating costs → transform or extract resources → accumulate stock → sell on the exchange → pay corporate tax → reinvest.

### Political loop

Observe economic conditions → debate proposals → vote → alter rules and public spending. The prototype implements observation and voting; enacted mechanical policy effects are a later milestone.

## Time

- Immediate: trading, job changes, business creation, land purchase, and voting.
- Hourly: production recipes and operating expenses.
- Daily: citizen food consumption and work eligibility reset.
- Multi-day: elections and proposals display asynchronous windows suitable for global players.

All authoritative timestamps are modeled in UTC.

## Implemented versus planned

Implemented now: one nation, a local citizen, four resources, four producer types, exchange pricing, wage/tax settlement, land ownership, election ballot, proposal support, deterministic world history, and development time controls.

Planned: multiplayer identity, contracts, player job applications, actual legislative effects, banks and debt, bankruptcy, parties, courts, unions, journalism, migration, multiple nations, diplomacy, international trade, and generative share cards.

## Design guardrails

- Occupation is a current choice, never a permanent class.
- Scarcity should create trade-offs, not arbitrary punishment.
- Money moves between explicit accounts; resource creation follows production rules.
- Offline players remain economically legible and protected by clear schedules.
- No paid advantage. Monetization must not create currency, resources, or political power.
