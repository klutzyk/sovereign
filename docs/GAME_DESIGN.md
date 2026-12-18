# Game Design

## The promise

Sovereign asks whether players can build a functioning society from scratch. Stories emerge because personal ambition crosses shared systems: a worker's wage is a business expense, output becomes another citizen's input, trade funds the treasury, policy changes incentives, and ballots assign limited authority.

## Experience direction

Sovereign presents its systems as a warm, illustrated living republic rather than an administrative dashboard. The home experience answers five player questions in order: who am I, where do I live, what is happening, what can I do, and how do I progress.

- Place and identity lead: the capital, season, citizen role, and personal resources establish context before statistics.
- Public events are framed as human stories and decisions, with real multiplayer records kept distinct from simulated local-demo activity.
- Work, enterprise, trade, and politics are the four primary paths. Technical ledgers and national indicators use progressive disclosure.
- Bricolage Grotesque provides expressive display type and Outfit provides readable interface text; both are self-hosted in the application bundle.
- The visual language uses warm paper, civic red, republic teal, harvest gold, sky blue, and simple procedural world illustration. It avoids trading-terminal graphs, generic SaaS cards, and decorative controls.
- Mobile keeps the core destinations thumb-reachable and preserves the same story-first hierarchy as desktop.

## Persistent founding era

Each authenticated account may claim exactly one unique citizen in the Republic of Aster. In the first minute a player can inspect their grant, buy finite reserve goods, accept a real employer-funded job, register a company, place a player order, inspect public events, declare candidacy, or cast a ballot.

There are no fictional citizens, candidates, votes, or presidents in multiplayer. The founding reserve and temporary charter are system institutions and are labelled as such. The local demo still contains simulated fixtures for deterministic experimentation and is visually marked as a demo world.

## Core loops

### Citizen loop

Work → earn → consume → trade or save → acquire assets → pursue an economic or civic role.

### Producer loop

Fund a business → pay operating costs → transform or extract resources → list reserved stock → receive taxed settlement → reinvest.

### Political loop

Declare candidacy → publish a statement → receive one-person-one-ballot votes → serve a time-limited term → introduce bounded tax proposals → face a 24-hour public vote.

### Society loop

Discover citizens → build a public record → form or join a player-defined party → publish a position → discuss and react → turn social support into electoral or economic influence.

Public profiles connect a citizen's occupation, enterprise, affiliation and earned accomplishments without exposing email, authentication identity, balances or private ledger activity. Parties carry no predefined ideology and cannot bind a member's ballot. Discussion is asynchronous, attributable, rate-limited and plain-text only; citizens can report content and hide blocked authors from their own feed.

Founders can promote officers, demote or remove members, and succession passes first to an officer and then to the longest-serving member when a founder leaves. Founders and officers may endorse one active presidential candidate for the party. Players retain their own ballot regardless of endorsement.

Approved welfare and essential-food subsidies make the treasury a visible political trade-off: eligible citizens gain immediate resilience while every payment reduces funds available for later policy. The home page summarizes only consequential personal and national events since the player's previous visit and links back to the relevant system.

## Time

- Immediate: onboarding, orders, trades, job changes, shifts, land and business registration, candidacy, ballots, and policy votes.
- Hourly: business recipe production and operating expenses.
- Daily: citizen food consumption and wellbeing settlement.
- Multi-day: at least 24-hour voting windows and 14-day configurable presidential terms.

All authoritative schedules use UTC and continue through Cron while players are offline.

## Design guardrails

- Occupation is a current contract, never a permanent class.
- Scarcity creates visible trade-offs rather than hidden punishment.
- Money always moves between named accounts; resources are explicitly created, reserved, transferred, consumed, or destroyed.
- Client controls submit intent and cannot establish an outcome.
- Government authority is limited, public, scheduled, and cannot edit balances.
- System activity is unmistakable; no fake social proof or fabricated political participation.
- No paid advantage may create currency, resources, or political power.
