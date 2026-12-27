export const roomStyles = ["sunlit", "sage", "harbour", "plum"] as const
export type RoomStyleId = typeof roomStyles[number]
export type FurniturePlacement = { instanceId: string; assetId: string; x: number; y: number }
export type Footprint = { width: number; depth: number; wall?: boolean }

// Client footprints pair visual keys with the server's item-specific rules.
export const footprints: Record<string, Footprint> = {
  patchwork: { width: 4, depth: 2 },
  amber_lamp: { width: 1, depth: 1 },
  pine_table: { width: 3, depth: 2 },
  green_sofa: { width: 4, depth: 2 },
  window_plant: { width: 2, depth: 1 },
  town_print: { width: 3, depth: 1, wall: true },
  river_stone: { width: 1, depth: 1 },
  meridian_watch: { width: 1, depth: 1 },
  larkspur_brooch: { width: 1, depth: 1 },
  silverrun_canvas: { width: 4, depth: 1, wall: true },
  foundry_compass: { width: 1, depth: 1 },
  ball_programme: { width: 1, depth: 1 },
  solstice_cabinet: { width: 3, depth: 1 },
  harbour_glass: { width: 1, depth: 1 },
  oak_chair: { width: 2, depth: 1 },
  woven_rug: { width: 4, depth: 2 },
  civic_bookshelf: { width: 3, depth: 1 },
  copper_pendant: { width: 2, depth: 1, wall: true },
  linen_settee: { width: 3, depth: 2 },
  painted_sideboard: { width: 3, depth: 1 },
  clay_vase: { width: 1, depth: 1 },
  valley_tapestry: { width: 3, depth: 1, wall: true },
}

export const roomTier = (architecture: string) => Math.max(0, ["apartment", "cottage", "family", "villa", "mansion"].indexOf(architecture))
export const roomBounds = (tier = 0) => ({
  columns: tier >= 3 ? 14 : tier >= 1 ? 13 : 12,
  rows: tier >= 2 ? 9 : 8,
  capacity: tier >= 4 ? 18 : tier >= 2 ? 14 : tier >= 1 ? 11 : 9,
})

export function placementError(candidate: FurniturePlacement, placements: FurniturePlacement[], tier = 0) {
  const { columns, rows, capacity } = roomBounds(tier)
  const { x, y, assetId, instanceId } = candidate
  const piece = footprints[assetId]
  if (!piece || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x + piece.width > columns ||
      (piece.wall ? y < 0 || y + piece.depth > 2 : y < 2 || y + piece.depth > rows)) {
    return "This piece needs more room on its wall or floor."
  }
  const others = placements.filter((other) => other.instanceId !== instanceId)
  if (others.length >= capacity) return "This room is at capacity."
  if (others.some((other) => {
    const shape = footprints[other.assetId]
    return shape && !(other.assetId === "woven_rug" || assetId === "woven_rug") &&
      x < other.x + shape.width && x + piece.width > other.x && y < other.y + shape.depth && y + piece.depth > other.y
  })) return "Another piece occupies that space."
  return null
}

export function legacyPlacement(instanceId: string, assetId: string, slot: string): FurniturePlacement {
  const positions: Record<string, [number, number]> = {
    bed: [0, 5], sofa: [4, 5], table: [8, 5], lighting: [11, 3], wall: [5, 0], plant: [8, 3], display: [1, 3],
  }
  const [x, y] = positions[slot] ?? [3, 3]
  return { instanceId, assetId, x, y }
}
