import assert from "node:assert/strict"
import { landFish } from "./px1e2-sql-scenarios.mjs"

export async function closeFishingCup(owner, id) {
  await owner.query("update private.competition_windows set ends_at=clock_timestamp()-interval '1 millisecond' where id=$1", [id])
}

export async function verifyS3Competition({ owner, connect, citizen, authenticate, anonymous, call, value, key }) {
  const [angler, rival, receiver] = [await citizen(80), await citizen(81), await citizen(82)]
  const [anglerId, rivalId, receiverId] = await Promise.all([angler, rival, receiver].map(async (client) =>
    (await call(client, "get_player_state")).citizen.id))
  const dashboard = (client, session = null) => call(client, "get_s3_competitions", session)
  const publicPage = (id, viewer = anonymous) => call(viewer, "get_s3_competition", id)
  const join = (client, id, token = key()) => call(client, "join_s3_competition", id, token)
  const window = (await dashboard(angler)).current
  assert.equal(window.status, "open")
  assert.equal(window.daily_attempts, 2)
  assert.equal(new Date(window.ends_at).getUTCDay(), 1)
  assert.equal(new Date(window.ends_at).getUTCHours(), 0)
  assert.equal(await value(owner, "select private.certify_competition($1) as value", [window.id]), false)
  await assert.rejects(dashboard(anonymous), /permission denied/)
  await assert.rejects(join(anonymous, window.id), /permission denied/)
  await assert.rejects(angler.query("update private.competition_entries set score=1000"), /permission denied/)
  await assert.rejects(angler.query("select private.process_competitions()"), /permission denied/)

  const oldCast = await landFish(angler, call, key)
  const replayKey = key()
  const duplicateTab = await authenticate(80)
  const joined = await Promise.all([angler, duplicateTab].map((tab) => join(tab, window.id, replayKey)))
  assert.deepEqual(joined, [{ id: window.id }, { id: window.id }])
  await call(angler, "settle_fishing", oldCast, false, key())
  assert.equal((await dashboard(angler, oldCast)).catch_result, "before_entry")
  await join(rival, window.id)
  await join(receiver, window.id)

  async function prepareMeasurement(client, seed, spot = "reeds", species = "crown_dace") {
    // Fix the fixture's species at the bite and seed the existing measurement
    // RNG, leaving admission, reeling, measurement and settlement real.
    const id = await landFish(client, call, key, spot, (session) => owner.query(
      "update private.fishing_sessions set species_id=(select id from public.fishing_species where code=$2) where id=$1",
      [session, species]))
    await client.query("select setseed($1)", [seed])
    return id
  }
  async function measured(client, seed, kept, spot, species) {
    const id = await prepareMeasurement(client, seed, spot, species)
    const receipt = await call(client, "settle_fishing", id, kept, key())
    return { id, receipt }
  }
  const poorCast = await landFish(receiver, call, key)
  await assert.rejects(call(rival, "settle_fishing", poorCast, true, key()), /unavailable/)
  await owner.query("update private.fishing_sessions set quality=70 where id=$1", [poorCast])
  await call(receiver, "settle_fishing", poorCast, false, key())
  assert.equal((await dashboard(receiver, poorCast)).catch_result, "reeling")
  const { session: abandoned } = await call(receiver, "begin_fishing", "reeds", key())
  await call(receiver, "cancel_fishing", abandoned.id, key())
  const extraCast = await measured(receiver, 0.5, false)
  assert.equal((await dashboard(receiver, extraCast.id)).catch_result, "outside_slots")
  assert.equal((await dashboard(receiver)).personal.attempts_used, 2)

  const lowAndHigh = await Promise.all([angler, rival].map(async (client, i) => {
    const seed = i === 0 ? -0.5 : 0.5
    await client.query("select setseed($1)", [seed])
    return { seed, sample: await value(client, "select random() as value") }
  }))
  const [low, high] = lowAndHigh.sort((a, b) => a.sample - b.sample)
  const firstCast = await prepareMeasurement(angler, low.seed)
  await duplicateTab.query("select setseed($1)", [low.seed])
  const settleKey = key()
  const [firstReceipt, replayReceipt] = await Promise.all([angler, duplicateTab].map((tab) =>
    call(tab, "settle_fishing", firstCast, true, settleKey)))
  assert.deepEqual(firstReceipt, replayReceipt)
  const sold = (await call(angler, "get_fish_exchange")).inventory[0]
  assert.equal((await dashboard(angler, firstCast)).catch_result, "best")
  const firstScore = (await dashboard(angler)).personal.score
  const better = await measured(angler, high.seed, true)
  const best = (await call(angler, "get_fish_exchange")).inventory[0]
  assert.equal((await dashboard(angler, better.id)).catch_result, "best")
  assert.ok((await dashboard(angler)).personal.score > firstScore)
  assert.equal((await dashboard(angler)).personal.attempts_used, 2)
  await measured(rival, low.seed, false)
  const page = await publicPage(window.id)
  assert.deepEqual(page.standings.map((row) => [row.citizen.id, row.rank]), [[String(anglerId), 1], [String(rivalId), 2]])
  assert.equal(page.standings[0].catch.region, (await call(angler, "get_s1_citizen", anglerId)).region)
  assert.equal(page.participants, 2)
  assert.ok(!JSON.stringify(page).includes("user_id"))

  const listing = await call(angler, "list_fish_for_resale", sold.id, 105, key())
  await call(receiver, "buy_resale_listing", listing.listing_id, key())
  const friendship = await call(angler, "send_friend_request", receiverId, key())
  await call(receiver, "respond_to_friend_request", friendship.friend_request_id, true, key())
  const gift = await call(angler, "offer_fish_gift", best.id, receiverId, "", key())
  await call(receiver, "respond_to_possession_gift", gift.gift_id, true, key())
  assert.equal((await call(receiver, "get_fish_exchange")).inventory.length, 2)
  assert.equal((await dashboard(receiver)).personal.score, null)
  assert.deepEqual((await publicPage(window.id)).standings, page.standings)

  // UTC quota rollover and a catch that crosses the windows' closing edge.
  await owner.query(`update private.competition_fishing_casts set cast_day=(clock_timestamp() at time zone 'UTC')::date-1
    where window_id=$1 and citizen_id=$2`, [window.id, receiverId])
  const late = await landFish(receiver, call, key)
  assert.equal((await dashboard(receiver)).personal.attempts_used, 1)
  await closeFishingCup(owner, window.id)
  await assert.rejects(join(receiver, window.id), /not open/)
  await call(receiver, "settle_fishing", late, false, key())
  assert.equal((await dashboard(receiver, late)).catch_result, "deadline")
  assert.equal((await publicPage(window.id)).status, "pending")

  const snapshot = () => value(owner, `select jsonb_build_array(
    (select sum(balance_cents) from public.accounts),(select count(*) from public.ledger_entries),
    (select sum(quantity) from public.inventories),(select count(*) from private.fishing_catches where kept)
  ) as value`)
  const before = await snapshot()
  const certifiers = [owner, await connect()]
  const certificates = await Promise.all(certifiers.map((db) =>
    value(db, "select private.certify_competition($1) as value", [window.id])))
  assert.deepEqual(certificates.sort(), [false, true])
  const certified = await publicPage(window.id)
  assert.equal(certified.outcome, "winner")
  assert.equal(certified.participants, 2)
  const winner = certified.standings[0]
  assert.equal(winner.citizen.id, String(anglerId))
  assert.equal((await call(anonymous, "get_s1_accomplishment", winner.award_id)).competition.id, window.id)
  assert.ok((await call(receiver, "get_s1_edition")).headlines.some((story) => story.recognition_id === winner.award_id))
  assert.ok((await call(anonymous, "get_s1_citizen", anglerId)).recognition.some((award) => award.id === winner.award_id))
  assert.deepEqual(await snapshot(), before, "certification moves no currency or stock")
  assert.equal((await dashboard(angler)).history.find(({ id }) => id === window.id).personal_rank, 1)

  await call(angler, "set_s1_profile_settings", false, false, false, key())
  assert.equal(await call(anonymous, "get_s1_accomplishment", winner.award_id), null)
  assert.deepEqual((await publicPage(window.id)).standings.map(({ rank }) => rank), [2])
  assert.ok(!(await call(receiver, "get_s1_edition")).headlines.some((story) => story.recognition_id === winner.award_id))
  await call(angler, "set_s1_profile_settings", false, false, true, key())
  await call(receiver, "set_citizen_block", anglerId, true, key())
  assert.deepEqual((await publicPage(window.id, receiver)).standings.map(({ rank }) => rank), [2])
  await call(receiver, "set_citizen_block", anglerId, false, key())
  await owner.query("update public.citizens set status='suspended' where id=$1", [anglerId])
  assert.equal((await publicPage(window.id)).outcome, "winner")
  assert.equal((await publicPage(window.id)).standings[0].rank, 2)
  await owner.query("update public.citizens set status='active' where id=$1", [anglerId])

  const newWindow = (hours, minimum) => value(owner, `insert into private.competition_windows
    (nation_id,kind,name,starts_at,ends_at,daily_attempts,minimum_participants)
    select nation_id,kind,name,clock_timestamp()-make_interval(hours=>$1),clock_timestamp()+interval '6 hours',2,$2
    from private.competition_schedules returning id::text as value`, [hours, minimum])
  const certify = async (id, expected, count) => {
    await closeFishingCup(owner, id)
    await owner.query("select private.process_competitions()")
    const result = await publicPage(id)
    assert.equal(result.outcome, expected)
    assert.equal(result.participants, count)
    return result
  }
  const solo = await newWindow(1, 2)
  await join(rival, solo)
  await join(receiver, solo)
  await measured(rival, high.seed, false)
  await measured(receiver, low.seed, false)
  await owner.query("update public.citizens set status='suspended' where id=$1", [receiverId])
  assert.equal((await certify(solo, "uncontested", 1)).standings[0].award_id, null)
  await owner.query("update public.citizens set status='active' where id=$1", [receiverId])
  assert.equal((await publicPage(solo)).standings.length, 1, "reactivation cannot add a previously ineligible result")
  const empty = await newWindow(2, 2)
  assert.deepEqual((await certify(empty, "empty", 0)).standings, [])
  const insufficient = await newWindow(3, 3)
  await join(angler, insufficient)
  await join(rival, insufficient)
  await measured(angler, low.seed, false)
  await measured(rival, high.seed, false)
  assert.ok((await certify(insufficient, "insufficient", 2)).standings.every((row) => row.award_id === null))
  const shared = await newWindow(4, 2)
  await join(angler, shared)
  await join(rival, shared)
  await join(receiver, shared)
  const jointLeader = await prepareMeasurement(angler, high.seed)
  const otherLeader = await prepareMeasurement(rival, high.seed)
  await Promise.all([
    call(angler, "settle_fishing", jointLeader, false, key()),
    call(rival, "settle_fishing", otherLeader, false, key()),
  ])
  await measured(receiver, low.seed, false)
  const tie = await certify(shared, "shared", 3)
  assert.deepEqual(tie.standings.map(({ rank, award_id }) => [rank, Boolean(award_id)]), [[1, true], [1, true], [3, false]])
  assert.deepEqual((await call(anonymous, "get_s3_competition", shared, 1)).standings, tie.standings.slice(1))

  const previousHolder = await citizen(83)
  const nextHolder = await citizen(84)
  const holderIds = await Promise.all([previousHolder, nextHolder].map(async (client) => (await call(client, "get_player_state")).citizen.id))
  await owner.query(`update public.citizen_locations set current_region_id=(select id from public.regions where code='saltmere')
    where citizen_id=any($1::bigint[])`, [holderIds])
  await measured(previousHolder, low.seed, true, "kelp", "harbour_gurnard")
  const incumbent = (await dashboard(previousHolder)).records.find(({ catch: fish }) => fish.species === "Harbour Gurnard")
  assert.equal(incumbent.citizen_id, String(holderIds[0]))
  await measured(nextHolder, high.seed, true, "kelp", "harbour_gurnard")
  const replacement = (await dashboard(nextHolder)).records.find(({ catch: fish }) => fish.species === "Harbour Gurnard")
  assert.equal(replacement.citizen_id, String(holderIds[1]))
  const record = await call(anonymous, "get_s1_accomplishment", replacement.id)
  assert.equal(record.previous_record.id, incumbent.id)
  assert.ok(record.catch.length_mm > record.previous_record.catch.length_mm)
  assert.equal((await call(anonymous, "get_s1_accomplishment", incumbent.id)).current_record, false)
  await call(previousHolder, "set_s1_profile_settings", false, false, false, key())
  assert.equal((await call(anonymous, "get_s1_accomplishment", replacement.id)).previous_record, null)
  console.log("S3C competition passed: UTC admission, firsthand and practice catches, personal best, purchase/gift exclusion, cutoff, concurrent certification, ties, small fields, privacy, press, history and conservation.")
}
