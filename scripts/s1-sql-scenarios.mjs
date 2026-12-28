import assert from 'node:assert/strict'
import { landFish } from './px1e2-sql-scenarios.mjs'

export async function prepareS1Career({ owner, call, value, key }, worker) {
  const id = (await call(worker, 'get_player_state')).citizen.id
  const employer = await value(owner, "select id as value from public.businesses where business_type='public_works'")
  await call(worker, 'take_job', employer, key())
  // Isolated precondition representing 4 earlier paid shifts. The 5th settles normally.
  await owner.query("update public.employment_contracts set experience_points=40 where citizen_id=$1 and status='active'", [id])
  assert.equal((await call(worker, 'work_shift', key())).promoted, true)
  return id
}

export async function verifyS1({ owner, citizen, authenticate, anonymous, call, value, key, enterprise }) {
  const angler = await citizen(10)
  const worker = await citizen(11)
  const candidate = await citizen(12)
  const id = async (client) => (await call(client, 'get_player_state')).citizen.id
  const [anglerId, workerId, candidateId] = await Promise.all([id(angler), id(worker), id(candidate)])
  await call(angler, 'update_life_profile', 'Aster & Tide', 'I fish the Crown.', 'ocean', false, false, key())
  await call(angler, 'set_home_access', 'private', key())
  let profile = await call(anonymous, 'get_s1_citizen', anglerId)
  assert.equal(profile.id, String(anglerId))
  assert.equal(profile.name, 'Aster & Tide')
  for (const field of ['biography', 'x_handle', 'home', 'showcase', 'fish_collection']) assert.equal(profile[field], null)
  for (const secret of ['user_id', 'email', 'balance', 'travel', 'reports', 'blocked', 'provider_id']) assert.ok(!JSON.stringify(profile).includes(secret))
  assert.equal(await call(anonymous, 'get_s1_citizen', 9223372036854775807n), null)
  await assert.rejects(call(anonymous, 'get_s1_profile_settings'), /permission denied/)
  await assert.rejects(call(anonymous, 'get_s1_edition'), /permission denied/)
  await assert.rejects(call(anonymous, 'set_s1_profile_settings', true, true, true, key()), /permission denied/)
  await assert.rejects(worker.query("update private.s1_profile_settings set public_x_provider_id='42' where citizen_id=$1", [anglerId]), /permission denied/)
  await assert.rejects(worker.query('select * from private.recognition'), /permission denied/)
  await assert.rejects(worker.query('update private.national_fishing_records set length_mm=1'), /permission denied/)

  const uid = (await call(angler, 'get_player_state')).citizen.id
  const authId = await value(owner, 'select user_id as value from public.citizens where id=$1', [uid])
  await angler.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ user_metadata: { preferred_username: 'Impersonation' } })])
  await assert.rejects(call(angler, 'set_s1_profile_settings', false, true, true, key()), /Link an X account/)
  // This isolated table is an Auth schema stand-in. Seed a provider projection only.
  // Caller credentials are unchanged. No Auth session or confirmation is manufactured.
  const seedIdentity = "insert into auth.identities(provider_id,user_id,provider,identity_data) values ($1,$2,'custom:sovereign-x',$3)"
  await owner.query(seedIdentity, ['9876543210', authId, { preferred_username: 'VerifiedAster', email: 'hidden@fixture.local' }])
  await assert.rejects(owner.query(seedIdentity, ['9876543210',
    await value(owner, 'select user_id as value from public.citizens where id=$1', [workerId]), { preferred_username: 'AnotherCitizen' },
  ]), /duplicate key/)
  assert.equal((await call(anonymous, 'get_s1_citizen', anglerId)).x_handle, null)
  const settingsKey = key()
  const settings = await call(angler, 'set_s1_profile_settings', true, true, true, settingsKey)
  assert.deepEqual(await call(angler, 'set_s1_profile_settings', false, false, false, settingsKey), settings)
  profile = await call(anonymous, 'get_s1_citizen', anglerId)
  assert.equal(profile.x_handle, 'VerifiedAster')
  assert.equal(profile.biography, 'I fish the Crown.')
  assert.ok(!JSON.stringify(profile).includes('hidden@fixture.local'))
  await owner.query("update auth.identities set identity_data=$1 where user_id=$2", [{ preferred_username: 'RenamedAster' }, authId])
  assert.equal((await call(anonymous, 'get_s1_citizen', anglerId)).x_handle, 'RenamedAster')
  await owner.query('delete from auth.identities where user_id=$1', [authId])
  await owner.query(seedIdentity, ['9876543211', authId, { preferred_username: 'NewAsterAccount' }])
  assert.equal((await call(anonymous, 'get_s1_citizen', anglerId)).x_handle, null)
  const replacement = await call(angler, 'get_s1_profile_settings')
  assert.equal(replacement.x_handle, 'NewAsterAccount')
  assert.equal(replacement.show_x, false)
  await call(angler, 'set_s1_profile_settings', true, true, true, key())
  assert.equal((await call(anonymous, 'get_s1_citizen', anglerId)).x_handle, 'NewAsterAccount')

  const session = await landFish(angler, call, key)
  const settleKey = key()
  const secondConnection = await authenticate(10)
  const attempts = await Promise.allSettled([
    call(angler, 'settle_fishing', session, true, settleKey),
    call(secondConnection, 'settle_fishing', session, true, key()),
  ])
  assert.equal(attempts.filter((result) => result.status === 'fulfilled').length, 1)
  const recognized = (await call(anonymous, 'get_s1_citizen', anglerId)).recognition
  const discovery = recognized.find((award) => award.category === 'fishing')
  assert.ok(discovery)
  assert.equal(recognized.filter((award) => award.category === 'fishing').length, 1)
  assert.equal((await call(anonymous, 'get_s1_accomplishment', discovery.id)).citizen_id, String(anglerId))
  await prepareS1Career({ owner, call, value, key }, worker)

  await owner.query("update public.citizens set created_at=now()-interval '4 days' where id in ($1,$2,$3)", [anglerId, workerId, candidateId])
  const { seller, businessId, recipe } = enterprise
  const sellerId = await id(seller)
  const stock = (await call(seller, 'get_world_state')).market_orders
  for (const [resource, amount] of [['wood', 12], ['iron', 1]]) {
    const supply = stock.find((order) => order.resource_code === resource && order.system_operated && order.remaining_quantity >= amount)
    await call(seller, 'buy_market_order', supply.id, amount, key())
    await call(seller, 'transfer_resources_to_business', businessId, resource, amount, key())
  }
  const secondProduct = (await call(seller, 'get_life_state')).consumer_recipes.find((item) => item.code === 'make_pine_table')
  for (const [buyer, product] of [[angler, recipe], [angler, secondProduct], [worker, recipe], [candidate, recipe]]) {
    // Advance the isolated recipe clock. Inventory and sale balances still settle via gameplay.
    await owner.query(`update public.consumer_production_runs p set produced_at=now()-make_interval(mins=>r.duration_minutes+1)
      from public.consumer_recipes r where p.recipe_id=r.id and p.business_id=$1`, [businessId])
    await call(seller, 'manufacture_consumer_product', businessId, product.id, key())
    const listing = await call(seller, 'list_consumer_product', businessId, product.product_id, 1, 15500, key())
    await call(buyer, 'buy_consumer_product', listing.listing_id, key())
    const awards = (await call(anonymous, 'get_s1_citizen', sellerId)).recognition.filter((award) => award.category === 'commerce')
    assert.equal(awards.length, buyer === candidate ? 1 : 0)
  }
  const nation = await value(owner, 'select nation_id as value from public.citizens where id=$1', [candidateId])
  const election = async (title, voters) => {
    const electionId = await value(owner, `insert into public.elections(nation_id,title,status,starts_at,ends_at)
      values($1,$2,'open',now()-interval '2 days',now()+interval '1 day') returning id as value`, [nation, title])
    const nomination = await call(candidate, 'declare_candidacy', electionId, 'Independent', 'I will maintain the institutions of Aster.', key())
    for (const voter of voters) await call(voter, 'cast_ballot', electionId, nomination.candidate_id, key())
    await owner.query("update public.elections set ends_at=now()-interval '1 second' where id=$1", [electionId])
    await owner.query('select private.finalize_government_windows()')
  }
  await election('Isolated self-vote election', [candidate])
  assert.equal((await call(anonymous, 'get_s1_citizen', candidateId)).recognition.length, 0)
  await election('Isolated multi-citizen election', [angler, worker])
  assert.ok((await call(anonymous, 'get_s1_citizen', candidateId)).recognition.some((award) => award.category === 'politics'))
  const project = (await owner.query(`select p.id,p.target_cents from public.public_projects p join public.regions r on r.id=p.region_id
    where r.nation_id=$1 and p.status='funding' order by p.id limit 1`, [nation])).rows[0]
  await assert.rejects(call(worker, 'fund_public_project', project.id, project.target_cents, key()), /serving president/)
  const projectResult = await call(candidate, 'fund_public_project', project.id, project.target_cents, key())
  assert.equal(projectResult.complete, true)
  assert.ok((await call(anonymous, 'get_s1_citizen', candidateId)).recognition.some((award) => award.category === 'public_service'))

  for (const period of ['week', 'month', 'all']) {
    const career = await call(angler, 'get_s1_rankings', 'career', period)
    assert.ok(career.some((entry) => entry.id === String(workerId) && entry.metric === 1))
  }
  assert.ok((await call(worker, 'get_s1_rankings', 'fishing', 'week')).some((row) => row.id === String(anglerId)))
  const edition = await call(angler, 'get_s1_edition')
  assert.ok(edition.headlines.some((story) => story.category === 'politics' && story.citizen_id === String(candidateId)))
  assert.ok(edition.headlines.some((story) => story.category === 'career' && story.citizen_id === String(workerId)))
  assert.ok(edition.headlines.some((story) => story.category === 'public_service' && story.project_id === String(project.id)))
  await owner.query("update private.recognition set earned_at=now()-interval '40 days' where id=$1", [discovery.id])
  assert.ok(!(await call(worker, 'get_s1_rankings', 'fishing', 'month')).some((row) => row.id === String(anglerId)))
  assert.ok((await call(worker, 'get_s1_rankings', 'fishing', 'all')).some((row) => row.id === String(anglerId)))

  await call(worker, 'set_citizen_block', anglerId, true, key())
  assert.equal(await call(worker, 'get_s1_citizen', anglerId), null)
  assert.equal(await call(angler, 'get_s1_citizen', workerId), null)
  assert.equal(await call(worker, 'get_s1_accomplishment', discovery.id), null)
  assert.ok(!(await call(worker, 'get_s1_rankings', 'fishing', 'all')).some((row) => row.id === String(anglerId)))
  assert.ok(await call(anonymous, 'get_s1_citizen', anglerId))
  await call(angler, 'set_s1_profile_settings', false, false, false, key())
  profile = await call(anonymous, 'get_s1_citizen', anglerId)
  assert.equal(profile.recognition, null)
  assert.equal(profile.records, null)
  assert.equal(profile.x_handle, null)
  assert.equal(await call(anonymous, 'get_s1_accomplishment', discovery.id), null)
  assert.ok(!(await call(candidate, 'get_s1_rankings', 'fishing', 'all')).some((row) => row.id === String(anglerId)))
  console.log('S1 isolated roles: three citizens, paid promotion, concurrent measured catch, election eligibility, publication, periods, privacy, X projection and permission checks passed.')
}
