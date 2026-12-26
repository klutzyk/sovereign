# PX-1 implementation report

Date: 26 December 2026

## PX-1C fishing, discovery and exploration

Fishing is now a complete illustrated leisure loop rather than a form beneath decorative art. Five selectable locations reuse Aster Crown, Willowmere, Greenweald, Ironvale and Saltmere Coast. Each has three in-scene cast positions, visible water movement, fish shadows, line, float, ripple and bite states, the citizen's actual avatar, and equivalent keyboard-accessible controls. The player casts, hooks without a reaction deadline, reads a two-to-four-step species pattern, reveals the catch, then keeps or releases it. Reduced motion disables ornamental animation.

The 15-species catalogue uses distinct dart, round, long, spined and winged silhouettes, regional habitats, common/uncommon/rare bands and original descriptions. The permanent field journal shows undiscovered silhouettes, region progress, catch count, retained count and best line condition. Preview discovery and inventory stay in the versioned local reducer and never transfer.

Persistent authority is migration `20261226110000_px1c_fishing.sql`. The database validates current region, active travel, ownership, lifecycle, cue choice, expiry and idempotency. It selects the hidden outcome, returns only the current cue, prevents concurrent active sessions, records discovery once and settles a catch once. Keeping explicitly adds one species unit; releasing adds none. Six kept catches per UTC day bound resource extraction while release practice stays open. Collection visibility is opt-in and the public read omits private times, locations and catch history. Browser animation timing is not authoritative. Cue-following automation remains possible and is documented rather than described as bot-proof.

The deterministic economy sensitivity uses a 58/30/12 rarity mix and non-guaranteed player asks. Six expected sales gross 44.52 SC before travel and tax, below the 57.20 SC reference net entry shift; zero demand produces zero proceeds. There is no buyback. Market listing, gifting, cooking and recipes are clean follow-on extensions but were not added as a parallel economy during PX-1C.

### PX-1C verification and migration status

- Unit tests cover catalogue completeness, deterministic habitat selection, cue mapping, discovery independence and preview isolation. `npm test`, `npm run build` and `npm run analyze:economy` pass; Vite retains the existing bundle-size advisory.
- All migrations and multiplayer invariants load in isolated PGlite 0.3.14. `scripts/fishing-sql-check.mjs` exercises authenticated location/travel eligibility, hidden outcome, caller ownership, lifecycle, cue decisions, discovery, explicit inventory creation, replay and expiry. This is not equivalent to hosted Supabase verification.
- The configured client identifies the expected project, but the CLI has no linked project ref or access token. Hosted history, migration application, authenticated fishing, advisors and separate-connection hosted concurrency are blocked and the shared project was not changed.
- Playwright completed the preview loop with pointer and keyboard spot selection at 390 × 844, 768 × 1024, 1440 × 900 and 1920 × 1080. It inspected location selection, bite, reeling, reveal, journal, mobile layout, a second regional scene, reduced motion, navigation, console and network state. Evidence is stored in `artifacts/px1/fishing/`.

### PX-1C player-perspective assessment

The water itself communicates the next action: marked spots become the cast target, the float and rings announce a bite, and the scene caption mirrors the accessible instruction. There is meaningful observation and a small decision sequence beyond claiming a reward. Pattern length and direction vary by species without adding a tutorial wall. Regional silhouettes and progress create a collecting reason to travel even when catches are released.

The preview journeys were implementation-informed and do not constitute human feedback, measured enjoyment or typical completion time. Likely repetition risks are the fixed three-choice vocabulary and shared landscape composition across regions. The current journal is motivating as a checklist but lacks specimen size records and public showcase presentation. Employment still looks like illustrated forms by comparison and should be revisited later, not folded into this milestone.

Recommended PX-1D review: hosted rollout and concurrency first; then shared fish listing/gift contracts, optional public journal showcase, stronger region-specific landmarks and moderated first-time playtests. Stop before the room editor.

## PX-1B interactive employment

Activities now offers three illustrated workplaces. Agriculture spends four effort across harvest, crop care and seed saving. Joinery arranges three operations, favouring precision with measure-first or pace with saw-first. Retail packs limited practice stock and chooses how much to wrap. In browser tests, the two field plans produced +2/+6 and +7/+2 in crop care/harvesting. The final joinery plans produced +6/+6 and +4/+8, and the retail plans produced +2/+7 and +6/+4. Pay stays at the contract rate in both work modes. Completion shows simulated output, gross, tax, net and contract XP. Each profession's combined skill at 30 points opens a new decision. Both skill tracks cap at 100.

