import { existsSync, readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

for (const path of ['.env.local', '.env.qa.local']) {
  if (existsSync(path)) {
    for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
      if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2]
    }
  }
}

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are required')

const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const assert = (condition, message) => { if (!condition) throw new Error(message) }
const expectError = async (promise, label) => {
  const { error } = await promise
  assert(error, `${label} unexpectedly succeeded`)
}

const anonymous = client()
await expectError(anonymous.rpc('get_world_state'), 'anonymous world read')
await expectError(anonymous.rpc('get_society_state'), 'anonymous society read')
await expectError(anonymous.from('accounts').select('id').limit(1), 'anonymous account read')
await expectError(anonymous.from('political_parties').insert({ name: 'Forged party' }), 'anonymous party write')
await expectError(anonymous.from('accounts').update({ balance_cents: 999_999_999 }).eq('id', 1), 'anonymous balance write')
await expectError(anonymous.rpc('catch_up_simulation'), 'anonymous simulation advancement')
console.log('✓ anonymous reads, writes, and privileged simulation calls are denied')

const credentials = ['A', 'B', 'C'].map((name) => ({
  name,
  email: process.env[`SOVEREIGN_TEST_${name}_EMAIL`],
  password: process.env[`SOVEREIGN_TEST_${name}_PASSWORD`],
}))

if (!credentials.every(({ email, password }) => email && password)) {
  console.log('↷ authenticated concurrency suite skipped; set confirmed SOVEREIGN_TEST_A/B/C_EMAIL and _PASSWORD values')
  process.exit(0)
}

const players = []
for (const credential of credentials) {
  const supabase = client()
  const { error: authError } = await supabase.auth.signInWithPassword({ email: credential.email, password: credential.password })
  assert(!authError, `player ${credential.name} login failed: ${authError?.message}`)
  const [{ data: playerState, error: playerError }, { data: worldState, error: worldError }, { data: personalContext, error: contextError }, { data: lifeState, error: lifeError }] = await Promise.all([
    supabase.rpc('get_player_state'), supabase.rpc('get_world_state'),
    supabase.rpc('get_personal_context', { p_since: new Date(Date.now() - 7 * 86_400_000).toISOString() }),
    supabase.rpc('get_life_state'),
  ])
  assert(!playerError && playerState, `player ${credential.name} has no citizen state`)
  assert(!worldError && worldState, `player ${credential.name} has no world state`)
  assert(!contextError && personalContext?.programs, `player ${credential.name} has no personal activity context: ${contextError?.message}`)
  assert(!lifeError && lifeState?.homes?.some(({ code }) => code === 'starter_apartment') && lifeState.homes.some(({ is_primary }) => is_primary), `player ${credential.name} has no starter or primary home: ${lifeError?.message}`)
  assert(Number.isSafeInteger(playerState.account.balance_cents) && playerState.account.balance_cents >= 0, `player ${credential.name} has an invalid balance`)
  const { data: societyState, error: societyError } = await supabase.rpc('get_society_state')
  assert(!societyError && societyState, `player ${credential.name} has no public society state: ${societyError?.message}`)
  assert(societyState.citizens.every((citizen) => !('user_id' in citizen) && !('email' in citizen)), 'public citizen projection leaked private identity data')
  players.push({ supabase, playerState, worldState, societyState, personalContext, lifeState })
}
console.log('✓ three isolated authenticated citizens loaded persistent state')

const publicTallies = players.map(({ worldState }) => ({
  citizenCount: worldState.citizen_count,
  candidates: (worldState.election?.candidates ?? []).map(({ id, votes }) => ({ id, votes })),
  proposals: worldState.proposals.map(({ id, yes_votes, no_votes }) => ({ id, yes_votes, no_votes })),
}))
assert(publicTallies.every(({ citizenCount }) => citizenCount >= 3), 'public citizen count must include all active QA citizens')
assert(publicTallies.every((tally) => JSON.stringify(tally) === JSON.stringify(publicTallies[0])), 'public election and policy totals must be identical across RLS-isolated citizens')
console.log('✓ public citizen and vote aggregates are consistent across isolated sessions')

