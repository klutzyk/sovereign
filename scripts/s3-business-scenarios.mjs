import assert from "node:assert/strict"
import { previousCareerDay } from "./s3-career-scenarios.mjs"

// Only isolated fixture setup uses this balance adjustment, with both ledger legs.
export async function fixtureBusinessCash(owner, citizenId, businessId, delta) {
  await owner.query(`select set_config('fixture.citizen',$1,false),
    set_config('fixture.business',$2,false),set_config('fixture.delta',$3,false)`,
  [String(citizenId), businessId == null ? "" : String(businessId), String(delta)])
  await owner.query(`
    do $fixture$
    declare c public.citizens%rowtype; recipient bigint; treasury bigint; receipt bigint;
      delta bigint:=current_setting('fixture.delta')::bigint;
      business bigint:=nullif(current_setting('fixture.business'),'')::bigint;
    begin
      select * into strict c from public.citizens where id=current_setting('fixture.citizen')::bigint;
      select id into strict treasury from public.accounts where nation_id=c.nation_id and account_type='treasury';
      select id into strict recipient from public.accounts where (business is null and owner_citizen_id=c.id)
        or owner_business_id=business;
      receipt:=private.new_ledger_transaction(c.world_id,c.nation_id,'test_fixture','Isolated business cash fixture',
        case when business is null then 'citizen' else 'business' end,coalesce(business,c.id));
      update public.accounts set balance_cents=balance_cents+(case when id=recipient then delta else -delta end)
        where id in (recipient,treasury);
      insert into public.ledger_entries(transaction_id,account_id,amount_cents,balance_after_cents)
        select receipt,id,case when id=recipient then delta else -delta end,balance_cents
        from public.accounts where id in (recipient,treasury);
    end $fixture$;
  `)
}

