export type FishingRegion = "aster_crown" | "willowmere" | "greenweald" | "ironvale" | "saltmere"
export type FishRarity = "common" | "uncommon" | "rare"
export type FishingCue = "left" | "steady" | "right"
export type FishingChoice = "ease" | "hold" | "lift"
export type FishingPhase = "ready" | "watching" | "bite" | "reeling" | "caught" | "settled"

export type FishingLocation = {
  id: FishingRegion
  name: string
  regionName: string
  description: string
  water: string
  spots: Array<{ id: string; name: string; hint: string; x: number; y: number }>
}

export type FishSpecies = {
  id: string
  name: string
  habitat: FishingRegion[]
  rarity: FishRarity
  description: string
  colour: string
  accent: string
  shape: "dart" | "round" | "long" | "spined" | "winged"
  pattern: FishingCue[]
}

export const fishingLocations: Record<FishingRegion, FishingLocation> = {
  aster_crown: { id: "aster_crown", name: "Crown River Steps", regionName: "Aster Crown", description: "Old civic steps descend to a broad, lantern-lit river.", water: "river", spots: [{ id: "reeds", name: "Reed edge", hint: "Sheltered shallows", x: 31, y: 67 }, { id: "arch", name: "Bridge arch", hint: "Deep moving water", x: 58, y: 58 }, { id: "wall", name: "Embankment wall", hint: "Open current", x: 78, y: 70 }] },
  willowmere: { id: "willowmere", name: "Dappled Millpond", regionName: "Willowmere", description: "A quiet freshwater pond beneath willow boughs and a turning mill.", water: "pond", spots: [{ id: "lilies", name: "Lily pocket", hint: "Calm and shaded", x: 27, y: 64 }, { id: "mill", name: "Mill outflow", hint: "Food-rich current", x: 57, y: 58 }, { id: "willow", name: "Willow shade", hint: "Close to the bank", x: 76, y: 69 }] },
  greenweald: { id: "greenweald", name: "Mosslight Run", regionName: "Greenweald", description: "A clear forest stream threads between roots, fern and mossy stone.", water: "stream", spots: [{ id: "root", name: "Root hollow", hint: "Dark cover", x: 25, y: 67 }, { id: "run", name: "Silver run", hint: "Fast clear water", x: 55, y: 59 }, { id: "pool", name: "Fern pool", hint: "A deep green pocket", x: 77, y: 70 }] },
  ironvale: { id: "ironvale", name: "Stillstone Reservoir", regionName: "Ironvale", description: "Cold highland water mirrors red cliffs and old quarry pines.", water: "reservoir", spots: [{ id: "shelf", name: "Rock shelf", hint: "Sharp drop-off", x: 29, y: 67 }, { id: "inlet", name: "Mountain inlet", hint: "Cold oxygenated water", x: 58, y: 57 }, { id: "dam", name: "Old dam", hint: "Deepest water", x: 79, y: 69 }] },
  saltmere: { id: "saltmere", name: "Gullwatch Pier", regionName: "Saltmere Coast", description: "A weathered harbour pier reaches beyond the kelp into bright salt water.", water: "coast", spots: [{ id: "kelp", name: "Kelp line", hint: "Busy coastal cover", x: 27, y: 68 }, { id: "channel", name: "Harbour channel", hint: "Strong tidal water", x: 57, y: 58 }, { id: "piles", name: "Pier piles", hint: "Shade beneath the boards", x: 78, y: 70 }] },
}

