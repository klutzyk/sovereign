# S2 · Power, Politics and Player Government

S2 extends the S1 public register in commit `9b732d5`. Town now gives citizens a place to compare candidates, publicly endorse them, discuss proposals, cast secret ballots, and see certified outcomes. The presidency and optional Treasury ministry have limited authority with observable consequences. Ordinary commerce, work, travel, fishing, collecting, housing and recognition continue independently.

## What shipped

| Slice | Result |
| --- | --- |
| S2A · Government | Founding and caretaker administration, frozen eligibility rolls, ten-day terms, an honest vacancy state, and UTC certification. A pre-existing serving term keeps its recorded expiry. |
| S2B · Elections | A 48-hour campaign and 48-hour ballot, independent candidacies, verified party affiliation through existing membership, public endorsements, a linked discussion, certified aggregate results, and public campaign and election pages. |
| S2C · Decisions | One national decision at a time, 24 hours each for discussion and voting, and three proposals per term across both offices. Bounded policy changes go through citizen approval and change the actual settlement rules for taxes and benefits. |
| S2D · Public works | At 25 eligible citizens, a serving president can appoint a willing Treasury minister for the remaining term when there is a fundable project. The lead can propose the exact funding gap for an eligible regional project. Citizens can independently complete a project through voluntary pledges. |
| S2E · Legacy | Certified results, public receipts and decisions, office identities on citizen profiles, former terms, recognition, official headlines, and a responsive Town view. Campaigns, decisions and results have shareable URLs and editable X intents. Campaign and accomplishment images use the S1 card renderer. |

The initial design uses direct referendums at all population tiers. A council, governors and extra ministries were deferred because they would compete for candidates while adding few distinct decisions to the existing world. Treasury can lead project decisions. A president leads national tax and benefit policy and picks up project work during a Treasury vacancy or after 72 hours of ministerial inactivity. Office expiry takes effect at the stored deadline, independent of the next scheduler tick. See [the charter](S2_PLAYER_GOVERNMENT.md).

Campaign priorities and manifestos stay beside the election record. Approved decisions and completed projects are attributed to their authors. Players can compare what a candidate promised with what their government delivered. Recognition records the first certified S2 win, qualifying completed service, an officer’s completed project and a citizen’s first substantial contribution to a completed project. Voting, endorsements and appointments alone do not award recognition.

## Decisions and economy

- Income, corporate and market taxes use the existing integer settlement paths. On a 65 SC gross shift, 12% income tax leaves 57.20 SC. At 15% it leaves 55.25 SC. On a 100 SC taxable market trade, moving from 2% to 4% raises the buyer's tax from 2 SC to 4 SC. These are per-transaction examples. Total future revenue depends on player activity.
- The Treasury screen shows spendable balance, funds reserved during a vote, earlier commitments, the protected project floor and receipts from the last seven days. The project form shows the amount held and the balance remaining.
- The founding treasury starts at 500,000 SC. The 2,500 SC cap on new funds for an individual project represents 0.5% of that initial balance. Three maximum appropriations would cost 1.5% before other commitments. Early governments usually face scarcity in proposal slots and attention first. The 10,000 SC reservation floor, earlier commitments and actual cash available constrain depleted treasuries.
- Appropriations move treasury funds into project escrow during the vote. Approval transfers spent funds to the founding reserve and opens the project. Rejection restores the reserved treasury amount. Citizen pledges belong to the project until it completes. Improving a connected road can reduce coach travel by one minute and up to 1 SC per improvement. Completed parks, market halls and community centres enable a second qualifying event listing for organisers.
- The forward transition leaves balances, property, holdings, existing policy settings, original ballots and certified outcomes intact. It cancels open legacy elections and withdraws open legacy proposals, which used different rules. Existing appointments are never fabricated. S1 historical election awards retain their fact of certification, with wording that avoids giving a separate count of ballots after excluding candidate votes.

## Population scenarios

The deterministic population analysis covers 1, 5, 25, 100 and 500 eligible citizens. The integration scenarios use actual game RPCs and distinct authenticated fixture callers at founding scale and at 25 citizens. The 100- and 500-citizen examples are numeric scenarios.

| Eligible population | Illustrative outcome |
| --- | --- |
| 1 | Founding administration. Independent project funding and ordinary play remain available. |
| 5 | Three ballots needed. A contested campaign can fill one office. Two ballots leave the chair vacant and trigger a retry delay. |
| 25 | Five ballots needed. One willing Treasury volunteer can be appointed. Six ballots split 3–3 give no winner even with quorum. |
| 100 | Twenty ballots needed. A popular candidate can win with the same ballot weight as a newcomer or a business owner. Parties can pool support socially. |
| 500 | Fifty ballots needed. A bloc of 45 cannot certify an election by itself. A larger organised majority can prevail within charter limits. |

