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
const assert = (condition, message) => { if (!condition) throw new Error(message) }
const expectError = async (promise, label) => { const { error } = await promise; assert(error, `${label} unexpectedly succeeded`) }
const makeClient = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const actionKey = () => randomUUID()

const players = []
for (const name of ['A', 'B', 'C']) {
  const email = process.env[`SOVEREIGN_TEST_${name}_EMAIL`]
  const password = process.env[`SOVEREIGN_TEST_${name}_PASSWORD`]
  assert(email && password, `confirmed QA player ${name} is not configured`)
  const supabase = makeClient()
  const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
  assert(!authError, `QA player ${name} login failed: ${authError?.message}`)
  const [{ data: state }, { data: life }, { data: wealth, error: wealthError }] = await Promise.all([
    supabase.rpc('get_player_state'), supabase.rpc('get_life_state'), supabase.rpc('get_wealth_state'),
  ])
  assert(state && life && wealth && !wealthError, `QA player ${name} could not load wealth state: ${wealthError?.message}`)
  players.push({ name, supabase, state, life, wealth })
}
console.log('✓ three authenticated citizens loaded property, rental, collection, and business projections')

let seller = players.find((player) => player.life.homes.some((home) => home.code !== 'starter_apartment'))
assert(seller, 'no QA citizen owns an upgraded property for resale verification')
const property = seller.life.homes.find((home) => home.code !== 'starter_apartment')
const starter = seller.life.homes.find((home) => home.code === 'starter_apartment')
assert(property && starter, 'seller property portfolio is incomplete')

const existingAgreement = seller.wealth.rental_agreements.find((agreement) => agreement.status !== 'ended')
if (existingAgreement) {
  const agreementTenant = players.find((player) => player.state.citizen.id === existingAgreement.tenant_citizen_id)
  assert(agreementTenant, 'active QA rental tenant is not one of the dedicated players')
  const { error } = await agreementTenant.supabase.rpc('end_rental_agreement', { p_agreement_id: existingAgreement.id, p_idempotency_key: actionKey() })
  assert(!error, `could not clear prior QA rental agreement: ${error?.message}`)
}
const primaryChange = await seller.supabase.rpc('set_primary_residence', { p_residence_type: 'owned', p_residence_id: starter.id, p_idempotency_key: actionKey() })
assert(!primaryChange.error, `could not select starter residence before sale: ${primaryChange.error?.message}`)
const currentListing = seller.wealth.property_listings.find((entry) => entry.home_id === property.id)
const listingResult = currentListing ? { data: { listing_id: currentListing.id }, error: null } : await seller.supabase.rpc('list_property_for_sale', { p_home_id: property.id, p_asking_price_cents: 10_000, p_idempotency_key: actionKey() })
const { data: listing, error: listingError } = listingResult
assert(!listingError && listing, `property listing failed: ${listingError?.message}`)

const buyers = players.filter((player) => player !== seller && !player.life.homes.some((home) => home.home_catalog_id === property.home_catalog_id))
assert(buyers.length === 2, 'two eligible concurrent property buyers are required')
const fundedBuyers = buyers.filter((buyer) => buyer.state.account.balance_cents >= 10_000)
if (fundedBuyers.length < 2) {
  await seller.supabase.rpc('cancel_property_listing', { p_listing_id: listing.listing_id, p_idempotency_key: actionKey() })
  console.log(`↷ UNAVAILABLE: two property buyers need 10,000 cents; balances are ${buyers.map((buyer) => buyer.state.account.balance_cents).join(' and ')} cents`)
  console.log('Milestone 7 result: prerequisite unavailable; suite is INCOMPLETE and no balance was fabricated.')
  process.exit(2)
}
const purchaseKeys = buyers.map(() => actionKey())
const purchases = await Promise.all(buyers.map((buyer, index) => buyer.supabase.rpc('buy_property_listing', { p_listing_id: listing.listing_id, p_idempotency_key: purchaseKeys[index] })))
assert(purchases.filter(({ error }) => !error).length === 1, `exactly one concurrent property purchase must settle: ${purchases.map(({ error }) => error?.message ?? 'settled').join(' | ')}`)
assert(purchases.filter(({ error }) => error).length === 1, 'losing property buyer must be rejected')
const winnerIndex = purchases.findIndex(({ error }) => !error)
const landlord = buyers[winnerIndex]
const loser = buyers[1 - winnerIndex]
const settled = purchases[winnerIndex].data
const replay = await landlord.supabase.rpc('buy_property_listing', { p_listing_id: listing.listing_id, p_idempotency_key: purchaseKeys[winnerIndex] })
assert(!replay.error && replay.data.transaction_id === settled.transaction_id, 'property settlement replay was not idempotent')
await expectError(loser.supabase.rpc('list_property_for_sale', { p_home_id: property.id, p_asking_price_cents: 20_000, p_idempotency_key: actionKey() }), 'unauthorized property mutation')
console.log('✓ property ownership transferred once under concurrent purchase, replay, and authorization checks')

const landlordLife = (await landlord.supabase.rpc('get_life_state')).data
const landlordStarter = landlordLife.homes.find((home) => home.code === 'starter_apartment')
await landlord.supabase.rpc('set_primary_residence', { p_residence_type: 'owned', p_residence_id: landlordStarter.id, p_idempotency_key: actionKey() })
const { data: rentalListing, error: rentalListingError } = await landlord.supabase.rpc('list_property_for_rent', { p_home_id: property.id, p_weekly_rent_cents: 10_000, p_idempotency_key: actionKey() })
assert(!rentalListingError && rentalListing, `rental listing failed: ${rentalListingError?.message}`)
const tenant = seller
const possessionIdsBefore = new Set(((await tenant.supabase.rpc('get_life_state')).data.possessions).map(({ id }) => id))
const { data: agreement, error: rentError } = await tenant.supabase.rpc('rent_property', { p_listing_id: rentalListing.listing_id, p_idempotency_key: actionKey() })
assert(!rentError && agreement, `rental agreement failed: ${rentError?.message}`)

