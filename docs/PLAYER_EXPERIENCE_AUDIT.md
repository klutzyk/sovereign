# Sovereign — Independent Player Experience Audit

## Executive summary

Sovereign has a distinctive and credible foundation: a warm civic visual identity, a shared conserved economy, real player ownership, real political authority, clear labelling of simulated/system activity, and unusually broad connections between work, enterprise, possessions, property, regions, logistics, society, and government. Its best screen—the illustrated citizen home—feels like an indie game rather than a dashboard. The persistent world contains substantially more life and social play than the local demo suggests.

The current consumer experience is not ready for an open human alpha. It is ready for a tightly moderated, small closed usability alpha after the P0 issues in the accompanying roadmap are addressed. The central problem is not lack of systems; it is that the game exposes systems as long administrative pages and single-submit forms without enough expressive, social, tactical, or sensory play between them. The local demo is attractive but misleadingly shallow. The multiplayer build is deep but overwhelming. Neither gives a clean, representative first session.

### What is currently good?

- A coherent warm-paper, civic-red, republic-teal identity; excellent display typography and charming procedural illustrations.
- A strong conceptual hook: build a personal life inside one shared economy and government.
- Honest distinction between real, system, and simulated activity.
- Persistent ownership, finite editions, player shops, real friendships, parties, comments, home visits, property, vehicles, manufacturing, logistics, events, projects, and binding policy.
- Plain-language top-level choices and an immediate work reward.
- System fallbacks for transport, essential shops, deeds, employment, and freight.

### What is currently bad?

- A cold visitor meets an account form before a playable identity or concrete aspiration.
- The demo starts as wealthy, established Alex and omits many of multiplayer’s best systems, so it is not a credible preview or onboarding rehearsal.
- Persistent `People`, `My Life`, and `Town` pages are enormous, form-heavy inventories of systems.
- Fixed navigation obscures meaningful content on desktop and mobile.
- Core actions often collapse into one click: shift, job change, travel, vote, proposal support, sell-all stock.
- Low population produces empty regions, thin markets, no events, and no player logistics demand.
- The economy’s medium/long goals can require tens, hundreds, or thousands of once-daily shifts if business or trade demand is unavailable.

### What appears potentially enjoyable?

- Planning a genuine production chain and pricing goods for real buyers.
- Building and showing a home, garage, collection, business brand, and public identity.
- Regional specialisation, shipping and public works when enough players participate.
- Friendship, gifting, rentals, parties, debate, elections, and policies when framed around specific people and consequences.
- Finite items and player resale when scarcity is legible and ownership is celebrated visually.

### What appears tedious?

- Claiming one daily shift with no play or decision.
- Scrolling through dozens of cards whose buttons are disabled by affordability or ownership.
- Entering raw cents, quantities, and form values across business, listing, project, and property interfaces.
- Repeatedly navigating long pages to find a single system.
- Waiting days for political or production outcomes without engaging intermediate decisions.
- Saving through daily wage claims for goals hundreds of shifts away.

### What is unnecessarily complicated?

- Life, collection, vehicle, property, rental, shopping, resale, gifting, history and goals are combined into one `My Life` page.
- Citizen discovery, public profile, home visit, accomplishments, friendship, party operations and national discourse are combined into one `People` page.
- World exploration, regional opportunities, travel, logistics, events, projects and travel history are combined into one `Town` page.
- Currency inputs use cents in player-facing forms even though the UI otherwise speaks in SC.
- National finance and ledger language often leads before human consequences.

### What is missing?

- A representative fresh-account first session and a playable preview before registration.
- A character moment that creates attachment: name, portrait/avatar, a small personal choice, and a visible first room goal.
- Repeatable leisure, creativity and shared activities that are not economic administration.
- Strong audiovisual reward feedback, acquisition reveals, room/garage presentation, and shareable accomplishment cards.
- A low-population activity plan that makes every region feel alive without pretending simulated agents are humans.
- Consequence previews and personal outcome summaries for politics and strategic choices.

### What should be removed or simplified?