Account age, activity on two UTC days, fixed rolls, one ballot per citizen, caller-scoped replay and rate limits raise the cost of coordinated account farming. They cannot establish that every account has a different human operator. A wealthy account can offer public arguments and contribute to projects. It cannot buy ballot weight or direct treasury funds to another player. Vacancies and rejected proposals leave established services running. Five to fifteen minutes is enough for the tested actions once a player knows where to find them. Return frequency, persuasion and enjoyment still require human playtesting.

## Verification

| Check | Actual result |
| --- | --- |
| Unit tests and build | `npm test` passed 30 tests in nine files. The two separate X UserInfo tests passed. `npm run build` completed with the existing Vite large-chunk warning. |
| Economy and regression | `npm run analyze:economy` and `node scripts/s2-population-analysis.mjs` completed. Separate fishing and employment SQL suites passed. |
| Full isolated PostgreSQL | Applied the complete ordered migration chain, exercised S1 before the S2 upgrade, and passed `supabase/tests/multiplayer_invariants.sql`, including the new secret-ballot and escrow checks. The Auth and Cron schemas are local stand-ins. PostgreSQL still enforces grants, row policies, constraints and transactions under actual test roles with independent caller IDs. |
| S2 multiplayer SQL | Checked protected legacy tenure, eligibility and rollout, independent campaigns, public and secret records, competing vote connections, replay, a tie, an uncontested no-quorum race, caretaker operation, appointment and resignation, expired permissions, a real taxable market purchase, a depleted treasury, racing appropriations, rejected and approved escrow settlement, currency conservation, transport improvements, voluntary venue completion, event limits, and S1 awards and headlines. |
| Playwright | Used the real Vite app with the isolated PostgreSQL fixture. Three browser accounts registered or endorsed, followed a discussion, voted, elected a president, approved a tax change, and approved a 2,500 SC project. Verified disabled duplicate ballot controls, a completed project reached from the newspaper, browser back navigation, anonymous pages, the X intent, and a downloaded campaign card. Inspected screenshots and checked responsive overflow at 1440, 1024, 768 and 390 px. The successful interaction runs recorded no console errors or unexpected failed requests. |
| Crawler HTML | Local production metadata handler returned initial titles, canonical links and the social image for campaign, election and decision pages. Verified missing records return 404 and the cover image is 1200 × 630. |
| Hosted multiplayer smoke | Three configured QA accounts ran available scenarios. The suite reported incomplete because vehicle stock was exhausted, no candidacy was open and the market-order buyers were not co-located. Those results describe the existing hosted schema. |
| Hosted migration and advisors | Explicitly targeted project `nlnazhnuqsyigmqisrco`. Migration history and security/performance advisors required an authorised management token. The available Supabase connector was unconnected during verification. Project health, hosted S2 DDL, Cron execution and hosted S2 scenarios remain unverified. |

## Screenshots

The captures label the simulated QA environment. The public records were produced through game transactions in isolated PostgreSQL.

- Government and campaign comparison at [1440 px](s2-screenshots/campaigns-1440.jpg), [1024 px](s2-screenshots/campaigns-1024.jpg), [768 px](s2-screenshots/campaigns-768.jpg) and [390 px](s2-screenshots/campaigns-390.jpg).
- [Anonymous campaign page](s2-screenshots/public-campaign-390.jpg) and [certified result on mobile](s2-screenshots/election-result-390.jpg).
- [Pending treasury appropriation](s2-screenshots/project-referendum-1440.jpg), certified decision at [1440 px](s2-screenshots/public-decision-1440.jpg) and [390 px](s2-screenshots/public-decision-390.jpg), and [completed venue in Town](s2-screenshots/market-hall-390.jpg).

## Rollout and playtesting

Hosted S1 and S2 migration history, advisor results and scheduler health need authorised management access. The live X identity flow and external social crawler ingestion also remain unverified. The project was neither pushed nor deployed. No hosted migrations were applied.

Start playtests with five and 25 participants. Measure how many eligible citizens find the campaign, return to vote and understand what an approved project changes. Track abstention and whether active employment, business and fishing players see the trade-offs without following every discussion. Revisit the quorum and proposal limits with observed turnout. Add repeatable regional works once the initial project portfolio is exhausted and consider representative institutions when players have a concrete reason to seek additional offices.
