import { describe, expect, it } from "vitest"
import { ambitionProgress, nextAmbitionMilestones, type AmbitionFacts } from "./ambitions"

const facts: AmbitionFacts = { hasJob: true, shifts: 5, possessions: 2, placedItems: 1, regionsVisited: 2, fishDiscovered: 1, friends: 0, ownsUpgradedHome: false, ownsBusiness: false, completedCollections: 0, reputation: 0 }

describe("personal ambitions", () => {
  it("derives progress from gameplay facts without XP or currency rewards", () => {
    const progress = ambitionProgress("business", facts)
    expect(progress.milestones.map((item) => item.complete)).toEqual([true, true, false, false])
    expect(nextAmbitionMilestones(progress).map((item) => item.code)).toEqual(["business_open", "business_established"])
  })

  it("changes paths without mutating the underlying facts", () => {
    expect(ambitionProgress("home", facts).milestones[1]?.complete).toBe(true)
    expect(ambitionProgress("explore", facts).milestones[0]?.complete).toBe(true)
    expect(facts.shifts).toBe(5)
  })
})
