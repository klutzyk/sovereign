# Game Design

## The promise

**Become somebody in a world of real people.** Sovereign is a persistent, player-driven online society. A citizen can build a recognisable business, earn respect at work, set a fishing record, collect rare possessions, connect regions, or seek public office. Personal ambitions gain meaning because other real players take part in the same economy and institutions.

## Experience direction

Politics is optional. Work, commerce, fishing, exploration, collecting and community service offer paths to national recognition. Home leads with the citizen's identity and The Aster Times. People combines the directory, friendships and national rankings. Town, Activities and My Life keep the existing systems within reach. Short, consequential sessions should fit a phone and create accomplishments players can share on X.

### S3A trade credentials

Work offers three portable credentials. Field crews balance seed care against harvest, joiners choose careful or fast preparation, and counter workers pack fragile goods or prioritise parcel volume. Each credential needs two different successful paid briefs on separate UTC days. Choose the first brief freely and finish the other when you return. The credential brings the advanced workplace option and a verified page that can appear in the national newspaper, career rankings and a citizen's public profile. Its evidence stays with the citizen from one employer to the next. [Audit and progress](S3_IMPLEMENTATION_REPORT.md)

- Public citizen pages and accomplishment links use stable internal identifiers. Players choose whether to show their biography, verified linked X handle and public recognition. X account attributes have no gameplay effect.
- The Aster Times publishes consequential, verified gameplay events with deterministic headlines and gives player-organised events their own calendar. A quiet world has room for new stories.
- Work, business, shopping, friendship, home ownership, and public life are overlapping paths rather than character classes. Technical ledgers and national indicators use progressive disclosure.
- Bricolage Grotesque provides expressive display type and Outfit provides readable interface text; both are self-hosted in the application bundle.
- The visual language uses warm paper, civic red, republic teal, harvest gold, sky blue, and simple procedural world illustration. It avoids trading-terminal graphs, generic SaaS cards, and decorative controls.
- Mobile keeps the core destinations thumb-reachable and preserves the same story-first hierarchy as desktop.

### PX-0 first experience

The entry point opens multiplayer sign-in when configured and offers a no-account playable preview. Registration and returning-player sign-in remain available by email. The preview begins with the documented 3,000 SC founding fund and starter apartment, then connects identity, an aspiration, a consequential job choice, one integer-cent wage and tax settlement, an affordable possession, room furnishing, regional discovery, and a next ambition.

Preview balances and possessions remain local to one browser and can never enter multiplayer. The preview creates no fictional citizens, demand or attendance. Its composable avatar and non-economic preferences may guide registration, while authoritative multiplayer ownership still begins only after confirmed authentication and citizen onboarding. The older deterministic systems sandbox remains available through the explicit `?mode=sandbox` development route and is not presented as ordinary consumer play.

### PX-1A identity and wayfinding

Persistent citizens now use the same bounded character vocabulary as the preview: skin tone, hairstyle, hair colour, facial appearance, outfit, accessory and background. These are presentation fields only. A freely changeable aspiration expresses the player's current direction without creating a class, wage modifier, political advantage or permanent restriction. Preview identity preferences may be carried through supported Auth metadata across email confirmation, but money, work, inventory, ownership and progression never transfer.

The five primary destinations remain Home, Town, Activities, People and My Life. My Life and People use focused contextual sections with URL-addressable hash routes; Town and Activities expose the same route vocabulary while later PX-1 slices deepen their individual experiences. Browser history is part of navigation rather than a parallel in-memory trail.

## Persistent founding era

Each authenticated account may claim exactly one unique citizen in the Republic of Aster. Every citizen receives a basic apartment. Contextual first-day guidance points to a real job, the town shop, home customisation, people, and longer-term ambitions without requiring knowledge of taxes or elections.

The personal progression loop now connects real players: resource producers supply workshops, workshops manufacture consumer goods, player-owned shops sell them, and citizens furnish, resell or gift the resulting possessions. Citizens can save for finite property deeds and vehicle editions, rent a genuine player's home, build a deliberately small luxury collection, share selected possessions, expand an establishment, or operate several establishments under one brand. Finite system reserves are transparent low-population bridges and cannot replenish themselves.

There are no fictional citizens, candidates, votes, or presidents in multiplayer. The founding reserve and temporary charter are system institutions and are labelled as such. The local demo still contains simulated fixtures for deterministic experimentation and is visually marked as a demo world.

## Core loops

### Workplaces

At the field crew, divide four effort between harvesting, watering and saving seed. At the joinery bench, order three operations to favour accuracy or speed. At the market counter, fill up to three spaces with fragile jars or dry parcels and decide what to wrap. Drills use practice stock and simulated orders, including at player-owned workplaces. Aster Public Works offers all three through its existing system contract.

Standard and interactive shifts share pay, contract promotions and the one-shift-per-UTC-day limit. Interactive shifts train two skills within their profession. At 30 combined points, the player can tend a larger seed trial, fit a trial joint, or wrap a second parcel. Skills survive a change of employer. Each skill caps at 100.

### Citizen loop