export async function verifyS3Business({ owner, citizen, authenticate, anonymous, call, value, key, works }) {
  const accounts = []
  for (const id of [71, 72, 73, 74, 75, 76]) accounts.push(await citizen(id))
  const [founder, worker, buyer, rival, customer, reciprocal] = accounts
  const state = (client) => call(client, "get_player_state")
  const [founderId, workerId, buyerId, rivalId, customerId, reciprocalId] = await Promise.all(
    accounts.map(async (client) => (await state(client)).citizen.id))
  const commerce = (client) => call(client, "get_s3_commerce")
  const moneyTotal = () => value(owner, "select sum(balance_cents)::text as value from public.accounts")
  const woodTotal = () => value(owner, `select coalesce(sum(i.quantity+i.reserved_quantity),0)::integer as value
    from public.inventories i join public.resources r on r.id=i.resource_id where r.code='wood'`)
  await owner.query("update public.citizens set created_at=now()-interval '3 days' where id=any($1::bigint[])",
    [[founderId, workerId, buyerId, rivalId, customerId, reciprocalId]])
  const openingMoney = await moneyTotal()
  const openingWood = await woodTotal()
  await fixtureBusinessCash(owner, founderId, null, 200000)
  const forest = (await commerce(founder)).plots.find(({ region }) => region === "Greenweald")
  assert.ok(forest)
  await assert.rejects(call(founder, "register_business", "Aster Public Works!", "furniture_maker", forest.id, key()), /distinct business name/)
  const { business_id: shop } = await call(founder, "register_business", "Mill & Measure", "furniture_maker", forest.id, key())
  const { id: recipe, product_id: product } = (await call(founder, "get_life_state")).consumer_recipes.find(({ code }) => code === "make_civic_bookshelf")
  const publicPage = () => call(anonymous, "get_s3_business", shop)
  assert.equal((await publicPage()).region, "Greenweald")
  assert.equal((await publicPage()).owner.name, "RoomTester71")
  assert.equal((await publicPage()).vacancies, 2)
  assert.deepEqual((await publicPage()).products, [])
  assert.equal(await call(anonymous, "get_s3_business", works), null)
  assert.equal(await call(anonymous, "get_s3_business", "9223372036854775807"), null)
  assert.ok((await call(anonymous, "get_s1_citizen", founderId)).enterprises.some(({ id }) => id === String(shop)))
  assert.equal((await commerce(founder)).demand.find((item) => item.product_id === product && item.region === "Greenweald").activity, "none")
  await assert.rejects(call(founder, "configure_business_identity", shop, "Mill & Measure", "<script>", "hammer", "#246953", "", key()), /plain business text|constraint/)
  await call(founder, "configure_business_identity", shop, "Mill & Measure", "Bookshelves built in Greenweald.", "hammer", "#246953", "Civic furniture", key())
  assert.equal((await publicPage()).colour, "#246953")
  assert.equal((await publicPage()).owner.x_handle, null)
  await owner.query(`insert into auth.identities(provider_id,user_id,provider,identity_data)
    select '900000001',c.user_id,'custom:sovereign-x','{"preferred_username":"millfounder"}' from public.citizens c where id=$1`, [founderId])
  await call(founder, "set_s1_profile_settings", false, true, true, key())
  assert.equal((await publicPage()).owner.x_handle, "millfounder")
  await call(founder, "set_s1_profile_settings", false, false, true, key())
  await assert.rejects(call(anonymous, "get_s3_commerce"), /permission denied/)
  await assert.rejects(call(anonymous, "post_workshop_order", shop, recipe, 2, key()), /permission denied/)
  await assert.rejects(worker.query("select * from private.workshop_orders"), /permission denied/)
  await assert.rejects(call(worker, "post_workshop_order", shop, recipe, 2, key()), /not controlled/)
  await assert.rejects(call(founder, "take_job", shop, key()), /own business/)
  assert.equal((await commerce(worker)).owned.length, 0)

  const { wage_cents: wage } = await call(worker, "take_job", shop, key())
  assert.equal((await publicPage()).vacancies, 1)
  const posting = (batches, token = key()) => call(founder, "post_workshop_order", shop, recipe, batches, token)
  const finish = (client, order, token = key()) => call(client, "complete_workshop_order", order, token)
  const specialist = await posting(3)
  assert.equal((await commerce(worker)).employment.qualified, false)
  await assert.rejects(finish(worker, specialist.order_id), /requires the corresponding trade credential/)
  await assert.rejects(call(worker, "cancel_workshop_order", specialist.order_id, key()), /under your control/)
  await call(founder, "cancel_workshop_order", specialist.order_id, key())
  const postKey = key()
  const entry = await posting(2, postKey)
  assert.deepEqual(await posting(2, postKey), entry)
  await assert.rejects(posting(1), /open workshop order/)
  await assert.rejects(finish(buyer, entry.order_id), /active contract/)
  await assert.rejects(finish(founder, entry.order_id), /unavailable/)
  await assert.rejects(finish(worker, entry.order_id), /Insufficient.*for this batch/)
  assert.equal((await call(worker, "get_workplace")).shifts_today, 0)
  assert.equal((await commerce(worker)).employment.order.inputs_ready, false)

  const capital = (await call(founder, "get_geography_state")).location.current_region_id
  const forestId = await value(owner, "select id as value from public.regions where code='greenweald'")
  const raw = await value(owner, `select mo.id as value from public.market_orders mo join public.resources r on r.id=mo.resource_id
    where mo.origin_region_id=$1 and mo.status='open' and r.code='wood' and mo.remaining_quantity>=18 order by mo.id limit 1`, [capital])
  await call(founder, "buy_market_order", raw, 18, key())
  await assert.rejects(call(founder, "transfer_resources_to_business", shop, "wood", 18, key()), /regional freight/)
  const inventories = (await call(founder, "get_geography_state")).logistics_inventories
  const source = inventories.find((item) => item.region_id === capital && item.resource_name === "Timber")
  const destination = inventories.find((item) => item.region_id === Number(forestId) && item.resource_name === "Timber" && item.label === "Mill & Measure")
  assert.ok(source && destination)
  const freight = await call(founder, "create_shipment", source.id, destination.id, 18, "system_freight", key())
  assert.ok(freight.cost_cents > 0)
  assert.equal((await commerce(worker)).employment.order.inputs_ready, false)
  await owner.query("update public.shipments set arrives_at=now()-interval '1 second',created_at=now()-interval '1 hour' where id=$1", [freight.shipment_id])
  await call(founder, "finish_shipments", key())
  assert.equal(await woodTotal(), openingWood)
  const cash = () => value(owner, "select balance_cents::integer as value from public.accounts where owner_business_id=$1", [shop])
  const beforeBatch = await cash()
  await fixtureBusinessCash(owner, founderId, shop, 1-beforeBatch)
  await assert.rejects(finish(worker, entry.order_id), /cannot cover operating costs/)
  assert.equal((await commerce(worker)).employment.order.cash_ready, false)
  assert.equal(await woodTotal(), openingWood)
  assert.equal((await state(worker)).account.balance_cents, 300000)
  await fixtureBusinessCash(owner, founderId, shop, beforeBatch-1)

  const otherWorkerSession = await authenticate(72)
  const shiftKey = key()
  const [first, replay] = await Promise.all([finish(worker, entry.order_id, shiftKey), finish(otherWorkerSession, entry.order_id, shiftKey)])
  assert.deepEqual(first, replay)
  await assert.rejects(finish(worker, entry.order_id), /already been closed/)
  assert.equal(first.quantity_produced, 2)
  assert.equal(first.pay.gross_cents, wage)
  assert.equal(first.operating_cost_cents, 4800)
  assert.equal(first.regional_rebate_cents, 240)
  assert.equal(await cash(), beforeBatch-wage-4800+240)
  assert.equal((await state(worker)).account.balance_cents, 300000+first.pay.net_cents)
  assert.equal(await woodTotal(), openingWood-6)
  assert.equal((await commerce(founder)).owned[0].sales_cents, 0)
  assert.equal((await commerce(founder)).owned[0].payroll_cents, wage)
  assert.deepEqual((await commerce(founder)).owned[0].latest_batch, { units: 2, product_name: "Civic Bookshelf" })
  assert.equal((await commerce(worker)).employment, null)
  await assert.rejects(call(founder, "list_consumer_product", shop, product, 3, 15500, key()), /insufficient unlisted/)
  await call(worker, "work_shift", key())
  await assert.rejects(call(worker, "work_shift", key()), /Both paid shifts/)

  const later = await posting(3)
  await assert.rejects(finish(worker, later.order_id), /production window/)
  await owner.query("update public.work_shifts set work_day=work_day-2,created_at=created_at-interval '2 days' where citizen_id=$1", [workerId])
  await owner.query("update public.consumer_production_runs set produced_at=now()-interval '2 days' where id=$1", [first.run_id])
  await call(worker, "take_job", works, key())
  const care = await call(worker, "begin_career_assignment", "wood", "care", key())
  await call(worker, "finish_work_assignment", care.assignment.id, [0, 1, 2], key())
  await previousCareerDay(owner, workerId)
  await call(worker, "take_job", shop, key())
  const pace = await call(worker, "begin_career_assignment", "wood", "pace", key())
  assert.equal((await call(worker, "finish_work_assignment", pace.assignment.id, [1, 0, 2], key())).brief_result, "qualified")
  assert.equal((await commerce(worker)).employment.qualified, true)
  const [settled, alternate] = await Promise.allSettled([finish(worker, later.order_id), finish(otherWorkerSession, later.order_id)])
  const winner = [settled, alternate].find(({ status }) => status === "fulfilled").value
  assert.equal(winner.quantity_produced, 3)
  assert.equal([settled, alternate].filter(({ status }) => status === "rejected").length, 1)
  const award = (await call(anonymous, "get_s1_citizen", workerId)).recognition.find(({ title }) => title === "Working Craft")
  assert.ok(award)
  assert.equal((await call(anonymous, "get_s1_accomplishment", award.id)).category, "career")
  await call(worker, "set_s1_profile_settings", false, false, false, key())
  assert.equal(await call(anonymous, "get_s1_accomplishment", award.id), null)

  const solo = await call(founder, "manufacture_consumer_product", shop, recipe, key())
  assert.equal(solo.quantity_produced, 1, "the owner bench retains its own recipe interval")
  assert.equal(await woodTotal(), openingWood-18)
  await assert.rejects(call(founder, "manufacture_consumer_product", shop, recipe, key()), /production window/)
  const list = (quantity, price = 15500) => call(founder, "list_consumer_product", shop, product, quantity, price, key())
  const { listing_id: firstListing } = await list(1)
  assert.equal((await publicPage()).products[0].unit_price_cents, 15500)
  const checkout = (client, listing, token = key()) => call(client, "buy_consumer_product", listing, token)
  await assert.rejects(checkout(buyer, firstListing), /Travel to the shop region/)
  await fixtureBusinessCash(owner, reciprocalId, null, 200000)
  const cityPlot = (await commerce(reciprocal)).plots.find(({ region }) => region === "Aster Crown")
  const { business_id: otherShop } = await call(reciprocal, "register_business", "Kiln Garden", "decorator", cityPlot.id, key())
  const vase = (await call(reciprocal, "get_life_state")).consumer_recipes.find(({ code }) => code === "make_clay_vase")
  const stone = await value(owner, `select mo.id as value from public.market_orders mo join public.resources r on r.id=mo.resource_id
    where mo.origin_region_id=$1 and mo.status='open' and r.code='stone' and mo.remaining_quantity>=3 order by mo.id limit 1`, [capital])
  await call(reciprocal, "buy_market_order", stone, 3, key())
  await call(reciprocal, "transfer_resources_to_business", otherShop, "stone", 3, key())
  await call(reciprocal, "manufacture_consumer_product", otherShop, vase.id, key())
  const vaseListing = await call(reciprocal, "list_consumer_product", otherShop, vase.product_id, 1, 3200, key())
  await checkout(founder, vaseListing.listing_id)
  const rawListing = await call(reciprocal, "place_sell_order", "stone", 1, 680, otherShop, key())
  const rawProfile = await call(anonymous, "get_s3_business", otherShop)
  assert.ok(rawProfile.resource_offers.some(({ id, quantity, unit_price_cents }) =>
    id === String(rawListing.order_id) && quantity === 1 && unit_price_cents === 680))
  const travel = async (client) => {
    const journey = await call(client, "begin_travel", forestId, "public_coach", key())
    await owner.query("update public.travel_journeys set arrives_at=now()-interval '1 second',departed_at=now()-interval '1 hour' where id=$1", [journey.journey_id])
    assert.equal((await call(client, "finish_travel", key())).current_region_id, Number(forestId))
  }
  for (const client of accounts) await travel(client)
  await assert.rejects(checkout(founder, firstListing), /own product/)
  const farTooExpensive = await list(1, 99000000)
  await assert.rejects(checkout(buyer, farTooExpensive.listing_id), /insufficient funds/)
  await call(founder, "cancel_consumer_listing", farTooExpensive.listing_id, key())

  const buyKey = key()
  const rivalKey = key()
  const [buyerSale, rivalSale] = await Promise.allSettled([checkout(buyer, firstListing, buyKey), checkout(rival, firstListing, rivalKey)])
  const successful = [buyerSale, rivalSale].filter(({ status }) => status === "fulfilled")
  assert.equal(successful.length, 1)
  const receipt = successful[0].value
  assert.equal(receipt.gross_cents, 15500)
  const purchaser = buyerSale.status === "fulfilled" ? buyer : rival
  assert.deepEqual(await checkout(purchaser, firstListing, purchaser === buyer ? buyKey : rivalKey), receipt)
  assert.equal((await publicPage()).customer_milestone, null)
  const signal = async () => (await commerce(founder)).demand.find((item) => item.product_id === product && item.region === "Greenweald")
  assert.equal((await signal()).activity, "thin")
  assert.equal((await signal()).sales, null)
  const { listing_id: rest } = await list(2)
  assert.equal((await signal()).listed_units, 2)
  assert.equal((await signal()).lowest_ask_cents, 15500)
  await checkout(purchaser === buyer ? rival : buyer, rest)
  await checkout(customer, rest)
  assert.equal((await signal()).activity, "observed")
  assert.equal((await signal()).customers, 3)
  assert.equal((await signal()).sales, 3)
  assert.equal((await signal()).listed_units, 0)
  assert.equal((await publicPage()).customer_milestone, 3)
  const distinction = (await publicPage()).milestones.find(({ title }) => title === "Established shop")
  assert.ok(distinction)
  assert.equal((await call(anonymous, "get_s1_accomplishment", distinction.id)).business_id, String(shop))
  assert.equal(await value(owner, "select headline as value from private.recognition where id=$1", [distinction.id]), true)
  assert.equal((await commerce(founder)).owned[0].sales_cents, receipt.gross_cents*3-receipt.tax_cents*3)

  const receiptStock = await value(owner, `select jsonb_build_array(quantity,reserved_quantity) as value from public.business_product_stock
    where business_id=$1 and possession_catalog_id=$2`, [shop, product])
  assert.deepEqual(receiptStock, [3, 0])
  for (const client of [buyer, rival, customer]) {
    assert.ok((await call(client, "get_life_state")).possessions.some(({ possession_catalog_id }) => possession_catalog_id === product))
  }
  const associated = await list(2)
  await checkout(reciprocal, associated.listing_id)
  await checkout(worker, associated.listing_id)
  assert.equal((await signal()).sales, 5, "settled purchases still count as market observations")
  assert.equal(await value(owner, "select private.independent_shop_customers($1,'-infinity',25) as value", [shop]), 3,
    "reciprocal owners and employees do not count toward commercial distinction")
  const fields = Object.keys(await publicPage())
  for (const field of ["account", "sales", "customers", "transactions", "employees", "order", "payroll", "user_id"]) assert.ok(!fields.includes(field))
  assert.equal((await commerce(buyer)).owned.length, 0)
  await call(buyer, "report_business", shop, "other", key())
  await call(buyer, "report_business", shop, "other", key())
  assert.equal(await value(owner, "select count(*)::int as value from public.content_reports where business_id=$1", [shop]), 1)
  assert.equal(await value(rival, "select count(*)::int as value from public.content_reports where business_id=$1", [shop]), 0)
  await call(buyer, "set_citizen_block", founderId, true, key())
  assert.equal(await call(buyer, "get_s3_business", shop), null)
  await call(founder, "set_s1_profile_settings", false, false, false, key())
  assert.equal((await publicPage()).milestones, null)
  assert.equal((await publicPage()).customer_milestone, null)
  assert.equal(await call(anonymous, "get_s1_accomplishment", distinction.id), null)
  assert.equal(await moneyTotal(), openingMoney)
  console.log("S3B workshops passed: entry-level and credentialed production, payroll and stock atomicity, concurrent replay and checkout, regional freight and collection, privacy, real sales and S1 milestones, and conservation.")
}
