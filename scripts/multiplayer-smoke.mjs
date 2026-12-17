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
  const [{ data: playerState, error: playerError }, { data: worldState, error: worldError }] = await Promise.all([
    supabase.rpc('get_player_state'), supabase.rpc('get_world_state'),
  ])
  assert(!playerError && playerState, `player ${credential.name} has no citizen state`)
  assert(!worldError && worldState, `player ${credential.name} has no world state`)
  assert(Number.isSafeInteger(playerState.account.balance_cents) && playerState.account.balance_cents >= 0, `player ${credential.name} has an invalid balance`)
  const { data: societyState, error: societyError } = await supabase.rpc('get_society_state')
  assert(!societyError && societyState, `player ${credential.name} has no public society state: ${societyError?.message}`)
  assert(societyState.citizens.every((citizen) => !('user_id' in citizen) && !('email' in citizen)), 'public citizen projection leaked private identity data')
  players.push({ supabase, playerState, worldState, societyState })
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

const [seller, buyerB, buyerC] = players
const stock = seller.playerState.inventory.find((item) => item.quantity > 0)
assert(stock, 'player A needs at least one unreserved resource for the concurrency test')
const listKey = crypto.randomUUID()
const { data: listing, error: listingError } = await seller.supabase.rpc('place_sell_order', {
  p_resource_code: stock.code, p_quantity: 1, p_unit_price_cents: 123,
  p_business_id: null, p_idempotency_key: listKey,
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
await expectError(buyerB.supabase.rpc('catch_up_simulation'), 'authenticated simulation advancement')
const { error: policyError } = await buyerB.supabase.rpc('propose_policy', {
  p_title: 'Unauthorized test', p_summary: 'Must be rejected', p_policy_type: 'market_tax',
  p_proposed_value: 500, p_idempotency_key: crypto.randomUUID(),
})
assert(policyError, 'non-president policy proposal unexpectedly succeeded')
console.log('✓ direct balance writes, time advancement, and unauthorized policy actions are denied')

for (const { supabase } of players) await supabase.auth.signOut()