- Do not remove the underlying economy, government, property, logistics or social authority. Simplify their presentation.
- Remove the local demo’s implication that it represents a new-player economy; replace it with a guided representative slice or clearly label it as a systems sandbox.
- Collapse repeated accomplishments into one badge with progression/history.
- Replace raw-cent entry and repeated admin forms with SC-native controls, presets and contextual drawers.
- Hide advanced vehicle/property/logistics/business machinery until the player chooses that ambition.
- Defer multi-nation expansion and further constitutional breadth until the first-week life loop is enjoyable.

### What should be developed next?

Build a representative first-session vertical slice: create a citizen, choose a personal aspiration, take a job with one meaningful decision, earn visible pay, buy or receive one expressive item, place it in the room, meet one real citizen or join one low-population public activity, and see a clear next goal. Restructure the three mega-pages around that journey before adding further systems.

### Five highest-impact improvements

1. Ship a fresh-account onboarding/playable-preview fixture that represents multiplayer truth.
2. Split and progressively disclose `My Life`, `People`, and `Town`; fix navigation obstruction.
3. Turn the first work–shop–home sequence into an authored, rewarding 10–15 minute loop.
4. Make low-population regions generate legible activities and shared occasions without fake people.
5. Rebalance and communicate progression so week-one goals are reachable and long goals are supported by multiple viable paths.

## Audit basis

The findings combine direct Playwright observation, three persistent QA sessions, visual screenshot review, later implementation/design-document inspection, and deterministic economic analysis. Full journeys and evidence are in [PLAYTEST_JOURNEYS.md](./PLAYTEST_JOURNEYS.md). Recommendations are in [PLAYER_EXPERIENCE_ROADMAP.md](./PLAYER_EXPERIENCE_ROADMAP.md).

Scores below are heuristic expert-review scores, not measured human enjoyment or market demand.

## First five minutes

### Landing and identity

The proposition “Build wealth. Employ citizens. Shape the republic” is concise but positions Sovereign closer to an economic/political simulator than the documented life-and-society promise. It says little about a home, friends, possessions, travel, creative identity or personal stories. The adjacent account form asks for commitment before demonstrating those benefits.

The visual treatment is polished and distinctive. The warm palette, crest, type and illustrated city imply a handcrafted indie game. This is the strongest acquisition asset.

### Registration and character creation

Observed registration required only email and password before a later identity step. This is low mechanical friction but high motivational friction: the player still does not know what their character will do. The demo cannot answer that honestly because it begins with Alex’s wealth, job and history.

The persistent home uses the player’s username/initials and later offers biography and colours. This is functional identity, not satisfying character creation. A player never gets a memorable “this is me” reveal.

### First action and reward

The local home offers four obvious actions. Work produces a reward in one tap and clearly reports net pay. This is excellent clarity and weak play. It teaches that daily labour is a claim button, not an interesting loop.

The persistent world improves the first goal framing (“Get your first job”), but the tested QA fixtures show the risk of a poor returning state: two citizens had less than 3 SC and faced catalogues of unaffordable goals.

### Earliest likely loss points

1. **Account gate:** the hook has not yet established a personal reason to register.
2. **After first shift:** the player discovers that an advertised life path is one button.
3. **Opening My Life:** dozens of systems and disabled purchases appear before a near-term plan.
4. **Entering an empty region:** the “living world” promise conflicts with zero jobs, businesses, listings, events and carriers.

## Existing gameplay loops

