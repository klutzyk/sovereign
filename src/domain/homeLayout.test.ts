import { describe, expect, it } from "vitest"
import { placementError, roomBounds } from "./homeLayout"

describe("room geometry", () => {
  const bed = { instanceId: "bed", assetId: "patchwork", x: 1, y: 4 }

  it("leaves space for furnishings in every housing tier", () => {
    expect(roomBounds(0)).toEqual({ columns: 12, rows: 8, capacity: 9 })
    expect(roomBounds(4)).toEqual({ columns: 14, rows: 9, capacity: 18 })
    expect(placementError({ ...bed, x: 9 }, [], 0)).toBeTruthy()
    expect(placementError({ ...bed, x: 9 }, [], 4)).toBeNull()
  })

  it("separates wall and floor surfaces and lets furniture sit on a rug", () => {
    const lamp = { instanceId: "lamp", assetId: "amber_lamp", x: 1, y: 4 }
    expect(placementError(lamp, [bed])).toMatch(/occupies/)
    expect(placementError({ ...lamp, y: 1 }, [])).toMatch(/wall or floor/)
    expect(placementError({ ...lamp, assetId: "town_print", y: 0 }, [bed])).toBeNull()
    expect(placementError({ ...bed, instanceId: "rug", assetId: "woven_rug" }, [bed])).toBeNull()
    expect(placementError({ ...bed, x: 2 }, [bed])).toBeNull()
  })
})
