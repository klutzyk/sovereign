# Sovereign Player Experience Roadmap

## Prioritisation principle

This roadmap prioritises player comprehension, attachment and repeatable enjoyment over system count. Complexity estimates are relative: **S** (days), **M** (one to several weeks), **L** (multi-week/cross-system), **XL** (major milestone). Acceptance criteria are player-facing and should be validated with fresh participants, not only automated correctness.

## PX-1A progress note - 26 December 2026

- P0.2 is partially delivered: My Life and People now have focused contextual sections and hash deep links; Town and Activities have contextual route vocabularies, but their remaining internal mega-sections still need fuller extraction during PX-1B/C.
- P1.4's cent-native form defect is resolved for the currently identified multiplayer monetary inputs. Exact string-to-integer conversion has unit coverage; authoritative RPC validation remains unchanged.
- Structured persistent appearance and a changeable aspiration are implemented in a forward migration and shared avatar component. Live migration and fresh confirmed-account verification remain blocked until a reviewed database channel and unused confirmed QA identity are available.

## PX-1B progress note

P1.1 now includes three illustrated work drills in Activities and the no-account preview. Each drill changes the player's skill mix. Standard shifts preserve access to the same pay and contract promotions. Live rollout and parallel multi-session verification remain pending. PX-1C can reuse the illustrated activity shell, control patterns and server receipt presentation while giving fishing its own inventory and discovery rules.

## PX-1C progress note

Leisure now has one complete visual activity: five regional locations, direct scene casting, visible water and float state, a forgiving hook, varied reel patterns, a fish reveal, keep/release settlement and a 15-species journal. Activities, My Life and the playable preview share presentation and catalogue rules. Persistent sessions use transactional RPCs and existing travel authority.

Employment's illustrated workplaces remain mostly backgrounds around numeric or sequential controls. PX-1D should refine one workplace at a time using direct environmental interaction. Other candidates are fish transfers through common market/gift architecture, public journal presentation, richer landmarks and moderated human testing. The room editor remains outside PX-1C.

## PX-1D progress note

Home decoration uses a shared illustrated placement surface with bounded coordinates, free finishes and a server-validated save. Preview and multiplayer navigation sit in document flow, and editing opens a focused dialog. Workshops, purchases, rentals and privacy use the existing ownership model. Hosted rollout and moderated sessions remain open.

### PX-1E refinement priorities

- Give fishing regions distinct landmarks, silhouettes, bank and water geometry, weather and scene compositions. The current palette swaps and shared horizon are insufficient.
- Reduce journal density on mobile with regional grouping and compact undiscovered entries. Integrate the angler into the environment with consistent scale, stance, rod connection and lighting.
- Replace first-pass fishing artwork and interior sprites with more detailed original pieces. Preserve stable room asset keys, anchors and footprints during replacements.
- Use moderated first-session, collecting, rental, visit and workshop journeys to test comprehension and return intent. Revisit affordability and availability using observed decisions.

## P0 — Critical participation and comprehension

### P0.1 — Build a representative fresh-citizen first session

- **Observed problem:** The demo starts as wealthy, established Alex while multiplayer begins behind registration. Neither provides a truthful, testable first-player journey.
- **Gameplay evidence:** Alex had 14,825 SC, a job, inventory, apartment and history. The persistent QA accounts were old fixtures with 1.52–586.63 SC. Exact fresh onboarding could not be played.
- **Proposed solution:** Add an isolated fresh-account browser fixture and a no-account playable preview using the same starting rules and sequence as multiplayer. Guide: identity → aspiration → first job decision → shift → expressive purchase → room placement → one social/town discovery → next goal. Clearly label preview state as non-authoritative.
- **Expected player benefit:** Players understand the game before registration and form attachment to a citizen and home within 10–15 minutes.
- **Complexity:** L.
- **Relevant systems:** Auth/onboarding, founding grant, employment, Life, goals, local adapter, QA lifecycle.
- **Risks/trade-offs:** Maintaining parity between preview and multiplayer; avoid a fake multiplayer population or disposable rewards that mislead.
- **Acceptance criteria:** Five fresh testers can explain the premise, complete the first loop without coaching, identify one short and one long goal, and correctly distinguish preview/system/real-player activity. Automated fixture reset is safe and deterministic.

### P0.2 — Split the three mega-pages and add progressive disclosure

