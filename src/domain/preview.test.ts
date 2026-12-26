import { describe, expect, it } from "vitest"
import { applyPreviewAction, initialPreviewState, previewItems, previewJobs } from "./preview"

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
    expect(applyPreviewAction(start, { type: "furnish", item: "plant" })).toEqual(start)
    const paid = applyPreviewAction(applyPreviewAction(start, { type: "job", job: "gardens" }), { type: "work", plan: [3, 1, 0] })
    const bought = applyPreviewAction(paid, { type: "buy", item: "plant" })
    expect(bought.balanceCents).toBe(paid.balanceCents - previewItems.plant.priceCents)
    expect(applyPreviewAction(bought, { type: "furnish", item: "plant" }).furnishedItem).toBe("plant")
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
