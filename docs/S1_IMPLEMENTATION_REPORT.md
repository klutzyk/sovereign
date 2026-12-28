# S1 — Identity, Recognition and Social Discovery

S1 starts from `d9f051f`, the PX-1E2 gameplay and raster asset foundation. The milestone adds a public citizen register, a national newspaper and rankings to the persistent game. Public pages and the newspaper reuse the existing character renderer, gameplay settlements and five main navigation destinations.

## Player experience

- Every active citizen has a stable `/citizens/<id>` page. It shows their game avatar, citizenship date, region, employer, active businesses and current office where applicable. Account settings control public biography, X handle and recognition. Existing My Life and fishing settings control the public residence, curated possessions and fish collection. Authenticated views apply blocks in either direction. Anyone can view fields a citizen chooses to make public, including people who are signed out.
- Home introduces the citizen and leads into **The Aster Times**. The official seven-day edition caps stories by category, uses a deterministic template for each milestone, and links to citizens, accomplishments or completed projects. The player-organised calendar links to Town events. Home also links to local opportunities, current records and the viewer's public accomplishments. People adds a rankings section, with weekly, monthly and lifetime filters and shared ranks for ties.
- `/accomplishments/<id>` shows the verified details, citizen, time and current or historical classification for fishing records. Public pages support copying a URL, copying suggested post text, opening X's editable composer and downloading a personalised 1200 × 630 PNG. The optional Node server generates initial HTML metadata and a canonical link per record with a shared branded PNG for crawlers.
- Email and password, the no-account preview, and the deterministic sandbox remain available. The configured app opens shared-world sign-in by default. X sign-in and linking are feature-flagged pending owner configuration and an end-to-end test.

## Database and eligibility

The forward migration adds `private.recognition`, `private.national_fishing_records` and `private.s1_profile_settings`. The browser has no direct access to these tables. Triggers observe existing gameplay transactions, with unique source-derived recognition keys and explicit private grants. Records use a conditional upsert on the national species key. A longer catch wins and ties preserve the incumbent. Successful replacements leave shareable historical records. Nothing in S1 modifies balances, stock, vote weights or the supply of resources.

| Category | Qualifying evidence |
| --- | --- |
| Fishing | First settled and measured specimen per species, including released fish. Rare discoveries can make the edition. |
| National records | A strictly longer retained fish with a server measurement. The existing six-per-UTC-day retention limit applies. |
| Career | Paid contract promotions and qualifying workplace specialisations. |
| Commerce | A shop with purchases of at least 1 SC from three distinct citizens established for two days, or an employer with two eligible workers paid on at least three different UTC days each. Owner activity and repeated purchases from the same customer do not qualify. |
| Collecting and exploration | Existing verified complete-set and all-region milestones. |
| Community | Settled regional cargo for at least three week-old independent customers across two different routes, with minimum cargo and a positive operating cost. Event listings and attendance do not grant recognition. |
| Public service | A completed regional project funded through the serving president's treasury action. The completion is also an official institutional story. |
| Politics | A certified election win backed by at least two qualifying independent votes and a lead after excluding self-votes. |

Rankings count category-specific milestones or current national records. The optional Recognition view counts category breadth and excludes repeat record improvements. S1 includes no wealth rankings. The migration backfills measured historical fishing activity, curated existing achievements and qualifying closed elections. Commerce, regional service and attribution for funded public projects begin with new qualifying settlements. Later income, X follower counts and displayed handles carry no gameplay benefits.

The X projection reads the configured provider's authoritative Supabase identity. The stable provider ID controls consent across renames. A different linked X account needs new consent, and the public record carries only the validated handle. Optional public projections exclude financial transactions, provider tokens and Auth IDs, emails, reports, travel details and private home and collection data. Profile and award URLs are read-only and recognition visibility applies across the edition, standings and individual links. Details on scopes, callback setup, current X billing, anonymous reads and the production server are in [S1 operations](S1_OPERATIONS.md).

## Verification

| Check | Actual result |
| --- | --- |
| Automated build and tests | `npm test` passed 30 tests in nine files. The two X UserInfo unit tests also passed, using isolated responses. `npm run build` passed with the existing Vite large-chunk warning. `npm run analyze:economy` completed. |
| Full isolated database | The temporary PostgreSQL migration chain and `multiplayer_invariants.sql` passed. Regression scenarios covered rooms, gifting, purchases, employment, balanced ledgers, fish sales and their concurrency. The separate fishing and employment SQL checks also passed. |
| S1 multi-citizen database | Separate authenticated callers settled a measured fish in a two-connection race, earned a paid promotion, qualified a shop with three distinct buyers, cast independent ballots and completed a public project. Verified exact-once recognition, resistance to repeat-buyer credit, self-vote rejection, newspaper stories, periods, anonymous links, cross-account blocks, visibility changes and denial of private mutations. The Auth table stand-in exercised unlinked and verified projections, duplicate provider identity rejection, renaming, and renewed consent when replacing a link. |
| Browser | Playwright used the real Vite app with the isolated database fixture. Home, rankings, public profiles, accomplishment pages and Account privacy settings were checked at 1440, 1024, 768 and 390 px. Inspected screenshots and exercised ranking controls, back navigation, calendar and project links, anonymous profiles, visibility changes, the sharing intent and the PNG download. Verified both payloads passed to the Clipboard API and the selectable fallback. The runner returned an empty clipboard when read back directly. Successful route and interaction runs showed no unexpected browser errors, failed requests or horizontal overflow. |
| Crawler HTML | Local Node server returned initial per-record metadata and an image URL for both public route kinds. Missing records returned 404. The 1200 × 630 cover PNG loaded without registration. |
| Hosted smoke | `npm run test:multiplayer` used the three configured hosted QA accounts. Available scenarios passed. The suite reported incomplete because finite QA vehicle stock was exhausted, no candidacy was open and two buyers were not co-located with the market order. The hosted run exercised the schema available to those accounts. |

## Screenshots

These captures use a labelled simulated QA environment and records generated through real game RPCs in isolated PostgreSQL.

- [Home and The Aster Times at 1440 px](s1-screenshots/home-1440.jpg)
- [National rankings at 390 px](s1-screenshots/rankings-390.jpg)
- [Public citizen profile at 390 px](s1-screenshots/citizen-390.jpg)
- [Accomplishment page at 1440 px](s1-screenshots/accomplishment-1440.jpg)
- [Downloaded 1200 × 630 social card](s1-screenshots/social-card.png)

## Remaining rollout work

- Hosted project reference `nlnazhnuqsyigmqisrco` was confirmed from local configuration. Remote history and advisor commands reached the target but required an authorised CLI access token. Hosted migration history, DDL, security and performance advisors, project health and production S1 behavior remain unverified. No hosted migration was applied.
- The live OAuth signup, linking and X identity refresh require the owner-side provider and HTTPS ingress configuration in [S1 operations](S1_OPERATIONS.md). X credits and entitlements need confirmation in the owner console. No API credit purchase or public deployment was made. Social network crawler ingestion remains unverified.
- Confirm the hosted migration chain and run advisors with authorised access, then exercise S1 with dedicated accounts and deploy the metadata handler only through the approved host. Live commerce and community qualification warrant additional multi-player playtest coverage. [S2](S2_PLAYER_GOVERNMENT.md) describes how appointments and completed terms can join the same public record once the game records their authority and outcomes.
