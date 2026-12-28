# Visual asset pipeline

[Art production](ART_PRODUCTION.md) defines the dimensions, artist handoff, layer registration and delivery order. The [machine-readable inventory](../public/game-assets/manifest.json) records a stable visual ID for each deliverable.

`src/art/Artwork.tsx` loads manifest-enabled WebP or PNG assets from the local static path. It preserves the existing fallback while decoding the image, retries a failed mobile source using its master, and keeps the fallback when the master fails. Full-frame artwork and ambient layers use fixed aspect ratios and the same normalized coordinates as their DOM controls. Decorative images ignore pointer input. Appearance layers share a master canvas and switch as a complete set. The user's motion preference pauses ambient movement.

`src/art/scenes.ts` maps stable visual keys to fishing stages and room finishes. The room editor derives valid positions from `src/domain/homeLayout.ts` and multiplayer RPCs independently. Sprite scale, sprite anchor, lighting, occlusion and rendering are presentation decisions. Replacing an illustration requires neither a migration nor changes to ownership or placement validation.

Start Vite and visit `/__art` to inspect registered IDs, targets, fallbacks, status and render settings with built-in gameplay scene previews. The gallery is excluded from the production bundle. It uses test characters and no multiplayer calls.
