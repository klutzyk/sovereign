# PX-0 implementation report

Date: 24 December 2026

## Outcome

PX-0 now has a coherent consumer-facing first-session slice. A cold visitor can understand Sovereign as a multiplayer life and society simulation, create an illustrated citizen without an account, choose an aspiration, enter a starter home, compare three jobs, earn a visible integer-cent wage, buy an affordable possession, place it in the room, discover a region and see a next ambition. The persistent economy, existing Milestone 8.1 work and deterministic development sandbox were preserved.

This is observable implementation and automated/browser evidence, not proof of human enjoyment.

## Implemented changes

- Repositioned the landing experience around home, calling, friendship, exploration and personal ambition.
- Added separate actions to try the preview, start a persistent life and return to an existing character.
- Removed consumer-facing architecture and database language from the changed entry flow.
- Added a bounded composable avatar with skin tone, hairstyle, hair colour, outfit, background and accessory choices. Appearance has no gameplay effect.
- Added optional biography and six changeable, non-class aspirations.
- Replaced the established Alex demo as the consumer preview. The old deterministic simulation remains at `?mode=sandbox` for development.
- Added a pure, tested preview domain reducer. It begins with 300,000 cents, applies 12% income tax with integer arithmetic and prevents duplicate shift settlement, purchasing before work and furnishing without ownership.
- Added three employment choices with distinct pay, place and discovery framing.
- Added a focused affordable shop, purchase feedback and a visibly changed room.
- Added honest regional and social discovery. The preview does not fabricate citizens, attendance or economic demand.
- Added the shared five destinations: Home, Town, Activities, People and My Life.
- Added mobile safe bottom navigation, hash history, browser back/forward and refresh persistence.
- Reworded multiplayer entry and corrected its displayed new-citizen grant from the obsolete 15,000 SC to the documented 3,000 SC.
- Deduplicated public accomplishment badges by title while preserving and counting repeated historical moments.

## Resolved audit findings

- The account form no longer appears before the player fantasy or no-account trial.
- Established, wealthy Alex no longer represents a new player's consumer preview.
- The changed entry experience contains no “server-authoritative,” “national record,” “development fixture” or internal database language.
- Five top-level destinations replace the eight-destination local demo as the consumer navigation model.
- Mobile navigation reserves its own bottom area and no longer crosses preview content.
- Early catalogues lead with three affordable choices instead of disabled aspirational cards.
- First work, pay, purchase and furnishing actions produce concise feedback and actual state changes.
- Repeated accomplishment rows collapse into one badge with a repeat count.
- Persistent onboarding grant copy now matches the 3,000 SC economic rule.

## Remaining audit findings

- Multiplayer My Life, People and Town still contain substantial advanced content. Their top-level labels and mobile navigation are clearer, but a complete shallow-section route split remains PX-1 work.
- Persistent avatar storage still uses the existing six colour styles. The richer preview composition is visible registration context, not yet stored as structured avatar parts.
- Persistent aspiration storage is not yet part of the authoritative life profile.
- Employment in multiplayer remains immediate and shift-based; the preview adds bounded comparison but not negotiated applications.
- Several advanced legacy multiplayer forms still expose cent-native inputs. Changed preview inputs are SC-native; a systematic conversion remains.
- The development sandbox still contains the audited political countdown and proposal-state limitations. It is no longer the consumer preview, but those defects are not reported as fixed.
- Forestry holdings in the development sandbox now use their industry label rather than inheriting the forest plot terrain label.
- Route-level lazy loading was reviewed but not added solely to silence the Vite advisory. The production bundle retains its chunk warning.

## Fresh-account verification

The no-account preview was exercised in a completely isolated Playwright browser context with empty storage. A genuine new persistent citizen was not created: confirmation email access and a dedicated unused confirmed identity were unavailable in this session. No authentication table was edited, no shared-world reset occurred and no privileged funding was used. Persistent fresh-account onboarding therefore remains explicitly unverified rather than inferred from the preview.

The post-authentication onboarding was inspected in code. It now advertises the correct 3,000 SC transfer, starter apartment and founding resources. End-to-end confirmation and profile persistence require a dedicated confirmed QA identity.

## Preview and multiplayer parity limitations