| Loop | Player motivation | Decisions and actions | Feedback/reward | Repeat reason | Assessment |
| --- | --- | --- | --- | --- | --- |
| Employment | Earn and progress | Choose employer/wage; apply; claim one daily shift | Immediate net pay; contract experience/promotion in multiplayer | Daily income, later promotions | Clear but mostly a claim. Job choice is dominated by wage unless region, identity or employer relationship matters. |
| Career progression | Higher wage/status | Stay for experience or switch jobs | Wage tiers at experience thresholds | Medium-term efficiency | Potentially meaningful; poorly surfaced during observed play. |
| Raw-resource trading | Profit or secure inputs | Compare stock/price, quantity, region/freight | Balance, inventory, ledger | Changing supply/demand | Genuine economic choice when orders are real; card/form presentation is dry. |
| Business ownership | Autonomy and wealth | Pay charter, choose industry/brand, fund cash | Persistent company and public registry | Expansion and sales | High aspiration; 12,000 SC barrier is prohibitive without earlier business play. |
| Manufacturing | Make valuable goods | Acquire inputs, choose recipe, pay cost, wait | Product stock | Sell/reinvest | One of the strongest loops; needs demand signals and more satisfying production feedback. |
| Retail | Serve real buyers | Choose product, quantity and price | Sale history/cash | Reputation and reinvestment | Meaningful only with sufficient demand. No-buyer states are common at five players. |
| Shopping | Express self | Compare seller, item, price, stock | Permanent possession | Furnish, collect, resell, gift | Good connective tissue; too many disabled catalogue cards and limited presentation payoff. |
| Home ownership | Security/status | Save, buy/rent, choose primary home | Deed, prestige, room | Furnish, host, rent/resell | Strong aspiration; long wage-only timelines and four-slot room reduce emotional payoff. |
| Decoration | Personal expression | Choose items from dropdowns for four slots | Static illustrated room | Complete room/show visitors | Functional rather than creative. Low agency over arrangement and style. |
| Property investment | Wealth/social service | List price/rent, buy/tenant selection through market | Ledger, deed/rent history | Resale/rental income | Real ownership and conservation are excellent; low population makes counterparties rare. |
| Vehicles | Aspiration, mobility, collection | Buy finite edition, select active, list resale | Garage, prestige, route option | Complete ladder/resell | Clear ladder and charming art; large price gaps and small route-time benefit may make upper tiers symbolic only. |
| Collecting | Scarcity/completion/status | Buy/resell/gift, complete named sets | Fractions, accomplishments, public showcase | Finish sets/own rare editions | Real loop, weak celebration and shareability. |
| Friendship | Belonging/exchange | Request/accept, visit, gift, discuss | Public record and access | Relationships and mutual actions | Genuine but asynchronous and interface-led; needs shared occasions. |
| Regional travel | Discovery/opportunity | Select route/method/cost | Location and history | Access local markets/jobs/events | Multiplayer gives location meaning; empty destinations undermine discovery. |
| Logistics | Arbitrage/service | Reserve goods, choose fallback/carrier, capacity/cost | Delivery and settlement | Trade network profit | Strategically promising; player-carrier viability is population-dependent. |
| Community events | Gather/showcase | Host category/time/place; attend in region | Real attendance | Social identity | Correctly avoids fake crowds; currently often empty and needs scheduled anchors. |
| Politics | Influence policy/lead | Candidate, vote, propose/support, discuss | Real office/tax/policy records | Elections and public outcomes | Distinctive and potentially deep; inactive windows and weak consequence previews reduce play. |
| Public projects | Regional identity | Contribute or authorise treasury spend | Funding progress/facility | Collective completion | Understandable common goal; 0% projects in tiny regions can look abandoned. |

### Genuine decisions versus administrative clicks

The strongest genuine decisions are recipe/input choice, listing price, shipping method, region, scarce purchase, property rent/sale terms, social affiliation, and binding policy. The weakest are local-demo work, instant job switching, demo travel, sell-all stock, vote/support counter increments, and most profile toggles. The UI frequently gives both categories the same visual weight, making administrative completeness look like gameplay depth.

## Progression and retention

### Observed session capability

- Within five minutes in the demo: earn 18.48 SC, gain one standing, inspect/buy/sell resources, change jobs, travel, vote, support a proposal, or start a pre-funded business.
- Within the observed persistent sessions: inspect real social history, furnish from owned items, manage a workshop listing, see regional logistics and projects, and review enacted policy. Depleted QA balances prevented representative purchases.

### Deterministic projections

These projections assume one optional shift per UTC day, a 3,000 SC starting fund, 12% income tax, and no business/trading income. They are affordability stress cases, not predicted player behaviour.

| Goal | Entry worker | Skilled worker |
| --- | ---: | ---: |
| 6,000 SC compact car | 53 shifts | 31 shifts |
| 7,500 SC cottage | 79 shifts | 47 shifts |
| 12,000 SC business | 158 shifts | 93 shifts |
| 25,000 SC family home | 385 shifts | 228 shifts |
| 65,000 SC sports car | 1,084 shifts | 641 shifts |
| 140,000 SC luxury vehicle | 2,396 shifts | 1,416 shifts |
| 250,000 SC mansion | 4,319 shifts | 2,552 shifts |