Aster Public Works provides three labelled system practice assignments on its existing finite payroll. Eligible player-owned workplaces use their actual contracts and account balances. The drills do not consume inventory or produce saleable stock. This keeps scheduled and manually settled production separate and removes duplicate production and fictitious demand. The economy analysis now compares eight and 28 shifts, profession reference wages, promotion effects, treasury receipts and system payroll runway.

Original local SVG scenes depict crop rows, a barn, a joiner's bench, timber, a saw and a market counter. Individual illustrated articles include produce, seed, jars, wrapping, parcels, furniture and decoration. The shared portrait adds visible facial details, outfit stitching and differentiated hairstyles. The landing layout remains as it was.

### PX-1B verification and rollout

- `npm test` passed 15 tests. `npm run build` and `npm run analyze:economy` passed. Vite still reports the existing bundle-size advisory.
- The project-scoped MCP is configured for the documented project and its endpoint responds. This session has no authenticated Supabase database tools and no configured CLI database credentials. Hosted migration history could not be read. PX-1A and PX-1B remain locally prepared and the hosted database was not changed.
- The migration chain and repository multiplayer invariants passed in isolated PGlite with Auth and Cron stand-ins. The employment checks use the authenticated PostgreSQL role and actual payroll RPCs with isolated test citizens. They cover session creation and replacement, validation, all three results, caller ownership, anonymous denial, replay with the same and a fresh key, both standard/interactive settlement orders, expiry, advanced options, contract changes, insufficient funds, inventory and ledger conservation. Separate database-connection races, hosted invariants, advisors and fresh-account onboarding remain unexecuted.
- Playwright ran two no-account plans per profession across 390 × 844, 768 × 1024, 1440 × 900 and 1920 × 1080. It exercised touch controls, keyboard bench sequencing, back/forward, refresh after settlement and reduced-motion settings. It observed zero overflows, console errors or failed requests and zero multiplayer RPCs during preview play. Representative screenshots are in `artifacts/px1/employment/`.
- The live legacy multiplayer regression exercised three existing QA citizens. It reported three unavailable scenarios for exhausted vehicle stock, a closed candidacy and non-colocated market buyers. Hosted interactive employment coverage remains blocked by migration access.

Repeat the isolated SQL check with `node scripts/employment-sql-check.mjs <path-to-pglite-package>`. The run used PGlite 0.3.14 installed outside the repository.

### PX-1B gameplay assessment

The field allocation was immediately legible from the remaining effort. The first joinery scoring pass made measure-first dominate, so the finished design gives saw-first a pace advantage. Wrap and stock labels explain the retail decision, though it remains the closest to a form. All three drills use fixed scenarios and repeated plans can become rote. Native controls allow deliberate or quick play. The browser runs used known choices and do not establish typical human completion times or desirability. A useful review question is whether players who understand the rules still choose to try another workplace at equal pay.

PX-1C can retain the activity shell, visible intent and confirmed receipts. Fishing needs a separate server lifecycle, species catalogue and explicit inventory movements because its outputs can enter trade.

## PX-1A record

## Current outcome

PX-1A is implemented locally as a coherent first slice. Persistent identity can now match the expressive preview, aspirations are freely changeable, My Life and People are divided into focused URL-addressable sections, and the remaining identified player-facing monetary forms use SC rather than raw cents. This is not the complete PX-1 milestone: interactive employment, fishing, the room editor, broader art replacement, economy rebalance and the representative preview loop remain future slices.

## Implemented features

- Added bounded authoritative fields for skin tone, hairstyle, hair colour, facial appearance, outfit, accessory, background and aspiration, with backward-compatible defaults.
- Added `update_character_profile`, a caller-scoped, rate-limited, idempotent transactional RPC. Cosmetic fields have no economic effects and aspiration changes carry no penalty.
- Added `onboard_citizen_with_profile`, which composes the existing conserved founding transfer and validated profile save in one database transaction.
- Limited preview transfer to name, biography, avatar identifiers and aspiration through supported Auth metadata. Preview balance, work, inventory, possessions and progression are never included.
- Replaced persistent initials in the character editor and loaded public profile with the shared illustrated character component.
- Added hash routes and browser history handling for My Life, People, Town and Activities. My Life and People now render one focused contextual section at a time.
- Converted vehicle, property, rent, resource, product, welfare, logistics and public-project monetary inputs to SC decimals with exact integer-cent conversion.
- Added facial presentation to the preview creator and lightweight face variants without changing the established palette or typography.

