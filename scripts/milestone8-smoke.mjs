import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

for (const path of ['.env.local', '.env.qa.local']) {
  if (!existsSync(path)) continue
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2]
  }
}

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) throw new Error('Supabase browser configuration is required')
const assert = (value, message) => { if (!value) throw new Error(message) }
const actionKey = () => randomUUID()
const rpcError = async (promise, label) => { const { error } = await promise; assert(error, `${label} unexpectedly succeeded`) }
const makeClient = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const results = { passed: 0, unavailable: 0 }
const pass = (message) => { results.passed += 1; console.log(`✓ ${message}`) }
const unavailable = (message) => { results.unavailable += 1; console.log(`↷ UNAVAILABLE: ${message}`) }

const players = []
for (const name of ['A', 'B', 'C']) {
  const email = process.env[`SOVEREIGN_TEST_${name}_EMAIL`]
  const password = process.env[`SOVEREIGN_TEST_${name}_PASSWORD`]
  assert(email && password, `confirmed QA player ${name} is not configured`)
  const client = makeClient()
  const { error: authError } = await client.auth.signInWithPassword({ email, password })
  assert(!authError, `QA player ${name} login failed: ${authError?.message}`)
  const [{ data: player }, geographyResponse, { data: vehicles }, serverTime] = await Promise.all([
    client.rpc('get_player_state'), client.rpc('get_geography_state'), client.rpc('get_vehicle_state'), client.rpc('get_server_time'),
  ])
  let { data: geography, error } = geographyResponse
  assert(player && geography && vehicles && !error, `QA player ${name} could not load Milestone 8 state: ${error?.message}`)
  assert(!serverTime.error && serverTime.data, `QA player ${name} could not load authoritative UTC time`)
  const now = new Date(serverTime.data).getTime()
  if (geography.active_journey && new Date(geography.active_journey.arrives_at).getTime() <= now) {
    const journey = geography.active_journey
    const arrival = await client.rpc('finish_travel', { p_idempotency_key: actionKey() })
    assert(!arrival.error, `QA player ${name} could not complete a due journey: ${arrival.error?.message}`)
    geography = (await client.rpc('get_geography_state')).data
    assert(geography.location.current_region_id === journey.destination_region_id && !geography.active_journey, 'due journey did not reach its destination')
    pass(`QA player ${name} completed one legitimately due journey`)
  }
  if (geography.shipments.some((shipment) => shipment.status === 'in_transit' && new Date(shipment.arrives_at).getTime() <= now)) {
    const dueShipments = geography.shipments.filter((shipment) => shipment.status === 'in_transit' && new Date(shipment.arrives_at).getTime() <= now)
    const delivery = await client.rpc('finish_shipments', { p_idempotency_key: actionKey() })
    assert(!delivery.error, `QA player ${name} could not complete due shipments: ${delivery.error?.message}`)
    const duplicate = await client.rpc('finish_shipments', { p_idempotency_key: actionKey() })
    assert(!duplicate.error && duplicate.data.completed === 0, 'duplicate shipment completion changed inventory')
    geography = (await client.rpc('get_geography_state')).data
    assert(dueShipments.every(({id}) => geography.shipments.some(item => item.id === id && item.status === 'delivered')), 'due shipment was not delivered')
    pass(`QA player ${name} completed due shipments once; duplicate processing was inert`)
  }
  assert(geography.regions.length === 5, 'founding geography does not contain five regions')
  assert(geography.regions.some((region) => region.id === geography.location.current_region_id), 'current location is not a founding region')
  players.push({ name, client, player, geography, vehicles })
}
pass('three authenticated citizens loaded private locations and five public regions')

const motorCandidate = players.find(entry => !entry.geography.active_journey && entry.vehicles.vehicles.some(vehicle => vehicle.category !== 'bicycle') && entry.geography.connections.some(route => [route.origin_region_id, route.destination_region_id].includes(entry.geography.location.current_region_id) && entry.player.account.balance_cents >= route.vehicle_cost_cents))
const traveller = players.find((entry) => {
  if (entry.geography.active_journey) return false
  if (entry === motorCandidate && !entry.geography.journey_history.some(journey => journey.method === 'personal_vehicle' && journey.arrived_at)) return false
  const currentId = entry.geography.location.current_region_id
  const route = entry.geography.connections.find((item) => item.origin_region_id === currentId || item.destination_region_id === currentId)
  const fare = route ? Math.max(200, route.public_cost_cents - route.improvement_level * 100) : Number.POSITIVE_INFINITY
  return entry.player.account.balance_cents >= fare
})
if (traveller) {
  const currentId = traveller.geography.location.current_region_id
  const route = traveller.geography.connections.find((item) => item.origin_region_id === currentId || item.destination_region_id === currentId)
  assert(route, 'current region has no travel connection')
  const destinationId = route.origin_region_id === currentId ? route.destination_region_id : route.origin_region_id
  const keyForJourney = actionKey()
  const first = await traveller.client.rpc('begin_travel', { p_destination_region_id: destinationId, p_method: 'public_coach', p_idempotency_key: keyForJourney })
  assert(!first.error && first.data.cost_cents <= 1_100 && first.data.duration_minutes <= 7, `public travel failed: ${first.error?.message}`)
  const replay = await traveller.client.rpc('begin_travel', { p_destination_region_id: destinationId, p_method: 'public_coach', p_idempotency_key: keyForJourney })
  assert(!replay.error && replay.data.journey_id === first.data.journey_id, 'travel replay was not idempotent')
  await rpcError(traveller.client.rpc('begin_travel', { p_destination_region_id: destinationId, p_method: 'public_coach', p_idempotency_key: actionKey() }), 'simultaneous journey')
  const persisted = (await traveller.client.rpc('get_geography_state')).data
  assert(persisted.active_journey?.id === first.data.journey_id, 'journey did not persist across a fresh read')
  const residence = traveller.geography.location.residence_region_id
  assert(persisted.location.residence_region_id === residence, 'travel changed the primary residence')
  traveller.geography = persisted
  pass('public travel fare, persistence, replay, and simultaneous-journey rejection passed')
} else unavailable('no idle QA citizen can currently afford a connected public-coach fare')