Work or run a business → earn → shop or save → improve a home and collection → gain recognition → pursue larger personal, social, economic, or civic ambitions.

### Home loop

Browse finite system deeds and citizen listings → buy or rent → choose a primary residence → furnish with owned possessions → resell or become a landlord → share selected progress publicly.

### Landlord loop

Own a non-primary property → advertise a clear seven-day rent → receive payment only from a real tenant → expand or end the agreement under visible rules. One failed payment gets a 24-hour retry; a second failure ends the agreement without taking a negative balance.

### Collection loop

Discover a limited fictional luxury edition → purchase, resell or receive an owned item → curate up to six public showcase pieces → complete a small ownership-derived collection.

### Vehicle loop

Earn or build a business, compare limited dealership editions, purchase a persistent vehicle, choose an active vehicle, collect or resell, then share the garage only when desired.

### Producer loop

Fund a business → pay operating costs → transform or extract resources → list reserved stock → receive taxed settlement → reinvest.

### Entrepreneur loop

Create a brand → describe and specialise an establishment → fund production, retail or staffing capacity from business cash → open additional establishments under the same identity without receiving guaranteed demand or profit.

### Political loop

### Consumer and social loop

Discover player shops, compare product, price and seller, buy a persistent possession, furnish or wear it, then resell it or offer it to a friend. Home owners decide whether everyone, friends, or nobody may visit their furnished primary home.

### Political loop

Declare candidacy → publish a statement → receive one-person-one-ballot votes → serve a time-limited term → introduce bounded tax proposals → face a 24-hour public vote.

### Society loop

Discover citizens → build a public record → form or join a player-defined party → publish a position → discuss and react → turn social support into electoral or economic influence.

Public profiles connect a citizen's chosen display name, avatar, home, occupation, enterprise, affiliation and earned accomplishments without exposing email, authentication identity, balances or private ledger activity. Possessions and garages have separate opt-in visibility. An active vehicle is presentation, not a hidden speed or income multiplier. Parties carry no predefined ideology and cannot bind a member's ballot. Discussion is asynchronous, attributable, rate-limited and plain-text only; citizens can report content and hide blocked authors from their own feed.

Founders can promote officers, demote or remove members, and succession passes first to an officer and then to the longest-serving member when a founder leaves. Founders and officers may endorse one active presidential candidate for the party. Players retain their own ballot regardless of endorsement.

Approved welfare and essential-food subsidies make the treasury a visible political trade-off: eligible citizens gain immediate resilience while every payment reduces funds available for later policy. The home page summarizes only consequential personal and national events since the player's previous visit and links back to the relevant system.

## Time

- Immediate: onboarding, orders, trades, job changes, shifts, land and business registration, candidacy, ballots, and policy votes.
- Hourly: business recipe production and operating expenses.
- Daily: citizen food consumption and wellbeing settlement.
- Multi-day: seven-day UTC rent obligations, at least 24-hour voting windows and 14-day configurable presidential terms.

All authoritative schedules use UTC and continue through Cron while players are offline.

## Design guardrails

- Occupation is a current contract, never a permanent class.
- Scarcity creates visible trade-offs rather than hidden punishment.
- Money always moves between named accounts; resources are explicitly created, reserved, transferred, consumed, or destroyed.
- Client controls submit intent and cannot establish an outcome.
- Government authority is limited, public, scheduled, and cannot edit balances.
- System activity is unmistakable; no fake social proof or fabricated political participation.
- Friendships are mutual and gifts require acceptance. Blocking overrides friend requests, gifts and home access.
- No paid advantage may create currency, resources, or political power.
- Goals recognise genuine records such as work, shopping, housing, social participation, and business ownership; there is no artificial XP, streak, energy, or reward currency.
- Personal goods and property are meaningful currency sinks, never implicit money creation.
- Personal ambitions present four ownership- and activity-derived milestones and at most three nearby next steps. Changing direction has no cost, hidden class effect, streak requirement or separate experience currency.
- Paid work uses an eight-shift UTC-week allowance with a two-shift daily ceiling. This supports irregular participation while keeping employer expense and automated extraction bounded.
- Vehicles establish durable ownership and future travel identity without fuel chores, maintenance timers, driving physics, or non-functional performance statistics.
- Starter accommodation can never be sold or rented out, so property scarcity cannot remove a citizen's basic home.
- Rent is existing tenant money, not simulated passive income; property and luxury resale never guarantee appreciation.

## A living geography

Aster is one nation with five connected regions, not five cosmetic copies or separate countries:

- **Aster Crown** is the capital for government, professional careers, commerce and prestige retail.
- **Willowmere** is the agricultural valley for food, fibre, practical work and affordable family housing.
- **Greenweald** is the managed forest region for timber, furniture and craft communities.
- **Ironvale** is the industrial highland for stone, iron, manufacturing and skilled employment.
- **Saltmere Coast** is the working harbour for logistics, trade and coastal property.

Town is the geographical home of play. Its illustrated map shows the citizen's private current location, primary residence, roads, landmarks and meaningful local opportunities. Inspecting a region reveals its genuine jobs, businesses, market listings, homes, resources, events and public works. Other citizens' live locations and private travel histories are never published.