const [lifeBuyer, homeBuyer, concurrentLifeBuyer] = players
const affordableHome = homeBuyer.lifeState.home_catalog.find(({ code }) => code === 'garden_cottage')
let ownedHome = homeBuyer.lifeState.homes.find(({ code }) => code === 'garden_cottage')
if (!ownedHome) {
  const homeKey = crypto.randomUUID()
  const { data: firstHome, error: homeError } = await homeBuyer.supabase.rpc('purchase_home', {
    p_home_catalog_id: affordableHome.id, p_idempotency_key: homeKey,
  })
  assert(!homeError && firstHome?.home_id, `genuine home purchase failed: ${homeError?.message}`)
  const { data: homeReplay, error: homeReplayError } = await homeBuyer.supabase.rpc('purchase_home', {
    p_home_catalog_id: affordableHome.id, p_idempotency_key: homeKey,
  })
  assert(!homeReplayError && homeReplay.home_id === firstHome.home_id, 'home purchase replay did not return the original deed')
}
const { data: homeBuyerLife, error: homeBuyerLifeError } = await homeBuyer.supabase.rpc('get_life_state')
ownedHome = homeBuyerLife?.homes.find(({ code }) => code === 'garden_cottage')
assert(!homeBuyerLifeError && ownedHome?.is_primary, 'purchased home did not persist as the primary residence')

const starterHome = lifeBuyer.lifeState.homes.find(({ is_primary }) => is_primary)
const cheapestFurnishing = lifeBuyer.lifeState.shop.find(({ id, slot_type }) => slot_type && starterHome.allowed_slots.includes(slot_type) && !lifeBuyer.lifeState.possessions.some((owned) => owned.possession_catalog_id === id))
if (cheapestFurnishing) {
  const itemKey = crypto.randomUUID()
  const { data: firstItem, error: itemError } = await lifeBuyer.supabase.rpc('purchase_possession', {
    p_possession_catalog_id: cheapestFurnishing.id, p_idempotency_key: itemKey,
  })
  assert(!itemError && firstItem?.possession_id, `personal item purchase failed: ${itemError?.message}`)
  const { data: itemReplay, error: itemReplayError } = await lifeBuyer.supabase.rpc('purchase_possession', {
    p_possession_catalog_id: cheapestFurnishing.id, p_idempotency_key: itemKey,
  })
  assert(!itemReplayError && itemReplay.possession_id === firstItem.possession_id, 'personal item replay did not return the original purchase')
  const { error: furnishError } = await lifeBuyer.supabase.rpc('furnish_home', {
    p_home_id: starterHome.id, p_slot_type: cheapestFurnishing.slot_type,
    p_citizen_possession_id: firstItem.possession_id, p_idempotency_key: crypto.randomUUID(),
  })
  assert(!furnishError, `home furnishing failed: ${furnishError?.message}`)
}
const { data: lifeAfterItem, error: lifeAfterItemError } = await lifeBuyer.supabase.rpc('get_life_state')
assert(!lifeAfterItemError && lifeAfterItem.possessions.length > 0 && lifeAfterItem.furnishings.length > 0, 'personal item or room placement did not persist')
const { data: publicLife, error: publicLifeError } = await homeBuyer.supabase.rpc('get_public_life_profile', { p_citizen_id: lifeBuyer.playerState.citizen.id })
assert(!publicLifeError && publicLife?.primary_home && !('balance_cents' in publicLife) && !('purchase_transaction_id' in publicLife), 'public lifestyle projection is unavailable or leaked private financial data')

