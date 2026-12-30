import { AppearanceLayers } from "./art/Artwork"
import type { PreviewAvatar } from "./domain/preview"

export const avatarOptions = {
  skin: ["light", "warm", "deep", "dark"],
  hair: ["crop", "waves", "coils", "bob"],
  hairColour: ["umber", "black", "copper", "silver"],
  facial: ["soft", "bright", "freckled", "serene"],
  outfit: ["teal", "gold", "red", "blue"],
  background: ["sun", "sky", "leaf", "lilac"],
  accessory: ["none", "glasses", "scarf"],
} as const

export function CitizenAvatar({ avatar, name = "Your citizen", compact = false }: { avatar: PreviewAvatar; name?: string; compact?: boolean }) {
  return (
    <div
      className={`citizen-avatar avatar-bg-${avatar.background} avatar-skin-${avatar.skin} avatar-hair-${avatar.hair} avatar-hair-colour-${avatar.hairColour} avatar-face-${avatar.facial} avatar-outfit-${avatar.outfit} avatar-accessory-${avatar.accessory} ${compact ? "compact" : ""}`}
      role="img"
      aria-label={`${name}, with ${avatar.hair} hair and a ${avatar.outfit} outfit`}
    >
      <AppearanceLayers ids={appearanceAssetIds(avatar, "portrait")} fallback={<>
      <span className="avatar-halo" />
      <span className="avatar-body" />
      <span className="avatar-neck" />
      <span className="avatar-head">
        <i className="avatar-ear avatar-ear-left" />
        <i className="avatar-ear avatar-ear-right" />
        <i className="avatar-eye avatar-eye-left" />
        <i className="avatar-eye avatar-eye-right" />
        <i className="avatar-nose" />
        <i className="avatar-mouth" />
        <i className="avatar-freckles" />
        <i className="avatar-glasses" />
      </span>
      <span className="avatar-hair" />
      <span className="avatar-scarf" />
      </>} />
    </div>
  )
}

export function appearanceAssetIds(avatar: PreviewAvatar, pose: "portrait" | "angler") {
  const layers = [
    "characters/" + pose + "_skin_" + avatar.skin,
    "clothing/" + pose + "_outfit_" + avatar.outfit,
    "characters/" + pose + "_facial_" + avatar.facial,
    "characters/" + pose + "_hair_" + avatar.hair + "_" + avatar.hairColour,
  ]
  if (pose === "portrait") layers.unshift("characters/portrait_background_" + avatar.background)
  if (avatar.accessory !== "none") layers.push("characters/" + pose + "_accessory_" + avatar.accessory)
  return layers
}

export function AnglerArtwork({ avatar, name }: { avatar: PreviewAvatar; name: string }) {
  return <div className="angler-avatar" role="img" aria-label={name}>
    <AppearanceLayers ids={appearanceAssetIds(avatar, "angler")} fallback={<CitizenAvatar avatar={avatar} name={name} compact />} />
  </div>
}
