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
    </div>
  )
}
