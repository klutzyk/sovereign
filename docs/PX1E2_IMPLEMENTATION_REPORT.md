
# PX-1E2 implementation report

PX-1E2 completes the local gameplay and rendering foundation begun at `f154d5f`. The artwork deliverable is an integration contract and live gallery. Original illustration production is a separate phase.

## Gameplay

- Retained fish are individual specimens with a single canonical owner. Settled new catches receive server-generated length and weight, condition and habitat. Historic catches retain their original owner and record unknown measurements. Buying and gifting give ownership without recording a fishing discovery or a personal best.
- Fish use the existing regional resale and consent-based gift architecture. Sellers can withdraw an open listing. Purchases debit the buyer, credit the seller, and remit the current market tax to the treasury. Location locks prevent a trade or fishing action from crossing an in-progress departure. The UTC six-fish retention limit still applies.
- The journal is a compact regional album with silhouettes, discovered artwork, personal bests and a keyboard-accessible inspection dialog. My Life separates the room preview, decorator, furnishing shops, possessions and retained fish. Town has focused travel, trade, local opportunities and event views.
- Around Aster reads real business, shop, work, home, collection, event and carrier records. Live visibility and two-way blocks apply to the caller's projection. Each notice links to an existing destination. Low-population worlds show an honest empty state. The six ambitions point to existing actions and retain freely changeable aspirations.

## Art handoff

The [production specification](ART_PRODUCTION.md) and [asset manifest](../public/game-assets/manifest.json) cover all registered scenes, layers, characters, props and collectibles. The gallery at `/__art` provides fixture rooms and fishing environments and is excluded from production builds. The raster renderer supports PNG and WebP, mobile variants, versioned local image URLs, lazy decode, error fallbacks, registered appearances, room depth ordering and reduced motion. The five fishing scenes preserve common normalized control geometry.

Start with Crown River Steps, Dappled Millpond and their effects, Sunlit Starter Apartment and its first six furnishings, and the Crown Dace, Lantern Carp and Archive Eel. A complete portrait and angler outfit set can then be reviewed in both contexts. Temporary art remains in the game until those deliverables are ready.

## Verification and rollout

- `npm test` passed 28 tests across eight files. `npm run build` passed with Vite's large-chunk warning. Sandbox and multiplayer code now load only when opened. `npm run analyze:economy` passed.
- Isolated PostgreSQL applied the full migration chain, checked preservation of existing balances, homes, possessions, ledger and a historical catch, verified revised catalogue prices and ran `supabase/tests/multiplayer_invariants.sql`. Separate authenticated database connections verified one winner in a fish sale race, balanced ledgers, replay, cancellation, privacy, gifting, region and travel checks, insufficient funds, and two winners in three simultaneous paid-shift requests. The room script also verified a concurrent save conflict. The companion isolated employment suite exercised the eight-shift UTC week.
- Local fixtures covered all three unavailable shared-world cases with ordinary authenticated RPCs: available finite vehicle stock, an open fixture election, and co-located resource buyers. The hosted smoke run authenticated three QA citizens and passed its available cases. It returned code 2 for the three unavailable shared-world cases. It ran against the hosted schema available to the QA accounts and does not verify PX-1E2 there.
- Playwright ran the real frontend against the isolated database with simulated identities. Checks included the album at 1440, 1024, 768 and 390 px, regional filtering, keyboard inspection and focus restoration, room purchase and placement through ambition links, real notice navigation, casting and keeping a measured fish, fish purchase, balance change, listing, cancellation and the gallery. Temporary raster QA files verified mobile source selection, fallback to master, fallback to the built-in illustration, normalized targets, lazy loading and reduced-motion behavior. These temporary files were removed. Review images are in `artifacts/px1e2/`.
- Hosted project `nlnazhnuqsyigmqisrco` was confirmed as the requested target. The project-scoped MCP was configured but unavailable in-session. The CLI remote history check required access credentials. No hosted migration was applied and no hosted schema or advisor findings were verified. The [connection and rollout instructions](MULTIPLAYER.md#restore-the-project-connection) document the remaining steps.

## Economy

At illustrative asks of 4, 9 and 20 SC and a 5% reference market tax, an expected six-catch mix earns 0 SC at no sell-through, 21.15 SC at half sell-through and 42.29 SC at full sell-through before travel. The ordinary reference shift nets 57.20 SC. A Saltmere public-coach round trip subtracts 22 SC. Six rare sales could exceed the reference wage if actual buyer demand supported that mix. A one-player region has no buyer. Fishing adds no currency, and realized prices and liquidity remain playtest questions. The [economy notes](ECONOMY.md#px-1e2-specimen-exchange) detail the assumptions and concentration risks.