- **Observed problem:** `My Life`, `People`, and `Town` each combine many unrelated systems into a single page; mobile requires extreme scrolling.
- **Gameplay evidence:** `My Life` included profile, room, garage, dealership, resale, property, rentals, housing, player shops, second-hand market, collection, system shop, history and goals. `People` combined directory, profile, visit, accomplishments, friendships, parties and discussion.
- **Proposed solution:** Keep five top-level destinations but add shallow subnavigation/contextual tabs. Suggested: My Life → Home / Style & Collection / Garage / Property / Goals; People → Citizens / Friends / Community / Discussion; Town → Map / Local / Travel / Trade / Events & Projects. Default to a personalised summary, not the first full catalogue.
- **Expected player benefit:** Reduced cognitive load, faster task completion and clearer identity for each surface.
- **Complexity:** M–L.
- **Relevant systems:** MultiplayerApp, routing/page state, responsive CSS, Life, Society, World.
- **Risks/trade-offs:** More navigation can create clicks; preserve deep links and useful cross-links.
- **Acceptance criteria:** On mobile and desktop, each common task is reachable within two choices from its destination; no page exceeds roughly three coherent sections by default; back/refresh preserves subpage; user tests locate job, room, friend, vehicle and event without search coaching.

### P0.3 — Fix fixed-navigation obstruction and responsive reading flow

- **Observed problem:** Floating navigation covered assembly, map, candidate and profile content during real interaction and in inspected screenshots.
- **Gameplay evidence:** Obstruction appears in mobile home/market and desktop world/business/politics evidence. Persistent pages place navigation over the central reading area.
- **Proposed solution:** Reserve layout space for navigation, use a non-overlapping sticky rail/header on desktop, and keep mobile bottom navigation within safe-area padding. Ensure anchors and focused controls scroll above fixed UI.
- **Expected player benefit:** Content remains readable and interactive at all supported widths.
- **Complexity:** S–M.
- **Relevant systems:** `styles.css`, `multiplayer.css`, shell/nav layout, page anchors.
- **Risks/trade-offs:** Less floating-card flair; preserve visual identity through shape and colour rather than overlap.
- **Acceptance criteria:** Screenshot and keyboard tests at 390×844, 768×1024, 1440×900 and 1920×1080 show no text/control under navigation; focus targets remain visible; no horizontal overflow.

### P0.4 — Align or remove misleading local-demo systems

- **Observed problem:** The demo omits multiplayer’s life/social depth and contains non-resolving political countdowns plus an incorrect business-operation label.
- **Gameplay evidence:** A forestry company appeared as “Farmland operation.” Advancing 168 hours did not change “Election in 2d 11h” or proposal closing times. Demo Stories was read-only and profile had no collection loop.
- **Proposed solution:** Choose one explicit purpose: (a) representative guided preview, or (b) developer systems sandbox. For preview, port only the first-session truth and remove dead/false promises. For sandbox, label it clearly and stop presenting it as a player alternative. Drive political countdown/status from demo simulation time or remove countdown claims.
- **Expected player benefit:** Trustworthy expectations and fewer contradictory states.
- **Complexity:** M.
- **Relevant systems:** Local domain simulation/data, demo App, SovereignRoot, political display, plot/industry presentation.
- **Risks/trade-offs:** Full multiplayer parity is expensive; a deliberately smaller representative slice is preferable.
- **Acceptance criteria:** Advancing time updates every displayed time-dependent status; industry labels match business type/context; the demo landing states its purpose; preview features and starting resources match documented multiplayer onboarding.

## P1 — Major engagement and progression improvements

### P1.1 — Turn work → shop → home into a rewarding early loop

- **Observed problem:** Work is a once-daily claim and shopping/furnishing is catalogue administration.
- **Gameplay evidence:** One click completed a local shift. Persistent Life used dropdowns for four room slots. Reward feedback was a toast and number change.
- **Proposed solution:** Add a small job decision before settlement (task/customer/order/region choice with bounded outcomes), show the employer and produced value, then present one curated affordable purchase and a visual placement reveal. Keep the action brief and deterministic enough for a browser game; do not add energy or chores.
- **Expected player benefit:** The first income feels earned and immediately changes a personal space.
- **Complexity:** M–L.
- **Relevant systems:** Employment RPCs, career experience, consumer goods, goals, room illustration, activity feed.
- **Risks/trade-offs:** Avoid fake skill checks, repetitive minigames or client-authoritative outcomes.
- **Acceptance criteria:** First-session players can complete a 10–15 minute loop with at least one meaningful choice; the room visibly changes; pay source/tax/destination remain legible; repeat shifts offer at least two contextually distinct choices without changing conservation rules.

### P1.2 — Rebalance and communicate the aspiration ladder

