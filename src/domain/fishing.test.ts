import { describe, expect, it } from "vitest"
import { cueChoice, deterministicCatch, fishSpecies, fishingLocations, regionalProgress } from "./fishing"

describe("fishing rules", () => {
  it("provides distinct regional locations and a complete catalogue", () => {
    expect(Object.keys(fishingLocations)).toHaveLength(5)
    expect(fishSpecies).toHaveLength(15)
    expect(new Set(fishSpecies.map((fish) => fish.id)).size).toBe(15)
    expect(fishSpecies.every((fish) => fish.habitat.length > 0 && fish.pattern.length >= 2)).toBe(true)
  })

  it("selects deterministic catches only from the current habitat", () => {
    for (let seed = 0; seed < 100; seed += 1) {
      const fish = deterministicCatch("greenweald", "pool", seed)
      expect(fish.habitat).toContain("greenweald")
      expect(deterministicCatch("greenweald", "pool", seed).id).toBe(fish.id)
    }
  })

  it("maps every visible cue to one accessible decision", () => {
    expect(cueChoice).toEqual({ left: "ease", steady: "hold", right: "lift" })
  })

  it("counts discovery independently from ownership", () => {
    expect(regionalProgress(["crown_dace"], "aster_crown")).toEqual({ found: 1, total: 3 })
  })
})
