# Sovereign original art production

Sovereign is an illustrated life and society game set in Aster. Work toward mature, cozy, painterly 2D art with restrained civic detail, warm materials, readable silhouettes and a cohesive sense of place. The regional fishing scenes, home interiors, furnishings, citizens and fish are the release-facing visual priorities. Current illustrations are temporary gameplay references.

Use Spiritfarer for the separation of scenery and motion, Dredge for the legibility of water and species, Unpacking for furnishing scale and material, Dorfromantik for distinct settlements, Tiny Glade and Eastshade for atmosphere, and The Sims for personal identity. Develop original architecture, clothing, motifs, compositions and shapes for Aster. Use the supplied references as quality examples. Create the artwork separately with ChatGPT image generation, then align and export the deliverables described here.

## Delivery and per-asset inventory

[The machine-readable asset inventory](../public/game-assets/manifest.json) is the delivery sheet. Each row gives the stable visual ID, relative file path, width, height, aspect ratio, alpha requirement, normalized anchor, rendering scale, priority, current status, fallback, and an art brief. Where applicable, it also gives a frame, depth footprint or movement. Apply the matching category row below to each deliverable for its perspective, light, safe area and rendering behavior. Together these rows specify all registered deliverables.

All paths are beneath `public/game-assets/`. The manifest gives the exact WebP name for each entry. A transparent original can be supplied in PNG by changing that entry's `file` extension. Use a sidecar authoring source outside the repository. Export 8-bit sRGB images, straight alpha with clean edges, and the exact master canvas. Use one image per registered ID. Exclude text, prices, buttons, controls, labels, glyphs, borders and frames that belong to the interface.

| Category | Delivery and placement |
| --- | --- |
| `fishing` | Five opaque 1600 × 900 backgrounds. Full stage, locked 16:9 framing. Wide three-quarter bank-side view with a low eye line and distant horizon around y=.35–.45. The five destinations use the geometry below and distinct architecture, vegetation and water. |
| `fishing_fx` | Three transparent 960 × 540 registered passes per environment plus a 160 × 100 shared float and ring. Keep the layer canvas aligned with the background. The water layer shimmers behind the angler. Air moves slowly above the water. The static foreground sits above the angler and below markers. Float and ripple center where the line meets the water. |
| `fish` | 15 transparent 550 × 500 illustrations. Natural-history side profile with the head facing right, with body, fins and tail within a 5% canvas inset. Use the silhouette and coloring described by the species brief. Upper-left diffuse light with a soft cool bounce. All fish scale to the same album frame, so represent physical size through specimen measurements and anatomy. Preserve alpha so the same image can become an undiscovered silhouette. |
| `interiors` | Five home tiers × four finishes, opaque 1500 × 900. Locked 5:3 room camera and perspective. Use an apartment in civic plaster and worn timber, a garden cottage with domestic joinery, a family home with broader window bays, a villa with fine detailing and a mansion with formal trim. Finish variation changes surfaces and fabric, with window, floor and door registration kept identical within a tier. |
| `interior_fx` | Five optional transparent 1000 × 600 near-corner passes, one per tier. Full-frame offset `[0,0]`. Preserve the central floor, wall, and their controls. Limit visual occlusion to furnishings at the stage edges. Match material and lighting across the tier's finishes. |
| `possessions` | Transparent 600 × 480 sprites. Follow the room camera, anchor and footprint below. Use the catalogue item as the subject. The stage sets height from the inventory scale and limits width by footprint. The same master is fitted inside shop cards. |
| `premium` | Same anchoring as furnishings, with finer crafted material such as brass, enamel, glass or inlay. For display-size curios, include the small stand as part of the sprite when the footprint is a floor display. Keep readable shape at 64 pixels. Showcase cards use the same source. |
| `characters`, `clothing` | Transparent 600 × 800 registered canvases. Paint one master for each pose and vary only the assigned layer. Portraits use a centered upper-body composition. Anglers use a full-body three-quarter profile facing right. The registered layer instructions below govern landmarks and overlap. |
| `regions` | Five opaque regional vistas at 1280 × 720 and one 1600 × 900 national overview. Vistas use a wide, elevated three-quarter view, with a single anchor landmark in the middle half, readable at card size. The map uses an elevated near-orthographic view, north up, and reserves each pin position. The map UI draws pins and routes. |
| `buildings` | Five transparent 800 × 600 exteriors. Elevated three-quarter view with the front and right facade visible, wall verticals upright, ground contact centered at the stated anchor. Door heights around 2.1 m relative to one-storey human scale. Keep roof and steps at least 5% from side and top edges. |
| `employment` | Three opaque 1280 × 560 environments. Match the original crops, bench and counter subject respectively. Use a standing or shallow raised view, with light from upper left and calm values through the central half. Gameplay task trays and buttons are separate DOM elements. |
| `employment_objects` | Eight transparent 480 × 340 props. Three-quarter view with the top and right side visible, matched to the environment's light. A soft floor-contact shadow may trail right and down. Keep silhouette inside a 6% side/top safe area. Include no legible writing on packaging. |
| `vehicles` | Seven transparent 800 × 600 original vehicles. Three-quarter profile facing left, front and side readable, horizontal wheel contact aligned to the anchor. Use believable proportions by category, with no real-world brand marks. Leave at least 5% clearance at the ends. |
| `landing` | Opaque 1200 × 1200 illustration of a civic neighborhood. Paint a three-quarter street scene with warm window light, planted stonework, a distinct civic tower and small human stories. Place essential subject detail in x=.16–.84 and y=.12–.72. Reserve the upper-left quarter, where the live caption sits. Crop from center at narrow sizes. Live copy appears alongside the illustration. |