const unownedConcurrentItem = concurrentLifeBuyer.lifeState.shop.find(({ id }) => !concurrentLifeBuyer.lifeState.possessions.some(({ possession_catalog_id }) => possession_catalog_id === id))
if (unownedConcurrentItem) {
  const concurrentPurchases = await Promise.all([
    concurrentLifeBuyer.supabase.rpc('purchase_possession', { p_possession_catalog_id: unownedConcurrentItem.id, p_idempotency_key: crypto.randomUUID() }),
    concurrentLifeBuyer.supabase.rpc('purchase_possession', { p_possession_catalog_id: unownedConcurrentItem.id, p_idempotency_key: crypto.randomUUID() }),
  ])
  assert(concurrentPurchases.filter(({ error }) => !error).length === 1, 'exactly one concurrent personal-item purchase must settle')
  assert(concurrentPurchases.filter(({ error }) => error).length === 1, 'duplicate concurrent personal-item purchase was not rejected')
}
const mansion = concurrentLifeBuyer.lifeState.home_catalog.find(({ code }) => code === 'aster_mansion')
await expectError(concurrentLifeBuyer.supabase.rpc('purchase_home', { p_home_catalog_id: mansion.id, p_idempotency_key: crypto.randomUUID() }), 'unaffordable mansion purchase')
await expectError(concurrentLifeBuyer.supabase.rpc('set_primary_home', { p_home_id: lifeBuyer.lifeState.homes[0].id, p_idempotency_key: crypto.randomUUID() }), 'another citizen home selection')
await expectError(concurrentLifeBuyer.supabase.from('citizen_homes').insert({ citizen_id: concurrentLifeBuyer.playerState.citizen.id, home_catalog_id: mansion.id, is_primary: true }), 'direct home ownership write')
console.log('✓ homes, personal shopping, public privacy, room furnishing, affordability, idempotency, and ownership checks persist across sessions')

const [partyFounder, partyMember] = players
let founderSociety = partyFounder.societyState
let partyId = founderSociety.my_party_id
if (!partyId) {
  const { data, error } = await partyFounder.supabase.rpc('create_party', {
    p_name: `QA Civic Workshop ${Date.now().toString(36)}`,
    p_description: 'A persistent party used to verify genuine multiplayer society actions.',
    p_manifesto: 'Transparent institutions, practical services, and a balanced public ledger.',
    p_colour: '#4f8f78', p_idempotency_key: crypto.randomUUID(),
  })
  assert(!error && data?.party_id, `player A party creation failed: ${error?.message}`)
  partyId = data.party_id
}

let { data: memberSociety, error: memberSocietyError } = await partyMember.supabase.rpc('get_society_state')
assert(!memberSocietyError, `player B society refresh failed: ${memberSocietyError?.message}`)
if (memberSociety.my_party_id && memberSociety.my_party_id !== partyId) {
  const { error } = await partyMember.supabase.rpc('leave_party', { p_idempotency_key: crypto.randomUUID() })
  assert(!error, `player B could not leave the previous party: ${error?.message}`)
  memberSociety = { ...memberSociety, my_party_id: null }
}
if (!memberSociety.my_party_id) {
  const { error } = await partyMember.supabase.rpc('join_party', { p_party_id: partyId, p_idempotency_key: crypto.randomUUID() })
  assert(!error, `player B party join failed: ${error?.message}`)
}

let { data: founderContext, error: founderContextError } = await partyFounder.supabase.rpc('get_personal_context', {
  p_since: new Date(Date.now() - 7 * 86_400_000).toISOString(),
})
assert(!founderContextError && founderContext?.managed_party?.id === partyId, `founder roster unavailable: ${founderContextError?.message}`)
assert(founderContext.managed_party.members.some(({ citizen_id }) => citizen_id === partyMember.playerState.citizen.id), 'joined player is absent from founder roster')

const { error: promoteError } = await partyFounder.supabase.rpc('manage_party_member', {
  p_citizen_id: partyMember.playerState.citizen.id, p_action: 'promote', p_idempotency_key: crypto.randomUUID(),
})
assert(!promoteError, `founder promotion failed: ${promoteError?.message}`)
;({ data: founderContext, error: founderContextError } = await partyFounder.supabase.rpc('get_personal_context', {
  p_since: new Date(Date.now() - 7 * 86_400_000).toISOString(),
}))
assert(!founderContextError && founderContext.managed_party.members.some(({ citizen_id, role }) => citizen_id === partyMember.playerState.citizen.id && role === 'officer'), 'promoted officer role was not persisted')
const { error: demoteError } = await partyFounder.supabase.rpc('manage_party_member', {
  p_citizen_id: partyMember.playerState.citizen.id, p_action: 'demote', p_idempotency_key: crypto.randomUUID(),
})
assert(!demoteError, `founder demotion failed: ${demoteError?.message}`)
console.log('✓ party formation, membership, founder roster management, and persisted roles work across players')