The first bicycle, scooter and basic table are immediately affordable to a genuinely fresh 3,000 SC citizen. This is good—if onboarding guides one expressive choice before exposing the entire ladder. The dangerous gap begins after the starter purchase. A cottage/business can require months of once-daily wage actions if low population prevents player trade. High-tier goals are not viable wage goals; the game must clearly teach entrepreneurial, social and market paths rather than merely displaying prices.

Reference rent is also aggressive: 250 SC/week consumes 62.4% of seven entry-worker net shifts; a 650 SC family-home rent exceeds a full week of entry/manufacturing shift income. Daily work risks becoming mandatory rent maintenance rather than optional ambition.

### Retention horizon

- **First session:** strong opportunity for identity, first job, starter purchase and room placement; current flow does not reliably sequence them.
- **First day:** one shift, social discovery, travel and a small purchase are viable. Production waits can create anticipation if inputs are available.
- **First week:** a player can earn roughly 400–678 SC from seven shifts. This supports essentials and a bicycle but barely moves larger goals.
- **First month:** wage-only progress remains far from a cottage/business for many roles. Player demand must provide viable alternative income.
- **Several months:** property, business and medium vehicles become possible for optimised players; high luxury remains years away by wages.

Offline production, rent and scheduled politics can produce return reasons, but the UI must summarise “what changed and what can I do now” rather than present logs. There is no evidence yet that these schedules retain human players.

## Multiplayer and the empty-world problem

### One active player

Viable: system employment, finite reserve purchases, system deeds, public coach, system freight, personal goals, room furnishing, reading government/news. Not viable or weak: friendship, gifting, player shops, rentals/resale, events, carrier contracts, parties, contested elections, discussion and genuine demand.

### A handful of players

The observed five-citizen world proves core transactions can occur, but also shows severe concentration. One region had zero jobs, businesses, market lots, events and carriers. Existing QA records demonstrate a party, friendship, comments, sales, logistics, rentals and an elected president, yet these appear as test episodes rather than a continuously active society.

### Small growing community

System fallbacks are correctly bounded and labelled. They prevent hard lockout but do not create reasons to meet. If system supply is too convenient, player sellers have no demand; if it is too scarce, new players are blocked. Fallbacks should guarantee basic participation while real-player interaction provides better expression, service, convenience, story and prestige—not simply lower prices.

High-value genuine-player advantages should include custom goods/brands, negotiated services, event participation, home reactions/guestbooks, collaborative project identity, social reputation, and policy coalitions. These create experiences unavailable from a reserve account without fabricating popularity.

## Visual identity and UX

### Identity

Sovereign looks like an actual indie civic-life game on the home, room, vehicle and map illustrations. On business, market, People and government pages it often becomes a well-designed administration portal. The combination can be coherent, but the illustrated, personal layer must remain foregrounded while institutional detail moves behind contextual expansion.

### Strengths

- Distinct palette and typography.
- Large readable headings and generally semantic controls.
- Friendly, non-generic home, room, vehicle and regional illustrations.
- Consistent status labels for system/player/simulated ownership.
- Strong plain-language navigation in multiplayer: Home, Town, Activities, People, My Life.

### Problems

- Fixed navigation crosses active content on both desktop and mobile.
- Full-page information density is extreme. `My Life` contains enough material for at least six destinations.
- Disabled buttons dominate aspirational catalogues, creating a repeated “no” experience.
- Important state is conveyed through small, low-contrast metadata and long card stacks.
- Input labels often expose implementation units (“cents”) and economic terminology.
- Accomplishments repeat and are presented as a text list rather than a curated display.
- Feedback is mostly toast text and number changes; acquisition, production, travel, policy and collection lack memorable transitions.

### Accessibility observations

The inspected pages exposed meaningful accessible names and native buttons, textboxes, comboboxes and headings. Keyboard-focused testing was not exhaustive. Risks include small metadata text, long tab order, navigation overlapping content, repeated labels such as “Apply now,” dependence on colour/status styling, and cognitive load from mega-pages. Reduced-motion CSS exists, but visual motion was not a major part of the current experience.

## Market appeal and shareability

### Observations

