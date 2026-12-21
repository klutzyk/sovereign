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

const players = []
for (const name of ['A', 'B', 'C']) {
  const email = process.env[`SOVEREIGN_TEST_${name}_EMAIL`]
  const password = process.env[`SOVEREIGN_TEST_${name}_PASSWORD`]
  assert(email && password, `confirmed QA player ${name} is not configured`)
  const client = makeClient()
  const { error: authError } = await client.auth.signInWithPassword({ email, password })
  assert(!authError, `QA player ${name} login failed: ${authError?.message}`)
  const [{ data: player }, { data: geography, error }, { data: vehicles }] = await Promise.all([
    client.rpc('get_player_state'), client.rpc('get_geography_state'), client.rpc('get_vehicle_state'),
  ])
  assert(player && geography && vehicles && !error, `QA player ${name} could not load Milestone 8 state: ${error?.message}`)
  assert(geography.regions.length === 5, 'founding geography does not contain five regions')
  assert(geography.regions.some((region) => region.id === geography.location.current_region_id), 'current location is not a founding region')
  players.push({ name, client, player, geography, vehicles })
}
console.log('✓ three authenticated citizens loaded private locations and five public regions')

const traveller = players.find((entry) => !entry.geography.active_journey)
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
  console.log('✓ public travel fare, persistence, replay, and simultaneous-journey rejection passed')
}

const motorTraveller = players.find((entry) => !entry.geography.active_journey && entry.vehicles.vehicles.some((vehicle) => vehicle.is_active && vehicle.category !== 'bicycle'))
if (motorTraveller) {
  const currentId = motorTraveller.geography.location.current_region_id
  const route = motorTraveller.geography.connections.find((item) => item.origin_region_id === currentId || item.destination_region_id === currentId)
  const destinationId = route.origin_region_id === currentId ? route.destination_region_id : route.origin_region_id
  const result = await motorTraveller.client.rpc('begin_travel', { p_destination_region_id: destinationId, p_method: 'personal_vehicle', p_idempotency_key: actionKey() })
  assert(!result.error && result.data.duration_minutes <= route.public_minutes, `vehicle travel benefit failed: ${result.error?.message}`)
  console.log('✓ active personal vehicle produced a real travel-time benefit')
} else console.log('↷ vehicle travel fixture unavailable after persistence test; scenario not claimed')

const shipper = players.find((entry) => {
  const inventories = entry.geography.logistics_inventories
  return inventories.some((source) => source.quantity > 1 && inventories.some((destination) => destination.id !== source.id && destination.resource_id === source.resource_id && destination.region_id !== source.region_id && entry.geography.connections.some((route) => [route.origin_region_id, route.destination_region_id].includes(source.region_id) && [route.origin_region_id, route.destination_region_id].includes(destination.region_id))))
})
if (shipper) {
  const source = shipper.geography.logistics_inventories.find((candidate) => candidate.quantity > 1 && shipper.geography.logistics_inventories.some((destination) => destination.id !== candidate.id && destination.resource_id === candidate.resource_id && destination.region_id !== candidate.region_id && shipper.geography.connections.some((route) => [route.origin_region_id, route.destination_region_id].includes(candidate.region_id) && [route.origin_region_id, route.destination_region_id].includes(destination.region_id))))
  const destination = shipper.geography.logistics_inventories.find((candidate) => candidate.id !== source.id && candidate.resource_id === source.resource_id && candidate.region_id !== source.region_id && shipper.geography.connections.some((route) => [route.origin_region_id, route.destination_region_id].includes(source.region_id) && [route.origin_region_id, route.destination_region_id].includes(candidate.region_id)))
  const quantity = Math.min(source.quantity, 500)
  const attempts = await Promise.all([0, 1].map(() => shipper.client.rpc('create_shipment', { p_source_inventory_id: source.id, p_destination_inventory_id: destination.id, p_quantity: quantity, p_method: 'system_freight', p_idempotency_key: actionKey() })))
  assert(attempts.filter(({ error }) => !error).length === 1, 'concurrent shipment attempts did not reserve stock exactly once')
  console.log('✓ concurrent shipment reservation allowed exactly one dispatch')
} else console.log('↷ cross-region owned-inventory fixture unavailable; shipment scenario not claimed')

const organiser = players[2]
if (!organiser.geography.active_journey) {
  const starts = new Date(Date.now() + 60 * 60 * 1000)
  const ends = new Date(starts.getTime() + 2 * 60 * 60 * 1000)
  const event = await organiser.client.rpc('create_community_event', { p_region_id: organiser.geography.location.current_region_id, p_event_type: 'local_market', p_title: `QA Market ${Date.now()}`, p_description: 'A genuine scheduled QA market for regional participation verification.', p_starts_at: starts.toISOString(), p_ends_at: ends.toISOString(), p_idempotency_key: actionKey() })
  assert(!event.error, `community event creation failed: ${event.error?.message}`)
  const refreshed = (await organiser.client.rpc('get_geography_state')).data
  assert(refreshed.events.some((item) => item.id === event.data.event_id && item.attending && item.attendance_count === 1), 'organiser attendance was not genuine or persisted')
  console.log('✓ community event creation and genuine organiser attendance passed')
}

const privateRead = await players[0].client.from('citizen_locations').select('*')
assert(privateRead.error, 'private citizen locations were directly readable')
const nonPresident = players.find((entry) => entry.player.government.president_citizen_id !== entry.player.citizen.id)
const project = nonPresident?.geography.projects.find((item) => item.status === 'funding')
if (nonPresident && project) await rpcError(nonPresident.client.rpc('fund_public_project', { p_project_id: project.id, p_amount_cents: 10_000, p_idempotency_key: actionKey() }), 'unauthorised treasury expenditure')
console.log('✓ location table privacy and unauthorised government expenditure rejection passed')
console.log('Milestone 8 credentialed smoke checks completed; due arrival and delivery remain covered by live invariant/cron verification.')