const discussionMarker = 'QA discussion: public institutions should publish consequential spending.'
;({ data: founderSociety } = await partyFounder.supabase.rpc('get_society_state'))
let statement = founderSociety.statements.find(({ author_citizen_id, body }) => author_citizen_id === partyFounder.playerState.citizen.id && body === discussionMarker)
if (!statement) {
  const { data, error } = await partyFounder.supabase.rpc('publish_statement', {
    p_type: 'party', p_body: discussionMarker, p_proposal_id: null, p_idempotency_key: crypto.randomUUID(),
  })
  assert(!error && data?.statement_id, `public statement failed: ${error?.message}`)
  statement = { id: data.statement_id }
}

const { error: reactionError } = await partyMember.supabase.rpc('react_to_statement', {
  p_statement_id: statement.id, p_reaction: 'support', p_idempotency_key: crypto.randomUUID(),
})
assert(!reactionError, `cross-player reaction failed: ${reactionError?.message}`)
const { data: afterReaction, error: afterReactionError } = await partyMember.supabase.rpc('get_society_state')
assert(!afterReactionError && afterReaction.statements.some(({ id, my_reaction }) => id === statement.id && my_reaction === 'support'), 'reaction was not visible to the reacting player')
const reactedStatement = afterReaction.statements.find(({ id }) => id === statement.id)
if (!reactedStatement.comments.some(({ author_citizen_id }) => author_citizen_id === partyMember.playerState.citizen.id)) {
  const { error } = await partyMember.supabase.rpc('comment_on_statement', {
    p_statement_id: statement.id, p_body: 'Agreed. Public choices need visible costs.', p_idempotency_key: crypto.randomUUID(),
  })
  assert(!error, `cross-player comment failed: ${error?.message}`)
}

const { data: existingReports, error: reportReadError } = await partyMember.supabase.from('content_reports').select('id').eq('statement_id', statement.id).limit(1)
assert(!reportReadError, `own report read failed: ${reportReadError?.message}`)
if (!existingReports.length) {
  const { data, error } = await partyMember.supabase.rpc('report_content', {
    p_statement_id: statement.id, p_comment_id: null, p_reason: 'other',
    p_detail: 'QA verification report; no moderation action required.', p_idempotency_key: crypto.randomUUID(),
  })
  assert(!error && data?.report_id, `content report failed: ${error?.message}`)
}
const { error: blockError } = await partyMember.supabase.rpc('set_citizen_block', {
  p_citizen_id: partyFounder.playerState.citizen.id, p_blocked: true, p_idempotency_key: crypto.randomUUID(),
})
assert(!blockError, `citizen block failed: ${blockError?.message}`)
const { data: blockedSociety, error: blockedSocietyError } = await partyMember.supabase.rpc('get_society_state')
assert(!blockedSocietyError && !blockedSociety.statements.some(({ id }) => id === statement.id), 'blocked author remained visible in discussions')
const { error: unblockError } = await partyMember.supabase.rpc('set_citizen_block', {
  p_citizen_id: partyFounder.playerState.citizen.id, p_blocked: false, p_idempotency_key: crypto.randomUUID(),
})
assert(!unblockError, `citizen unblock failed: ${unblockError?.message}`)
const { data: unblockedSociety, error: unblockedSocietyError } = await partyMember.supabase.rpc('get_society_state')
assert(!unblockedSocietyError && unblockedSociety.statements.some(({ id }) => id === statement.id), 'unblocked author did not return to discussions')
console.log('✓ independent players can publish, react, discuss, report, block, and restore genuine society content')

const openCandidates = partyFounder.worldState.election?.status === 'open' ? partyFounder.worldState.election.candidates : []
if (openCandidates.length) {
  const { error } = await partyFounder.supabase.rpc('endorse_candidate', {
    p_candidate_id: openCandidates[0].id, p_idempotency_key: crypto.randomUUID(),
  })
  assert(!error, `party endorsement failed: ${error?.message}`)
  const { data: endorsedSociety, error: endorsedError } = await partyMember.supabase.rpc('get_society_state')
  assert(!endorsedError && endorsedSociety.parties.some(({ id, endorsed_candidate_id }) => id === partyId && endorsed_candidate_id === openCandidates[0].id), 'party endorsement did not propagate to another player')
  console.log('✓ party candidate endorsement propagated to an independent player')
} else {
  console.log('↷ candidate endorsement skipped because no presidential candidacy is currently open')
}

