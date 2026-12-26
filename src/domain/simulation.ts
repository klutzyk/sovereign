import { demoCoachFare, demoRegions, emptyInventory, getBusinessDefaults } from './data'
import type { ActionResult, Business, BusinessType, DemoRegionCode, GameState, ResourceKey, Transaction } from './types'

export class DomainError extends Error {}

const copy = (state: GameState): GameState => structuredClone(state)
const uid = (prefix: string, state: GameState) => `${prefix}-${state.elapsedHours}-${state.transactions.length}-${state.news.length}`

const addTransaction = (state: GameState, label: string, category: Transaction['category'], amountCents: number) => {
  state.transactions.unshift({
    id: uid('tx', state), at: state.currentTime, label, category, amountCents,
    balanceAfterCents: state.player.balanceCents,
  })
  state.transactions = state.transactions.slice(0, 30)
}

export function travelDemoCoach(input: GameState, destination: DemoRegionCode): ActionResult {
  const origin = input.demoCurrentRegion ?? 'aster_crown'
  const fare = demoCoachFare(origin, destination)
  if (fare === null) throw new DomainError('Choose a directly connected region.')
  if (input.player.balanceCents < fare) throw new DomainError('Insufficient funds for this coach fare.')
  const state = copy(input)
  state.player.balanceCents -= fare
  state.treasuryCents += fare
  state.demoCurrentRegion = destination
  addTransaction(state, `Simulated coach to ${demoRegions[destination].name}`, 'travel', -fare)
  return { state, message: `Arrived in ${demoRegions[destination].name} (simulated coach).` }
}

const addNews = (state: GameState, headline: string, body: string, category: 'Economy' | 'Government' | 'Society' | 'World' = 'Economy') => {
  state.news.unshift({ id: uid('news', state), at: state.currentTime, headline, body, category, tone: category === 'Government' ? 'gold' : 'green' })
  state.news = state.news.slice(0, 20)
}

export function buyResource(input: GameState, resource: ResourceKey, quantity: number): ActionResult {
  const state = copy(input)
  const quote = state.market[resource]
  const cost = quote.priceCents * quantity
  if (!Number.isInteger(quantity) || quantity < 1) throw new DomainError('Choose at least one whole unit.')
  if (quote.stock < quantity) throw new DomainError(`Only ${quote.stock} ${quote.name.toLowerCase()} available.`)
  if (state.player.balanceCents < cost) throw new DomainError('Insufficient funds for this order.')
  state.player.balanceCents -= cost
  state.exchangeCashCents += cost
  state.player.inventory[resource] += quantity
  quote.stock -= quantity
  quote.priceCents = Math.max(1, Math.round(quote.priceCents * (1 + quantity / Math.max(80, quote.stock * 16))))
  quote.changePercent = Number((quote.changePercent + quantity * 0.15).toFixed(1))
  addTransaction(state, `Bought ${quantity} ${quote.name}`, 'market', -cost)
  return { state, message: `Purchased ${quantity} ${quote.name.toLowerCase()} for ${(cost / 100).toFixed(2)} SC.` }
}

export function sellResource(input: GameState, resource: ResourceKey, quantity: number): ActionResult {
  const state = copy(input)
  const quote = state.market[resource]
  if (!Number.isInteger(quantity) || quantity < 1) throw new DomainError('Choose at least one whole unit.')
  if (state.player.inventory[resource] < quantity) throw new DomainError(`You do not own ${quantity} ${quote.name.toLowerCase()}.`)
  const proceeds = Math.round(quote.priceCents * quantity * 0.94)
  if (state.exchangeCashCents < proceeds) throw new DomainError('The exchange cannot settle this order right now.')
  state.player.inventory[resource] -= quantity
  state.player.balanceCents += proceeds
  state.exchangeCashCents -= proceeds
  quote.stock += quantity
  quote.priceCents = Math.max(1, Math.round(quote.priceCents * (1 - quantity / Math.max(100, quote.stock * 20))))
  quote.changePercent = Number((quote.changePercent - quantity * 0.12).toFixed(1))
  addTransaction(state, `Sold ${quantity} ${quote.name}`, 'market', proceeds)
  return { state, message: `Sold ${quantity} ${quote.name.toLowerCase()} for ${(proceeds / 100).toFixed(2)} SC.` }
}

