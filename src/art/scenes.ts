import type { FishingRegion } from "../domain/fishing"
import type { RoomStyleId } from "../domain/homeLayout"
import { assetById, type Point } from "./Artwork"

export const fishingArtwork: Record<FishingRegion, string> = {
  aster_crown: "aster_crown_river_steps",
  willowmere: "willowmere_millpond",
  greenweald: "greenweald_mosslight_run",
  ironvale: "ironvale_stillstone_reservoir",
  saltmere: "saltmere_gullwatch_pier",
}

export function fishingFrame(region: FishingRegion) {
  return assetById.get(`fishing/${fishingArtwork[region]}`)!.frame as {
    actor: Point; rodOrigin: Point; rodTip: Point; water: readonly number[]; targets: Record<string, Point>
  }
}

export const interiorArtwork = ["starter_apartment", "garden_cottage", "family_home", "hilltop_villa", "aster_mansion"]
export const interiorKey = (tier: number, style: RoomStyleId) =>
  (interiorArtwork[tier] ?? interiorArtwork[0]) + (style === "sunlit" ? "" : `_${style}`)

export const furnitureId = (key: string) => assetById.has(`premium/${key}`) ? `premium/${key}` : `possessions/${key}`