const [seller, buyerB, buyerC] = players
const findSaleStock = (state) => {
  const citizenStock = state.inventory.find((item) => item.quantity - item.reserved_quantity > 0)
  if (citizenStock) return { stock: citizenStock, businessId: null }
  for (const business of state.businesses) {
    const businessStock = business.inventory.find((item) => item.quantity - item.reserved_quantity > 0)
    if (businessStock) return { stock: businessStock, businessId: business.id }
  }
  return null
}
let { data: saleState, error: saleStateError } = await seller.supabase.rpc('get_player_state')
assert(!saleStateError && saleState, `player A state refresh failed: ${saleStateError?.message}`)
let saleStock = findSaleStock(saleState)
if (!saleStock) {
  for (const business of saleState.businesses) {
    await seller.supabase.rpc('produce_business', {
      p_business_id: business.id, p_idempotency_key: crypto.randomUUID(),
    })
  }
  ;({ data: saleState, error: saleStateError } = await seller.supabase.rpc('get_player_state'))
  assert(!saleStateError && saleState, `player A state refresh after production failed: ${saleStateError?.message}`)
  saleStock = findSaleStock(saleState)
}
assert(saleStock, 'player A needs at least one unreserved citizen or business resource for the concurrency test')
const listKey = crypto.randomUUID()
const { data: listing, error: listingError } = await seller.supabase.rpc('place_sell_order', {
  p_resource_code: saleStock.stock.code, p_quantity: 1, p_unit_price_cents: 123,
  p_business_id: saleStock.businessId, p_idempotency_key: listKey,
})
assert(!listingError, `player A listing failed: ${listingError?.message}`)

const buyKeys = [crypto.randomUUID(), crypto.randomUUID()]
const [purchaseB, purchaseC] = await Promise.all([
  buyerB.supabase.rpc('buy_market_order', { p_order_id: listing.order_id, p_quantity: 1, p_idempotency_key: buyKeys[0] }),
  buyerC.supabase.rpc('buy_market_order', { p_order_id: listing.order_id, p_quantity: 1, p_idempotency_key: buyKeys[1] }),
])
const purchases = [purchaseB, purchaseC]
assert(purchases.filter(({ error }) => !error).length === 1, 'exactly one concurrent buyer must settle the one-unit order')
assert(purchases.filter(({ error }) => error).length === 1, 'the losing concurrent buyer must be rejected')
console.log('✓ concurrent buyers cannot double-purchase one reserved unit')

const winnerIndex = purchaseB.error ? 1 : 0
const winner = winnerIndex === 0 ? buyerB : buyerC
const firstResult = purchases[winnerIndex].data
const { data: replay, error: replayError } = await winner.supabase.rpc('buy_market_order', {
  p_order_id: listing.order_id, p_quantity: 999, p_idempotency_key: buyKeys[winnerIndex],
})
assert(!replayError && replay.trade_id === firstResult.trade_id, 'replayed idempotency key must return the original trade')
console.log('✓ duplicate purchase request replays without a second settlement')

await expectError(buyerB.supabase.from('accounts').update({ balance_cents: 999_999_999 }).eq('id', buyerB.playerState.account.id), 'authenticated balance write')
await expectError(buyerB.supabase.from('political_parties').insert({ name: 'Forged authenticated party' }), 'authenticated direct party write')
await expectError(buyerB.supabase.rpc('catch_up_simulation'), 'authenticated simulation advancement')
const { error: policyError } = await buyerB.supabase.rpc('propose_policy', {
  p_title: 'Unauthorized test', p_summary: 'Must be rejected', p_policy_type: 'market_tax',
  p_proposed_value: 500, p_idempotency_key: crypto.randomUUID(),
})
assert(policyError, 'non-president policy proposal unexpectedly succeeded')
console.log('✓ direct balance writes, time advancement, and unauthorized policy actions are denied')

for (const { supabase } of players) await supabase.auth.signOut()