## Gameplay and information-architecture decisions

Appearance is expression, not equipment power. Aspiration is a changeable statement of intent rather than a class. The five primary destinations remain stable, while contextual tabs limit the amount shown at once. Existing systems and actions remain reachable; the route vocabulary can accept fishing and richer work pages without expanding primary navigation.

## Economic impact

This slice adds no currency source, sink, account or resource movement. The onboarding wrapper calls the existing 3,000 SC founding-reserve transfer unchanged. SC form conversion is presentation-only: `250.00` becomes exactly `25000` cents through decimal string parsing, never a floating-point balance operation. Economy-analysis assumptions are otherwise unchanged.

## Security considerations

- Database constraints and RPC allowlists reject unrecognised cosmetic or aspiration identifiers.
- Profile actions authenticate through the established caller identity, use private idempotency/rate-limit records and do not accept a citizen ID.
- Old read projections are retained as implementation helpers with browser execution revoked; new wrappers add only bounded profile fields.
- Preview Auth metadata is treated as untrusted input and revalidated server-side.
- No browser role receives direct profile-table mutation permission.

## Verification

- `npm test`: 12 tests passed across three files, including exact SC conversion rejection cases.
- `npm run build`: passed; the existing Vite chunk-size advisory remains.
- `npm run analyze:economy`: passed and continues to show wage-only horizons of 79/47 shifts for a cottage and 158/93 for business registration at entry/skilled wages; PX-1E balancing is still required.
- `npm run test:multiplayer`: core authenticated/security/economy scenarios passed; vehicle resale concurrency and candidate endorsement were unavailable because finite QA stock was exhausted and no candidacy was open. The command correctly reported incomplete.
- `npm run test:milestone8`: 3 passed, 3 unavailable (eligible vehicle, shipment fixture and organiser availability), 0 failed.
- `npm run test:logistics`: 2 passed, 1 unavailable (required QA timber/carrier chain), 0 failed.
- Playwright exercised an isolated fresh preview, the new facial choice, identity form and transition to registration.
- Screenshots were visually inspected at 390 x 844, 768 x 1024, 1440 x 900 and 1920 x 1080. No horizontal overflow was observed at mobile or wide size, reduced-motion emulation was detected, and the browser reported zero warnings/errors.
- Evidence is stored under `artifacts/px1/`.

## Migration and QA status

`20261226090000_px1a_character_identity.sql` is created but was not applied to the linked project. No database-owner execution or advisor channel was available in this session, so live invariants, authenticated RPC calls and security/performance advisors are unexecuted rather than claimed as passing.

A genuine fresh persistent account remains blocked by confirmation-email access and the absence of a dedicated unused confirmed identity. No Auth tables were changed, no verification was bypassed and no shared player was modified. The registration page and preview handoff were browser-tested up to the account-creation boundary; authoritative onboarding persistence remains blocked.

Credentialed multiplayer, Milestone 8 and logistics suites retain shared-world prerequisites and are reported separately in command output. Their unavailable scenarios must not be described as passing.

## Before and after journey hypothesis

Before, a preview character reached registration but the persistent citizen collapsed to a six-colour token and no aspiration. My Life and People exposed almost every advanced system at once, and several advanced forms required cents.

After this slice, a visitor can design a face and style, carry those non-economic choices through ordinary registration, and later change appearance or direction. A persistent citizen can deep-link to their home, character, garage, properties, collections or goals, and to citizens, friends, community or discussions without scrolling through every other system. This is a design assessment requiring human validation, not measured retention or enjoyment.

## Remaining PX-1 work

1. PX-1B: original reusable workplace/landscape art, three server-authoritative interactive work experiences and bounded career progression.
2. PX-1C: server-authoritative regional fishing, 12-18 illustrated species, discovery, inventory, gifting/market integration and achievements.
3. PX-1D: bounded placement-based room editor, illustrated furniture and public/private room visits.
4. PX-1E: deterministic rebalance, Home/Activities integration, updated preview loop, full persona audit and comprehensive live regression.
5. Finish extracting Town and Activities subsections as their PX-1B/C gameplay arrives, then validate all deep links with authenticated browser sessions.

## Recommended PX-2 scope

Do not scope PX-2 until PX-1B-E and moderated human playtests are complete. Current evidence supports finishing work, fishing and creative home play before adding another system.
