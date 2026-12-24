# Sovereign Playtest Journeys

## Method and evidence labels

Playtest date: 24 December 2026 (Australia/Sydney). The local Vite build was opened through Playwright in isolated browser contexts. Persona A was tested at 390×844; the other initial runs used 1440×900. The persistent `My Life` page was revisited at 390×844. Screenshots were captured and visually inspected.

Labels used below:

- **Observed** — directly seen or performed through the visible browser UI.
- **Reproduced** — repeated browser behaviour or a visible state mismatch.
- **Simulated reaction** — a persona-based interpretation, not human feedback.
- **Projection** — derived from documented rules or the deterministic economy analyser, not weeks of play.
- **Hypothesis** — requires human validation.

Six local-demo sessions used separate storage contexts. Later, three existing confirmed QA accounts were used in three of those contexts to inspect the persistent world. No account was created, no privileged database access was used, and no balance or inventory was granted. Existing QA accounts were heavily progressed test fixtures rather than fresh players; their balances were 1.52 SC, 2.99 SC, and 586.63 SC.

## Persona A — random social-media visitor

### Journey

1. Opened the game on a 390×844 viewport.
2. Read the pitch: “Build wealth. Employ citizens. Shape the republic.”
3. Saw email/password sign-in, a registration toggle, and a development-only local-demo button.
4. Opened registration without submitting. It required email and password; public identity would come afterward.
5. Entered the local demo instead of creating an account.
6. Landed as the pre-existing Alex Rowan with 14,825 SC, a Forestry Hand job, six food, three timber, 12 standing, an apartment, and transaction history.
7. Chose “Earn a living.” One tap completed the entire daily shift and increased the purse by 18.48 SC and standing by one.
8. Chose “Visit the market.” Saw four raw resources, changing prices, quantity fields, and buy/sell buttons.

Approximate interactions to first visible reward: two after entering the demo (choose work, receive pay). Approximate interactions from landing page: three including opening the demo.

### Observations

- The landing copy communicates a shared economy and politics quickly, but not the life-simulation promise of homes, relationships, collections, vehicles, and regional stories.
- Registration is mechanically short, but creating an account asks for trust before showing a concrete character, aspiration, or playable preview.
- The mobile home is the strongest first-impression screen: colourful illustration, large identity text, and four plain-language choices.
- The mobile fixed navigation covered part of the assembly card while reading; on desktop it later covered maps, cards, and candidate content.
- “Every action changes Aster” overstates the first work action. The action was a single click with no choice, skill, scene, or variable result.
- The demo does not provide a fresh-player start. Large wealth and existing history make it impossible to understand what a genuine new citizen receives or earns.

### Simulated reaction

The visitor could plausibly continue for another few minutes because the illustrated home feels like a game and the first reward is immediate. Curiosity falls once work is revealed as a single button and the market becomes a set of commodity cards. The earliest likely abandonment point is the account gate for a cold visitor; the second is immediately after discovering that “work” is only a daily claim.

### Evidence

- [Mobile landing](../artifacts/playtest/persona-a-mobile-landing.png)
- [Mobile registration](../artifacts/playtest/persona-a-mobile-registration.png)
- [Mobile home](../artifacts/playtest/persona-a-mobile-home.png)
- [Mobile market](../artifacts/playtest/persona-a-mobile-market.png)

## Persona B — casual life-simulation player

### Journey

1. Entered a fresh local-demo context at desktop size.
2. Looked for character creation; none existed in the demo. Alex Rowan, initials, occupation, district, apartment, and history were predetermined.
3. Opened `Me`. Found identity, occupation, district, reputation, wellbeing, one tenement asset, and account transactions.
4. Opened `Work`. Compared four jobs and applied to Foundry Worker because it paid 28.50 SC versus 21 SC.
5. The application was accepted immediately. There was no qualification, interview, schedule, relationship, or risk.
6. Opened `World`. Inspected the illustrated 20-territory map and five-region coach cards.
7. Paid 9 SC to visit Greenweald. The location label changed; no local leisure, shops, residents, or activity appeared.
8. Later inspected the persistent `My Life` page with a QA citizen. Found profile colours, biography, home privacy, four furnishing slots, seven vehicle tiers, property/rental markets, player shops, a second-hand market, a collection, system shop, purchase history, and ten goals.

### Observations

- The persistent game contains much more ordinary-life content than the demo exposes.
- The room illustration and item names provide the beginning of attachment, but furnishing is four dropdowns rather than spatial or creative play.
- Avatar expression is initials plus six colour choices; it does not support a recognisable character fantasy.
- There are no visible leisure minigames, creative activities, hobbies, needs the player actively manages, or relaxing town interactions.
- The persistent `My Life` page is exceptionally long. On mobile it becomes a long sequence of vehicle, housing, shop, collection, and goal cards; discovery requires extensive scrolling.
- The QA citizen had only 2.99 SC. Most shop and aspiration buttons were disabled, turning the page into a catalogue of inaccessible things.
- Travel in the local demo was a paid label change. In multiplayer, region-specific jobs, markets, events, projects, logistics, and travel history exist, but the tested coast was mostly empty.