- **Observed problem:** Medium goals are months away by daily wages and high goals are years away, while screens expose them all immediately.
- **Gameplay evidence:** Wage-only projections require 79–47 shifts for a cottage, 158–93 for a business, 385–228 for a family home and 2,396–1,416 for the luxury vehicle. Two QA citizens had under 3 SC.
- **Proposed solution:** Define target time bands: first expressive reward in session one, meaningful upgrade in week one, first major asset in weeks two–four through several viable paths. Show goal-specific progress, estimated routes (work/business/trade), and next unlock. Reprice, increase viable income, add staged ownership/financing only if it conserves money and creates decisions; do not merely inflate grants.
- **Expected player benefit:** Ambition feels challenging rather than impossible; players understand why enterprise/trade matters.
- **Complexity:** L.
- **Relevant systems:** Economy catalogue, wages/career, goals, business, property/vehicles, analytics.
- **Risks/trade-offs:** Inflation, founding-player advantage, asset devaluation, pressure to grind. Any rebalance needs migration and conservation analysis.
- **Acceptance criteria:** Deterministic model meets agreed time bands; at least three viable routes reach the first major asset; returning low-balance citizens receive a recovery path; price/progress UI never implies a guaranteed timeline.

### P1.3 — Design for one-to-twelve active players

- **Observed problem:** Real-player loops become empty in a tiny world.
- **Gameplay evidence:** Saltmere Coast had zero jobs, businesses, listings, events and carriers; project funding was 0%. Only five real identities existed.
- **Proposed solution:** Add scheduled system-hosted occasions without fake attendees: rotating market window, civic commission, regional request, exhibition slot or public-work matching pool. Guarantee basic jobs and essential supply in every reachable region, but reserve custom goods, better service, social recognition and organisation for players. Surface where the active opportunities are before travel.
- **Expected player benefit:** Every login offers a viable activity while genuine players remain more valuable than fallbacks.
- **Complexity:** L.
- **Relevant systems:** Regions, jobs, reserve, events, projects, logistics, news/home summaries.
- **Risks/trade-offs:** System demand can crowd out player economy or feel like disguised bots. All activity must be labelled and finite.
- **Acceptance criteria:** In test worlds with 1, 3 and 12 citizens, every region offers at least one non-dead-end activity; no fake identity/attendance is shown; player-provided goods/services have a clear qualitative or economic advantage; fallback stock/demand cannot replenish invisibly.

### P1.4 — Make economic decisions legible, not merely authoritative

- **Observed problem:** The economy is rigorous but asks players to reason through forms and raw figures without margin/demand context.
- **Gameplay evidence:** Persistent workshop showed recipes and costs but not expected total cost, current input availability, nearby demand, previous sale velocity or break-even. Forms requested cents.
- **Proposed solution:** Add SC-native inputs, presets, recipe readiness, all-in cost, tax/freight estimate, break-even price, recent comparable listings and explicit uncertainty. Add a production/listing journey that keeps advanced ledger detail expandable.
- **Expected player benefit:** Entrepreneurs make informed choices rather than spreadsheet guesses or blind submissions.
- **Complexity:** M–L.
- **Relevant systems:** Business, market orders, recipes, logistics quotes, taxes, read models.
- **Risks/trade-offs:** Avoid guaranteeing profit or leaking private orders. Estimates must be labelled and use authoritative quotes.
- **Acceptance criteria:** Players can state input cost, tax, chosen price and risk before listing; no player-facing monetary field requires cents; estimates reconcile to settlement within documented reasons.

### P1.5 — Add consequence previews and outcome stories to civic play

- **Observed problem:** Voting/support is a counter click; consequences are hard to predict and inactive windows leave little civic play.
- **Gameplay evidence:** Local support rose one point; a week advance did not settle. Persistent government showed an enacted 5% market tax but did not connect it to a citizen purchase or business outcome.
- **Proposed solution:** For every proposal, show treasury cost/revenue range, affected systems, illustrative citizen examples, effective date and reversibility. After enactment, publish personalised before/after summaries. During quiet periods, link discussion, project funding and policy monitoring rather than an empty election notice.
- **Expected player benefit:** Political choice becomes strategic and personally meaningful.
- **Complexity:** M–L.
- **Relevant systems:** Government read model, policy RPCs, treasury, market/employment, news/activity.
- **Risks/trade-offs:** Forecasts may be mistaken for guarantees; keep assumptions explicit and avoid exposing private data.
- **Acceptance criteria:** Testers can predict directionally who pays/benefits; enacted policies produce a public event and relevant personal summary; no countdown conflicts with server time.

## P2 — Deepening the experience

### P2.1 — Expand personal expression through composition, not catalogue size

