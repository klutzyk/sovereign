import assert from "node:assert/strict"

const decision = { left: "ease", right: "lift", steady: "hold" }

export async function landFish(client, call, key, spot = "reeds", afterCast) {
  let { session } = await call(client, "begin_fishing", spot, key())
  assert.equal(session.catch, null)
  const id = session.id
  if (afterCast) await afterCast(id)
  ;({ session } = await call(client, "hook_fish", id, key()))
  while (session.status === "reeling") {
    ;({ session } = await call(client, "reel_fish", id, decision[session.cue], key()))
  }
  return id
}

export async function verifyPx1e2({ owner, citizen, authenticate, call, value, key, legacy, enterprise, listing }) {
  const [fisher, buyer, rival] = [await citizen(4), await citizen(5), await citizen(6)]
  const fisherId = (await call(fisher, "get_player_state")).citizen.id
  const buyerId = (await call(buyer, "get_player_state")).citizen.id
  const rivalId = (await call(rival, "get_player_state")).citizen.id

  const migrated = await call(legacy, "get_fish_exchange")
  assert.equal(migrated.inventory.length, 1)
  assert.equal(migrated.inventory[0].length_mm, null)
  assert.equal(migrated.inventory[0].caught_by_you, true)

  await assert.rejects(buyer.query("select * from private.fishing_catches"), /permission denied/)
  await assert.rejects(buyer.query("update public.resale_listings set status='sold'"), /permission denied/)
  await assert.rejects(call(fisher, "settle_fishing", "10000000-1000-0000-0000-100000000000", true, key()), /unavailable/)
  await assert.rejects(call(buyer, "list_fish_for_resale", migrated.inventory[0].id, 500, key()), /unavailable/)

  const catchSession = await landFish(fisher, call, key)
  const settlementKey = key()
  const caught = await call(fisher, "settle_fishing", catchSession, true, settlementKey)
  const fish = (await call(fisher, "get_fish_exchange")).inventory[0]
  assert.equal(caught.settled_specimen.length_mm, fish.length_mm)
  assert.equal(caught.settled_specimen.weight_g, fish.weight_g)
  assert.ok(fish.length_mm >= 90 && fish.length_mm <= 950 && fish.weight_g > 0)
  assert.equal(caught.collection[0].best_length_mm, fish.length_mm)
  assert.deepEqual(await call(fisher, "settle_fishing", catchSession, false, settlementKey), caught)
  assert.equal(await call(buyer, "get_public_fishing_collection", fisherId), null)
  await call(fisher, "set_fishing_collection_visibility", true, key())
  assert.ok((await call(buyer, "get_public_fishing_collection", fisherId)).some(({ species_id }) => species_id === fish.species_id))

  const offers = await call(fisher, "send_friend_request", buyerId, key())
  await call(buyer, "respond_to_friend_request", offers.friend_request_id, true, key())
  const expensive = await call(fisher, "list_fish_for_resale", fish.id, 100000000, key())
  await assert.rejects(call(fisher, "offer_fish_gift", fish.id, buyerId, "", key()), /reserved/)
  await assert.rejects(call(fisher, "list_fish_for_resale", fish.id, 1000, key()), /reserved/)
  await assert.rejects(call(buyer, "buy_resale_listing", expensive.listing_id, key()), /Insufficient funds/)
  await assert.rejects(call(buyer, "cancel_resale_listing", expensive.listing_id, key()), /not controlled/)
  await call(fisher, "cancel_resale_listing", expensive.listing_id, key())
  assert.equal((await call(fisher, "get_fish_exchange")).inventory[0].listing_id, null)

  const pending = await call(fisher, "offer_fish_gift", fish.id, buyerId, "For your collection", key())
  await assert.rejects(call(fisher, "list_fish_for_resale", fish.id, 1200, key()), /reserved/)
  assert.equal((await call(rival, "get_fish_exchange")).gifts.length, 0)
  await assert.rejects(call(rival, "respond_to_possession_gift", pending.gift_id, true, key()), /unavailable/)
  await call(buyer, "set_citizen_block", fisherId, true, key())
  assert.equal((await call(buyer, "get_fish_exchange")).gifts.length, 0)
  assert.equal(await call(buyer, "get_public_fishing_collection", fisherId), null)
  await assert.rejects(call(buyer, "respond_to_possession_gift", pending.gift_id, true, key()), /privacy/)
  await call(fisher, "respond_to_possession_gift", pending.gift_id, false, key())
  await call(buyer, "set_citizen_block", fisherId, false, key())
  // Blocking may remove the friendship. Re-establish it through the real consent RPC if needed.
  if (!(await call(fisher, "get_life_state")).friends.some(({ citizen_id }) => citizen_id === buyerId)) {
    const request = await call(fisher, "send_friend_request", buyerId, key())
    await call(buyer, "respond_to_friend_request", request.friend_request_id, true, key())
  }
  const gift = await call(fisher, "offer_fish_gift", fish.id, buyerId, "", key())
  await call(buyer, "respond_to_possession_gift", gift.gift_id, true, key())
  assert.equal((await call(buyer, "get_fish_exchange")).inventory[0].id, fish.id)
  assert.equal((await call(buyer, "get_fishing_state")).collection.length, 0)
  assert.equal((await call(fisher, "get_fishing_state")).collection[0].best_length_mm, fish.length_mm)

  const geography = await call(rival, "get_geography_state")
  const away = geography.regions.find(({ code }) => code === "willowmere")
  const origin = geography.location.current_region_id
  const fishListing = await call(buyer, "list_fish_for_resale", fish.id, 1601, key())
  await call(rival, "begin_travel", away.id, "public_coach", key())
  assert.equal((await call(rival, "get_fish_exchange")).market.length, 0)
  await assert.rejects(call(rival, "buy_resale_listing", fishListing.listing_id, key()), /Arrive/)
  const finishTravel = async (client, id) => {
    // Set the fixture's travel clock, then settle through the ordinary caller RPC.
    await owner.query("update public.travel_journeys set arrives_at=now()-interval '1 second', departed_at=now()-interval '1 hour' where citizen_id=$1 and status='travelling'", [id])
    await call(client, "finish_travel", key())
  }
  await finishTravel(rival, rivalId)
  await assert.rejects(call(rival, "buy_resale_listing", fishListing.listing_id, key()), /listing region/)
  await call(rival, "begin_travel", origin, "public_coach", key())
  await finishTravel(rival, rivalId)
  const keys = [key(), key()]
  const contenders = [fisher, rival]
  const balances = await Promise.all(contenders.map(async (client) => (await call(client, "get_player_state")).account.balance_cents))
  const beneficiaryBefore = (await call(buyer, "get_player_state")).account.balance_cents
  const settled = await Promise.allSettled(contenders.map((client, index) => call(client, "buy_resale_listing", fishListing.listing_id, keys[index])))
  assert.equal(settled.filter(({ status }) => status === "fulfilled").length, 1)
  const winner = settled.findIndex(({ status }) => status === "fulfilled")
  const transaction = settled[winner].value
  assert.deepEqual(await call(contenders[winner], "buy_resale_listing", fishListing.listing_id, keys[winner]), transaction)
  assert.equal((await call(contenders[winner], "get_fish_exchange")).inventory[0].id, fish.id)
  assert.equal((await call(contenders[winner], "get_player_state")).account.balance_cents, balances[winner] - 1601)
  assert.equal((await call(contenders[1-winner], "get_player_state")).account.balance_cents, balances[1-winner])
  assert.equal((await call(buyer, "get_player_state")).account.balance_cents, beneficiaryBefore + 1601 - transaction.tax_cents)
  assert.equal(await value(owner, "select sum(amount_cents)::int as value from public.ledger_entries where transaction_id=$1", [transaction.transaction_id]), 0)
  assert.ok((await call(buyer, "get_fish_exchange")).history.some(({ outcome }) => outcome === "sold"))
  assert.ok(transaction.tax_cents > 0)

  const releaseSession = await landFish(buyer, call, key)
  const released = await call(buyer, "settle_fishing", releaseSession, false, key())
  assert.equal(released.settled_specimen.kept, false)
  assert.ok(released.collection[0].best_weight_g > 0)
  assert.equal((await call(buyer, "get_fish_exchange")).inventory.length, 0)

  const discovery = await call(fisher, "get_town_discovery")
  assert.ok(discovery.some((entry) => entry.kind === "enterprise" && entry.id === enterprise.business_id))
  assert.ok(discovery.some((entry) => entry.kind === "work" && entry.id === enterprise.business_id))
  assert.ok(!discovery.some((entry) => entry.kind === "shop" && entry.id === listing.listing_id), "sold stock is absent")
  const event = await call(buyer, "create_community_event", origin, "art_exhibition", "River prints", "A small exhibition of citizen artwork.", new Date(Date.now()+3600000).toISOString(), new Date(Date.now()+7200000).toISOString(), key())
  assert.ok((await call(rival, "get_town_discovery")).some((entry) => entry.kind === "event" && entry.id === event.event_id))
  const rivalEvent = await call(rival, "create_community_event", origin, "art_exhibition", "Aster town sketches", "A small collection of citizen sketches.", new Date(Date.now()+3600000).toISOString(), new Date(Date.now()+7200000).toISOString(), key())
  assert.ok((await call(buyer, "get_town_discovery")).some((entry) => entry.kind === "event" && entry.id === rivalEvent.event_id))
  await call(rival, "set_citizen_block", buyerId, true, key())
  assert.ok(!(await call(rival, "get_town_discovery")).some((entry) => entry.citizen_id === buyerId))
  assert.ok(!(await call(buyer, "get_town_discovery")).some((entry) => entry.citizen_id === rivalId))
  await call(rival, "set_citizen_block", buyerId, false, key())
  console.log("PX-1E2 isolated PostgreSQL: historical ownership, specimen generation and records, no discovery from transfer, reservation, gifting consent, privacy, travel, funds, concurrent sale, ledger, replay, and genuine notices passed.")


  const employer = (await call(fisher, "get_world_state")).businesses.find((business) =>
    business.is_system_operated && business.job_slots > business.employee_count)
  await call(fisher, "take_job", employer.id, key())
  const otherTabs = [await authenticate(4), await authenticate(4)]
  const races = await Promise.allSettled([fisher, ...otherTabs].map((client) => call(client, "work_shift", key())))
  const paid = races.filter(({ status }) => status === "fulfilled")
  assert.equal(paid.length, 2)
  assert.deepEqual(paid.map(({ value }) => value.shifts_today).sort(), [1, 2])
  assert.ok(races.some((result) => result.status === "rejected" && /Both paid shifts/.test(result.reason.message)))
  assert.deepEqual((await call(fisher, "get_workplace")).weekly_limit, 8)
  for (const { value: shift } of paid) {
    assert.equal(shift.transaction_id, Number(shift.transaction_id))
    assert.equal(await value(owner, "select sum(amount_cents)::int as value from public.ledger_entries where transaction_id=$1", [shift.transaction_id]), 0)
  }
  console.log("Isolated concurrent employment passed: three sessions claimed exactly two paid shifts, with balanced receipts.");

  const garage = await call(fisher, "get_vehicle_state")
  const bike = garage.catalog.find((entry) => entry.category === "bicycle" && entry.remaining_quantity > 0)
  const vehicle = await call(fisher, "purchase_vehicle", bike.id, key())
  const dealer = await call(fisher, "list_vehicle_for_resale", vehicle.vehicle_id, 10000, key())
  const vehicleRace = await Promise.allSettled([buyer,rival].map((client) => call(client, "buy_vehicle_resale_listing", dealer.listing_id, key())))
  assert.equal(vehicleRace.filter(({ status }) => status === "fulfilled").length, 1)

  const election = await value(owner, "insert into public.elections(nation_id,title,status,starts_at,ends_at) select nation_id,'Fixture election','open',now()-interval '1 hour',now()+interval '24 hours' from public.citizens where id=$1 returning id as value", [fisherId])
  const candidate = await call(rival, "declare_candidacy", election, "Independent", "A fixture candidacy with a public statement.", key())
  const party = await call(fisher, "create_party", "Fixture Civic Party", "An isolated fixture party", "A long enough fixture manifesto for independent verification.", "#677a51", key())
  await call(fisher, "endorse_candidate", candidate.candidate_id, key())
  assert.ok((await call(buyer, "get_society_state")).parties.some((entry) => entry.id === party.party_id && entry.endorsed_candidate_id === candidate.candidate_id))

  const world = await call(fisher, "get_world_state")
  const order = world.market_orders.find((item) => item.resource_code === "wood" && item.system_operated && item.remaining_quantity > 0)
  await call(fisher, "buy_market_order", order.id, 1, key())
  const item = await call(fisher, "place_sell_order", "wood", 1, 400, null, key())
  const marketRace = await Promise.allSettled([buyer,rival].map((client) => call(client, "buy_market_order", item.order_id, 1, key())))
  assert.equal(marketRace.filter(({ status }) => status === "fulfilled").length, 1)
  console.log("Isolated smoke fixtures passed: finite stock resale concurrency, open candidacy endorsement, and co-located market order concurrency.")
}
