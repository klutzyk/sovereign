import { describe, expect, it } from "vitest"
import { applyPreviewAction, characterPreferences, initialPreviewState, previewItems, previewJobs, previewRoom } from "./preview"

describe("guided preview", () => {
  it("settles a shift once using integer cents", () => {
    const employed = applyPreviewAction(initialPreviewState(), { type: "job", job: "workshop" })
    const paid = applyPreviewAction(employed, { type: "work", plan: [0, 1, 2] })
    expect(paid.balanceCents).toBe(300000 + previewJobs.workshop.wageCents - 1020)
    expect(applyPreviewAction(paid, { type: "work", plan: [0, 1, 2] })).toEqual(paid)
  })

  it("requires earnings before a purchase and ownership before furnishing", () => {
    const start = initialPreviewState()
    expect(applyPreviewAction(start, { type: "buy", item: "plant" })).toEqual(start)
    const place = { instanceId: "plant", assetId: "window_plant", x: 3, y: 4 }
    const save = { type: "save_room", style: "sage", placements: [place] } as const
    expect(applyPreviewAction(start, { ...save, placements: [place] })).toBe(start)
    const paid = applyPreviewAction(applyPreviewAction(start, { type: "job", job: "gardens" }), { type: "work", plan: [3, 1, 0] })
    const bought = applyPreviewAction(paid, { type: "buy", item: "plant" })
    expect(bought.balanceCents).toBe(paid.balanceCents - previewItems.plant.priceCents)
    const styled = applyPreviewAction(bought, { ...save, placements: [place] })
    expect(styled.roomPlacements).toEqual([place])
    expect(styled.roomStyle).toBe("sage")
    expect(styled.balanceCents).toBe(bought.balanceCents)
    expect(applyPreviewAction(bought, { ...save, placements: [place, place] })).toBe(bought)
    expect(applyPreviewAction(bought, { ...save, placements: [{ ...place, assetId: "green_sofa" }] })).toBe(bought)
    expect(applyPreviewAction(bought, { ...save, placements: [{ ...place, x: 11 }] })).toBe(bought)
    const emptied = applyPreviewAction(styled, { ...save, placements: [] })
    expect(emptied.ownedItems).toEqual(["plant"])
    expect(previewRoom(emptied)).toEqual([])
    expect(Object.keys(characterPreferences(styled)).sort()).toEqual(["aspiration", "avatar", "biography", "name"])
  })

  it("projects a previously furnished preview into the grid", () => {
    const legacy = { ...initialPreviewState(), furnishedItem: "print" as const }
    expect(previewRoom(legacy)).toEqual([{ instanceId: "print", assetId: "town_print", x: 5, y: 0 }])
  })

  it("keeps preview fishing discovery separate from ownership and money", () => {
    const start = initialPreviewState()
    const released = applyPreviewAction(start, { type: "fish", speciesId: "crown_dace", keep: false })
    expect(released.fishingDiscovered).toEqual(["crown_dace"])
    expect(released.fishingKept).toEqual([])
    expect(released.balanceCents).toBe(start.balanceCents)
    const kept = applyPreviewAction(released, { type: "fish", speciesId: "crown_dace", keep: true })
    expect(kept.fishingDiscovered).toEqual(["crown_dace"])
    expect(kept.fishingKept).toEqual(["crown_dace"])
    expect(applyPreviewAction(kept, { type: "fish", speciesId: "crown_dace", keep: true })).toEqual(kept)
  })
})