Current location and primary residence are deliberately separate. A visit does not silently move a citizen's home, and changing primary residence requires an owned deed or active tenancy. Legacy citizens, businesses, plots and homes begin in deterministic sensible regions; starter accommodation remains in Aster Crown and is never removed.

### Travel and vehicles

Connected regions are minutes apart in browser-game time. An affordable public coach is always available, an active bicycle provides free slower travel, and an active motor vehicle provides a faster convenient journey. Higher-tier vehicles may save one additional minute; vehicle categories used for cargo have real capacity limits. There are no fuel chores, driving physics, maintenance timers or mandatory online waiting. Server timestamps and replay-safe arrival processing let a citizen sign out in transit and arrive later.

### Regional trade and logistics

Market listings keep their origin region so price and availability differences are understandable. A citizen may reserve owned personal or business inventory for a shipment between directly connected regions. Reserved goods cannot also be sold, consumed or shipped again. System freight is a clearly labelled, finite-cost low-population fallback; an eligible active vehicle is cheaper for smaller loads. Delivery moves the same resource units into the chosen destination inventory and never creates replacement stock.

### Communities and public works

Citizens can announce a small, moderated set of regional markets, exhibitions, fairs, showcases and festivals. Events have real organisers, times, places and attendance; the game never invents a crowd. Attendance requires being in the region.

Each region begins with one public project. Citizens can contribute voluntarily. The president or Treasury minister can propose closing the funding gap, and public expenditure requires citizen approval. Completed transport works improve travel time and fares. Other projects give event organisers an additional listing slot at the appropriate venue. Project completion and event announcements can enter the public world feed. Routine travel stays private.

[The government of Aster](S2_PLAYER_GOVERNMENT.md) describes the founding administration, campaigns, terms, referendums and Treasury responsibilities.

### Regional trade and logistics

Physical raw resources and player-made consumer goods can be discovered nationally, but collection requires presence in the seller's region. Property deeds, public information, social actions and financial records remain remote. Owners use system freight or an advertised player carrier to move goods between controlled regional inventories.

Logistics companies can employ workers, buy fictional commercial vehicles with 120, 400 or 1,000-unit capacities, and publish base, distance and per-unit prices. A request atomically reserves goods and moves its integer-cent price into dedicated escrow. Only the carrier owner can accept; delivery moves goods and settles carrier proceeds, market tax and operating cost exactly once. Requesters may cancel only before acceptance; stale requests expire after 24 hours. System freight remains a labelled low-population fallback.

Regional advantages are bounded: suitable raw producers receive a 10% operating-cost rebate, Greenweald furniture receives 5%, and coastal logistics plus transport improvements can reduce operating cost by at most 20%. Output recipes do not change and no region is universally superior.

## PX-1D homes and decorating

The Home destination shows the current residence. Enter it to furnish an illustrated room directly on the wall or floor. Select or drag pieces from the owned collection, arrange them, try a finish and save when the room feels right. Moving and removing objects keeps them owned. Placement previews, undo and redo support experimentation before saving.

The starter apartment supports nine pieces and four free finishes. Cottages have a wider floor and a different window position. Larger houses add floor depth, capacity and architectural details, reaching 18 pieces in the mansion. Rugs can sit under furniture. Wall and floor placement have separate zones. Style and furnishings are cosmetic.

Tenants can decorate with their own possessions during an active or delinquent tenancy. Landlord pieces remain fixed. After departure, the tenant's pieces are available in their collection and their finish clears from the property. An advertised home retains its layout until the deed transfers. The seller then retains the possessions and the buyer receives an undecorated room.

The catalogue includes 22 placeable items spanning starter goods, crafted furniture and limited collections. The first saved layout with an owned furnishing completes the *A Place to Call Home* goal. Permitted visitors can inspect the resident's saved pieces. Tenants may share their personal layer while sharing controls remain private, friends-only or public. The local preview uses the same room surface for its work, purchase and decorate sequence.

## PX-1C fishing and discovery

Fishing establishes that an illustrated environment is the gameplay surface rather than a banner above a form. A citizen chooses one of five waters tied to Aster's regions, selects a cast point in the scene, reads the moving float, hooks without a punitive reaction window, responds to a short species-specific tension pattern, then keeps or releases the revealed fish. Pointer targets and equivalent semantic controls carry the same intent.

Fifteen original species span common, uncommon and rare discoveries. Regional silhouettes, habitat notes and personal catch quality remain in a permanent field journal independently of owning a fish. The starter rod is free. The first six retained catches per UTC day create owned fish inventory; later sessions remain available for discovery and catch-and-release practice. There is no system buyback, guaranteed sale or reward currency.

Persistent fishing requires physical presence in the location's region and is unavailable during travel. The server selects and hides the catch, advances validated reel cues and settles discovery and inventory exactly once. Browser animation is presentation only.

PX-1B employment remains mechanically shallow: agriculture and retail are dominated by quantity controls, while joinery is a short ordering task. Its backgrounds communicate place but are not yet the gameplay surface. A later refinement should adopt fishing's direct interaction without changing payroll authority.