export function workShift(input: GameState): ActionResult {
  const state = copy(input)
  if (!state.player.employerId) throw new DomainError('You need an employer before you can work a shift.')
  if (state.player.lastWorkedDay === state.day) throw new DomainError('Today’s shift is already complete. Advance to the next day.')
  const employer = state.businesses.find((business) => business.id === state.player.employerId)
  if (!employer) throw new DomainError('Your employer is no longer operating.')
  if (employer.cashCents < employer.wageCents) throw new DomainError('Your employer cannot cover today’s wage.')
  const tax = Math.round(employer.wageCents * state.incomeTaxRate / 100)
  const net = employer.wageCents - tax
  employer.cashCents -= employer.wageCents
  state.player.balanceCents += net
  state.treasuryCents += tax
  state.player.lastWorkedDay = state.day
  state.player.reputation += 1
  addTransaction(state, `${employer.name} gross wage`, 'wage', employer.wageCents)
  addTransaction(state, `Income tax (${state.incomeTaxRate}%)`, 'tax', -tax)
  return { state, message: `Shift complete. Net wage: ${(net / 100).toFixed(2)} SC.` }
}

export function applyForJob(input: GameState, businessId: string): ActionResult {
  const state = copy(input)
  const business = state.businesses.find((item) => item.id === businessId)
  if (!business || business.vacancies < 1) throw new DomainError('That position is no longer available.')
  const former = state.businesses.find((item) => item.id === state.player.employerId)
  if (former?.id === business.id) throw new DomainError('You already work here.')
  if (former) { former.employees -= 1; former.vacancies += 1 }
  business.employees += 1
  business.vacancies -= 1
  state.player.employerId = business.id
  state.player.occupation = business.type === 'farm' ? 'Field Steward' : business.type === 'timber' ? 'Forestry Hand' : business.type === 'quarry' ? 'Stone Cutter' : 'Foundry Worker'
  addNews(state, `${state.player.name} joins ${business.name}`, 'A founding citizen has taken a new role in the national economy.', 'Society')
  return { state, message: `Application accepted. You now work for ${business.name}.` }
}

export function startBusiness(input: GameState, type: BusinessType, name: string): ActionResult {
  const state = copy(input)
  const cost = 1200000
  const cleanName = name.trim()
  if (cleanName.length < 3) throw new DomainError('Enter a business name with at least 3 characters.')
  if (state.player.balanceCents < cost) throw new DomainError('Starting a business requires 12,000.00 SC.')
  const plot = state.plots.find((item) => !item.owner && item.terrain !== 'river')
  if (!plot) throw new DomainError('No suitable public plots are available.')
  state.player.balanceCents -= cost
  const openingCash = 350000
  state.treasuryCents += cost - openingCash
  const defaults = getBusinessDefaults(type)
  const business: Business = {
    ...structuredClone(defaults), id: uid('biz', state), name: cleanName, ownerId: state.player.id,
    ownerName: state.player.name, plotId: plot.id, employees: 1, vacancies: 2, cashCents: openingCash,
  }
  state.businesses.push(business)
  plot.owner = cleanName
  state.player.assets.push({ id: business.id, name: cleanName, detail: `${type} enterprise · ${plot.name}`, valueCents: cost })
  addTransaction(state, `Registered ${cleanName}`, 'business', -cost)
  addNews(state, `${cleanName} opens in ${plot.name}`, `${state.player.name} has registered a new ${type} enterprise.`, 'Economy')
  return { state, message: `${cleanName} is now operating in ${plot.name}.` }
}

export function sellBusinessStock(input: GameState, businessId: string): ActionResult {
  const state = copy(input)
  const business = state.businesses.find((item) => item.id === businessId && item.ownerId === state.player.id)
  if (!business) throw new DomainError('You do not control that business.')
  const quantity = business.inventory[business.output]
  if (quantity < 1) throw new DomainError('There is no finished stock to sell.')
  const quote = state.market[business.output]
  const gross = Math.round(quantity * quote.priceCents * 0.9)
  if (state.exchangeCashCents < gross) throw new DomainError('The exchange cannot clear this sale.')
  const tax = Math.round(gross * state.corporateTaxRate / 100)
  business.inventory[business.output] = 0
  business.cashCents += gross - tax
  state.exchangeCashCents -= gross
  state.treasuryCents += tax
  quote.stock += quantity
  addNews(state, `${business.name} releases ${quantity} ${quote.name.toLowerCase()}`, `New supply entered the national exchange after corporate tax.`, 'Economy')
  return { state, message: `Sold ${quantity} units. ${(gross - tax) / 100} SC added to business cash.` }
}

