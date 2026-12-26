import { describe, expect, it } from "vitest"
import { centsToSC, scToCents } from "./money"

describe("SC form conversion", () => {
  it("converts decimal crown strings to exact integer cents", () => {
    expect(scToCents("0.01")).toBe(1)
    expect(scToCents("12.5")).toBe(1250)
    expect(scToCents("250")).toBe(25000)
    expect(scToCents(centsToSC(987654))).toBe(987654)
  })

  it("rejects ambiguous, negative and over-precise values", () => {
    expect(scToCents("1.001")).toBeNull()
    expect(scToCents("-1")).toBeNull()
    expect(scToCents("1e3")).toBeNull()
    expect(scToCents("not money")).toBeNull()
  })
})
