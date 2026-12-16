# AGENTS.md

## Project intent

Sovereign is a strategy game, not a generic admin dashboard. Preserve its compact, dark, civic-institution aesthetic and its emphasis on meaningful consequences.

## Development rules

- Keep TypeScript strict and run `npm test` and `npm run build` before handoff.
- Put local-demo economic rules in `src/domain` and multiplayer authority in reviewed transactional SQL functions. Never put authoritative outcomes in React components.
- Represent currency as integer cents. Never use floating-point account balances.
- Every currency mutation must name its source and destination. Update `totalCurrency` tests when adding a new account.
- Keep resource creation and destruction explicit (production recipes, consumption, spoilage, disasters, and so on).
- Treat the local adapter as insecure demo infrastructure. Never describe local state as production-authoritative.
- Mark generated citizens and activity as simulated.
- Do not add a decorative control without implementing its behavior.
- Use UTC for simulation time and scheduling.
- Preserve deterministic seeded scenarios for repeatable tests.
- Prefer accessible semantic controls and test layouts at mobile and desktop widths.

## Key paths

- `src/domain/types.ts`: domain contracts.
- `src/domain/data.ts`: deterministic founding scenario and world generation.
- `src/domain/simulation.ts`: economy and simulation actions.
- `src/domain/simulation.test.ts`: invariant tests.
- `src/adapters/localSimulation.ts`: local persistence boundary.
- `src/App.tsx`: application views and interaction wiring.
- `src/styles.css`: visual system and responsive layout.
- `src/SovereignRoot.tsx`: explicit multiplayer/demo mode boundary.
- `src/multiplayer/`: Supabase client, persistent UI, and read-model contracts.
- `supabase/migrations/`: authoritative schema, permissions, RPCs, and scheduling.
- `supabase/tests/multiplayer_invariants.sql`: live database invariant checks.
- `scripts/multiplayer-smoke.mjs`: anonymous and optional three-player verification.

## Adding a system

For the local demo, define domain state, implement a pure transition, add invariant tests, then wire the UI. For multiplayer, define schema and constraints, implement a transactional RPC with caller/ownership validation, locking, idempotency and balanced ledger/resource movements, add database/integration checks, then wire a browser intent. Never grant direct browser mutation of authoritative tables.

## Supabase verification

- Confirm the linked project reference before applying a migration.
- Add migrations instead of editing SQL already applied to a shared project.
- Test action functions under the real `authenticated` role and a caller UID; owner-level SQL can hide RLS and permission defects.
- Run security, performance, and health advisors after DDL. Document intentional action-RPC warnings and resolve unrelated findings.
- Keep private simulation functions non-executable by browser roles. Grant only the minimum helper permissions required by RLS.
- Never edit Supabase Auth internal tables to manufacture a session or confirmation.
- Use dedicated confirmed test accounts for multi-player browser and concurrency tests. Keep their credentials out of Git.

## Browser verification

Use Playwright MCP as the standard verification path for UI and gameplay changes:

- Start the local Vite server and open the real application through Playwright.
- Inspect every affected page at representative desktop and mobile viewport sizes.
- Capture and visually inspect screenshots; do not rely on DOM snapshots alone.
- Check browser console errors and failed network requests.
- Exercise changed interactions through the rendered controls and verify resulting domain state, balances, inventories, ledgers, and disabled/error states.
- Test browser navigation and responsive overflow when navigation or layout changes.
- Revisit affected pages after fixes and retain screenshots when they are useful review evidence.
- Never claim visual verification when browser access was unavailable or screenshots were not actually inspected.
- Finish by running `npm test` and `npm run build`.
- For multiplayer changes, also run `npm run test:multiplayer`; state clearly when the credentialed three-player portion is skipped.
