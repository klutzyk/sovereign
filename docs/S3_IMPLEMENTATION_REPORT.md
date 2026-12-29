# S3 implementation report

## S3A · A trade worth returning to

This slice starts from S2 commit `7c51f13`. An ordinary citizen can take a paid job, try a trade and make progress towards a public credential in their first session. Completing a second, different brief on a later UTC day earns the credential. Citizens can pursue all three trades, change employers between briefs or return after a break. Public Works offers all three trades while the player labour market is thin. A citizen can complete a credential across Public Works and a real player-owned business.

| Trade | Decisions in the paid briefs | Credential |
| --- | --- | --- |
| Field crew | Allocate four effort to seed and watering or maximise rows harvested. | Field Steward, with the seed trial option |
| Joinery bench | Arrange three operations. Start with measurement for a careful finish or lead with the saw for a quicker rough cut. Both briefs require a sanded finish. | Certified Joiner, with fine joinery |
| Market counter | Pack fragile jars with protective wrap or fill the pickup shelf with a parcel-heavy load. | Market Specialist, with reserve packing |

A valid plan that misses its brief still settles its normal wage. Each completed brief has exactly one paid shift behind it. The next available brief shows its UTC date. A credential unlocks the existing advanced workplace option immediately, including below the existing skill threshold. Standard shifts, ordinary practice and contract promotions are still available. There is no expiry or streak requirement for a credited brief.

Work now puts the player's available trade first, with the active wage, brief instructions, completed dates and credential link close together. Player vacancies link to the owner's public citizen page and identify the system employer separately. The compact layout follows the game's light shell and dark civic register. The first credential can appear in The Aster Times through the existing category and recency limits. Every visible credential appears on the citizen's public record and contributes to existing career standings. Its public page uses S1's X composer, copy link and social card controls. Recognition settings apply to the profile, public page, newspaper and rankings. Partial progress and employment receipts stay private.

## Ordinary citizen audit

Reviewed the S1 and S2 reports and screenshots, the persistent views, the economy analysis, the development preview, the migrations and isolated scenarios. The following describes the starting point for S3.

| Loop | Meaningful decisions already present | Where progression or interaction runs thin |
| --- | --- | --- |
| Employment and careers | Choose an employer and wage, or an assignment style. Skills already survive a job change. Standard shifts have bounded hours and employer-funded pay. | The quick shift has no decision once employed. Promotions count contract shifts and useful assignment options unlock from cumulative points. Player employers carry payroll, while their drills have no effect on real orders. |
| Business, manufacturing and shops | Pick industry and plot, buy inputs, produce into stock, set asks, hire from vacancies and expand. Recipe and stock choices have real costs. | Demand is difficult to gauge before production. Thin sales and idle payroll can consume working cash. Employment and production sit beside each other. The first independent sales milestone offers recognition, but the business identity lacks a dedicated public destination. |
| Market, trading and logistics | Players reserve and exchange real goods. Region, collection, freight cost, travel time, capacity and player carrier terms make routes and quantities matter. | Thin order books and no clear view of destination demand can make a trip hard to justify. Listed prices describe asks. An empty region provides little feedback about what might sell. |
| Fishing and collecting | Cue-based fishing, a free rod, five habitats, finite retention, and measured records support quick sessions. Keep and release are different choices. Buyers and gift recipients acquire ownership while discovery and the record stay with the angler. | A species list gives an objective, but after a favourite spot is learned the main longer-term contest is beating an incumbent length. Stock without buyers has zero sale proceeds. Some possession collections mainly measure purchasing power and scarcity. |
| Housing, property and vehicles | Placement creates visible individual rooms, housing access is configurable, rentals require real tenants, and cars and bikes affect travel or freight. | The starter room gives immediate expression. Larger deeds often feel remote from wages. A rental ask creates little value without a tenant. Limited vehicle stock makes resale important and can make upgrade goals unavailable. |
| Regions, friendships and events | Region discovery shows real businesses, jobs, homes and events. Friends can visit friends-only rooms, exchange gifts by consent and arrange local trades. | The trip cost and timing matter. The activity loop often ends at viewing a listing or registering attendance. A topically relevant invitation has more purpose than general social engagement. |
| Profiles, news and rankings | Verified S1 recognition, career awards, business milestones, species records and public pages already support fame. The Times has editorial limits and S2 links to certified civic outcomes. | The first ordinary achievement can feel distant. Most boards count milestones or incumbents. Weekly and monthly views filter prior awards. They lack a common contest window, real rivals and certified winners. |