### Lighting and palette

Set the default key upper left at roughly 45 degrees elevation. Maintain warm highlights and cool, muted shadows. Keep saturated ochre, teal, rust and moss for focal features. Use subtle edge contrast and contact shadows to communicate distance and weight. For varying times of day, keep the key's screen direction stable and vary intensity and color. Preserve local contrast at 390 px. Avoid dense detail near cast targets, room placement controls and text overlays.

### Fishing camera and target coordinates

Coordinates are normalized in the whole 16:9 frame. Origin is upper left. Every fishing background shares the angler's foot point **(.14, .84)**, rod grip **(.166, .73)**, rod tip **(.30, .49)** and open-water guide **x=.22–1, y=.48–.83**. Shoreline edges outside the guide can vary. Keep the region around each specific target clear of foamy highlights, reeds, buildings or strong reflections within ±.055 x and ±.06 y. Place solid casting footing around the foot anchor. Leave x=.62–.99 and y=.84–1 low contrast for the live status caption and its mobile adaptation. The angler, rod, line, marker, float and reaction indicators are independent of the plate.

| Place | Target A | Target B | Target C | Scene brief |
| --- | --- | --- | --- | --- |
| Crown River Steps | reeds (.31,.67) | arch (.58,.58) | wall (.78,.70) | Blue-hour civic river, limestone stairs, carried amber light and a bridge. |
| Dappled Millpond | lilies (.27,.64) | mill (.57,.58) | willow (.76,.69) | Willows and a working timber mill with warm dappled daylight. |
| Mosslight Run | root (.25,.67) | run (.55,.59) | pool (.77,.70) | Ancient roots, cold clear flow, fern pools and shafts of forest light. |
| Stillstone Reservoir | shelf (.29,.67) | inlet (.58,.57) | dam (.79,.69) | Rust-red rock, slate water, quarry pines and the low old dam. |
| Gullwatch Pier | kelp (.27,.68) | channel (.57,.58) | piles (.78,.70) | Salt haze, wet timber, kelp and distant harbor roofs. |

Export background, atmosphere, paint highlights and foreground separately. Put shoreline geometry on the base. Water overlays supply broad low-contrast strokes, while the game's cast and bite effects carry gameplay state. Transparent motion passes must look composed when frozen. Effects use light CSS opacity or transform loops, and mobile limits ambient movement. The aspect ratio stays fixed across viewports so targets do not drift.

### Regional map registration

Keep map pins legible over even-value terrain within 6% of their registered points. Aster Crown sits at (.50,.42), Willowmere at (.24,.64), Greenweald at (.20,.26), Ironvale at (.78,.25) and Saltmere at (.81,.68). The map displays live routes and labels. Align artwork with these coordinates while leaving the map buttons, connecting roads and national legend to the application.

### Rooms and furniture

Use a shallow elevated frontal three-quarter camera (about 20–25° downward) with vertical walls and visible top/right surfaces of objects. The back wall and usable floor meet around y=.56. Use visual perspective in planks and side returns, with a stage grid that remains rectilinear. Keep the window toward the left, light onto the floor toward the right, and leave usable wall low contrast. Door art and swing cues belong outside usable wall cells. The right margin **x=.96–1 at y=.13–.56** is the door or receding side-wall reveal. Treat it as an edge detail. A door can also be implied beyond the crop. Keep thresholds and trim out of the placement floor **x=.04–.96, y=.56–.98**. No baked furniture.