The preview reuses documented starting money, starter housing, wage range, 12% income tax, aspirations, regions and five-destination language. It does not call multiplayer RPCs and does not claim live supply, people, events or ownership. Job choices and the three-item shop are a teaching slice, not a mirror of live vacancies or stock. Avatar parts and aspiration can inform registration, but only existing profile fields currently persist in multiplayer.

## Before and after journeys

Before, Persona A met an economic/political proposition and an account form, or entered as wealthy established Alex with 14,825 SC, employment, assets and history. The first reward was a single work button and the preview omitted multiplayer's strongest social and lifestyle systems.

After, a cold visitor sees the personal-life proposition before any form. One interaction starts character creation. After identity and aspiration, the citizen sees a welcoming home. The guided choices are job comparison, one shift, one affordable purchase, room placement and regional discovery. Six meaningful stages lead to the first furnished-room reward; registration is optional throughout.

Persona B now encounters named regions and honest system-guided discovery rather than a location label alone. Persona D receives a truthful explanation that real profiles and relationships exist only in multiplayer; no fake social proof is inserted. Persona E sees an immediately affordable expressive choice before the long catalogue. Persona F still needs richer consequence previews in persistent government.

## Cold-player audit observations

- Landing message: a multiplayer life and society simulation about home, calling, friends and a player-shaped nation.
- Interactions before character creation: one.
- Interactions from completed character to first earnings: three (open My Life, choose a job, complete shift).
- Current aspiration is visible on Home and My Life.
- The purchased item is visibly placed in the illustrated room.
- Jobs, people and regional discovery are reachable from the five destinations. Vehicles and genuine events are described as persistent systems rather than fabricated preview activity.
- “Income tax” remains because it explains the real gross/net difference.
- Remaining friction: the first job is still one bounded choice followed by settlement; deeper employment belongs to PX-1.

These are observed comprehension and flow improvements, not measured enjoyment.

## Technical verification

- `npm test`: 10 tests passed across two files, including preview guard and settlement tests.
- `npm run build`: passed. Vite retained the chunk-size advisory (661.77 kB JS, 180.96 kB gzip in this build).
- `npm run analyze:economy`: passed and continued to expose long wage-only horizons for business, upper vehicles and property; these remain progression evidence for PX-1.
- `npm run test:multiplayer`: core anonymous security, three-player state, lifestyle, society, connected-economy ownership, friendship/privacy and authority checks passed. Vehicle resale, candidate endorsement and market concurrency were unavailable because the shared QA world lacked finite stock, an open candidacy and co-located buyers. The script correctly exited incomplete.
- `npm run test:milestone8`: four scenarios passed; eligible motor-vehicle travel and event organisation were unavailable because QA citizens lacked an idle eligible vehicle and the organiser was already travelling.
- `npm run test:logistics`: privacy and ownership checks passed; the cross-player supply chain was unavailable because the QA world lacked the required timber/logistics businesses and funded advertised vehicle.
- Live SQL invariants were not run directly because no database-owner SQL execution channel was available. Browser roles were not elevated to simulate that coverage.
- Playwright viewports inspected: 390×844, 768×1024, 1440×900 and 1920×1080.
- Screenshots visually inspected: landing desktop/mobile/wide, preview mobile home and tablet My Life.
- Full loop exercised: avatar, aspiration, job, net pay, purchase, furnishing and discovery.
- Verified example: 3,000.00 SC + 85.00 SC gross − 10.20 SC tax − 25.00 SC item = 3,049.80 SC.
- Verified refresh persistence, browser back/forward, keyboard focus, reduced-motion detection and no horizontal overflow.
- Browser console: zero errors and zero warnings. Dynamic network failures: none.
- Preview actions made no Supabase/RPC requests.

Representative evidence is stored in `artifacts/px0/`.

## Remaining blockers and PX-1 recommendations

1. Provision a dedicated confirmed fresh QA identity and exercise genuine registration without grants or shared-world resets.
2. Add structured authoritative avatar parts and aspiration through a reviewed forward migration and transactional update RPC.
3. Split My Life, People and Town into shallow, URL-addressable sections while retaining all deep functionality.
4. Convert remaining advanced monetary forms from SC display values to validated integer cents at the RPC boundary.
5. Deepen employment with applications or bounded shift choices while keeping low-population system work available.
6. Run moderated human sessions before changing subjective scorecard ratings or claiming improved enjoyment.
