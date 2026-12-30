import { serveFixture } from "./px1e2-browser-fixture.mjs"
import { landFish, verifyPx1e2 } from "./px1e2-sql-scenarios.mjs"
import { prepareS1Career, verifyS1 } from "./s1-sql-scenarios.mjs"
import { establishCivicCitizens, setDecisionPhase, setElectionPhase, verifyS2 } from "./s2-sql-scenarios.mjs"
import { previousCareerDay, verifyS3Career } from "./s3-career-scenarios.mjs"
import { fixtureBusinessCash, verifyS3Business } from "./s3-business-scenarios.mjs"
import { closeFishingCup, verifyS3Competition } from "./s3-competition-scenarios.mjs"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL } from "node:url"

if (!process.argv[2]) throw new Error("Supply the directory of an isolated npm install containing embedded-postgres.")
const require = createRequire(resolve(process.argv[2], "package.json"))
const { default: EmbeddedPostgres } = await import(pathToFileURL(require.resolve("embedded-postgres")))
const probe = createServer()
await new Promise((ok, fail) => probe.once("error", fail).listen(0, "127.0.0.1", ok))
const { port } = probe.address()
await new Promise((ok) => probe.close(ok))
const directory = await mkdtemp(join(tmpdir(), "sovereign-room-check-"))
const postgres = new EmbeddedPostgres({
  databaseDir: join(directory, "cluster"),
  port,
  password: randomUUID(),
  persistent: false,
  postgresFlags: ["-h", "127.0.0.1"],
  initdbFlags: ["--no-locale", "--encoding=UTF8"],
  onLog: () => {},
})
const connections = []
const uid = (id) => `10000000-1000-0000-0000-${String(id).padStart(12, "0")}`
const key = () => randomUUID()
const migrations = new URL("../supabase/migrations/", import.meta.url)
const value = async (client, sql, args = []) => (await client.query(sql, args)).rows[0]?.value
const call = (client, name, ...args) =>
  value(client, `select public.${name}(${args.map((_, i) => "$" + (i + 1)).join(",")}) as value`, args)
const save = (client, room, aesthetics, pieces, idempotencyKey = key()) =>
  call(client, "save_room_layout", room.home_id, room.revision, aesthetics, JSON.stringify(pieces), idempotencyKey)
const cell = (instanceId, x, y) => ({ instanceId: String(instanceId), x, y })
let running = false

