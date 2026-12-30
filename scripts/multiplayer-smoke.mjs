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
let unavailableScenarios = 0
const unavailable = (message) => { unavailableScenarios += 1; console.log(`↷ UNAVAILABLE: ${message}`) }
const expectError = async (promise, label) => {
  const { error } = await promise
  assert(error, `${label} unexpectedly succeeded`)
}

const anonymous = client()
await expectError(anonymous.rpc('get_world_state'), 'anonymous world read')
await expectError(anonymous.rpc('get_society_state'), 'anonymous society read')
await expectError(anonymous.rpc('get_vehicle_state'), 'anonymous vehicle read')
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

if (process.env.SOVEREIGN_TEST_ANONYMOUS_ONLY === '1') {
  console.log('Authenticated scenarios skipped in anonymous-only mode.')
  process.exit(0)
}
if (!credentials.every(({ email, password }) => email && password)) {
  console.log('↷ authenticated concurrency suite skipped; set confirmed SOVEREIGN_TEST_A/B/C_EMAIL and _PASSWORD values')
  process.exit(0)
}

const players = []
for (const credential of credentials) {
  const supabase = client()
  const { error: authError } = await supabase.auth.signInWithPassword({ email: credential.email, password: credential.password })
  assert(!authError, `player ${credential.name} login failed: ${authError?.message}`)
  const [{ data: playerState, error: playerError }, { data: worldState, error: worldError }, { data: personalContext, error: contextError }, { data: lifeState, error: lifeError }, { data: vehicleState, error: vehicleError }] = await Promise.all([
    supabase.rpc('get_player_state'), supabase.rpc('get_world_state'),
    supabase.rpc('get_personal_context', { p_since: new Date(Date.now() - 7 * 86_400_000).toISOString() }),
    supabase.rpc('get_life_state'),
    supabase.rpc('get_vehicle_state'),
  ])
  assert(!playerError && playerState, `player ${credential.name} has no citizen state`)
  assert(!worldError && worldState, `player ${credential.name} has no world state`)
  assert(!contextError && personalContext?.programs, `player ${credential.name} has no personal activity context: ${contextError?.message}`)
  assert(!lifeError && lifeState?.homes?.some(({ code }) => code === 'starter_apartment'), `player ${credential.name} has no permanent starter home: ${lifeError?.message}`)
  assert(!vehicleError && vehicleState?.catalog?.length === 7, `player ${credential.name} has no founding vehicle catalogue: ${vehicleError?.message}`)
  assert(Number.isSafeInteger(playerState.account.balance_cents) && playerState.account.balance_cents >= 0, `player ${credential.name} has an invalid balance`)
  const { data: societyState, error: societyError } = await supabase.rpc('get_society_state')
  assert(!societyError && societyState, `player ${credential.name} has no public society state: ${societyError?.message}`)
  assert(societyState.citizens.every((citizen) => !('user_id' in citizen) && !('email' in citizen)), 'public citizen projection leaked private identity data')
  players.push({ supabase, playerState, worldState, societyState, personalContext, lifeState, vehicleState })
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

const vehicleSeller = players.find(({ vehicleState }) => vehicleState.vehicles.some(({ transfer_locked }) => !transfer_locked))
const [vehicleBuyerB, vehicleBuyerC] = players.filter((player) => player !== vehicleSeller)
if (vehicleSeller) {
let { data: sellerVehicles, error: sellerVehiclesError } = await vehicleSeller.supabase.rpc('get_vehicle_state')
assert(!sellerVehiclesError, `seller garage unavailable: ${sellerVehiclesError?.message}`)
const otherVehicleModels = new Set([...vehicleBuyerB.vehicleState.vehicles, ...vehicleBuyerC.vehicleState.vehicles].map(({ vehicle_catalog_id }) => vehicle_catalog_id))
let resaleVehicle = sellerVehicles.vehicles.find(({ vehicle_catalog_id, transfer_locked }) => !transfer_locked && !otherVehicleModels.has(vehicle_catalog_id))
if (!resaleVehicle) {
  const candidate = sellerVehicles.catalog.find(({ id, price_cents, remaining_quantity }) => remaining_quantity > 0 && price_cents <= vehicleSeller.playerState.account.balance_cents && !sellerVehicles.vehicles.some(({ vehicle_catalog_id }) => vehicle_catalog_id === id) && !otherVehicleModels.has(id))
  if (candidate) {
    const purchaseKey = crypto.randomUUID()
    const { data: purchase, error: purchaseError } = await vehicleSeller.supabase.rpc('purchase_vehicle', { p_vehicle_catalog_id: candidate.id, p_idempotency_key: purchaseKey })
    assert(!purchaseError && purchase?.vehicle_id, `vehicle dealership purchase failed: ${purchaseError?.message}`)
    const { data: purchaseReplay, error: purchaseReplayError } = await vehicleSeller.supabase.rpc('purchase_vehicle', { p_vehicle_catalog_id: candidate.id, p_idempotency_key: purchaseKey })
    assert(!purchaseReplayError && purchaseReplay.vehicle_id === purchase.vehicle_id, 'vehicle purchase idempotency replay failed')
    ;({ data: sellerVehicles, error: sellerVehiclesError } = await vehicleSeller.supabase.rpc('get_vehicle_state'))
    assert(!sellerVehiclesError, `garage refresh failed: ${sellerVehiclesError?.message}`)
    resaleVehicle = sellerVehicles.vehicles.find(({ id }) => id === purchase.vehicle_id)
  }
}
const garageVehicle = resaleVehicle ?? sellerVehicles.vehicles.find(({ transfer_locked }) => !transfer_locked)
assert(garageVehicle, 'vehicle garage fixture is unavailable')
const { error: activeVehicleError } = await vehicleSeller.supabase.rpc('set_active_vehicle', { p_vehicle_id: garageVehicle.id, p_idempotency_key: crypto.randomUUID() })
assert(!activeVehicleError, `active vehicle selection failed: ${activeVehicleError?.message}`)
const { error: privateGarageError } = await vehicleSeller.supabase.rpc('set_garage_visibility', { p_show_vehicles_publicly: false, p_idempotency_key: crypto.randomUUID() })
assert(!privateGarageError, `garage privacy update failed: ${privateGarageError?.message}`)
const { data: privateGarage, error: privateGarageReadError } = await vehicleBuyerB.supabase.rpc('get_public_vehicle_profile', { p_citizen_id: vehicleSeller.playerState.citizen.id })
assert(!privateGarageReadError && privateGarage?.vehicles === null && privateGarage.collection_is_public === false, 'private garage exposed vehicle ownership')
const { error: publicGarageError } = await vehicleSeller.supabase.rpc('set_garage_visibility', { p_show_vehicles_publicly: true, p_idempotency_key: crypto.randomUUID() })
assert(!publicGarageError, `garage visibility restore failed: ${publicGarageError?.message}`)
if (resaleVehicle) {
const { data: vehicleListing, error: vehicleListingError } = await vehicleSeller.supabase.rpc('list_vehicle_for_resale', { p_vehicle_id: resaleVehicle.id, p_price_cents: 10_000, p_idempotency_key: crypto.randomUUID() })
assert(!vehicleListingError && vehicleListing?.listing_id, `vehicle resale listing failed: ${vehicleListingError?.message}`)
const vehicleBuyKeys = [crypto.randomUUID(), crypto.randomUUID()]
const vehicleBuys = await Promise.all([
  vehicleBuyerB.supabase.rpc('buy_vehicle_resale_listing', { p_listing_id: vehicleListing.listing_id, p_idempotency_key: vehicleBuyKeys[0] }),
  vehicleBuyerC.supabase.rpc('buy_vehicle_resale_listing', { p_listing_id: vehicleListing.listing_id, p_idempotency_key: vehicleBuyKeys[1] }),
])
assert(vehicleBuys.filter(({ error }) => !error).length === 1, 'exactly one concurrent vehicle buyer must settle the listing')
assert(vehicleBuys.filter(({ error }) => error).length === 1, 'losing concurrent vehicle buyer was not rejected')
const vehicleWinnerIndex = vehicleBuys[0].error ? 1 : 0
const vehicleWinner = vehicleWinnerIndex === 0 ? vehicleBuyerB : vehicleBuyerC
const vehicleLoser = vehicleWinnerIndex === 0 ? vehicleBuyerC : vehicleBuyerB
const { data: vehicleReplay, error: vehicleReplayError } = await vehicleWinner.supabase.rpc('buy_vehicle_resale_listing', { p_listing_id: vehicleListing.listing_id, p_idempotency_key: vehicleBuyKeys[vehicleWinnerIndex] })
assert(!vehicleReplayError && vehicleReplay.vehicle_id === resaleVehicle.id, 'vehicle resale idempotency replay failed')
const { data: winnerGarage, error: winnerGarageError } = await vehicleWinner.supabase.rpc('get_vehicle_state')
assert(!winnerGarageError && winnerGarage.vehicles.some(({ id }) => id === resaleVehicle.id) && winnerGarage.history.length > 0, 'vehicle ownership or transaction history did not persist')
await expectError(vehicleLoser.supabase.rpc('set_active_vehicle', { p_vehicle_id: resaleVehicle.id, p_idempotency_key: crypto.randomUUID() }), 'another citizen vehicle activation')
await expectError(vehicleLoser.supabase.from('citizen_vehicles').insert({ citizen_id: vehicleLoser.playerState.citizen.id, vehicle_catalog_id: resaleVehicle.vehicle_catalog_id, acquisition_type: 'dealership' }), 'direct vehicle ownership write')
console.log('✓ dealership purchase, garage persistence, active selection, privacy, resale concurrency, idempotency, and ownership controls work across players')
} else {
  unavailable('vehicle resale concurrency: finite QA catalogue exhausted across buyers')
}
await expectError(vehicleBuyerB.supabase.from('citizen_vehicles').insert({ citizen_id: vehicleBuyerB.playerState.citizen.id, vehicle_catalog_id: garageVehicle.vehicle_catalog_id, acquisition_type: 'dealership' }), 'direct vehicle ownership write')
} else {
  const fixturePlayer = players[0]
  await expectError(fixturePlayer.supabase.from('citizen_vehicles').insert({ citizen_id: fixturePlayer.playerState.citizen.id, vehicle_catalog_id: fixturePlayer.vehicleState.catalog[0].id, acquisition_type: 'dealership' }), 'direct vehicle ownership write')
  unavailable('vehicle ownership flows: no transferable QA garage fixture remains')
}

const refreshedLifePlayers = await Promise.all(players.map(async (player) => {
  const [{ data: playerState, error: playerError }, { data: lifeState, error: lifeError }] = await Promise.all([
    player.supabase.rpc('get_player_state'), player.supabase.rpc('get_life_state'),
  ])
  assert(!playerError && !lifeError, 'could not refresh QA lifestyle fixtures')
  return { ...player, playerState, lifeState }
}))
const homeBuyer = refreshedLifePlayers.find(({ lifeState }) => lifeState.homes.some(({ code }) => code === 'garden_cottage')) ?? refreshedLifePlayers.toSorted((a, b) => b.playerState.account.balance_cents - a.playerState.account.balance_cents)[0]
const lifeBuyer = refreshedLifePlayers.find(({ lifeState }) => lifeState.furnishings.length > 0) ?? refreshedLifePlayers.find(({ lifeState, playerState }) => lifeState.shop.some(({ id, price_cents, slot_type }) => slot_type && price_cents <= playerState.account.balance_cents && !lifeState.possessions.some((owned) => owned.possession_catalog_id === id)))
const concurrentLifeBuyer = refreshedLifePlayers.find(({ lifeState, playerState }) => lifeState.shop.some(({ id, price_cents }) => price_cents <= playerState.account.balance_cents && !lifeState.possessions.some(({ possession_catalog_id }) => possession_catalog_id === id))) ?? refreshedLifePlayers[2]
assert(lifeBuyer, 'no QA citizen has a furnished room or can afford a furnishing fixture')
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
assert(!homeBuyerLifeError && ownedHome, 'purchased home did not persist')
if (!ownedHome.is_primary) {
  const { error } = await homeBuyer.supabase.rpc('set_primary_residence', { p_residence_type: 'owned', p_residence_id: ownedHome.id, p_idempotency_key: crypto.randomUUID() })
  assert(!error, `owned home could not be selected as primary: ${error?.message}`)
}

const starterHome = lifeBuyer.lifeState.homes.find(({ is_primary }) => is_primary)
const cheapestFurnishing = lifeBuyer.lifeState.shop.find(({ id, price_cents, slot_type }) => slot_type && price_cents <= lifeBuyer.playerState.account.balance_cents && starterHome.allowed_slots.includes(slot_type) && !lifeBuyer.lifeState.possessions.some((owned) => owned.possession_catalog_id === id))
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
assert(!publicLifeError && publicLife && (!publicLife.can_visit || publicLife.primary_home) && !('balance_cents' in publicLife) && !('purchase_transaction_id' in publicLife), 'public lifestyle projection ignored access controls or leaked private financial data')

const unownedConcurrentItem = concurrentLifeBuyer.lifeState.shop.find(({ id, price_cents }) => price_cents <= concurrentLifeBuyer.playerState.account.balance_cents && !concurrentLifeBuyer.lifeState.possessions.some(({ possession_catalog_id }) => possession_catalog_id === id))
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
const foreignHomeOwner = refreshedLifePlayers.find((player) => player !== concurrentLifeBuyer)
await expectError(concurrentLifeBuyer.supabase.rpc('set_primary_home', { p_home_id: foreignHomeOwner.lifeState.homes[0].id, p_idempotency_key: crypto.randomUUID() }), 'another citizen home selection')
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

const [consumerA, consumerB, manufacturer] = players
let { data: manufacturerState, error: manufacturerStateError } = await manufacturer.supabase.rpc('get_player_state')
assert(!manufacturerStateError && manufacturerState, `manufacturer state refresh failed: ${manufacturerStateError?.message}`)
let workshop = manufacturerState.businesses.find(({ business_type }) => business_type === 'furniture_maker')
if (!workshop) {
  const { data, error } = await manufacturer.supabase.rpc('register_business', {
    p_name: `QA Furniture Works ${Date.now().toString(36)}`,
    p_business_type: 'furniture_maker', p_plot_id: null, p_idempotency_key: crypto.randomUUID(),
  })
  assert(!error && data?.business_id, `furniture workshop registration failed: ${error?.message}`)
  ;({ data: manufacturerState, error: manufacturerStateError } = await manufacturer.supabase.rpc('get_player_state'))
  assert(!manufacturerStateError, `manufacturer refresh after registration failed: ${manufacturerStateError?.message}`)
  workshop = manufacturerState.businesses.find(({ id }) => id === data.business_id)
}
assert(workshop, 'manufacturer has no furniture workshop')

let { data: manufacturerLife, error: manufacturerLifeError } = await manufacturer.supabase.rpc('get_life_state')
assert(!manufacturerLifeError, `manufacturer life state failed: ${manufacturerLifeError?.message}`)
const furnitureRecipe = manufacturerLife.consumer_recipes.find(({ code }) => code === 'make_green_sofa')
assert(furnitureRecipe, 'green sofa recipe is unavailable')
const { data: existingConsumerLife, error: existingConsumerLifeError } = await consumerB.supabase.rpc('get_life_state')
assert(!existingConsumerLifeError, `consumer state for connected-economy replay failed: ${existingConsumerLifeError?.message}`)
const existingConsumerPossession = existingConsumerLife.possessions.find(({ possession_catalog_id }) => String(possession_catalog_id) === String(furnitureRecipe.product_id))
const existingConnectedChain = Boolean(existingConsumerPossession)

if (!existingConnectedChain) {
let productStock = manufacturerLife.business_products.find(({ business_id, product_id }) => business_id === workshop.id && product_id === furnitureRecipe.product_id)
if (!productStock || productStock.quantity - productStock.reserved_quantity < 1) {
  const { data: manufacturerWealth, error: manufacturerWealthError } = await manufacturer.supabase.rpc('get_wealth_state')
  assert(!manufacturerWealthError, `manufacturer wealth state failed: ${manufacturerWealthError?.message}`)
  const productionLevel = manufacturerWealth.businesses.find(({ id }) => id === workshop.id)?.production_level ?? 0
  const batchSize = 1 + productionLevel
  for (const input of furnitureRecipe.inputs) {
    ;({ data: manufacturerState, error: manufacturerStateError } = await manufacturer.supabase.rpc('get_player_state'))
    assert(!manufacturerStateError, `manufacturer resource refresh failed: ${manufacturerStateError?.message}`)
    const citizenInput = manufacturerState.inventory.find(({ code }) => code === input.code)
    const requiredQuantity = input.quantity * batchSize
    const missing = Math.max(0, requiredQuantity - (citizenInput?.quantity - citizenInput?.reserved_quantity ?? 0))
    if (missing > 0) {
      const { data: freshWorld, error: freshWorldError } = await manufacturer.supabase.rpc('get_world_state')
      assert(!freshWorldError, `world refresh for inputs failed: ${freshWorldError?.message}`)
      const inputOrder = freshWorld.market_orders.find(({ resource_code, remaining_quantity, system_operated }) => resource_code === input.code && remaining_quantity >= missing && system_operated)
      assert(inputOrder, `no system ${input.code} order can supply the furniture recipe`)
      const { error } = await manufacturer.supabase.rpc('buy_market_order', { p_order_id: inputOrder.id, p_quantity: missing, p_idempotency_key: crypto.randomUUID() })
      assert(!error, `raw ${input.code} purchase failed: ${error?.message}`)
    }
    const { error: depositError } = await manufacturer.supabase.rpc('transfer_resources_to_business', {
      p_business_id: workshop.id, p_resource_code: input.code, p_quantity: requiredQuantity, p_idempotency_key: crypto.randomUUID(),
    })
    assert(!depositError, `${input.code} workshop deposit failed: ${depositError?.message}`)
  }
  const manufactureKey = crypto.randomUUID()
  const { data: run, error: manufactureError } = await manufacturer.supabase.rpc('manufacture_consumer_product', {
    p_business_id: workshop.id, p_recipe_id: furnitureRecipe.id, p_idempotency_key: manufactureKey,
  })
  assert(!manufactureError && run?.quantity_produced === batchSize, `furniture manufacture failed: ${manufactureError?.message}`)
  const { data: runReplay, error: runReplayError } = await manufacturer.supabase.rpc('manufacture_consumer_product', {
    p_business_id: workshop.id, p_recipe_id: furnitureRecipe.id, p_idempotency_key: manufactureKey,
  })
  assert(!runReplayError && runReplay.run_id === run.run_id, 'manufacturing idempotency replay failed')
}

for (const openListing of manufacturerLife.business_products
  .filter(({ business_id }) => business_id === workshop.id)
  .flatMap(({ listings }) => listings)
  .filter(({ status }) => status === 'open')) {
  const { error } = await manufacturer.supabase.rpc('cancel_consumer_listing', { p_listing_id: openListing.id, p_idempotency_key: crypto.randomUUID() })
  assert(!error, `stale shop listing cleanup failed: ${error?.message}`)
}
const { data: shopListing, error: shopListingError } = await manufacturer.supabase.rpc('list_consumer_product', {
  p_business_id: workshop.id, p_possession_catalog_id: furnitureRecipe.product_id,
  p_quantity: 1, p_unit_price_cents: 100, p_idempotency_key: crypto.randomUUID(),
})
assert(!shopListingError && shopListing?.listing_id, `player shop listing failed: ${shopListingError?.message}`)
const shopBuyKeys = [crypto.randomUUID(), crypto.randomUUID()]
const shopBuys = await Promise.all([
  consumerB.supabase.rpc('buy_consumer_product', { p_listing_id: shopListing.listing_id, p_idempotency_key: shopBuyKeys[0] }),
  consumerB.supabase.rpc('buy_consumer_product', { p_listing_id: shopListing.listing_id, p_idempotency_key: shopBuyKeys[1] }),
])
assert(shopBuys.filter(({ error }) => !error).length === 1, `exactly one concurrent shop buyer must settle one product: ${shopBuys.map(({ error }) => error?.message ?? 'settled').join(' | ')}`)
assert(shopBuys.filter(({ error }) => error).length === 1, 'oversold consumer product was not rejected')
const shopWinnerIndex = shopBuys[0].error ? 1 : 0
const shopWinner = consumerB
const shopLoser = consumerA
const shopPurchase = shopBuys[shopWinnerIndex].data
const { data: shopReplay, error: shopReplayError } = await shopWinner.supabase.rpc('buy_consumer_product', {
  p_listing_id: shopListing.listing_id, p_idempotency_key: shopBuyKeys[shopWinnerIndex],
})
assert(!shopReplayError && shopReplay.sale_id === shopPurchase.sale_id, 'consumer purchase idempotency replay failed')

let { data: winnerLife, error: winnerLifeError } = await shopWinner.supabase.rpc('get_life_state')
assert(!winnerLifeError, `consumer life refresh failed: ${winnerLifeError?.message}`)
const purchasedFurniture = winnerLife.possessions.find(({ id }) => id === shopPurchase.possession_id)
const winnerHome = winnerLife.homes.find(({ is_primary }) => is_primary)
assert(purchasedFurniture && purchasedFurniture.slot_type && winnerHome?.allowed_slots.includes(purchasedFurniture.slot_type), 'purchased furniture or compatible home is unavailable')
const { error: placeFurnitureError } = await shopWinner.supabase.rpc('furnish_home', {
  p_home_id: winnerHome.id, p_slot_type: purchasedFurniture.slot_type, p_citizen_possession_id: purchasedFurniture.id, p_idempotency_key: crypto.randomUUID(),
})
assert(!placeFurnitureError, `player-made furniture placement failed: ${placeFurnitureError?.message}`)
await expectError(shopWinner.supabase.rpc('list_possession_for_resale', {
  p_possession_id: purchasedFurniture.id, p_price_cents: 40_000, p_idempotency_key: crypto.randomUUID(),
}), 'equipped furniture resale')
const { error: unplaceError } = await shopWinner.supabase.rpc('unfurnish_home', {
  p_home_id: winnerHome.id, p_slot_type: purchasedFurniture.slot_type, p_idempotency_key: crypto.randomUUID(),
})
assert(!unplaceError, `furniture removal failed: ${unplaceError?.message}`)
const { data: resale, error: resaleError } = await shopWinner.supabase.rpc('list_possession_for_resale', {
  p_possession_id: purchasedFurniture.id, p_price_cents: 40_000, p_idempotency_key: crypto.randomUUID(),
})
assert(!resaleError && resale?.listing_id, `furniture resale listing failed: ${resaleError?.message}`)
let resaleBuyer = null
for (const candidate of [shopLoser, manufacturer]) {
  const { data: candidateLife, error } = await candidate.supabase.rpc('get_life_state')
  assert(!error, `resale buyer state failed: ${error?.message}`)
  if (!candidateLife.possessions.some(({ possession_catalog_id }) => possession_catalog_id === furnitureRecipe.product_id)) {
    resaleBuyer = candidate
    break
  }
}
assert(resaleBuyer, 'no eligible second-hand furniture buyer is available')
const { data: resalePurchase, error: resalePurchaseError } = await resaleBuyer.supabase.rpc('buy_resale_listing', {
  p_listing_id: resale.listing_id, p_idempotency_key: crypto.randomUUID(),
})
assert(!resalePurchaseError && resalePurchase?.possession_id === purchasedFurniture.id, `second-hand transfer failed: ${resalePurchaseError?.message}`)
const { data: gift, error: giftError } = await resaleBuyer.supabase.rpc('offer_possession_gift', {
  p_possession_id: purchasedFurniture.id, p_recipient_citizen_id: shopWinner.playerState.citizen.id,
  p_message: 'For your room.', p_idempotency_key: crypto.randomUUID(),
})
assert(!giftError && gift?.gift_id, `gift offer failed: ${giftError?.message}`)
const { error: giftAcceptError } = await shopWinner.supabase.rpc('respond_to_possession_gift', {
  p_gift_id: gift.gift_id, p_accept: true, p_idempotency_key: crypto.randomUUID(),
})
assert(!giftAcceptError, `gift acceptance failed: ${giftAcceptError?.message}`)
const { error: finalPlacementError } = await shopWinner.supabase.rpc('furnish_home', {
  p_home_id: winnerHome.id, p_slot_type: purchasedFurniture.slot_type, p_citizen_possession_id: purchasedFurniture.id, p_idempotency_key: crypto.randomUUID(),
})
assert(!finalPlacementError, `gifted furniture could not be displayed: ${finalPlacementError?.message}`)
console.log('✓ raw inputs, manufacturing, taxed shop sale, oversell protection, furnishing, resale, gifting, and ownership transfer form one genuine three-player chain')

} else {
  console.log('✓ previously settled connected-economy product remains owned after replay')
}

let { data: socialLifeA, error: socialLifeAError } = await consumerA.supabase.rpc('get_life_state')
assert(!socialLifeAError, `friend state A unavailable: ${socialLifeAError?.message}`)
if (!socialLifeA.friends.some(({ citizen_id }) => citizen_id === consumerB.playerState.citizen.id)) {
  let request = socialLifeA.friend_requests.find(({ sender_citizen_id, recipient_citizen_id }) => sender_citizen_id === consumerA.playerState.citizen.id && recipient_citizen_id === consumerB.playerState.citizen.id)
  if (!request) {
    const { data, error } = await consumerA.supabase.rpc('send_friend_request', { p_recipient_citizen_id: consumerB.playerState.citizen.id, p_idempotency_key: crypto.randomUUID() })
    assert(!error && data?.friend_request_id, `friend request failed: ${error?.message}`)
    request = { id: data.friend_request_id }
  }
  const { error } = await consumerB.supabase.rpc('respond_to_friend_request', { p_request_id: request.id, p_accept: true, p_idempotency_key: crypto.randomUUID() })
  assert(!error, `friend acceptance failed: ${error?.message}`)
}
const { error: privacyError } = await consumerA.supabase.rpc('set_home_access', { p_home_access: 'friends', p_idempotency_key: crypto.randomUUID() })
assert(!privacyError, `home privacy update failed: ${privacyError?.message}`)
const [{ data: friendVisit, error: friendVisitError }, { data: strangerVisit, error: strangerVisitError }] = await Promise.all([
  consumerB.supabase.rpc('get_public_life_profile', { p_citizen_id: consumerA.playerState.citizen.id }),
  manufacturer.supabase.rpc('get_public_life_profile', { p_citizen_id: consumerA.playerState.citizen.id }),
])
assert(!friendVisitError && friendVisit?.can_visit && Array.isArray(friendVisit.furnishings), 'friend could not visit a friends-only home')
assert(!strangerVisitError && !strangerVisit?.can_visit && strangerVisit?.primary_home === null, 'non-friend bypassed home privacy')
console.log('✓ mutual friendship and friends-only furnished home visits enforce privacy without exposing finances')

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
  unavailable('candidate endorsement: no presidential candidacy is currently open')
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
const [{ data: sellerGeography }, { data: buyerBGeography }, { data: buyerCGeography }] = await Promise.all([
  seller.supabase.rpc('get_geography_state'), buyerB.supabase.rpc('get_geography_state'), buyerC.supabase.rpc('get_geography_state'),
])
const listingRegion = sellerGeography.market_orders.find(({ id }) => id === listing.order_id)?.region_id
if (listingRegion && buyerBGeography.location.current_region_id === listingRegion && buyerCGeography.location.current_region_id === listingRegion) {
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
} else {
  const cancellation = await seller.supabase.rpc('cancel_market_order', { p_order_id: listing.order_id, p_idempotency_key: crypto.randomUUID() })
  assert(!cancellation.error, `could not release unused QA listing: ${cancellation.error?.message}`)
  unavailable('market-order concurrency: two QA buyers are not co-located with the listing')
}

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
if (unavailableScenarios) {
  console.log(`Multiplayer verification INCOMPLETE: ${unavailableScenarios} scenario(s) lacked prerequisites.`)
  process.exitCode = 2
}
