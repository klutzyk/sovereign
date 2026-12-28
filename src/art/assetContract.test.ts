import { describe, expect, it } from "vitest"
import { fishSpecies, fishingLocations, type FishingRegion } from "../domain/fishing"
import { footprints, roomBounds, roomStyles } from "../domain/homeLayout"
import { assetById, assets } from "./Artwork"
import { fishingArtwork, fishingFrame, furnitureId, interiorKey } from "./scenes"

describe("art contract", () => {
  it("identifies each delivery by a unique safe local path and matching aspect", () => {
    expect(assetById.size).toBe(assets.length)
    for (const asset of assets) {
      expect(asset.id).toMatch(/^[a-z_]+\/[a-z0-9_]+$/)
      expect(asset.file).toMatch(/^[a-z_]+\/[a-z0-9_]+\.(webp|png)$/)
      const [width, height] = asset.aspect.split(":").map(Number)
      expect(asset.width * height!).toBe(asset.height * width!)
      expect(asset.anchor.every((coordinate) => coordinate >= 0 && coordinate <= 1)).toBe(true)
    }
  })

  it("keeps all species and cast targets replaceable behind their existing keys", () => {
    for (const fish of fishSpecies) expect(assetById.get("fish/" + fish.id)?.alpha).toBe(true)
    for (const region of Object.keys(fishingLocations) as FishingRegion[]) {
      expect(assetById.get("fishing/" + fishingArtwork[region])?.aspect).toBe("16:9")
      const { targets } = fishingFrame(region)
      expect(targets).toEqual(Object.fromEntries(fishingLocations[region].spots.map((spot) => [spot.id, [spot.x / 100, spot.y / 100]])))
    }
  })

  it("documents authority-side footprints and every finish without changing placement geometry", () => {
    for (const [key, footprint] of Object.entries(footprints)) {
      expect(assetById.get(furnitureId(key))?.footprint).toEqual({
        width: footprint.width, depth: footprint.depth, plane: footprint.wall ? "wall" : "floor",
      })
    }
    for (const tier of [0, 1, 2, 3, 4]) {
      for (const style of roomStyles) {
        const asset = assetById.get("interiors/" + interiorKey(tier, style))
        expect(asset?.frame).toMatchObject({ tier, finish: style, columns: roomBounds(tier).columns, rows: roomBounds(tier).rows })
      }
    }
  })
})
