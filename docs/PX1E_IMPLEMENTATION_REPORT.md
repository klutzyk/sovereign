# PX-1E implementation report

## Delivered slice

This commit delivers a coherent first PX-1E slice focused on first-session clarity, progression pacing, personal ambitions, a more navigable fishing journal, regional fishing identity and a replaceable visual-asset contract. It does not claim the entire PX-1E brief is complete.

- Added six freely changeable ambition paths with four record-derived milestones each and no reward currency. My Life shows the full chosen path plus at most three nearby steps.
- Rebalanced future early transport, homes and enterprise registration through one forward migration. Existing balances, ownership and transactions remain unchanged.
- Replaced the one-shift-per-day cliff with two paid shifts per day and eight per UTC week. Employer funding, tax, career progression, action replay, row locking and balanced ledgers remain authoritative.
- Expanded deterministic analysis across 7, 14, 30 and 90 days; casual, regular and engaged participation; populations of 1, 3, 12, 50 and 100; depletion, fishing demand, manufacturing sell-through, payroll runway and concentration risk.
- Added regional fishing journal tabs, discovery counts and personal-best wording. Added placeholder landmark silhouettes to distinguish the bridge-and-lantern capital, Willowmere mill, Greenweald woods, Ironvale works and Saltmere harbour.
- Documented a game-wide locally hosted SVG/PNG/WebP asset pipeline and checked in a prioritised placeholder manifest.

## Progression comparison

At a 65 SC gross entry wage and 12% tax, wage-only shifts after the 3,000 SC founding fund change from 79 to 18 for a Garden Cottage and from 158 to 27 for an enterprise. A compact car changes from 53 to 9. The enterprise settlement keeps 3,500 SC as operating cash and directs 1,000 SC to the treasury.

Luxury remains long-term: a premium sedan takes 438 entry shifts, a Hilltop Villa 857, a luxury tourer 2,396 and an Aster Mansion 3,095 in the deliberately harsh wage-only comparison. Player enterprise and trade may change these horizons but never guarantee them.

## Verification

- `npm test`: 25 tests passed across seven files.
- `npm run build`: passed; Vite retained its existing large-chunk warning.
- `npm run analyze:economy`: passed all affordability and extraction-bound assertions.
- Isolated PostgreSQL: the complete migration chain, authenticated-role employment scenarios and multiplayer invariant SQL passed through `scripts/employment-sql-check.mjs`.
- Hosted URL: confirmed as `nlnazhnuqsyigmqisrco.supabase.co`.
- `npm run test:multiplayer`: available three-citizen scenarios passed. Vehicle concurrency, candidacy endorsement and market concurrency were unavailable because shared-world prerequisites were absent; they are not reported as passes.
- Playwright: completed identity, employment, purchase, direct room placement/save, fishing catch and journal loops. Inspected 1440, 1024, 768 and 390 pixel layouts, all five fishing regions, the filtered journal, console errors, failed requests and overflow. Console errors: zero; failed non-static requests: zero; 390 pixel document overflow: none.

The environment had no Supabase CLI or project-scoped DDL/advisor channel. The PX-1E migration was not applied to the hosted project, and hosted security/performance/health advisors were not run. Automated browser checks validate mechanics and layout, not human enjoyment, retention or willingness to return.

## Deferred work

The regional art remains procedural placeholder work; it is more legible but not production-quality illustration. Secure specimen length/weight records, fish trading integration, a full home-tier environmental pass, richer genuine activity discovery, an asset preview gallery, hosted migration/advisor verification and moderated human playtesting remain open.

The recommended next milestone is PX-1E2: apply and verify the migration on the confirmed project, run concurrency/advisor checks, then deepen genuine society discovery and replace the highest-priority fishing/interior placeholders with original art through the new manifest.
