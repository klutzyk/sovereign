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
const clients = []
for (const name of ['A', 'B', 'C']) {
  const email = process.env[`SOVEREIGN_TEST_${name}_EMAIL`]
  const password = process.env[`SOVEREIGN_TEST_${name}_PASSWORD`]
  assert(email && password, `confirmed QA player ${name} is not configured`)
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await client.auth.signInWithPassword({ email, password })
  assert(!error, `QA player ${name} login failed: ${error?.message}`)
  const [{ data: player }, { data: logistics, error: logisticsError }, { data: geography }] = await Promise.all([
    client.rpc('get_player_state'), client.rpc('get_logistics_state'), client.rpc('get_geography_state'),
  ])
  assert(player && logistics && geography && !logisticsError, `QA player ${name} could not load logistics state: ${logisticsError?.message}`)
  clients.push({ name, client, player, logistics, geography })
}
console.log('✓ three authenticated citizens loaded private logistics read models')

const directRead = await clients[0].client.from('delivery_contracts').select('*')
assert(directRead.error, 'delivery contracts were directly readable by a browser role')
const unauthorised = await clients[1].client.rpc('configure_logistics_service', {
  p_business_id: clients[0].player.businesses[0]?.id ?? -1,
  p_base_price_cents: 3000,
  p_per_km_cents: 100,
  p_per_unit_cents: 40,
  p_advertised: true,
  p_idempotency_key: crypto.randomUUID(),
})
assert(unauthorised.error, 'a citizen configured a logistics business they do not control')
console.log('✓ logistics tables deny direct reads and ownership checks reject unauthorised configuration')

const forestry = clients.find(({ player }) => player.businesses.some((business) => business.business_type === 'timber'))
const carrier = clients.find(({ logistics }) => logistics.owned_businesses.some((business) => business.vehicles.length && business.service?.advertised))
const furniture = clients.find(({ player }) => player.businesses.some((business) => business.business_type === 'furniture_maker'))
const missing = []
if (!forestry) missing.push('a QA-owned timber business')
if (!carrier) missing.push('a funded QA logistics business with an advertised commercial vehicle')
if (!furniture) missing.push('a QA-owned furniture business')
if (missing.length) {
  console.log(`↷ UNAVAILABLE: required cross-player supply chain lacks ${missing.join(', ')}`)
  console.log('Logistics result: 2 passed, 1 unavailable, 0 failed. Verification is INCOMPLETE; no funds or ownership were fabricated.')
  process.exitCode = 2
} else {
  console.log('✓ three-player forestry, carrier and furniture prerequisites are present')
  console.log('↷ UNAVAILABLE: supply-chain settlement still requires a funded, co-located timber purchase and a real accepted delivery.')
  console.log('Logistics result: prerequisite authority passed, full contract settlement is INCOMPLETE.')
  process.exitCode = 2
}
