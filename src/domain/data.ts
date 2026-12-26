import type { Business, BusinessType, DemoRegionCode, GameState, Inventory, LandPlot, ResourceKey, Terrain } from './types'

export const demoRegions: Record<DemoRegionCode, { name: string; identity: string; fareCents: number }> = {
  aster_crown: { name: 'Aster Crown', identity: 'Civic services and national trade', fareCents: 0 },
  willowmere: { name: 'Willowmere', identity: 'Farmland and agricultural supply', fareCents: 800 },
  greenweald: { name: 'Greenweald', identity: 'Forestry and furniture', fareCents: 900 },
  ironvale: { name: 'Ironvale', identity: 'Quarrying and industry', fareCents: 1000 },
  saltmere: { name: 'Saltmere Coast', identity: 'Harbour trade and freight', fareCents: 1100 },
}

export function demoCoachFare(origin: DemoRegionCode, destination: DemoRegionCode): number | null {
  if (origin === destination || (origin !== 'aster_crown' && destination !== 'aster_crown')) return null
  return demoRegions[origin === 'aster_crown' ? destination : origin].fareCents
}

export const emptyInventory = (): Inventory => ({ food: 0, wood: 0, stone: 0, iron: 0 })

const mulberry32 = (seed: number) => {
  let value = seed
  return () => {
    value |= 0
    value = (value + 0x6d2b79f5) | 0
    let next = Math.imul(value ^ (value >>> 15), 1 | value)
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296
  }
}

const terrainOrder: Terrain[] = [
  'farmland', 'forest', 'residential', 'wildland', 'industrial',
  'farmland', 'mountain', 'forest', 'wildland', 'river',
  'residential', 'farmland', 'industrial', 'forest', 'mountain',
  'wildland', 'farmland', 'river', 'forest', 'wildland',
]

const terrainResource: Partial<Record<Terrain, ResourceKey>> = {
  farmland: 'food', forest: 'wood', mountain: 'stone', industrial: 'iron',
}

export function generatePlots(seed: number): LandPlot[] {
  const random = mulberry32(seed)
  const names = ['Amber Fields', 'Northwood', 'Crown Ward', 'Dawn March', 'Foundry Row', 'Miller Reach', 'Greyspine', 'Foxglove', 'South Commons', 'Silverrun', 'Old Quarter', 'Harvest Vale', 'Ironbank', 'Pine Hollow', 'High Crag', 'Westmere', 'Sunfield', 'Rivergate', 'Mosswood', 'Frontier']
  return terrainOrder.map((terrain, index) => {
    const column = index % 5
    const row = Math.floor(index / 5)
    const x = column * 20 + (row % 2) * 2
    const y = row * 25
    const jitter = () => Math.round((random() - 0.5) * 5)
    const points = `${x + jitter()},${y + jitter()} ${x + 19 + jitter()},${y + jitter()} ${x + 19 + jitter()},${y + 23 + jitter()} ${x + jitter()},${y + 23 + jitter()}`
    return {
      id: `plot-${index + 1}`,
      name: names[index] ?? `Territory ${index + 1}`,
      terrain,
      x,
      y,
      points,
      owner: index === 10 ? 'The Republic' : index === 7 ? 'Northwood Timber Co.' : null,
      priceCents: 480000 + Math.floor(random() * 520000),
      resource: terrainResource[terrain] ?? null,
      yield: 70 + Math.floor(random() * 50),
    }
  })
}

const businessDefaults: Record<BusinessType, Omit<Business, 'id' | 'name' | 'ownerId' | 'ownerName' | 'plotId'>> = {
  farm: { type: 'farm', employees: 8, vacancies: 2, wageCents: 1825, cashCents: 2300000, inventory: { ...emptyInventory(), food: 18 }, output: 'food', outputPerHour: 3, operatingCostCents: 115 },
  timber: { type: 'timber', employees: 6, vacancies: 1, wageCents: 2100, cashCents: 1850000, inventory: { ...emptyInventory(), wood: 12 }, output: 'wood', outputPerHour: 2, operatingCostCents: 140 },
  quarry: { type: 'quarry', employees: 10, vacancies: 3, wageCents: 2350, cashCents: 3100000, inventory: { ...emptyInventory(), stone: 8 }, output: 'stone', outputPerHour: 2, operatingCostCents: 175 },
  ironworks: { type: 'ironworks', employees: 4, vacancies: 2, wageCents: 2850, cashCents: 2800000, inventory: { ...emptyInventory(), stone: 20, iron: 4 }, output: 'iron', outputPerHour: 1, input: { resource: 'stone', quantity: 2 }, operatingCostCents: 260 },
}

export const getBusinessDefaults = (type: BusinessType) => businessDefaults[type]