function processHour(state: GameState) {
  for (const business of state.businesses) {
    if (business.cashCents < business.operatingCostCents) continue
    if (business.input && business.inventory[business.input.resource] < business.input.quantity) continue
    business.cashCents -= business.operatingCostCents
    state.treasuryCents += business.operatingCostCents
    if (business.input) business.inventory[business.input.resource] -= business.input.quantity
    business.inventory[business.output] += business.outputPerHour
  }
  state.elapsedHours += 1
  state.currentTime = new Date(new Date(state.currentTime).getTime() + 3600000).toISOString()
  if (state.elapsedHours % 24 === 0) {
    state.day += 1
    if (state.player.inventory.food > 0) {
      state.player.inventory.food -= 1
      state.player.wellbeing = Math.min(100, state.player.wellbeing + 1)
    } else {
      state.player.wellbeing = Math.max(0, state.player.wellbeing - 12)
      addNews(state, 'Food insecurity reaches Crown Ward', `${state.player.name} went without a daily ration.`, 'Society')
    }
  }
}

export function advanceSimulation(input: GameState, hours: number): ActionResult {
  if (!Number.isInteger(hours) || hours < 1 || hours > 168) throw new DomainError('Advance between 1 and 168 hours.')
  const state = copy(input)
  for (let index = 0; index < hours; index += 1) processHour(state)
  return { state, message: `Simulation advanced ${hours} hour${hours === 1 ? '' : 's'}.` }
}

export function voteForCandidate(input: GameState, candidateId: string): ActionResult {
  const state = copy(input)
  if (state.votedCandidateId) throw new DomainError('Your presidential ballot has already been cast.')
  const candidate = state.candidates.find((item) => item.id === candidateId)
  if (!candidate) throw new DomainError('Candidate not found.')
  candidate.votes += 1
  state.votedCandidateId = candidateId
  addNews(state, 'A founding citizen casts a ballot', 'Presidential participation continues to climb before polls close.', 'Government')
  return { state, message: `Ballot cast for ${candidate.name}.` }
}

export function voteForPolicy(input: GameState, policyId: string): ActionResult {
  const state = copy(input)
  if (state.votedPolicyIds.includes(policyId)) throw new DomainError('You have already voted on this proposal.')
  const policy = state.policies.find((item) => item.id === policyId && item.status === 'Voting')
  if (!policy) throw new DomainError('This proposal is not open for voting.')
  policy.support = Math.min(100, policy.support + 1)
  state.votedPolicyIds.push(policyId)
  return { state, message: `Support recorded for “${policy.title}”.` }
}

export function buyPlot(input: GameState, plotId: string): ActionResult {
  const state = copy(input)
  const plot = state.plots.find((item) => item.id === plotId)
  if (!plot || plot.owner) throw new DomainError('This plot is not available for purchase.')
  if (plot.terrain === 'river') throw new DomainError('River corridors are held in public trust.')
  if (state.player.balanceCents < plot.priceCents) throw new DomainError('Insufficient funds for this land purchase.')
  state.player.balanceCents -= plot.priceCents
  state.treasuryCents += plot.priceCents
  plot.owner = state.player.name
  state.player.assets.push({ id: plot.id, name: plot.name, detail: `${plot.terrain} land · Deed registered`, valueCents: plot.priceCents })
  addTransaction(state, `Purchased ${plot.name}`, 'property', -plot.priceCents)
  return { state, message: `Deed registered. You now own ${plot.name}.` }
}

export function totalCurrency(state: GameState): number {
  return state.player.balanceCents + state.treasuryCents + state.exchangeCashCents + state.businesses.reduce((sum, business) => sum + business.cashCents, 0)
}
