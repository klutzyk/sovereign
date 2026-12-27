# Visual asset pipeline

Sovereign's current React and CSS illustrations are replaceable placeholders. Visual identity keys are presentation contracts, not economic catalogue codes, ownership IDs or authoritative outcomes. Replacing art must never require changing a possession, deed, vehicle or catch record.

## Layout

Original assets belong under `public/game-assets/<category>/<key>.<ext>`. Supported delivery formats are SVG, transparent PNG and WebP. Categories are `regions`, `fishing`, `fish`, `buildings`, `vehicles`, `clothing`, `possessions`, `employment` and `interiors`. The checked-in `manifest.json` records each stable key, current source, intended canvas and replacement priority.

Use lower-case snake-case keys. A variant follows its base key, such as `aster_crown_river_steps_dusk`. Do not encode database IDs, prices, owners or stock in a file name. Art code should resolve a stable key through a category registry and retain the existing procedural drawing as its fallback.

## Canvas and perspective

- Regional and fishing environments: 16:9, reference canvas 1600 × 900, full bleed, horizon between 35% and 48% from the top.
- Room interiors: 5:3, reference canvas 1500 × 900. Match the editor's frontal three-quarter floor plane and keep the lower 8% free of essential detail.
- Floor possessions: transparent square or 4:3 canvas, with the placement anchor at bottom centre. The baseline must touch the lowest non-transparent object pixel; shadows may extend below it by at most 6% of canvas height.
- Wall possessions: transparent 4:3 canvas, anchor at centre. Do not bake a wall colour into the file.
- Citizens and clothing: transparent 3:4 canvas with the character foot baseline at 92% height and horizontal centre at 50%.
- Vehicles and buildings: transparent 4:3 canvas, shared three-quarter view facing left unless a manifest entry says otherwise, ground anchor at bottom centre.
- Fish: transparent 11:10 canvas, head facing right. Keep fins and tail inside a 5% safe area so silhouettes do not clip.

Use one metre of room width as the scale reference. A dining chair is approximately 0.45 reference metres wide, a two-seat sofa 1.6, and a person 1.7 tall. The manifest records exceptional scale. Perspective and anchor changes must be reviewed in the 390, 768, 1024 and 1440 pixel layouts before replacement.

## Layers and optimisation

Environment art is separated conceptually into sky, distant landmark, water/ground, activity actors, interactive cues and foreground occlusion. Room ordering remains wall finish, wall pieces, rugs, floor pieces, actor and foreground occlusion. Images must not contain interactive labels or text.

Optimise SVG paths and remove editor metadata. Prefer WebP for painted full-bleed scenes and SVG for graphic assets; use PNG when transparency or authoring compatibility requires it. A normal full scene should stay under 350 KB and an isolated object under 120 KB at its reference size. Preserve colour contrast behind text overlays and avoid relying on fine texture for state.

## Replacement procedure

1. Choose a manifest entry and preserve its key, canvas, anchor and perspective.
2. Add an original locally hosted asset under the category directory; never hotlink or copy copyrighted game artwork.
3. Change only the visual registry source. Keep the procedural fallback until desktop and mobile review passes.
4. Compare scale, floor contact, shadow, occlusion, focus indication and reduced-motion behaviour in the real rendered experience.
5. Update the manifest status from `procedural-placeholder` to `original-candidate` and then `reviewed-original` only after visual review.

Missing or failed sources fall back to the existing procedural illustration and accessible name. A missing asset must never hide a control, alter a footprint or change gameplay.