export const fishSpecies: FishSpecies[] = [
  { id: "crown_dace", name: "Crown Dace", habitat: ["aster_crown"], rarity: "common", description: "A quick silver river fish with a tiny gold brow mark.", colour: "#9fcbd0", accent: "#e8c455", shape: "dart", pattern: ["steady", "left"] },
  { id: "lantern_carp", name: "Lantern Carp", habitat: ["aster_crown", "willowmere"], rarity: "uncommon", description: "Copper scales glow like city lanterns beneath dark water.", colour: "#d98c49", accent: "#f4d36a", shape: "round", pattern: ["right", "steady", "left"] },
  { id: "archive_eel", name: "Archive Eel", habitat: ["aster_crown"], rarity: "rare", description: "An ink-blue eel once said to shelter below the old records hall.", colour: "#354f73", accent: "#c3a6d9", shape: "long", pattern: ["left", "right", "right", "steady"] },
  { id: "willow_roach", name: "Willow Roach", habitat: ["willowmere"], rarity: "common", description: "Leaf-green fins let it vanish under the millpond canopy.", colour: "#829e66", accent: "#d2c16b", shape: "dart", pattern: ["left", "steady"] },
  { id: "orchard_perch", name: "Orchard Perch", habitat: ["willowmere"], rarity: "uncommon", description: "A plump striped perch coloured like late-summer fruit.", colour: "#e3a454", accent: "#7f493f", shape: "spined", pattern: ["steady", "right", "left"] },
  { id: "moonpond_bream", name: "Moonpond Bream", habitat: ["willowmere"], rarity: "rare", description: "Its broad pearl flank catches even the faintest moonlight.", colour: "#b8cbd3", accent: "#efe6b5", shape: "round", pattern: ["right", "left", "steady", "right"] },
  { id: "moss_minnow", name: "Moss Minnow", habitat: ["greenweald"], rarity: "common", description: "A small speckled fish that hovers beside moss-covered roots.", colour: "#6d916d", accent: "#d3b95f", shape: "dart", pattern: ["steady", "right"] },
  { id: "fernfin_trout", name: "Fernfin Trout", habitat: ["greenweald"], rarity: "uncommon", description: "Crimson spots and tall green fins distinguish this forest trout.", colour: "#719c8b", accent: "#c95f51", shape: "spined", pattern: ["left", "steady", "right"] },
  { id: "ghostroot_char", name: "Ghostroot Char", habitat: ["greenweald", "ironvale"], rarity: "rare", description: "A pale, elusive char found where cold water passes ancient roots.", colour: "#d7ddd1", accent: "#7c6ea8", shape: "long", pattern: ["right", "right", "left", "steady"] },
  { id: "slate_gudgeon", name: "Slate Gudgeon", habitat: ["ironvale"], rarity: "common", description: "A sturdy bottom fish patterned like fractured highland stone.", colour: "#697987", accent: "#bb8b59", shape: "round", pattern: ["left", "steady"] },
  { id: "ember_pike", name: "Ember Pike", habitat: ["ironvale"], rarity: "uncommon", description: "Long-jawed and swift, with orange fins against a charcoal back.", colour: "#485a5b", accent: "#df7548", shape: "long", pattern: ["right", "left", "right"] },
  { id: "redcrag_salmon", name: "Redcrag Salmon", habitat: ["ironvale"], rarity: "rare", description: "A powerful highland salmon bearing a red ridge along its spine.", colour: "#8ea2a0", accent: "#c84f45", shape: "spined", pattern: ["left", "right", "steady", "left"] },
  { id: "salt_sprat", name: "Salt Sprat", habitat: ["saltmere"], rarity: "common", description: "A bright schooling fish with a sharp cobalt stripe.", colour: "#9bcbd4", accent: "#315f91", shape: "dart", pattern: ["steady", "left"] },
  { id: "harbour_gurnard", name: "Harbour Gurnard", habitat: ["saltmere"], rarity: "uncommon", description: "Its fan-like coral fins appear to walk over the harbour floor.", colour: "#cb765f", accent: "#f0c77b", shape: "winged", pattern: ["right", "steady", "right"] },
  { id: "aster_ray", name: "Aster Ray", habitat: ["saltmere"], rarity: "rare", description: "A midnight ray scattered with pale stars, seen beyond the kelp line.", colour: "#344b68", accent: "#f0e3a6", shape: "winged", pattern: ["left", "right", "left", "steady"] },
]

export const speciesById = Object.fromEntries(fishSpecies.map((fish) => [fish.id, fish])) as Record<string, FishSpecies>
export const cueChoice: Record<FishingCue, FishingChoice> = { left: "ease", steady: "hold", right: "lift" }

export function deterministicCatch(region: FishingRegion, spot: string, seed: number): FishSpecies {
  const pool = fishSpecies.filter((fish) => fish.habitat.includes(region))
  const roll = Math.abs([...`${region}:${spot}:${seed}`].reduce((value, char) => Math.imul(value ^ char.charCodeAt(0), 16777619), 2166136261)) % 100
  const rarity: FishRarity = roll < 58 ? "common" : roll < 88 ? "uncommon" : "rare"
  const matching = pool.filter((fish) => fish.rarity === rarity)
  return matching[Math.abs(seed) % matching.length] ?? pool[0] ?? fishSpecies[0]!
}

export function regionalProgress(discovered: string[], region: FishingRegion) {
  const catalogue = fishSpecies.filter((fish) => fish.habitat.includes(region))
  return { found: catalogue.filter((fish) => discovered.includes(fish.id)).length, total: catalogue.length }
}