**First five minutes.** A citizen starts with 3,000 SC and a starter flat. Work can lead from a vacancy to a paid practical brief. Fishing offers a free first session and can establish a genuine discovery when the catch is completed. An early purchase can go straight into the room. Players who choose a player shop, employer or market order see another citizen's contribution to a transaction.

**First day and tomorrow.** A citizen can choose an earned identity through one brief, a promising species, a room or a market purchase. Tomorrow offers the complementary brief, a return to a fishing spot or another opportunity from a genuine seller. The brief remains available on subsequent dates. There is no demand guarantee in a quiet region.

**First week.** The designed career path can produce a public trade credential and an affordable first purchase in a few short sessions. Citizens can join a player workshop, visit a friend's room, source a product or exchange a catch. Bigger properties and a sustainable enterprise need longer commitments. Invite a friend to trade, hire, visit or compare records. These are plausible play journeys to validate with people.

## Economy and integrity

Two qualifying Public Works shifts pay 114.40 SC net at the reference 12% tax, compared with 136.40 SC for Public Works followed by a 90 SC joinery shift. The credential pays zero additional SC and creates no stock. At the assumed 155 SC sale of a civic bookshelf, a 90 SC payroll expense leaves 11.65 SC from a sold batch after inputs, operations and tax. At zero sales the same cash flow is −135.60 SC before freight and other activity. This is a sensitivity case, with no assumption that a drill supplies the bookshelf or drives demand. [Economy details](ECONOMY.md#s3a-trade-credentials)

The existing full analysis includes worker pacing, retail and manufacturing sell-through, saturated and sparse markets, regional freight, rental stress, housing, fishing, finite stock, currency circulation and concentration. At low population, wages remain accessible through the funded system employer, but sales still require demand. As the population scales, Public Works payroll runway and the cost of selling to the same few buyers make real commercial hiring and trading more important. The analysis does not establish a universal best income path.

The founding Treasury can fund three maximum appropriations out of 1.5% of its starting cash, subject to qualifying project gaps and voting. In early government, proposal slots and competing uses for a finite project portfolio are more meaningful than cash scarcity. At 11,000 SC spendable, the 10,000 SC floor leaves only 1,000 SC of headroom. Review actual project demand, replenishment, completed works and weekly revenue before reconsidering the cap or floor. S3A makes no economic parameter change.

The credential is issued in the same transaction as validated assignment settlement. Private evidence links each brief to a real wage shift and enforces one credit per trade and UTC day. The same caller lock serialises standard and interactive payroll. Contract and assignment locks, caller-scoped replay and the existing rate limits protect against double settlement, including across sessions. The public projection uses the existing S1 privacy checks and exposes neither the underlying evidence nor the employer's records. Older skills, recognitions, ownership, accounts and balances carry forward. Active assignments created before the upgrade can still pay out. No credential proof is inferred from older shifts.

## Verification

| Check | Result |
| --- | --- |
| Unit tests, build and analysis | `npm test`, `npm run build`, `npm run analyze:economy` and `node scripts/s2-population-analysis.mjs` passed. The build reported the existing large-chunk warning. |
| Isolated PostgreSQL migration chain | Passed the ordered chain through S3A and the shared invariants. Upgraded with an active legacy assignment and compared accounts, ledgers, homes and possessions across the migration. Existing SQL scenarios exercised careers, real market transactions, regional movement, fishing provenance, civic actions and concurrency with independent authenticated callers. The Auth and Cron services are isolated stand-ins. |
| Isolated S3A scenarios | Passed all three credentials, first-day progress, plan rejection and paid misses, contract changes, concurrent replay, mixed ordinary and interactive payroll, daily boundaries, privacy, newspaper, career standings and money and stock conservation. Standalone employment and fishing checks passed. |
| Browser | Exercised the real Vite app and isolated database. A fixture citizen took a first job, credited a field brief, saw the next date and navigated away and back. A different citizen carried a prior day's brief into a player-owned job, completed the credential, received the correct balance change and opened the permanent award. A third browser context used the anonymous credential page. Checked the employer profile link, X intent, PNG download, newspaper link, career standings and disabled controls. Visually inspected Work at 1440, 1024, 768 and 390 px, Home and Activities at 1440 and 390 px, and the public credential at 390 px. These views passed horizontal-overflow checks. The interaction run recorded no console errors or unexpected failed requests. Playwright used a fresh Chrome context because the MCP profile was locked. |
| Public metadata | The local production metadata server returned the credential's initial title, canonical URL and branded social image. A missing credential returned HTTP 404. |
| Hosted multiplayer smoke | All three QA accounts authenticated. The suite reported incomplete with three unavailable scenarios. Finite QA resale stock was exhausted, no presidential candidacy was open, and the market buyers were not co-located. The full isolated suite exercised those prerequisites. |
| Supabase management | Confirmed the configured and targeted project `nlnazhnuqsyigmqisrco`. Remote migration history, security and performance advisors, and health checks required a management token. The local advisor command required a running Supabase stack. Hosted S3A rollout, PostgREST behaviour and service checks remain unverified. |

The browser captures label the simulated QA environment. The displayed job and credential records come from real isolated game transactions.

The Vite development server logged a warning about the public artwork manifest, and the PostgreSQL browser fixture's driver logged a deprecation warning about concurrent queries on one fixture connection. These were server logs. The Playwright run finished with zero browser errors or unexpected failed requests.

- Work and a returning joiner's brief at [1440 px](s3-screenshots/career-1440.jpg), [1024 px](s3-screenshots/career-1024.jpg), [768 px](s3-screenshots/career-768.jpg) and [390 px](s3-screenshots/career-390.jpg).
- [Anonymous credential page at 390 px](s3-screenshots/credential-390.jpg).

## Remaining S3 work

| Slice | Next work |
| --- | --- |
| S3B · Business and economic competition | Give entrepreneurs privacy-aware public business identities, effective hiring and signals from actual sales. Tie qualified workers to useful decisions about real inventory or contracts. Test sparse demand and sell-through before adding incentives or moving capital costs. |
| S3C · Records and competitions | Start with a bounded weekly fishing competition built on measured firsthand catches. Certify results after a UTC deadline, retain history and report uncontested weeks honestly. Add a second competition once a commercial or professional measure can resist repeat settlements and collusion. |
| S3D · Discovery and recognition | Make it easier to discover qualified neighbours, employers and noteworthy businesses. Give weekly winners and significant lifestyle accomplishments shareable pages and room in the edition alongside civic news. |
| S3E · First-day experience and lifestyle | Refine the optional guide around a small number of first jobs, fishing and home choices, with quick routes to live counterparties. Test the existing ambition links and home showcases before expanding room or collection systems. |

Run a short human playtest with newcomers who actively avoid politics. Ask them to show where they found work, explain what their brief required, and show what they can do on their next visit. Have a second group change employers, inspect a colleague's credential and buy something useful from another citizen. Test at one, three and 12 active players. Measure time to first paid decision, how many return to finish a credential, whether anyone chooses a second trade, and whether players voluntarily share or invite a friend. Automated checks establish settlement, access and presentation. Human playtests will determine whether the briefs feel worth returning to.
