export type PreviewAspiration = "home" | "business" | "explore" | "friends" | "collect" | "influence"
export type PreviewAvatar = {
  skin: "light" | "warm" | "deep" | "dark"
  hair: "crop" | "waves" | "coils" | "bob"
  hairColour: "umber" | "black" | "copper" | "silver"
  facial: "soft" | "bright" | "freckled" | "serene"
  outfit: "teal" | "gold" | "red" | "blue"
  background: "sun" | "sky" | "leaf" | "lilac"
  accessory: "none" | "glasses" | "scarf"
}
export type PreviewJob = "gardens" | "workshop" | "library"
export type PreviewItem = "plant" | "bed" | "print"

export type PreviewState = {
  version: 1
  name: string
  biography: string
  aspiration: PreviewAspiration
  avatar: PreviewAvatar
  balanceCents: number
  job: PreviewJob | null
  worked: boolean
  ownedItems: PreviewItem[]
  furnishedItem: PreviewItem | null
  discovered: boolean
  skipped: boolean
}
export const previewJobs: Record<PreviewJob, { name: string; role: string; wageCents: number; note: string }> = {
  gardens: { name: "Willowmere Gardens", role: "Garden hand", wageCents: 6500, note: "A practical start close to food and the valley community." },
  workshop: { name: "Greenweald Workshop", role: "Furniture apprentice", wageCents: 8500, note: "Better pay and a first look at how player-made goods begin." },
  library: { name: "Aster Library", role: "Library assistant", wageCents: 7500, note: "A civic role near exhibitions, discussions and the capital." },
}

export const previewItems: Record<PreviewItem, { name: string; priceCents: number; slot: string }> = {
  plant: { name: "Window plant", priceCents: 2500, slot: "window" },
  bed: { name: "Patchwork bed", priceCents: 3500, slot: "bed" },
  print: { name: "Aster town print", priceCents: 9000, slot: "wall" },
}

export const initialPreviewState = (): PreviewState => ({
  version: 1,
  name: "",
  biography: "",
  aspiration: "home",
  avatar: { skin: "warm", hair: "waves", hairColour: "umber", facial: "soft", outfit: "teal", background: "sun", accessory: "none" },
  balanceCents: 300000,
  job: null,
  worked: false,
  ownedItems: [],
  furnishedItem: null,
  discovered: false,
  skipped: false,
})

export type PreviewAction =
  | { type: "identity"; name: string; biography: string; aspiration: PreviewAspiration; avatar: PreviewAvatar }
  | { type: "job"; job: PreviewJob }
  | { type: "work" }
  | { type: "buy"; item: PreviewItem }
  | { type: "furnish"; item: PreviewItem }
  | { type: "discover" }
  | { type: "skip" }
  | { type: "reset" }

export function applyPreviewAction(state: PreviewState, action: PreviewAction): PreviewState {
  if (action.type === "reset") return initialPreviewState()
  if (action.type === "identity") return { ...state, name: action.name.trim().slice(0, 32), biography: action.biography.trim().slice(0, 180), aspiration: action.aspiration, avatar: action.avatar }
  if (action.type === "job") return { ...state, job: action.job }
  if (action.type === "work") {
    if (!state.job || state.worked) return state
    const gross = previewJobs[state.job].wageCents
    const tax = Math.floor(gross * 1200 / 10000)
    return { ...state, worked: true, balanceCents: state.balanceCents + gross - tax }
  }
  if (action.type === "buy") {
    const item = previewItems[action.item]
    if (!state.worked || state.ownedItems.includes(action.item) || state.balanceCents < item.priceCents) return state
    return { ...state, balanceCents: state.balanceCents - item.priceCents, ownedItems: [...state.ownedItems, action.item] }
  }
  if (action.type === "furnish") {
    if (!state.ownedItems.includes(action.item)) return state
    return { ...state, furnishedItem: action.item }
  }
  if (action.type === "discover") return { ...state, discovered: true }
  if (action.type === "skip") return { ...state, skipped: true }
  return state
}