| Tier | Master visual ID | Grid columns × total rows | Piece capacity |
| --- | --- | --- | --- |
| Apartment | `interiors/starter_apartment` | 12 × 8 | 9 |
| Cottage | `interiors/garden_cottage` | 13 × 8 | 11 |
| Family | `interiors/family_home` | 13 × 9 | 14 |
| Villa | `interiors/hilltop_villa` | 14 × 9 | 14 |
| Mansion | `interiors/aster_mansion` | 14 × 9 | 18 |

For grid cell `(x,y)`, its left edge is `.04 + x × .92 / columns`, and cell width is `.92 / columns`. Wall rows 0 and 1 begin at `.11 + .20 × y` and each has height .20. Floor rows start at `.56 + (y-2) × .42 / (rows-2)`, with height `.42 / (rows-2)`. SVG fallback framing can differ visually. Match the coordinates in the actual room view.

Use a reference metre for furniture. A dining chair is about 0.45 m wide and 0.90 m high, a settee about 1.6 × 0.8 m and a bed about 2.0 m long. These references communicate recognizable proportions. The manifest height fraction and footprint tune the rendered size in the stage. Furniture floors anchor at `[.5,1]` with ground contact at the canvas baseline. Use only side and top padding; keep detached cast shadows out of the sprite. A wall object's mounting point is `[.5,0]`. The sprite begins there and may hang down. Keep it free of wall finish. Draw upper-left light with a short, subtle cast toward lower right. Floor anchors render below wall accents, rugs below furniture, near furniture over farther pieces, then optional foreground occluders. Existing placement and collision rules operate on the footprint, independent of art.

### Character registration

Use one fixed 600 × 800 registered master per pose. Build bottom to top in this order: portrait background if applicable, skin/base, clothing, facial features, hair, and accessory. The full-body angler baseline is `(.50,.92)`; put the gripping hand at `(.717,.533)` in the angler image to meet the line origin on stage. Keep head and shoes inside 5% clearance. Pose the angler to the right, with face, hand and sleeves readable at small sizes. Paint the rod separately only as a production reference: the game draws it across the registered grip and tip.

For portraits use the same outer frame across options. Center the eyes at y=.35, chin at y=.53 and shoulder line at y=.65, with background and hair following a shared cranial silhouette. Use one pose sheet, change one layer at a time, and preserve pixel registration across skin, hair colors and clothing. Glasses align to both eyes; scarf ends cover the torso. Export a blank transparent margin around every layer. The runtime composites only when all layers for a selected look are available. During staggered delivery, use the gallery to inspect individual layers and use a complete reference look for the first in-context review.

## Integration and acceptance

1. Export one full-size test composition per highest-priority group. Use the gallery at `/__art` on a dev server to compare against the real room, fishing, appearance, and shop renderers.
2. Place approved candidate files at the manifest paths. Set each entry's status to `original-candidate`. Bump `revision` when replacing the bytes at the same path. Source files stay local to the project and the browser caches image responses normally. SVG, CSS and React drawings supply existing fallbacks if a candidate fails to load.
3. For backgrounds optionally export an 800px-wide copy of the same aspect ratio and alignment as `<key>.mobile.webp`. Set `mobile` to its relative path. The renderer uses the derivative through 600 CSS pixels, and retries the master if that derivative fails. No derivative is needed for small sprites.
4. Budget up to 320 KB for a master scene, 120 KB for its mobile image, 80 KB for an ambient layer and 90 KB for a sprite. Aim lower for fish and appearance layers (35 KB and 45 KB respectively). Verify a complete mobile scene under about 400 KB with its overlays. Export metadata-free WebP and compare at actual UI size. The hero loads eagerly, other artwork loads lazily. Set cache headers for static assets when hosting and retain the version query in the cache key.
5. Review partner assets together at 1440, 1024, 768 and 390 px. Check tonal legibility, aspect and contact points, occlusion, room alignment, keyboard focus, reduced motion, and visible casting targets. Review on the original backgrounds and fallback paths. Update the status to `reviewed-original` after approval.

## First production batch

1. Crown River Steps in blue-hour light, Dappled Millpond in dappled afternoon light, and one matching water/foreground pair. Establish the two palettes and validate the fixed targets before producing the remaining three regions.
2. Sunlit Starter Apartment and the patchwork bed, green sofa, pine table, amber lamp, window plant and town print. Review a furnished room and the catalogue at mobile size.
3. Crown Dace, Lantern Carp and Archive Eel, then the other twelve species when the first three work as both silhouettes and full images. Deliver four aligned layers per pose and the portrait background as one complete reference look.
4. Paint the landing illustration using the same timber, masonry and civic vocabulary established in the first batch. Continue with the remaining interiors, production props, town views, vehicles and premium collectibles in inventory priority order.