export function createInitialState(): GameState {
  const now = new Date('2026-04-12T08:00:00.000Z').toISOString()
  const plots = generatePlots(14827)
  const businesses: Business[] = [
    { ...businessDefaults.farm, id: 'biz-farm', name: 'Miller & Sons Agrarian', ownerId: 'demo-miller', ownerName: 'Elias Miller · simulated', plotId: 'plot-1' },
    { ...businessDefaults.timber, id: 'biz-timber', name: 'Northwood Timber Co.', ownerId: 'demo-northwood', ownerName: 'Mara Voss · simulated', plotId: 'plot-8' },
    { ...businessDefaults.quarry, id: 'biz-quarry', name: 'Greyspine Quarry', ownerId: 'demo-state', ownerName: 'Republic Works · simulated', plotId: 'plot-7' },
    { ...businessDefaults.ironworks, id: 'biz-iron', name: 'First Light Foundry', ownerId: 'demo-chen', ownerName: 'Jon Chen · simulated', plotId: 'plot-13' },
  ]

  return {
    demoCurrentRegion: 'aster_crown',
    seed: 14827,
    currentTime: now,
    elapsedHours: 0,
    day: 1,
    player: {
      id: 'player', name: 'Alex Rowan', initials: 'AR', title: 'Founding Citizen', district: 'Crown Ward',
      balanceCents: 1482500, inventory: { food: 6, wood: 3, stone: 1, iron: 0 },
      employerId: 'biz-timber', occupation: 'Forestry Hand', wellbeing: 84, reputation: 12, lastWorkedDay: null,
      assets: [{ id: 'home-1', name: 'Crown Ward Tenement', detail: 'Residential lease · Lot C-14', valueCents: 360000 }],
    },
    businesses,
    market: {
      food: { resource: 'food', name: 'Food', icon: 'Wheat', priceCents: 480, stock: 164, changePercent: 2.4, description: 'One daily ration' },
      wood: { resource: 'wood', name: 'Timber', icon: 'Trees', priceCents: 720, stock: 91, changePercent: -1.2, description: 'Construction-grade lumber' },
      stone: { resource: 'stone', name: 'Stone', icon: 'Gem', priceCents: 940, stock: 58, changePercent: 5.8, description: 'Cut building stone' },
      iron: { resource: 'iron', name: 'Iron', icon: 'Anvil', priceCents: 1680, stock: 23, changePercent: 11.6, description: 'Refined iron ingot' },
    },
    exchangeCashCents: 5000000,
    treasuryCents: 18462500,
    incomeTaxRate: 12,
    corporateTaxRate: 18,
    transactions: [
      { id: 'tx-1', at: now, label: 'Forestry wage — Day 0', category: 'wage', amountCents: 1848, balanceAfterCents: 1482500 },
      { id: 'tx-2', at: now, label: 'Market purchase · 2 Food', category: 'market', amountCents: -960, balanceAfterCents: 1480652 },
      { id: 'tx-3', at: now, label: 'Founding citizen grant', category: 'business', amountCents: 100000, balanceAfterCents: 1481612 },
    ],
    candidates: [
      { id: 'candidate-hart', name: 'Elena Hart', initials: 'EH', party: 'Civic League', color: '#d7ad5b', platform: 'Build public infrastructure, protect small enterprise, and keep the founding charter accountable.', support: 44, votes: 248 },
      { id: 'candidate-voss', name: 'Mara Voss', initials: 'MV', party: 'Freeholders', color: '#7eaa88', platform: 'Lower taxes, expand private land rights, and let producers set the republic’s pace.', support: 37, votes: 207 },
      { id: 'candidate-okeefe', name: "Sam O'Keefe", initials: 'SO', party: 'Labour Compact', color: '#ad766b', platform: 'Guarantee fair wages, establish public food reserves, and give workers a seat in government.', support: 19, votes: 106 },
    ],
    policies: [
      { id: 'policy-reserve', title: 'Emergency Grain Reserve', sponsor: "Sam O’Keefe", summary: 'Treasury purchases food when market stock falls below 80 units.', status: 'Voting', support: 63, closesIn: '1d 14h' },
      { id: 'policy-roads', title: 'Eastern Roadworks Act', sponsor: 'Elena Hart', summary: 'Allocate 42,000 SC to connect Greyspine and Foundry Row.', status: 'Debate', support: 71, closesIn: '3d 8h' },
    ],
    news: [
      { id: 'news-1', at: now, category: 'Economy', headline: 'Iron reaches a founding-era high', body: 'Foundry demand has pushed iron to 16.80 SC as exchange stock falls to 23 units.', tone: 'red' },
      { id: 'news-2', at: now, category: 'Government', headline: 'First presidential ballot opens', body: '561 simulated citizens are eligible to choose the republic’s first executive.', tone: 'gold' },
      { id: 'news-3', at: now, category: 'Society', headline: 'Crown Ward welcomes new residents', body: 'Eight households registered in the capital district this week.', tone: 'green' },
      { id: 'news-4', at: now, category: 'World', headline: 'Surveyors chart the western frontier', body: 'New woodland and mineral plots have been recorded beyond Westmere.', tone: 'blue' },
    ],
    plots,
    votedCandidateId: null,
    votedPolicyIds: [],
    notices: [],
  }
}
