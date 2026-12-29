import assert from "node:assert/strict"

// Move settled evidence to the previous day only inside the isolated test database.
export async function previousCareerDay(owner, citizenId) {
  await owner.query(`with earlier as (
    update public.work_shifts set work_day=work_day-1,created_at=created_at-interval '1 day'
    where citizen_id=$1 and work_day=(now() at time zone 'UTC')::date returning id,work_day
  ) update private.career_evidence e set work_day=earlier.work_day from earlier where e.shift_id=earlier.id`, [citizenId])
}

export async function verifyS3Career({ owner, citizen, authenticate, anonymous, call, value, key, works, shop, legacy }) {
  const id = async (who) => (await call(who, "get_player_state")).citizen.id
  const begin = (who, profession, brief, token = key()) => call(who, "begin_career_assignment", profession, brief, token)
  const finish = (who, assignment, plan, token = key()) => call(who, "finish_work_assignment", assignment.id, plan, token)
  const portfolio = async (who) => (await call(who, "get_workplace")).career
  const totals = () => value(owner, `select jsonb_build_array(
    (select sum(balance_cents) from public.accounts), (select sum(quantity) from public.inventories),
    (select sum(quantity) from public.business_product_stock)) as value`)

  const worker = await citizen(60)
  const neighbour = await citizen(61)
  const flexible = await citizen(62)
  const workerId = await id(worker)
  const baseline = await totals()
  assert.equal((await portfolio(worker)).wood.qualified, false)
  assert.deepEqual((await call(worker, "get_workplace")).professions, [])
  assert.equal((await finish(legacy.worker, legacy.assignment, [0, 1, 2])).brief_result, undefined)
  assert.equal(await value(owner, "select count(*)::integer as value from private.career_evidence"), 0)
  await assert.rejects(begin(worker, "wood", "care"), /unavailable/)
  await assert.rejects(begin(anonymous, "wood", "care"), /permission denied/)
  await assert.rejects(worker.query("select * from private.career_evidence"), /permission denied/)
  await assert.rejects(worker.query("update private.career_evidence set work_day=current_date"), /permission denied/)
  await assert.rejects(worker.query("select private.career_portfolio($1)", [await id(neighbour)]), /permission denied/)
  await assert.rejects(worker.query("select private.work_shift($1)", [key()]), /permission denied/)

  await call(flexible, "take_job", works, key())
  const fieldwork = (await begin(flexible, "farm", "pace")).assignment
  const flexibleOtherSession = await authenticate(62)
  const [briefPay, ordinaryPay] = await Promise.all([
    finish(flexible, fieldwork, [3, 1, 0]),
    call(flexibleOtherSession, "work_shift", key()),
  ])
  assert.equal(briefPay.brief_result, "credited")
  assert.deepEqual([briefPay.shifts_today, ordinaryPay.shifts_today].sort(), [1, 2])
  assert.equal((await call(flexible, "get_workplace")).paid, true)

  const payroll = await call(worker, "take_job", works, key())
  const openingBalance = (await call(worker, "get_player_state")).account.balance_cents
  await assert.rejects(begin(worker, "unknown", "care"), /unavailable/)
  await assert.rejects(begin(worker, "wood", "unknown"), /Unknown career brief/)
  await assert.rejects(begin(worker, "wood", null), /Choose a career brief/)
  const openKey = key()
  const first = await begin(worker, "wood", "care", openKey)
  assert.deepEqual(await begin(worker, "wood", "care", openKey), first)
  assert.equal(first.assignment.advanced, false)
  const otherBrief = (await begin(worker, "wood", "pace")).assignment
  await assert.rejects(finish(neighbour, otherBrief, [1, 0, 2]), /unavailable/)
  await assert.rejects(finish(worker, first.assignment, [0, 1, 2]), /unavailable/)
  await assert.rejects(finish(worker, otherBrief, [1, 1, 2]), /distinct/)
  const miss = await finish(worker, otherBrief, [2, 1, 0])
  assert.equal(miss.brief_result, "missed")
  assert.equal(miss.gross_cents, payroll.wage_cents)
  assert.equal((await portfolio(worker)).wood.briefs.filter((brief) => brief.completed_on).length, 0)
  const ready = (await begin(worker, "wood", "care")).assignment
  const sameWorker = await authenticate(60)
  const finishKey = key()
  const [earned, duplicate] = await Promise.all([
    finish(worker, ready, [0, 1, 2], finishKey),
    finish(sameWorker, ready, [0, 1, 2]),
  ])
  assert.deepEqual(duplicate, earned, "a concurrent receipt settles the paid shift only once")
  assert.deepEqual(await finish(worker, ready, [1, 0, 2], finishKey), earned)
  assert.equal(earned.brief_result, "credited")
  assert.equal((await call(worker, "get_player_state")).account.balance_cents, openingBalance + miss.net_cents + earned.net_cents)
  assert.equal(await value(owner, "select count(*)::integer as value from private.career_evidence where citizen_id=$1", [workerId]), 1)
  assert.ok((await portfolio(worker)).wood.briefs.find((brief) => brief.id === "pace").ready_on)
  await assert.rejects(begin(worker, "wood", "pace"), /allowance/)

  await call(worker, "resign_job", key())
  assert.ok((await portfolio(worker)).wood.briefs[0].completed_on, "the proof survives resignation")
  await previousCareerDay(owner, workerId)
  assert.equal((await portfolio(worker)).wood.briefs[1].ready_on, null)
  const secondContract = await call(worker, "take_job", shop, key())
  assert.notEqual(secondContract.contract_id, payroll.contract_id)
  assert.deepEqual((await call(worker, "get_workplace")).professions, ["wood"])
  await assert.rejects(begin(worker, "farm", "care"), /unavailable/)
  await assert.rejects(begin(worker, "wood", "care"), /already completed/)
  const second = (await begin(worker, "wood", "pace")).assignment
  const shopCash = () => value(owner, "select balance_cents::integer as value from public.accounts where owner_business_id=$1", [shop])
  const openingShopCash = await shopCash()
  const certification = await finish(worker, second, [1, 0, 2])
  assert.equal(certification.brief_result, "qualified")
  assert.equal(await shopCash(), openingShopCash - secondContract.wage_cents)
  const credential = (await portfolio(worker)).wood
  assert.equal(credential.qualified, true)
  assert.deepEqual((await portfolio(neighbour)).wood.briefs.map((brief) => brief.completed_on), [null, null])

  // A second citizen exercises the other two professions and the per-trade day limit
  // before reaching their earnings limit. Their first brief cannot award a credential.
  await call(neighbour, "take_job", works, key())
  assert.equal((await finish(neighbour, (await begin(neighbour, "farm", "care")).assignment, [1, 2, 1])).brief_result, "credited")
  await assert.rejects(begin(neighbour, "farm", "pace"), /next UTC day/)
  assert.equal((await finish(neighbour, (await begin(neighbour, "retail", "pace")).assignment, [1, 2, 0])).brief_result, "credited")
  await previousCareerDay(owner, await id(neighbour))
  assert.equal((await finish(neighbour, (await begin(neighbour, "farm", "pace")).assignment, [3, 1, 0])).brief_result, "qualified")
  assert.equal((await finish(neighbour, (await begin(neighbour, "retail", "care")).assignment, [2, 0, 1])).brief_result, "qualified")
  assert.equal(await value(owner, `select count(*)::integer as value from private.recognition
    where citizen_id=$1 and code like 'career_credential_%' and headline`, [await id(neighbour)]), 1)

  const awardId = credential.public_award_id
  assert.ok(awardId)
  const page = await call(anonymous, "get_s1_accomplishment", awardId)
  assert.equal(page.title, "Certified Joiner")
  assert.equal(page.citizen_id, String(workerId))
  assert.ok((await call(anonymous, "get_s1_citizen", workerId)).recognition.some(({ id }) => id === awardId))
  assert.ok((await call(worker, "get_s1_edition")).headlines.some(({ recognition_id }) => recognition_id === awardId))
  assert.ok((await call(neighbour, "get_s1_rankings", "career", "week")).some(({ id }) => id === String(workerId)))
  for (const field of ["work_day", "gross_cents", "shift_id", "transaction_id", "contract_id"]) assert.equal(field in page, false)
  await call(neighbour, "set_citizen_block", workerId, true, key())
  assert.equal(await call(neighbour, "get_s1_accomplishment", awardId), null)
  await call(worker, "set_s1_profile_settings", false, false, false, key())
  assert.equal(await call(anonymous, "get_s1_accomplishment", awardId), null)
  assert.equal((await portfolio(worker)).wood.public_award_id, null)
  const practice = await call(worker, "begin_work_assignment", "wood", key())
  assert.ok(practice.skills.wood.craft + practice.skills.wood.pace < 30)
  assert.equal(practice.assignment.advanced, true)
  assert.deepEqual(await totals(), baseline)
  console.log("S3 career passed: three portable credentials, distinct UTC dates, real wages, concurrent replay, public recognition and privacy.")
}
