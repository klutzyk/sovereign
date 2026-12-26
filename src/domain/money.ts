export function scToCents(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string") return null
  const normalized = value.trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null
  const [crowns, fraction = ""] = normalized.split(".")
  const cents = Number(crowns) * 100 + Number(fraction.padEnd(2, "0"))
  return Number.isSafeInteger(cents) ? cents : null
}

export function centsToSC(cents: number): string {
  return (cents / 100).toFixed(2)
}