- **Observed problem:** Ownership exists but expression is initials, colours and four furnishing dropdowns.
- **Gameplay evidence:** The room scene was attractive but placement was fixed; vehicle and collection cards were visually pleasant but isolated.
- **Proposed solution:** Add bounded room layouts/themes, avatar portrait components, outfit display, business sign/logo composition, and a six-item showcase scene. Reuse existing possessions and vehicle art before adding more catalogue rows.
- **Expected player benefit:** Players create recognisable identities and shareable spaces.
- **Complexity:** M–L.
- **Relevant systems:** Profile, possessions, furnishings, collections, vehicle garage, privacy.
- **Risks/trade-offs:** Asset-production cost and moderation for text/branding; keep combinatorics bounded.
- **Acceptance criteria:** Two players with similar inventory can create visibly different profiles/rooms; choices persist, respect privacy and appear in visits/share cards; no decorative control lacks behaviour.

### P2.2 — Create small genuine shared activities

- **Observed problem:** Social interaction is mostly directory, text, gifting and static home visits.
- **Gameplay evidence:** Existing friend/comment/gift records were genuine, but there was no co-presence, guest action or collaborative leisure.
- **Proposed solution:** Add asynchronous shared activities tied to existing systems: sign a guestbook with an item reaction, contribute an object to a limited exhibition, jointly fulfil a festival order, vote for a showcase, or complete a two-person neighbourhood request. Avoid chat dependence and fake crowds.
- **Expected player benefit:** Friends do something together and produce stories, not only records.
- **Complexity:** M.
- **Relevant systems:** Friends, gifts, visits, events, shops, projects, statements.
- **Risks/trade-offs:** Abuse/moderation, collusion and multi-account farming; rewards should be expressive/recognition-heavy rather than money creation.
- **Acceptance criteria:** Activities require two genuine accounts, have explicit contributions/outcomes, remain viable asynchronously, and cannot mint currency/resources.

### P2.3 — Improve reward ceremony and shareability

- **Observed problem:** Acquisitions and achievements are primarily toasts, ledger rows and repeated text badges.
- **Gameplay evidence:** Multiple duplicate “Made It Yours” accomplishments appeared; there was no rare-item reveal or composed accomplishment card.
- **Proposed solution:** Deduplicate accomplishments into durable badges with progress/history. Add lightweight reveal moments for first job, room completion, collection completion, vehicle/home acquisition, profitable sale, election and project completion. Generate privacy-aware share cards and deep links.
- **Expected player benefit:** Progress feels valuable and provides organic invitation/story material.
- **Complexity:** M.
- **Relevant systems:** Goals/accomplishments, events, assets, collections, news, privacy.
- **Risks/trade-offs:** Excess animation/noise and privacy leakage. Respect reduced motion and opt-in visibility.
- **Acceptance criteria:** Each milestone appears once as a badge; repeat events contribute history/statistics; share artefacts contain no private balance/ledger/location data; screenshots make the achievement understandable without caption.

### P2.4 — Make regions worth visiting before logistics maturity

- **Observed problem:** Region identity exists, but an empty destination offers labels rather than play.
- **Gameplay evidence:** Local Greenweald travel changed a location label only. Persistent Saltmere had descriptive identity and logistics but no jobs, shops, events or carriers.
- **Proposed solution:** Give every region one rotating public activity, one visible collectible/discovery track, one relevant commission and one project/event anchor. Connect these to real resource and public-work systems, not arbitrary stat buffs.
- **Expected player benefit:** Travel creates discovery and choice even at low population.
- **Complexity:** L.
- **Relevant systems:** Regions, events, projects, possessions, business commissions, travel.
- **Risks/trade-offs:** Repetitive regional copies and system-demand distortion. Content must express regional identity and remain finite/labelled.
- **Acceptance criteria:** Each region supports a distinct 10-minute visit loop; visiting exposes at least one unique decision/reward; activities feed existing resource or possession flows.

## P3 — Optional future ambitions

### P3.1 — Player journalism and civic storytelling

- **Observed problem:** News records authoritative events but does not help players interpret or tell stories.
- **Gameplay evidence:** Local Stories explicitly mentioned future journalism; persistent discussion existed separately.
- **Proposed solution:** After core UX improves, allow moderated editorials that reference authoritative events/policies and use structured fact cards. Keep opinion clearly separate from official records.
- **Expected player benefit:** Community identity and emergent political narratives.
- **Complexity:** L.
- **Relevant systems:** News, statements/comments, reports/moderation, events.
- **Risks/trade-offs:** Moderation burden, misinformation and harassment.
- **Acceptance criteria:** Every article has a real author, references immutable events, supports reporting/blocking, and never appears as official system truth.

