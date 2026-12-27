import { assessWork, type Profession, type WorkPlan } from "./work"
import { legacyPlacement, placementError, roomStyles, type FurniturePlacement, type RoomStyleId } from "./homeLayout"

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
export type PreviewItem = "plant" | "bed" | "print" | "lamp" | "chair" | "rug" | "table" | "sofa"

export type PreviewState = {
  version: 1
  name: string
  biography: string
  aspiration: PreviewAspiration
  avatar: PreviewAvatar
  balanceCents: number
  job: PreviewJob | null
  worked: boolean
  workPlan?: WorkPlan
  ownedItems: PreviewItem[]
  furnishedItem: PreviewItem | null
  roomPlacements: FurniturePlacement[]
  roomStyle: RoomStyleId
  discovered: boolean
  fishingDiscovered: string[]
  fishingKept: string[]
  skipped: boolean
}
export type CharacterPreferences = Pick<PreviewState, "name" | "biography" | "aspiration" | "avatar">

export function characterPreferences(state: PreviewState): CharacterPreferences {
  return { name: state.name, biography: state.biography, aspiration: state.aspiration, avatar: { ...state.avatar } }
}
export const previewJobs: Record<PreviewJob, { name: string; role: string; wageCents: number; note: string }> = {
  gardens: { name: "Willowmere Gardens", role: "Garden hand", wageCents: 6500, note: "A practical start close to food and the valley community." },
  workshop: { name: "Greenweald Workshop", role: "Furniture apprentice", wageCents: 8500, note: "Better pay and a first look at how player-made goods begin." },
  library: { name: "Aster Practice Market", role: "Counter assistant", wageCents: 7500, note: "Pack practice orders at the capital's training counter." },
}
export const previewProfessions: Record<PreviewJob, Profession> = { gardens: "farm", workshop: "wood", library: "retail" }

export const previewItems: Record<PreviewItem, { name: string; priceCents: number; slot: string; assetId: string }> = {
  plant: { name: "Window plant", priceCents: 2500, slot: "plant", assetId: "window_plant" },
  bed: { name: "Patchwork bed", priceCents: 3500, slot: "bed", assetId: "patchwork" },
  print: { name: "Aster town print", priceCents: 4200, slot: "wall", assetId: "town_print" },
  lamp: { name: "Reading lamp", priceCents: 1800, slot: "lighting", assetId: "amber_lamp" },
  chair: { name: "Oak dining chair", priceCents: 4800, slot: "table", assetId: "oak_chair" },
  rug: { name: "Willow Valley rug", priceCents: 5600, slot: "display", assetId: "woven_rug" },
  table: { name: "Pine table", priceCents: 6500, slot: "table", assetId: "pine_table" },
  sofa: { name: "Fern green sofa", priceCents: 12000, slot: "sofa", assetId: "green_sofa" },
}

export function previewRoom(state: PreviewState): FurniturePlacement[] {
  if (state.roomPlacements.length || !state.furnishedItem) return state.roomPlacements
  const item = previewItems[state.furnishedItem]
  return item ? [legacyPlacement(state.furnishedItem, item.assetId, item.slot)] : []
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
  roomPlacements: [],
  roomStyle: "sunlit",
  discovered: false,
  fishingDiscovered: [],
  fishingKept: [],
  skipped: false,
})

export type PreviewAction =
  | { type: "identity"; name: string; biography: string; aspiration: PreviewAspiration; avatar: PreviewAvatar }
  | { type: "job"; job: PreviewJob }
  | { type: "work"; plan: WorkPlan }
  | { type: "buy"; item: PreviewItem }
  | { type: "save_room"; placements: FurniturePlacement[]; style: RoomStyleId }
  | { type: "discover" }
  | { type: "fish"; speciesId: string; keep: boolean }
  | { type: "skip" }
  | { type: "reset" }

export function applyPreviewAction(state: PreviewState, action: PreviewAction): PreviewState {
  if (action.type === "reset") return initialPreviewState()
  if (action.type === "identity") return { ...state, name: action.name.trim().slice(0, 32), biography: action.biography.trim().slice(0, 180), aspiration: action.aspiration, avatar: action.avatar }
  if (action.type === "job") return state.worked ? state : { ...state, job: action.job }
  if (action.type === "work") {
    if (!state.job || state.worked || !assessWork(previewProfessions[state.job], action.plan)) return state
    const gross = previewJobs[state.job].wageCents
    const tax = Math.ceil(gross * 1200 / 10000)
    return { ...state, worked: true, workPlan: action.plan, balanceCents: state.balanceCents + gross - tax }
  }
  if (action.type === "buy") {
    const item = previewItems[action.item]
    if (!state.worked || state.ownedItems.includes(action.item) || state.balanceCents < item.priceCents) return state
    return { ...state, balanceCents: state.balanceCents - item.priceCents, ownedItems: [...state.ownedItems, action.item] }
  }
  if (action.type === "save_room") {
    if (!roomStyles.includes(action.style)) return state
    const verified: FurniturePlacement[] = []
    for (const item of action.placements) {
      const id = item.instanceId as PreviewItem
      if (!state.ownedItems.includes(id) || previewItems[id]?.assetId !== item.assetId ||
          verified.some((other) => other.instanceId === id) || placementError(item, verified)) return state
      verified.push({ ...item })
    }
    return { ...state, roomPlacements: verified, roomStyle: action.style, furnishedItem: (verified[0]?.instanceId as PreviewItem | undefined) ?? null }
  }
  if (action.type === "discover") return { ...state, discovered: true }
  if (action.type === "fish") return {
    ...state,
    fishingDiscovered: state.fishingDiscovered.includes(action.speciesId) ? state.fishingDiscovered : [...state.fishingDiscovered, action.speciesId],
    fishingKept: action.keep && !state.fishingKept.includes(action.speciesId) ? [...state.fishingKept, action.speciesId] : state.fishingKept,
  }
  if (action.type === "skip") return { ...state, skipped: true }
  return state
}
