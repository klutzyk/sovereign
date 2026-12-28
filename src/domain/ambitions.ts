import type { PreviewAspiration } from "./preview"

export type AmbitionDestination = "furnishings" | "decorate" | "properties" | "employment" | "businesses" | "travel" | "fishing" | "friends" | "people" | "collections" | "recognition"

export type AmbitionMilestone = {
  code: string
  title: string
  detail: string
  complete: boolean
  target: AmbitionDestination
}

export type AmbitionProgress = {
  title: string
  summary: string
  milestones: AmbitionMilestone[]
}

export type AmbitionFacts = {
  hasJob: boolean
  shifts: number
  possessions: number
  placedItems: number
  regionsVisited: number
  fishDiscovered: number
  friends: number
  ownsUpgradedHome: boolean
  ownsBusiness: boolean
  completedCollections: number
  reputation: number
}

const milestone = (code: string, title: string, detail: string, complete: boolean, target: AmbitionMilestone["target"]): AmbitionMilestone =>
  ({ code, title, detail, complete, target })

export function ambitionProgress(aspiration: PreviewAspiration, facts: AmbitionFacts): AmbitionProgress {
  const paths: Record<PreviewAspiration, AmbitionProgress> = {
    home: {
      title: "Create a comfortable home",
      summary: "Choose possessions, arrange a room, then work toward a distinctive home of your own.",
      milestones: [
        milestone("home_first_piece", "Choose something personal", "Own your first furnishing or decoration.", facts.possessions >= 1, "furnishings"),
        milestone("home_first_room", "Make the room yours", "Place at least one owned piece in your residence.", facts.placedItems >= 1, "decorate"),
        milestone("home_layered_room", "Build a lived-in room", "Arrange three owned pieces together.", facts.placedItems >= 3, "decorate"),
        milestone("home_upgrade", "Move beyond the starter apartment", "Own or rent an upgraded residence.", facts.ownsUpgradedHome, "properties"),
      ],
    },
    business: {
      title: "Build a successful enterprise",
      summary: "Learn how Aster works, save deliberately, then open a business that serves real citizens.",
      milestones: [
        milestone("business_job", "Learn from an employer", "Take a genuine employment contract.", facts.hasJob, "employment"),
        milestone("business_practice", "Build practical experience", "Complete five paid shifts.", facts.shifts >= 5, "employment"),
        milestone("business_open", "Open your first enterprise", "Register a player-owned business.", facts.ownsBusiness, "businesses"),
        milestone("business_established", "Become established", "Own an enterprise and complete fifteen shifts.", facts.ownsBusiness && facts.shifts >= 15, facts.ownsBusiness ? "employment" : "businesses"),
      ],
    },
    explore: {
      title: "Explore every region",
      summary: "Travel with purpose and discover the waters, trades and character of all five regions.",
      milestones: [
        milestone("explore_first", "Take a first outing", "Visit a place beyond your starting region.", facts.regionsVisited >= 2, "travel"),
        milestone("explore_three", "Know the nation", "Visit three distinct regions.", facts.regionsVisited >= 3, "travel"),
        milestone("explore_fish", "Discover regional wildlife", "Record three fish species in your journal.", facts.fishDiscovered >= 3, "fishing"),
        milestone("explore_all", "See all of Aster", "Visit all five regions.", facts.regionsVisited >= 5, "travel"),
      ],
    },
    friends: {
      title: "Become part of the community",
      summary: "Meet genuine citizens, build mutual friendships and share the life you are creating.",
      milestones: [
        milestone("friends_profile", "Show who you are", "Own one possession that can be part of your public story.", facts.possessions >= 1, "furnishings"),
        milestone("friends_first", "Make a friend", "Form your first mutual friendship.", facts.friends >= 1, "friends"),
        milestone("friends_circle", "Build a small circle", "Form three mutual friendships.", facts.friends >= 3, "friends"),
        milestone("friends_home", "Welcome people into your life", "Create a furnished room and a circle of friends.", facts.placedItems >= 3 && facts.friends >= 3, facts.friends >= 3 ? "decorate" : "friends"),
      ],
    },
    collect: {
      title: "Build a remarkable collection",
      summary: "Start with things you love, discover rarities, and complete ownership-backed sets.",
      milestones: [
        milestone("collect_first", "Find a first treasure", "Own your first possession.", facts.possessions >= 1, "furnishings"),
        milestone("collect_five", "Curate a collection", "Own five distinct possessions.", facts.possessions >= 5, "furnishings"),
        milestone("collect_naturalist", "Keep a field journal", "Discover five fish species.", facts.fishDiscovered >= 5, "fishing"),
        milestone("collect_set", "Complete a named set", "Own every item in one limited collection.", facts.completedCollections >= 1, "collections"),
      ],
    },
    influence: {
      title: "Become respected in Aster",
      summary: "Build a visible life through work, community and genuine contribution before seeking office.",
      milestones: [
        milestone("influence_work", "Build a public record", "Complete five paid shifts.", facts.shifts >= 5, "employment"),
        milestone("influence_people", "Know your neighbours", "Form three mutual friendships.", facts.friends >= 3, "friends"),
        milestone("influence_reputation", "Earn recognition", "Earn 10 reputation by taking part in work and civic life.", facts.reputation >= 10, "recognition"),
        milestone("influence_life", "Lead from a life well built", "Own an upgraded home or an enterprise.", facts.ownsUpgradedHome || facts.ownsBusiness, "properties"),
      ],
    },
  }
  return paths[aspiration]
}

export function nextAmbitionMilestones(progress: AmbitionProgress, count = 3) {
  const next = progress.milestones.filter((item) => !item.complete).slice(0, count)
  return next.length ? next : progress.milestones.slice(-Math.min(count, progress.milestones.length))
}
