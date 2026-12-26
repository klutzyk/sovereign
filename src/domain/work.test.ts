import { describe, expect, it } from "vitest"
import { assessWork } from "./work"

describe("workplace decision previews", () => {
  it("trades field care for harvest output within four effort", () => {
    expect(assessWork("farm", [3, 1, 0])).toEqual({ craft: 2, pace: 6 })
    expect(assessWork("farm", [1, 2, 1])).toEqual({ craft: 7, pace: 2 })
    expect(assessWork("farm", [2, 2, 1])).toBeNull()
    expect(assessWork("farm", [1, 1, 2])).toBeNull()
    expect(assessWork("farm", [1, 1, 2], true)).toEqual({ craft: 8, pace: 2 })
  })

  it("makes bench order matter and gates fine joinery", () => {
    expect(assessWork("wood", [0, 1, 2])).toEqual({ craft: 6, pace: 6 })
    expect(assessWork("wood", [1, 0, 2])).toEqual({ craft: 4, pace: 8 })
    expect(assessWork("wood", [0, 0, 2])).toBeNull()
    expect(assessWork("wood", [0, 3, 2])).toBeNull()
    expect(assessWork("wood", [0, 3, 2], true)).toEqual({ craft: 9, pace: 6 })
  })

  it("constrains shelf and wrapping stock and changes the skill mix", () => {
    expect(assessWork("retail", [2, 1, 1])).toEqual({ craft: 6, pace: 4 })
    expect(assessWork("retail", [1, 2, 0])).toEqual({ craft: 2, pace: 7 })
    expect(assessWork("retail", [2, 2, 0])).toBeNull()
    expect(assessWork("retail", [0, 0, 0])).toBeNull()
  })
})