### P3.2 — Deeper contracts and institutions only after fun-loop validation

- **Observed problem:** The roadmap proposes unions, loans, equity, bankruptcy, courts and constitutions while current everyday play is thin.
- **Gameplay evidence:** Existing business and government screens already feel administrative; core work/home/social rewards need improvement.
- **Proposed solution:** Prototype one contract mechanic at a time only when it creates a player story or decision that existing systems cannot. Start with negotiated job applications because it connects two players and fixes instant employment; defer loans/equity/bankruptcy/courts.
- **Expected player benefit:** Depth grows around relationships rather than bureaucracy.
- **Complexity:** L–XL.
- **Relevant systems:** Employment, business, government, legal archives.
- **Risks/trade-offs:** Complexity, exploitation, inactive counterparties and support burden.
- **Acceptance criteria:** Each added institution passes a player-value test, has a low-population fallback, and does not add a page solely for record keeping.

## Planned-feature disposition

### Accelerate

- Dedicated fresh-account browser fixture and first-day guidance.
- Expressive avatar/clothing and a stronger room/collection showcase using existing assets.
- Social relationships and shared activities that connect friends, gifts, homes and events.
- Location-aware discovery and event anchors, not merely regional data.
- Negotiated jobs/applications after the core first-session loop, because they make employment social and remove instant job switching.

### Continue, but simplify

- Vehicles: keep finite ownership/resale and active travel identity; present them in a dedicated garage and avoid expanding statistics or maintenance.
- Property/rentals: keep real counterparties and conservation; move forms into task-focused flows and show affordability clearly.
- Business expansion: keep recipes/stock/real demand; add decision support before more capability tiers.
- Parties/discussion: keep genuine identities and moderation; separate community discovery from founder administration.
- Logistics: keep system freight and real carriers; hide advanced contracts until the player owns/moves relevant goods.

### Defer

- Milestone 5.1 loans, equity, bankruptcy and broader production complexity.
- Milestone 6 constitutions, courts, broad contracts and additional offices.
- Milestone 8 multiple nations, currencies, diplomacy and collapse.
- Wider luxury catalogue expansion until existing ownership is visually rewarding.

### Abandon or replace

- Abandon the current local demo as a consumer preview; replace it with a representative guided slice or explicitly retain it only as a developer sandbox.
- Abandon repeated achievement rows; replace them with deduplicated milestones plus history/progress.
- Abandon raw-cent player inputs; replace with SC-native controls while retaining integer cents internally.
- Abandon the assumption that more system pages equal more play. New mechanics must attach to a motivating loop and visible consequence.

## Proposed milestones

> **PX-0 implementation status — 24 December 2026:** The bounded no-account preview, composable character moment, aspiration, first work/pay/purchase/furnishing/discovery loop, player-facing entry language, explicit preview trust boundary, five-destination responsive navigation, and displayed accomplishment deduplication are implemented. The misleading consumer demo has moved behind an explicit development-sandbox route. Persistent fresh-account email confirmation and the full multiplayer character schema/parity journey remain verification blockers and are tracked in `PX0_IMPLEMENTATION_REPORT.md`; the milestone is therefore a coherent first slice rather than claimed fully closed.

### Milestone PX-0 — Trustworthy first hour

P0.1–P0.4. Exit when fresh players can enter, understand, act and see a personal reward on desktop/mobile without contradictory demo state or obstructed UI.

### Milestone PX-1 — A life worth returning to

P1.1–P1.3. Exit when session-one and week-one goals are viable, low-population worlds offer activities, and work/shop/home feels like a loop rather than three forms.

### Milestone PX-2 — Meaningful economy and civics

P1.4–P1.5 plus instrumented closed-alpha observation. Exit when players can explain profit/policy trade-offs and see outcomes without reading implementation documents.

### Milestone PX-3 — Expression and shared stories

P2 items. Exit when a room/profile/collection, regional event, friendship activity and accomplishment can each produce a distinctive, privacy-safe story worth sharing.

### Milestone PX-4 — Controlled expansion

Only after human alpha evidence supports comprehension and return intent should deferred institutions, luxury breadth or multi-nation systems resume.

## Human alpha recommendation

Run a moderated closed alpha after PX-0 with 12–20 fresh players divided across true cold-start and seeded-small-community worlds. Observe first-session completion, comprehension, navigation failures, chosen ambitions, reasons for stopping and whether players return voluntarily. Do not treat automated transactions, QA-account history or feature coverage as evidence of enjoyment.