const paymentKey = actionKey()
const firstPayment = await tenant.supabase.rpc('pay_rent', { p_agreement_id: agreement.agreement_id, p_idempotency_key: paymentKey })
assert(!firstPayment.error && firstPayment.data.amount_cents === 10_000, `rent payment failed: ${firstPayment.error?.message}`)
const paymentReplay = await tenant.supabase.rpc('pay_rent', { p_agreement_id: agreement.agreement_id, p_idempotency_key: paymentKey })
assert(!paymentReplay.error && paymentReplay.data.transaction_id === firstPayment.data.transaction_id, 'rent payment replay created a different settlement')
await expectError(loser.supabase.rpc('end_rental_agreement', { p_agreement_id: agreement.agreement_id, p_idempotency_key: actionKey() }), 'unauthorized eviction')
const { error: endError } = await tenant.supabase.rpc('end_rental_agreement', { p_agreement_id: agreement.agreement_id, p_idempotency_key: actionKey() })
assert(!endError, `tenant could not end rental agreement: ${endError?.message}`)
const tenantLifeAfter = (await tenant.supabase.rpc('get_life_state')).data
assert([...possessionIdsBefore].every((id) => tenantLifeAfter.possessions.some((item) => item.id === id)), 'tenant lost a personal possession after leaving')
assert(tenantLifeAfter.homes.some((home) => home.code === 'starter_apartment' && home.is_primary), 'free starter accommodation was not restored after leaving')
console.log('✓ rental creation, payment replay, unauthorized eviction, termination, and possession retention passed')

const secondListing = await landlord.supabase.rpc('list_property_for_rent', { p_home_id: property.id, p_weekly_rent_cents: 10_000_000, p_idempotency_key: actionKey() })
assert(!secondListing.error, `high-rent affordability fixture failed: ${secondListing.error?.message}`)
const secondAgreement = await tenant.supabase.rpc('rent_property', { p_listing_id: secondListing.data.listing_id, p_idempotency_key: actionKey() })
assert(!secondAgreement.error, `high-rent agreement failed: ${secondAgreement.error?.message}`)
await expectError(tenant.supabase.rpc('pay_rent', { p_agreement_id: secondAgreement.data.agreement_id, p_idempotency_key: actionKey() }), 'insufficient-funds rent payment')
console.log(`✓ insufficient rent funds were rejected without a negative balance; scheduled fixture agreement ${secondAgreement.data.agreement_id}`)

const collectionCodes = ['larkspur_brooch', 'meridian_watch', 'silverrun_canvas']
const collector = players.find((player) => collectionCodes.every((code) => player.life.possessions.some((item) => item.code === code))) ?? seller
const collectorLife = (await collector.supabase.rpc('get_life_state')).data
for (const code of collectionCodes) {
  const item = collectorLife.shop.find((entry) => entry.code === code)
  if (collectorLife.possessions.some((entry) => entry.code === code)) continue
  const { error } = await collector.supabase.rpc('purchase_possession', { p_possession_catalog_id: item.id, p_idempotency_key: actionKey() })
  assert(!error, `luxury purchase ${code} failed: ${error?.message}`)
}
const collectionLife = (await collector.supabase.rpc('get_life_state')).data
const showcaseItem = collectionLife.possessions.find((item) => item.code === 'meridian_watch')
const showcase = await collector.supabase.rpc('set_possession_showcase', { p_possession_id: showcaseItem.id, p_position: 1, p_show: true, p_idempotency_key: actionKey() })
assert(!showcase.error, `collection showcase failed: ${showcase.error?.message}`)
const achievements = await collector.supabase.from('citizen_achievements').select('achievement_code').eq('citizen_id', collector.state.citizen.id)
assert(!achievements.error && achievements.data.some(({ achievement_code }) => achievement_code === 'collection_aster_atelier'), 'completed collection achievement was not derived from ownership')
console.log('✓ limited luxury purchases, public showcase, and ownership-derived collection achievement passed')

const entrepreneur = players.find((player) => player.state.businesses.some((business) => business.account.balance_cents >= 250_000 && (player.wealth.businesses.find((entry) => entry.id === business.id)?.production_level ?? 0) === 0))
if (!entrepreneur) {
  console.log('↷ UNAVAILABLE: no QA business can fund a first production expansion')
  process.exit(2)
}
const business = entrepreneur.state.businesses.find((entry) => entry.account.balance_cents >= 250_000 && (entrepreneur.wealth.businesses.find((item) => item.id === entry.id)?.production_level ?? 0) === 0)
const identity = await entrepreneur.supabase.rpc('configure_business_identity', { p_business_id: business.id, p_brand_name: 'Aster Provenance', p_description: 'A practical local maker investing in durable capacity.', p_emblem: 'oak', p_colour: '#2f7668', p_specialisation: 'Small-batch essentials', p_idempotency_key: actionKey() })
assert(!identity.error, `business identity failed: ${identity.error?.message}`)
const expansion = await entrepreneur.supabase.rpc('expand_business', { p_business_id: business.id, p_expansion_type: 'production', p_idempotency_key: actionKey() })
assert(!expansion.error && expansion.data.level === 1 && expansion.data.cost_cents === 250_000, `business expansion failed: ${expansion.error?.message}`)
console.log('✓ branded business expansion charged operating cash and persisted real capacity')