The concept is distinctive when phrased as “a life sim where every shop, wage and law belongs to the same real republic.” The current landing phrase emphasises wealth/employment/politics and loses the softer life hook. Screenshots of the illustrated home, map and vehicles are attractive; screenshots of long forms and card grids are not self-explanatory gameplay.

Players can theoretically create strong stories: “my friend furnished my first room,” “our shop supplied a regional fair,” “we funded a quay,” “I sold the last edition,” or “our tax law changed food affordability.” The UI currently records these events but rarely composes them into visual share artefacts. `Copy event link` is useful but not enough.

### Hypotheses requiring validation

- A civic-life positioning may stand out in indie strategy and browser-game communities.
- Warm personal presentation could broaden appeal beyond political/economic players.
- Scarce editions and elections could create invitation moments if they lead to visible shared stories.
- The account gate, grind perception and empty regions may overwhelm the hook before social proof exists.

No claim of demand, virality or retention is established by this audit.

## Game design scorecard

Criteria: 0–2 blocks participation; 3–4 weak; 5–6 functional/mixed; 7–8 strong but incomplete; 9–10 exceptional and human-validated. These are heuristic judgments.

| Area | Score | Supporting observations |
| --- | ---: | --- |
| First impression | 6/10 | Strong art and concise civic pitch; account gate arrives before personal fantasy and the demo is not representative. |
| Onboarding | 3/10 | Clear home choices and goals exist, but no observed representative fresh-account journey; demo starts as established Alex and mega-pages expose too much. |
| Accessibility | 5/10 | Semantic controls and headings are good; long tab order, tiny metadata, overlap and cognitive density are substantial risks. |
| Visual appeal | 7/10 | Distinct warm civic art, typography, rooms, vehicles and maps; form/card pages dilute the game feeling. |
| Gameplay clarity | 6/10 | Individual controls are plain-language; relationships between income, business, regions, collections and government require too much discovery. |
| Immediate engagement potential | 4/10 | First reward is fast, but one-click work is thin and registration precedes attachment. |
| Personal progression | 5/10 | Clear goals, possessions, homes and vehicles; large dead zones and disabled catalogues make progress feel remote. |
| Economic gameplay | 7/10 | Conserved accounts, recipes, real listings, shipping and ownership form meaningful strategy; demand and UX remain fragile. |
| Social gameplay | 5/10 | Real profiles, friends, gifts, visits, parties and discussion exist; co-presence/shared activities are minimal and five-player density is low. |
| Strategic gameplay | 6/10 | Taxes, treasury, regions, logistics and production interlock; consequences and forecasts are not legible enough. |
| Creative expression | 3/10 | Biography, colours and four room slots are functional; little arrangement, avatar, clothing, brand or authored-content expression. |
| Meaningful decisions | 5/10 | Strong in pricing, production, shipping, property and policy; many everyday actions remain administrative or dominant-choice buttons. |
| Reward satisfaction potential | 4/10 | Permanent ownership is valuable, but feedback is mainly text/numbers and achievements repeat. |
| Replayability potential | 5/10 | Multiple careers, industries, regions and civic roles exist; same citizen/account and sparse action texture may converge into routine. |
| Long-term retention potential | 5/10 | Persistent scarcity, schedules and society can retain; wage grind, inactivity and empty markets can repel. Human data is required. |
| Low-population viability | 4/10 | Fallbacks prevent hard failure, but observed coast was functionally empty and many social/economic loops need counterparties. |
| Mobile experience | 5/10 | Attractive responsive cards and thumb navigation; `My Life` becomes an exceptionally long scroll and fixed UI competes with content. |
| Distinctiveness | 8/10 | Few browser games connect personal life, conserved economy, regional logistics and real constitutional authority this coherently. |
| Shareability | 4/10 | Attractive scenes and strong event stories exist, but there are few visual share artefacts or public showcases worth posting. |
| Overall readiness for human alpha testing | 4/10 | Suitable for a moderated closed usability test after P0 fixes; not ready for an open alpha expecting self-directed retention. |

## Overall judgment

Sovereign has built more authoritative society than it has built moment-to-moment game feel. That is a valuable but dangerous imbalance. More systems will not solve it. The next milestone should make the first hour emotionally legible, playful and representative, then use the existing economy and government as consequence engines beneath that experience.
