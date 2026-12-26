export type ResourceKey = 'food' | 'wood' | 'stone' | 'iron'
export type DemoRegionCode = 'aster_crown' | 'willowmere' | 'greenweald' | 'ironvale' | 'saltmere'
export type Inventory = Record<ResourceKey, number>

export interface Citizen {
  id: string
  name: string
  initials: string
  title: string
  district: string
  balanceCents: number
  inventory: Inventory
  employerId: string | null
  occupation: string
  wellbeing: number
  reputation: number
  lastWorkedDay: number | null
  assets: Array<{ id: string; name: string; detail: string; valueCents: number }>
}

export interface Business {
  id: string
  name: string
  type: BusinessType
  ownerId: string
  ownerName: string
  employees: number
  vacancies: number
  wageCents: number
  cashCents: number
  inventory: Inventory
  output: ResourceKey
  outputPerHour: number
  input?: { resource: ResourceKey; quantity: number }
  operatingCostCents: number
  plotId: string
}

export type BusinessType = 'farm' | 'timber' | 'quarry' | 'ironworks'

export interface MarketQuote {
  resource: ResourceKey
  name: string
  icon: string
  priceCents: number
  stock: number
  changePercent: number
  description: string
}

export interface Transaction {
  id: string
  at: string
  label: string
  category: 'market' | 'wage' | 'tax' | 'business' | 'property' | 'travel'
  amountCents: number
  balanceAfterCents: number
}

export interface Candidate {
  id: string
  name: string
  initials: string
  party: string
  color: string
  platform: string
  support: number
  votes: number
}

export interface Policy {
  id: string
  title: string
  sponsor: string
  summary: string
  status: 'Debate' | 'Voting' | 'Enacted'
  support: number
  closesIn: string
}

export interface NewsItem {
  id: string
  at: string
  category: 'Economy' | 'Government' | 'Society' | 'World'
  headline: string
  body: string
  tone: 'gold' | 'green' | 'red' | 'blue'
}

export type Terrain = 'farmland' | 'residential' | 'industrial' | 'forest' | 'mountain' | 'river' | 'wildland'

export interface LandPlot {
  id: string
  name: string
  terrain: Terrain
  x: number
  y: number
  points: string
  owner: string | null
  priceCents: number
  resource: ResourceKey | null
  yield: number
}

export interface GameState {
  demoCurrentRegion?: DemoRegionCode
  seed: number
  currentTime: string
  elapsedHours: number
  day: number
  player: Citizen
  businesses: Business[]
  market: Record<ResourceKey, MarketQuote>
  exchangeCashCents: number
  treasuryCents: number
  incomeTaxRate: number
  corporateTaxRate: number
  transactions: Transaction[]
  candidates: Candidate[]
  policies: Policy[]
  news: NewsItem[]
  plots: LandPlot[]
  votedCandidateId: string | null
  votedPolicyIds: string[]
  notices: string[]
}

export interface ActionResult {
  state: GameState
  message: string
}
