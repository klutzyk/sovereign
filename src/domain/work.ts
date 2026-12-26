export type Profession = "farm" | "wood" | "retail"
export type WorkPlan = [number, number, number]

export const professions = {
  farm: { name: "Field crew", craft: "Crop care", pace: "Harvesting", advanced: "Seed trial" },
  wood: { name: "Joinery bench", craft: "Joinery", pace: "Bench efficiency", advanced: "Fine joinery" },
  retail: { name: "Market counter", craft: "Order care", pace: "Stock handling", advanced: "Reserve packing" },
} satisfies Record<Profession, Record<string, string>>

export function assessWork(profession: Profession, [first, second, third]: WorkPlan, advanced = false) {
  const values = [first, second, third]
  if (!values.every((value) => Number.isInteger(value) && value >= 0 && value <= 3)) return null
  if (profession === "farm") {
    if (first + second + third !== 4 || third > (advanced ? 2 : 1)) return null
    return { craft: second * 2 + third * 3, pace: first * 2 }
  }
  if (profession === "wood") {
    if (new Set(values).size !== 3 || (!advanced && values.includes(3))) return null
    const craft = (third === 2 ? 4 : 1) + (first === 0 ? 2 : 0) + (values.includes(3) ? 3 : 0)
    const pace = first === 1 ? 8 : first === 0 ? 6 : 4
    return { craft, pace }
  }
  if (first > 2 || second > 2 || first + second > 3 || first + second === 0 || third > (advanced ? 2 : 1) || third > first + second) return null
  return { craft: first * 2 + third * 2, pace: second * 2 + first + second - third }
}