### Simulated reaction

A casual life-sim player may like the warm art, named possessions, room illustration, and concrete home/vehicle aspirations. They are unlikely to accept daily work claims and form-heavy catalogue management as the main route to those rewards. The game supports ownership more than living.

### Evidence

- [Desktop world](../artifacts/playtest/persona-b-world-desktop.png)
- [Persistent My Life](../artifacts/playtest/persona-e-persistent-my-life.png)
- [Persistent My Life on mobile](../artifacts/playtest/persona-e-persistent-mobile-my-life.png)

## Persona C — entrepreneur

### Journey

1. Entered a separate local-demo context and opened `Enterprises`.
2. Compared the four simulated producers.
3. Opened enterprise registration. The 12,000 SC price, included plot, and 3,500 SC operating cash were visible.
4. Named a forestry business “Rowan Timberworks” and registered it.
5. The game automatically assigned Amber Fields, one employee, 12 wood stock, two wood/hour output, and 1.40 SC/hour cost.
6. The control card described the timber business as a “Farmland operation.”
7. Pressed “Sell finished stock.” All 12 units sold at once and 63.76 SC appeared in business cash.
8. In the persistent world, inspected an existing furniture workshop. It had explicit input recipes, duration, operating expense, business cash, personal-to-business deposits, shop quantity and price, and one/two-hour production windows.
9. Inspected the persistent Town page: regional inventory, system freight, player carriers, delivery history, and regional specialisation were visible.

### Observations

- **Reproduced:** local timber businesses can be labelled “Farmland operation” because the auto-assigned plot terrain is displayed as the operation type.
- Local founding is a large, legible commitment, but almost every operating decision is automated: plot, worker, production, price, demand, and whole-stock sale.
- Persistent manufacturing is a genuine decision loop: acquire inputs, fund costs, select a recipe, wait, choose quantity and price, and seek a buyer.
- Hiring is not an owner action in the tested UI. The registry displayed worker capacity but provided no applicant comparison, wage setting, or hiring decision.
- The persistent business screen is still an administrative form stack. It lacks forecasts, order demand, competitor history, customers, branding impact, and a clear profit story.
- Low population is a fundamental demand risk. The tested world had five citizens; one region had no business, job, market lot, event, or carrier.

### Simulated reaction

The entrepreneur can find real economic machinery in multiplayer, especially recipes, listings, logistics, and finite supply. The local demo misrepresents that depth. Even in multiplayer, the satisfying part is planning a chain; the moment-to-moment interaction remains form submission and waiting. Expansion is meaningful only if real buyers exist.

### Evidence

- [Local enterprise](../artifacts/playtest/persona-c-enterprise.png)
- [Desktop world and regional context](../artifacts/playtest/persona-b-world-desktop.png)

## Persona D — social gamer

### Journey

1. Entered a fresh local-demo context and opened `Stories`.
2. Found a read-only newspaper, a timeline, and a note that player journalism/editorials/event cards were planned.
3. Could not find citizens, friends, gifts, visits, events, or collaborative activities in the demo.
4. Signed into persistent QA citizen A in an isolated context.
5. Chose “Meet people.” Found five genuine player identities, searchable profiles, occupations, businesses, affiliations, public collections and garages, furnished-home visits, accomplishments, friendships, a player-created party, public statements, reactions, and comments.
6. Verified that QA A and QA B were already friends and had a prior attributable discussion.
7. Observed a furnished home visit and a long accomplishment list.
8. Did not publish a new statement or remove/change party membership; those would alter the shared QA world without adding evidence beyond the existing cross-account records.

Approximate interactions from persistent home to seeing another citizen’s furnished home: one (“Meet people”); the selected citizen was already displayed.

### Observations

- Social play is absent in the demo but substantive in the persistent world.
- Existing QA history demonstrates genuine cross-account friendship, comments, gifting achievements, rentals, property/vehicle transfers, and a party; these were labelled as real citizens rather than simulated activity.
- The People page combines directory, profile, room visit, accomplishments, friendships, party administration, and national discussion into one very long page.
- Repeated accomplishment entries such as “Made It Yours” and “A Home for Now” dilute their value and look like event logs rather than a curated achievement cabinet.
- The room visit is a static illustration. There is no visit request, co-presence, guestbook, reaction to an item, or shared activity.
- With five citizens, the directory feels like a QA registry, not a social world. Usernames generated for testing are especially uninviting, although that is fixture-specific.

### Simulated reaction

The social gamer finally sees a reason to involve another person in multiplayer, but the interaction is asynchronous and text/form based. Friendship and gifts have functional value, yet there is little sense of being together. Social play feels like a layer attached to records rather than the centre of a living town.