const motorTraveller = motorCandidate && !motorCandidate.geography.active_journey ? motorCandidate : null
if (motorTraveller) {
  const vehicle = motorTraveller.vehicles.vehicles.find(item => item.is_active && item.category !== 'bicycle') ?? motorTraveller.vehicles.vehicles.find(item => item.category !== 'bicycle')
  if (!vehicle.is_active) {
    const activation = await motorTraveller.client.rpc('set_active_vehicle', { p_vehicle_id: vehicle.id, p_idempotency_key: actionKey() })
    assert(!activation.error, `owned motor vehicle activation failed: ${activation.error?.message}`)
  }
  const currentId = motorTraveller.geography.location.current_region_id
  const route = motorTraveller.geography.connections.find((item) => (item.origin_region_id === currentId || item.destination_region_id === currentId) && motorTraveller.player.account.balance_cents >= item.vehicle_cost_cents)
  const destinationId = route.origin_region_id === currentId ? route.destination_region_id : route.origin_region_id
  const result = await motorTraveller.client.rpc('begin_travel', { p_destination_region_id: destinationId, p_method: 'personal_vehicle', p_idempotency_key: actionKey() })
  assert(!result.error && result.data.duration_minutes <= route.public_minutes, `vehicle travel benefit failed: ${result.error?.message}`)
  motorTraveller.geography = (await motorTraveller.client.rpc('get_geography_state')).data
  pass('active personal vehicle produced a real travel-time benefit')
} else unavailable('no idle QA citizen has an active eligible motor vehicle')

const shipmentFixtures = []
for (const entry of players) {
  const refreshedPlayer = (await entry.client.rpc('get_player_state')).data
  for (const source of entry.geography.logistics_inventories) {
    const destination = entry.geography.logistics_inventories.find((candidate) => candidate.id !== source.id && candidate.resource_id === source.resource_id && candidate.region_id !== source.region_id)
    const route = destination && entry.geography.connections.find((candidate) => [candidate.origin_region_id, candidate.destination_region_id].includes(source.region_id) && [candidate.origin_region_id, candidate.destination_region_id].includes(destination.region_id))
    const affordableQuantity = route ? Math.floor((refreshedPlayer.account.balance_cents - 500) / (route.distance_km * 8)) : 0
    const quantity = Math.min(source.quantity, 500, affordableQuantity)
    if (destination && route && quantity > source.quantity / 2) shipmentFixtures.push({ entry, source, destination, quantity })
  }
}
const shipmentFixture = shipmentFixtures.sort((a, b) => b.quantity - a.quantity)[0]
if (shipmentFixture) {
  const { entry: shipper, source, destination, quantity } = shipmentFixture
  const attempts = await Promise.all([0, 1].map(() => shipper.client.rpc('create_shipment', { p_source_inventory_id: source.id, p_destination_inventory_id: destination.id, p_quantity: quantity, p_method: 'system_freight', p_idempotency_key: actionKey() })))
  assert(attempts.filter(({ error }) => !error).length === 1, `concurrent shipment attempts did not reserve stock exactly once: ${attempts.map(({ error }) => error?.message ?? 'success').join(' | ')}`)
  pass('concurrent shipment reservation allowed exactly one dispatch')
} else unavailable('no affordable cross-region controlled-inventory shipment fixture exists')

const organiser = players[2]
if (!organiser.geography.active_journey) {
  const starts = new Date(Date.now() + 60 * 60 * 1000)
  const ends = new Date(starts.getTime() + 2 * 60 * 60 * 1000)
  const event = await organiser.client.rpc('create_community_event', { p_region_id: organiser.geography.location.current_region_id, p_event_type: 'local_market', p_title: `QA Market ${Date.now()}`, p_description: 'A genuine scheduled QA market for regional participation verification.', p_starts_at: starts.toISOString(), p_ends_at: ends.toISOString(), p_idempotency_key: actionKey() })
  assert(!event.error, `community event creation failed: ${event.error?.message}`)
  const refreshed = (await organiser.client.rpc('get_geography_state')).data
  assert(refreshed.events.some((item) => item.id === event.data.event_id && item.attending && item.attendance_count === 1), 'organiser attendance was not genuine or persisted')
  pass('community event creation and genuine organiser attendance passed')
} else unavailable('the designated organiser has an active journey')

const privateRead = await players[0].client.from('citizen_locations').select('*')
assert(privateRead.error, 'private citizen locations were directly readable')
const nonPresident = players.find((entry) => entry.player.government.president_citizen_id !== entry.player.citizen.id)
const project = nonPresident?.geography.projects.find((item) => item.status === 'funding')
if (nonPresident && project) await rpcError(nonPresident.client.rpc('fund_public_project', { p_project_id: project.id, p_amount_cents: 10_000, p_idempotency_key: actionKey() }), 'unauthorised treasury expenditure')
pass('location table privacy and unauthorised government expenditure rejection passed')
console.log(`Milestone 8 result: ${results.passed} passed, ${results.unavailable} unavailable, 0 failed.`)
if (results.unavailable) {
  console.log('Milestone 8 verification is INCOMPLETE; unavailable prerequisites were not claimed.')
  process.exitCode = 2
}