try {
  await postgres.initialise()
  await postgres.start()
  running = true
  const connect = async () => {
    const client = postgres.getPgClient()
    await client.connect()
    connections.push(client)
    return client
  }
  const owner = await connect()
  const authenticate = async (id) => {
    const client = await connect()
    await value(client, "select set_config('request.jwt.claim.sub',$1,false) as value", [uid(id)])
    await client.query("set role authenticated")
    return client
  }
  await owner.query(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema extensions;
    grant usage on schema extensions to anon,authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create table auth.identities(provider_id text not null, user_id uuid not null references auth.users,
      provider text not null, identity_data jsonb not null, updated_at timestamptz, created_at timestamptz default now(),
      unique(provider,provider_id));
    create function auth.uid() returns uuid language sql stable as
      'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
    grant usage on schema auth to anon,authenticated;
    create schema cron;
    create table cron.job(jobname text);
    create function cron.schedule(text,text,text) returns bigint language sql as 'select 1::bigint';
  `)
  const apply = async (file) => {
    const sql = await readFile(new URL(file, migrations), "utf8")
    try { await owner.query(sql.replace(/^create extension if not exists pg_cron;\s*$/m, "")) }
    catch (error) { throw new Error(`${file}: ${error.message}`, { cause: error }) }
  }
  const files = (await readdir(migrations)).filter((name) => name.endsWith(".sql")).sort()
  const upgrade = files.findIndex((file) => file.includes("px1d_room_layout"))
  assert.ok(upgrade > 0)
  for (const file of files.slice(0, upgrade)) await apply(file)
  const citizen = async (id) => {
    // The isolated Auth stand-in supplies fixture identities. No hosted credentials are used.
    await owner.query("insert into auth.users values($1)", [uid(id)])
    const client = await authenticate(id)
    await call(client, "onboard_citizen", `RoomTester${id}`, key())
    return client
  }
  const [a, b, c] = [await citizen(1), await citizen(2), await citizen(3)]
  const aId = (await call(a, "get_player_state")).citizen.id
  const bId = (await call(b, "get_player_state")).citizen.id
  await owner.query(`
    do $fixture$
    declare recipient record; treasury bigint; receipt bigint;
    begin
      for recipient in select c.id,c.nation_id,c.world_id,a.id account_id
        from public.citizens c join public.accounts a on a.owner_citizen_id=c.id
      loop
        select id into treasury from public.accounts where nation_id=recipient.nation_id and account_type='treasury';
        receipt:=private.new_ledger_transaction(recipient.world_id,recipient.nation_id,'test_fixture','Isolated room test grant','citizen',recipient.id,'room-test-grant:'||recipient.id);
        update public.accounts set balance_cents=balance_cents-2000000 where id=treasury;
        update public.accounts set balance_cents=balance_cents+2000000 where id=recipient.account_id;
        insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents)
        select receipt,id,case when id=treasury then -2000000 else 2000000 end,balance_cents
        from public.accounts where id in (treasury,recipient.account_id);
      end loop;
    end $fixture$;
  `)
  const catalogue = (code) => value(owner, "select id as value from public.possession_catalog where code=$1", [code])
  const buy = async (client, code) => (await call(client, "purchase_possession", await catalogue(code), key())).possession_id
  const buyFromShop = async (client, code) => {
    const listing = await value(owner, "select id as value from public.shop_listings where possession_catalog_id=$1 and status='open' order by id limit 1", [await catalogue(code)])
    return (await call(client, "buy_consumer_product", listing, key())).possession_id
  }
  const cottageType = await value(owner, "select id as value from public.home_catalog where code='garden_cottage'")
  const cottage = (await call(a, "purchase_home", cottageType, key())).home_id
  const aStarter = (await call(a, "get_life_state")).homes.find((home) => home.code === "starter_apartment").id
  await call(a, "relocate_primary_residence", aStarter, key())
  const bed = await buy(a, "patchwork_bed")
  await call(a, "furnish_home", aStarter, "bed", bed, key())
  const upgradeState = () => value(owner, `
    select jsonb_build_object(
      'accounts', (select jsonb_agg(to_jsonb(a) order by id) from public.accounts a),
      'ledger', (select jsonb_agg(to_jsonb(t) order by id) from public.ledger_transactions t),
      'homes', (select jsonb_agg(jsonb_build_array(id,citizen_id,home_catalog_id,is_primary) order by id) from public.citizen_homes),
      'possessions', (select jsonb_agg(to_jsonb(p) order by id) from public.citizen_possessions p)
    ) as value`)
  const beforeUpgrade = await upgradeState()
  const exchangeUpgrade = files.findIndex((file) => file.includes("px1e2_fishing_exchange"))
  assert.ok(exchangeUpgrade > upgrade)
  for (const file of files.slice(upgrade, exchangeUpgrade)) await apply(file)
  const historicalSession = await landFish(a, call, key)
  await call(a, "settle_fishing", historicalSession, true, key())
  const civicUpgrade = files.findIndex((file) => file.includes("_s2_"))
  const careerUpgrade = files.findIndex((file) => file.includes("_s3_"))
  const businessUpgrade = files.findIndex((file) => file.includes("_s3_business_"))
  const competitionUpgrade = files.findIndex((file) => file.includes("_s3_fishing_competitions"))
  assert.ok(civicUpgrade > exchangeUpgrade && careerUpgrade > civicUpgrade)
  assert.ok(businessUpgrade > careerUpgrade)
  for (const file of files.slice(exchangeUpgrade, civicUpgrade)) await apply(file)
  const afterUpgrade = await upgradeState()
  assert.deepEqual(afterUpgrade, beforeUpgrade, "forward migrations preserve balances, ledgers and existing ownership")
  assert.equal(await value(owner, "select price_cents::int as value from public.home_catalog where code='garden_cottage'"), 400000)
  assert.equal(await value(owner, "select price_cents::int as value from public.vehicle_catalog where code='aster_pedal_1'"), 25000)
  assert.equal(
    Number(await value(owner, "select count(*) as value from private.room_footprints")),
    22,
  )
  const initial = await call(a, "get_room_state")
  assert.equal(initial.home_id, aStarter)
  assert.deepEqual(initial.placements.map(({ instanceId, x, y }) => ({ instanceId, x, y })), [cell(bed, 0, 5)])
  assert.equal(initial.style_id, "sunlit")
  assert.equal((await call(a, "get_life_state")).possessions.find((item) => item.id === bed).furnished, true)
  assert.equal(await call(b, "get_room_state", aStarter), null)
  await assert.rejects(b.query("select * from private.room_finishes"), /permission denied/)
  await assert.rejects(b.query("update public.home_furnishings set room_x=0"), /permission denied/)

  const anon = await connect()
  await anon.query("set role anon")
  await assert.rejects(call(anon, "get_room_state"), /permission denied/)
  await assert.rejects(save(anon, initial, "sage", []), /permission denied/)
  const bLamp = await buyFromShop(b, "reading_lamp")
  const lamp = await buyFromShop(a, "reading_lamp")
  const print = await buyFromShop(a, "aster_print")
  await assert.rejects(save(b, initial, "sage", []), /not available/)
  await assert.rejects(save(a, initial, "sage", [cell(bLamp, 1, 3)]), /not owned/)
  await assert.rejects(save(a, initial, "sage", [cell(bed, 0, 5), cell(bed, 4, 5)]), /duplicate/)
  await assert.rejects(save(a, initial, "neon", []), /invalid room finish/)
  await assert.rejects(save(a, initial, "sage", [cell(bed, 1.2, 4)]), /coordinate/)
  await assert.rejects(save(a, initial, "sage", [cell(bed, 9, 5)]), /bounds/)
  await assert.rejects(save(a, initial, "sage", [cell(print, 3, 4)]), /surface/)
  await assert.rejects(save(a, initial, "sage", [cell(bed, 0, 5), cell(lamp, 1, 5)]), /overlap/)
  const alternate = await call(a, "get_room_state", cottage)
  await assert.rejects(save(a, alternate, "sunlit", [cell(bed, 0, 5)]), /placed elsewhere/)
  assert.deepEqual((await call(a, "get_room_state")).placements, initial.placements, "rejected saves roll back")

  const browser2 = await authenticate(1)
  const competitorPid = await value(browser2, "select pg_backend_pid() as value")
  const beforeBalance = (await call(a, "get_player_state")).account.balance_cents
  const layout = [cell(bed, 3, 5), cell(print, 6, 0)]
  const sameKey = key()
  await a.query("begin")
  const first = await save(a, initial, "sage", layout, sameKey)
  const competitor = assert.rejects(save(browser2, initial, "plum", [cell(bed, 0, 4)]), /layout changed/)
  let blocked = false
  for (let attempt = 0; attempt < 50 && !blocked; attempt++) {
    blocked = await value(owner, "select cardinality(pg_blocking_pids($1))>0 as value", [competitorPid])
    if (!blocked) await new Promise((finish) => setTimeout(finish, 10))
  }
  await a.query("commit")
  await competitor
  assert.equal(blocked, true, "the second database connection must wait on an in-flight save")
  assert.equal(first.revision, initial.revision + 1)
  assert.deepEqual(await save(a, initial, "sage", [], sameKey), first)
  assert.equal((await call(a, "get_player_state")).account.balance_cents, beforeBalance)
  await assert.rejects(call(a, "list_possession_for_resale", bed, 3500, key()), /remove/)
  await assert.rejects(call(a, "offer_possession_gift", bed, bId, "", key()), /remove/)

  await call(a, "set_home_access", "public", key())
  const visit = (await call(b, "get_public_life_profile", aId)).room_layout
  assert.equal(visit.style_id, "sage")
  assert.equal(visit.revision, null)
  assert.ok(visit.placements.every((piece) => piece.instanceId.startsWith("piece-") && piece.locked))
  assert.equal(visit.placements.find((piece) => piece.assetId === "patchwork").x, 3)
  await call(a, "set_home_access", "friends", key())
  assert.equal((await call(b, "get_public_life_profile", aId)).room_layout, null)
  const request = await call(a, "send_friend_request", bId, key())
  await call(b, "respond_to_friend_request", request.friend_request_id, true, key())
  assert.equal((await call(b, "get_public_life_profile", aId)).room_layout.style_id, "sage")
  await call(a, "set_home_access", "private", key())
  assert.equal((await call(b, "get_public_life_profile", aId)).room_layout, null)
  await call(a, "set_home_access", "public", key())
  await call(a, "set_citizen_block", bId, true, key())
  await assert.rejects(call(b, "get_public_life_profile", aId), /privacy control/)
  await call(a, "set_citizen_block", bId, false, key())

  await save(a, alternate, "harbour", [cell(lamp, 2, 3)])
  const rentListing = await call(a, "list_property_for_rent", cottage, 8000, key())
  const tenancy = await call(b, "rent_property", rentListing.listing_id, key())
  assert.equal(await call(a, "get_room_state", cottage), null)
  const rented = await call(b, "get_room_state", cottage)
  assert.equal(rented.placements.length, 1)
  assert.equal(rented.placements[0].locked, true)
  await assert.rejects(save(b, rented, "plum", [cell(lamp, 3, 3)]), /not owned/)
  await assert.rejects(save(b, rented, "plum", [cell(bLamp, 2, 3)]), /overlap/)
  const decoratedRental = await save(b, rented, "plum", [cell(bLamp, 4, 4)])
  await call(b, "end_rental_agreement", tenancy.agreement_id, key())
  assert.equal(await call(b, "get_room_state", cottage), null)
  const restored = await call(a, "get_room_state", cottage)
  assert.equal(restored.style_id, "harbour")
  assert.equal(restored.placements.length, 1)
  assert.equal(restored.placements[0].instanceId, String(lamp))
  assert.equal((await call(b, "get_life_state")).possessions.find((item) => item.id === bLamp).furnished, false)

  const evictionListing = await call(a, "list_property_for_rent", cottage, 6000000, key())
  const eviction = await call(b, "rent_property", evictionListing.listing_id, key())
  await save(b, await call(b, "get_room_state", cottage), "sage", [cell(bLamp, 4, 4)])
  assert.equal((await value(owner, "select private.process_due_rents(now()+interval '8 days') as value")).missed, 1)
  assert.equal((await value(owner, "select private.process_due_rents(now()+interval '10 days') as value")).missed, 1)
  assert.equal(await value(owner, "select status as value from public.rental_agreements where id=$1", [eviction.agreement_id]), "ended")
  assert.equal((await call(b, "get_life_state")).possessions.find((item) => item.id === bLamp).furnished, false)
  assert.notEqual((await call(b, "get_room_state")).home_id, cottage)
  const resale = await call(a, "list_property_for_sale", cottage, 240000, key())
  assert.equal((await call(a, "get_room_state", cottage)).placements.length, 1, "advertising preserves the room")
  await call(c, "buy_property_listing", resale.listing_id, key())
  const newDeed = await call(c, "get_room_state", cottage)
  assert.equal(newDeed.style_id, "sunlit")
  assert.deepEqual(newDeed.placements, [])
  assert.equal((await call(a, "get_life_state")).possessions.find((item) => item.id === lamp).furnished, false)
  await call(a, "unfurnish_home", aStarter, "bed", key())
  const listing = await call(a, "list_possession_for_resale", bed, 3500, key())
  await assert.rejects(save(a, await call(a, "get_room_state"), "sage", [cell(bed, 0, 5)]), /awaiting transfer/)
  await call(a, "cancel_resale_listing", listing.listing_id, key())

  const gift = await call(a, "offer_possession_gift", bed, bId, "", key())
  await assert.rejects(save(a, await call(a, "get_room_state"), "sage", [cell(bed, 0, 5)]), /awaiting transfer/)
  await call(b, "respond_to_possession_gift", gift.gift_id, true, key())
  await assert.rejects(save(a, await call(a, "get_room_state"), "sage", [cell(bed, 0, 5)]), /not owned/)
  await save(b, await call(b, "get_room_state"), "sage", [cell(bed, 0, 5)])
  assert.equal((await call(b, "get_life_state")).goals.find((goal) => goal.code === "first_room_layout").complete, true)
  assert.equal(Number(await value(owner, "select count(*) as value from public.citizen_achievements where citizen_id=$1 and achievement_code='first_room_layout'", [bId])), 1)

  const shop = await call(c, "register_business", "Room Check Joinery", "furniture_maker", null, key())
  const recipe = (await call(c, "get_life_state")).consumer_recipes.find((item) => item.code === "make_civic_bookshelf")
  const wood = (await call(c, "get_world_state")).market_orders.find((order) => order.resource_code === "wood" && order.system_operated && order.remaining_quantity >= 3)
  await call(c, "buy_market_order", wood.id, 3, key())
  await call(c, "transfer_resources_to_business", shop.business_id, "wood", 3, key())
  const runKey = key()
  const run = await call(c, "manufacture_consumer_product", shop.business_id, recipe.id, runKey)
  assert.equal(run.quantity_produced, 1)
  assert.equal((await call(c, "manufacture_consumer_product", shop.business_id, recipe.id, runKey)).run_id, run.run_id)
  const shopListing = await call(c, "list_consumer_product", shop.business_id, recipe.product_id, 1, 15500, key())
  const product = await call(b, "buy_consumer_product", shopListing.listing_id, key())
  const buyerRoom = await call(b, "get_room_state")
  const shelfRoom = await save(b, buyerRoom, "harbour", [...buyerRoom.placements, cell(product.possession_id, 5, 3)])
  assert.equal(shelfRoom.placements.find((item) => item.instanceId === String(product.possession_id)).assetId, "civic_bookshelf")

  await verifyPx1e2({ owner, citizen, authenticate, call, value, key, legacy: a, enterprise: shop, listing: shopListing })
  const anonymous = await connect()
  await anonymous.query('set role anon')
  await verifyS1({ owner, citizen, authenticate, anonymous, call, value, key,
    enterprise: { seller: c, businessId: shop.business_id, recipe } })
  for (const file of files.slice(civicUpgrade, careerUpgrade)) await apply(file)
  await verifyS2({ owner, citizen, authenticate, anonymous, call, value, key, legacy: [a, b, c] })
  const works = await value(owner, "select id as value from public.businesses where business_type='public_works'")
  const legacyWorker = await citizen(59)
  await call(legacyWorker, "take_job", works, key())
  const legacyAssignment = (await call(legacyWorker, "begin_work_assignment", "wood", key())).assignment
  const beforeCareer = await upgradeState()
  for (const file of files.slice(careerUpgrade, businessUpgrade)) await apply(file)
  assert.deepEqual(await upgradeState(), beforeCareer)
  await verifyS3Career({ owner, citizen, authenticate, anonymous, call, value, key, works, shop: shop.business_id,
    legacy: { worker: legacyWorker, assignment: legacyAssignment } })
  const businessUpgradeState = async () => [
    await upgradeState(),
    await value(owner, `select jsonb_build_array(
      (select jsonb_agg(to_jsonb(b) order by id) from public.businesses b),
      (select jsonb_agg(to_jsonb(e) order by id) from public.employment_contracts e),
      (select jsonb_agg(to_jsonb(s) order by business_id,possession_catalog_id) from public.business_product_stock s),
      (select jsonb_agg(to_jsonb(e) order by shift_id) from private.career_evidence e),
      (select jsonb_agg(to_jsonb(s) order by id) from public.consumer_sales s)) as value`),
  ]
  const linterPath = process.env.SOVEREIGN_SQL_ADVISORS_PATH
  const linter = linterPath && await readFile(linterPath, "utf8")
  const checkAdvisors = async () => {
    await owner.query("begin read only")
    try {
      await owner.query("set local pgrst.db_schemas='public'")
      const result = await owner.query(linter)
      return (Array.isArray(result) ? result.at(-1) : result).rows
    } finally { await owner.query("rollback") }
  }
  const beforeAdvisors = new Set(linter ? (await checkAdvisors()).map(({ cache_key }) => cache_key) : [])
  const beforeBusiness = await businessUpgradeState()
  for (const file of files.slice(businessUpgrade, competitionUpgrade)) await apply(file)
  assert.deepEqual(await businessUpgradeState(), beforeBusiness)
  await verifyS3Business({ owner, citizen, authenticate, anonymous, call, value, key, works })
  const competitionUpgradeState = async () => [
    await businessUpgradeState(),
    await value(owner, `select jsonb_build_array(
      (select jsonb_agg(to_jsonb(f)-'length_um' order by id) from private.fishing_catches f),
      (select jsonb_agg(to_jsonb(r)-'competition_id'-'previous_record_id' order by id) from private.recognition r),
      (select jsonb_agg(to_jsonb(n) order by nation_id,species_id) from private.national_fishing_records n)
    ) as value`),
  ]
  const beforeCompetition = await competitionUpgradeState()
  for (const file of files.slice(competitionUpgrade)) await apply(file)
  assert.deepEqual(await competitionUpgradeState(), beforeCompetition)
  await verifyS3Competition({ owner, connect, citizen, authenticate, anonymous, call, value, key })
  if (linter) {
    const findings = (await checkAdvisors()).filter(({ cache_key }) => !beforeAdvisors.has(cache_key))
    console.log("New isolated Supabase advisor findings:", findings.map(({ level, name, metadata, detail }) => ({ level, name, metadata, detail })))
  }
  await owner.query(await readFile(new URL("../supabase/tests/multiplayer_invariants.sql", import.meta.url), "utf8"))
  if (process.argv[3]) await writeFile(process.argv[3], JSON.stringify({ visit, rental: decoratedRental }))
  console.log("Room SQL passed: full migration chain, legacy upgrade, role grants, ownership, bounds, overlap, stale concurrent save, replay, resale and gifts, friends/blocks/privacy, tenancy/eviction, manufacturing and multiplayer invariants.")
  const browserPort = Number(process.env.SOVEREIGN_BROWSER_FIXTURE_PORT)
  if (browserPort) {
    let election
    const browserCup = process.env.SOVEREIGN_BROWSER_COMPETITION === "1" ? await value(owner, `
      insert into private.competition_windows(nation_id,kind,name,starts_at,ends_at,daily_attempts,minimum_participants)
      select nation_id,kind,name,clock_timestamp()-interval '1 minute',clock_timestamp()+interval '2 days',daily_attempts,minimum_participants
      from private.competition_schedules returning id::text as value`) : null
    await serveFixture({
      citizen, call, key, port: browserPort, anonymous,
      prepareSociety: async (sessions) => {
        const angler = sessions.get("angler").client
        await call(angler, "take_job", works, key())
        const firstBrief = (await call(angler, "begin_career_assignment", "wood", "care", key())).assignment
        await call(angler, "finish_work_assignment", firstBrief.id, [0, 1, 2], key())
        await previousCareerDay(owner, (await call(angler, "get_player_state")).citizen.id)
        await call(angler, "resign_job", key())
        await prepareS1Career({ owner, call, value, key }, sessions.get("buyer").client)
        await owner.query("update public.citizens set created_at=now()")
        await owner.query("update public.elections set status='cancelled',outcome='charter_transition',certified_at=now() where status='open'")
        const extras = [await citizen(50), await citizen(51)]
        await establishCivicCitizens(owner, call, key, [...sessions.values()].map(({ client }) => client).concat(extras))
        await owner.query("select private.finalize_government_windows()")
        election = await value(owner, "select id as value from public.elections where status='open'")
        await call(sessions.get("buyer").client, "register_campaign", election, "Make trade work for everyone",
          ["trade", "living_costs"], "I will lower barriers to regional trade and protect affordable food.", true, key())
        if (process.env.SOVEREIGN_BROWSER_WORKSHOP === "1") {
          const founder = sessions.get("visitor").client
          const opening = await call(founder, "get_player_state")
          const region = (await call(founder, "get_geography_state")).location.current_region_id
          await fixtureBusinessCash(owner, opening.citizen.id, null, 200000)
          const wood = await value(owner, `select mo.id as value from public.market_orders mo join public.resources r on r.id=mo.resource_id
            where mo.origin_region_id=$1 and mo.status='open' and r.code='wood' and mo.remaining_quantity>=9 order by mo.id limit 1`, [region])
          await call(founder, "buy_market_order", wood, 9, key())
        }
      },
      civicPhase: async (phase) => {
        if (["polls", "certify"].includes(phase)) {
          await setElectionPhase(owner, election, phase === "polls" ? "voting" : "closed")
        } else if (["referendum-polls", "referendum-certify"].includes(phase)) {
          const proposal = await value(owner, "select id as value from public.policy_proposals where status='voting'")
          assert.ok(proposal, "An isolated referendum must already be open")
          await setDecisionPhase(owner, proposal, phase === "referendum-polls" ? "voting" : "closed")
        } else {
          throw new Error("Unknown fixture phase")
        }
        await owner.query("select private.finalize_government_windows()")
        return { election, phase }
      },
      competitionPhase: browserCup ? async (phase) => {
        if (phase === "close") await closeFishingCup(owner, browserCup)
        else if (phase === "certify") await owner.query("select private.process_competitions()")
        else throw new Error("Unknown competition fixture phase")
        return { id: browserCup }
      } : undefined,
    })
  }

} finally {
  await Promise.allSettled(connections.map((client) => client.end()))
  if (running) await postgres.stop()
}