### Evidence

- [Local read-only Stories](../artifacts/playtest/persona-d-stories-empty-social.png)
- [Persistent People and social systems](../artifacts/playtest/persona-d-persistent-social.png)

## Persona E — collector and completionist

### Journey

1. Entered a fresh local-demo context.
2. Expanded “Explore Aster in detail,” then opened the profile.
3. Found no visible possessions, vehicles, achievements, cosmetics, shop goods, collection sets, or display controls in the demo.
4. Signed into persistent QA citizen B.
5. Opened `My Life` and found a bicycle, vehicle editions, system and player shops, a second-hand listing, 11 possessions, three named collection sets, furnishing slots, four aspirational homes, vehicle/property histories, and ten optional goals.
6. Confirmed that the citizen had completed five of ten goals and one three-item set.
7. Could not buy most items because the account had 2.99 SC; the remaining item interactions were mainly listing, gifting, equipping through dropdowns, or viewing completion counts.

### Observations

- Multiplayer has clear aspirational ladders: 350 SC bicycle, 1,600 SC scooter, 6,000 SC compact, homes from 7,500 SC to 250,000 SC, and limited-edition luxury goods.
- Finite stock and real resale create genuine scarcity, but the UI mostly communicates it as numbers on cards.
- Collections have named sets and completion fractions, which is good completionist framing.
- There is no visually dramatic collection room, avatar outfit preview, garage scene, rarity reveal, acquisition animation, or share-card composition.
- The page exposes virtually the whole ladder at once. A new player sees dozens of disabled buttons and prices before forming a near-term goal.
- The same achievement can appear repeatedly in a public profile, weakening completion clarity.

### Simulated reaction

There is a real collector game here, but its rewards are mostly database ownership rendered as cards. A collector may persist for finite editions if acquisition is viable, yet the current presentation does not make ownership feel prestigious or shareable enough to justify months of saving.

### Evidence

- [Local profile with no collection loop](../artifacts/playtest/persona-e-profile-no-collection.png)
- [Persistent My Life](../artifacts/playtest/persona-e-persistent-my-life.png)
- [Persistent mobile My Life](../artifacts/playtest/persona-e-persistent-mobile-my-life.png)

## Persona F — strategy and political player

### Journey

1. Entered a fresh local-demo context and opened `Politics`.
2. Read three candidate platforms, tax rates, treasury and public-spending figures, and two proposals.
3. Supported Emergency Grain Reserve; visible support rose from 63% to 64%.
4. Voted for Elena Hart; total ballots rose from 561 to 562 and her count rose by one.
5. Used the visible demo control to advance one week.
6. Food fell from six to zero, the date advanced seven days, and Alex received a food-insecurity story.
7. Returned to Politics. The election still said “2d 11h,” proposals retained the same closing times/statuses, and no result or policy consequence occurred.
8. Signed into persistent QA citizen C and opened Town Hall. Found a real serving president, treasury, enacted tax rates, welfare/subsidy status, an enacted law proposed by a real citizen, and no currently open election.
9. Inspected Town. Found five regions, region-specific resources and opportunities, logistics, events, public works, and private travel history.

### Observations

- Politics is Sovereign’s clearest distinctive hook and strongest thematic content.
- Candidate platforms and tax/policy summaries are understandable, but the local interaction changes counters only.
- **Reproduced:** advancing the local simulation by 168 hours did not advance election or proposal countdowns. The visible simulation clock and political clock disagree.
- Persistent government proves binding outcomes can exist: a real president and an enacted 5% market tax were visible.
- Ordinary citizens had little to do when no election was open beyond reading the docket, social discussion, regional contribution, and future aspiration.
- The consequences of the enacted law were factual but not narrated through before/after personal examples.

### Simulated reaction

The strategy player sees considerable potential in the shared treasury, taxes, regional logistics, and elected authority. They are likely to be frustrated by long inactive periods and by political choices that do not preview concrete winners, losers, costs, or downstream changes.

### Evidence

- [Local politics](../artifacts/playtest/persona-f-politics-desktop.png)
- [Persistent government](../artifacts/playtest/persona-f-persistent-government.png)

## Cross-journey limitations

- No fresh persistent account was created because creating an account was unnecessary after confirmed QA identities were found. Therefore the exact post-registration onboarding sequence was not directly played.
- The three QA accounts were not fresh. Their depleted balances and extensive records demonstrate persistent end states and cold-start recovery problems, not the exact new-account economy.
- Existing cross-account friendship, comments, gifts, transactions, rentals, sales, and election records were inspected. A new representational post was not published and no existing shared content was deleted.
- Long-term retention statements are projections or hypotheses. No week- or month-long play was fabricated.
- No console errors or failed dynamic network requests were observed in the checked local session. This is not a full reliability test.
- Full-page screenshots show fixed navigation crossing content at several scroll positions. The same obstruction was also visible during interaction, not inferred solely from screenshot stitching.
