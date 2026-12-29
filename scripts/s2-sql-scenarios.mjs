import assert from "node:assert/strict"

export async function setElectionPhase(owner, election, phase) {
  const windows = {
    campaign: ["-1 hour", "24 hours", "48 hours"],
    voting: ["-48 hours", "-1 second", "48 hours"],
    closed: ["-5 days", "-2 days", "-1 second"],
  }
  await owner.query(`update public.elections set starts_at=now()+$2::interval,
    voting_starts_at=now()+$3::interval,ends_at=now()+$4::interval where id=$1`, [election, ...windows[phase]])
}

export async function setDecisionPhase(owner, proposal, phase) {
  const [voting, closes] = phase === "voting" ? ["-1 second", "24 hours"] : ["-2 days", "-1 second"]
  await owner.query("update private.civic_decisions set voting_starts_at=now()+$2::interval where proposal_id=$1", [proposal, voting])
  await owner.query("update public.policy_proposals set opens_at=now()-interval '3 days',closes_at=now()+$2::interval where id=$1", [proposal, closes])
}

export async function establishCivicCitizens(owner, call, key, clients) {
  const ids = await Promise.all(clients.map(async (client) => (await call(client, "get_player_state")).citizen.id))
  await owner.query("update public.citizens set created_at=now()-interval '8 days' where id=any($1::bigint[])", [ids])
  // Offset settled onboarding in the isolated fixture and perform a second day's activity as each real caller.
  await owner.query(`update private.action_requests a set completed_at=now()-interval '3 days'
    from public.citizens c where a.user_id=c.user_id and a.action_name='onboard_citizen' and c.id=any($1::bigint[])`, [ids])
  await Promise.all(clients.map((client) => call(client, "set_home_access", "private", key())))
}

export async function verifyS2({ owner, citizen, authenticate, anonymous, call, value, key, legacy }) {
  const [first, second, third] = legacy
  const [fourth, fifth, newcomer] = [await citizen(13), await citizen(14), await citizen(15)]
  const citizenId = async (client) => (await call(client, "get_player_state")).citizen.id
  const [firstId, secondId, thirdId] = await Promise.all(legacy.map(citizenId))
  const nation = await value(owner, "select nation_id as value from public.citizens where id=$1", [firstId])
  const oldTerm = (await call(first, "get_player_state")).government
  const advance = () => value(owner, "select private.finalize_government_windows() as value")
  const openElection = () => value(owner, "select id as value from public.elections where status='open' and voting_starts_at is not null")
  const enroll = (clients) => establishCivicCitizens(owner, call, key, clients)
  const register = (client, election, slogan, priorities, replay = key()) =>
    call(client, "register_campaign", election, slogan, priorities, "A manifesto for a fairer and more connected Aster.", true, replay)

  assert.ok(oldTerm.president_citizen_id, "the S1 fixture's serving term survived migration")
  await owner.query("update public.citizens set created_at=now()")
  await enroll([first])
  await advance()
  assert.equal(await openElection(), undefined)
  assert.equal((await call(first, "get_player_state")).government.president_citizen_id, oldTerm.president_citizen_id)
  await owner.query("update public.government_institutions set president_term_ends_at=now()-interval '1 second'")
  await owner.query("update private.civic_terms set ends_at=now()-interval '1 second' where concluded_at is null")
  await advance()
  assert.equal((await call(first, "get_player_state")).government.president_citizen_id, null)
  assert.equal(await openElection(), undefined)

  for (const [population, quorum] of [[5, 3], [25, 5], [100, 20], [500, 50]]) {
    assert.equal(await value(owner, "select private.civic_quorum($1) as value", [population]), quorum)
  }
  await enroll([second, third, fourth, fifth])
  await advance()
  const election = await openElection()
  assert.ok(election)
  assert.equal(await value(owner, "select eligible_count as value from public.elections where id=$1", [election]), 5)
  assert.equal(await advance(), 0)
  await assert.rejects(register(newcomer, election, "Newcomer campaign", ["jobs"]), /electoral roll/)
  await assert.rejects(register(first, election, "<b>Campaign</b>", ["jobs"]), /slogan/)
  const nominationKey = key()
  const candidate = await register(first, election, "Connect the regions", ["jobs", "public_transport"], nominationKey)
  assert.deepEqual(await register(first, election, "Connect the regions", ["jobs"], nominationKey), candidate)
  const rival = await register(second, election, "A fairer marketplace", ["trade"])
  await assert.rejects(call(first, "cast_ballot", election, rival.candidate_id, key()), /polls are closed/)
  await assert.rejects(call(first, "endorse_campaign", candidate.candidate_id, key()), /cannot endorse/)
  await call(third, "endorse_campaign", candidate.candidate_id, key())
  await assert.rejects(call(anonymous, "endorse_campaign", candidate.candidate_id, key()), /permission denied/)
  await setElectionPhase(owner, election, "voting")
  await assert.rejects(register(third, election, "Late campaign", ["jobs"]), /campaign window/)
  const firstConcurrent = await authenticate(1)
  const [vote, duplicate] = await Promise.allSettled([
    call(first, "cast_ballot", election, candidate.candidate_id, key()),
    call(firstConcurrent, "cast_ballot", election, rival.candidate_id, key()),
  ])
  assert.equal([vote, duplicate].filter((result) => result.status === "fulfilled").length, 1)
  assert.match([vote, duplicate].find((result) => result.status === "rejected").reason.message, /already been recorded/)
  await Promise.all([third, fourth, fifth].map((voter) => call(voter, "cast_ballot", election, candidate.candidate_id, key())))
  await assert.rejects(call(newcomer, "cast_ballot", election, rival.candidate_id, key()), /electoral roll/)
  assert.equal(await value(second, "select count(*)::integer as value from public.ballots where election_id=$1", [election]), 0)
  assert.equal((await call(second, "get_world_state")).election.candidates.find(({ id }) => id === candidate.candidate_id).votes, 0)
  await assert.rejects(anonymous.query("select * from public.ballots"), /permission denied/)
  await setElectionPhase(owner, election, "closed")
  await advance()
  assert.equal(await advance(), 0)
  assert.equal(await value(owner, "select outcome as value from public.elections where id=$1", [election]), "elected")
  assert.equal((await call(first, "get_player_state")).government.president_citizen_id, firstId)
  const electionAward = (await call(anonymous, "get_s1_citizen", firstId)).recognition.find((award) => award.category === "politics")
  assert.equal(electionAward.detail, "Won a certified national election under the civic charter.")
  await assert.rejects(first.query("update private.civic_terms set ends_at=now()"), /permission denied/)
  assert.equal(await value(owner, "select nation_id as value from private.civic_terms where election_id=$1", [election]), nation)
  console.log("S2 election SQL passed: caretaker, protected term, fixed roll, campaign, endorsements, concurrent ballots, secret totals, certification and S1 recognition.")

  const government = (client) => call(client, "get_s2_government")
  const publicResult = await call(anonymous, "get_s2_election", election)
  assert.equal(publicResult.winner.id, firstId)
  assert.equal(publicResult.turnout, 4)
  assert.equal((await call(anonymous, "get_s2_campaign", candidate.candidate_id)).slogan, "Connect the regions")
  await owner.query("update public.public_statements set status='removed' where id=(select discussion_id from public.candidates where id=$1)", [candidate.candidate_id])
  assert.equal((await call(anonymous, "get_s2_campaign", candidate.candidate_id)).manifesto, null)
  await owner.query("update public.public_statements set status='published' where id=(select discussion_id from public.candidates where id=$1)", [candidate.candidate_id])
  assert.ok(!JSON.stringify(publicResult).includes("user_id"))
  await assert.rejects(call(anonymous, "get_s2_government"), /permission denied/)
  await assert.rejects(call(second, "appoint_treasury_minister", thirdId, key()), /serving president/)
  await assert.rejects(call(first, "appoint_treasury_minister", thirdId, key()), /larger active population/)
  assert.equal((await government(first)).can_propose_policy, true)
  const summary = "A transparent proposal for the citizens of Aster."
  const tax = (client, value) => call(client, "propose_policy", "Adjust market tax", summary, "market_tax", value, key())
  const voteOn = (client, proposal, support = true) => call(client, "vote_policy", proposal, support, key())
  const approve = async (proposal, voters) => {
    await setDecisionPhase(owner, proposal, "voting")
    await Promise.all(voters.map((client) => voteOn(client, proposal)))
    await setDecisionPhase(owner, proposal, "closed")
    await advance()
  }
  const startingTax = (await call(first, "get_player_state")).government.market_tax_bps
  await assert.rejects(tax(second, 300), /serving president/)
  await assert.rejects(tax(first, 900), /charter limits/)
  const proposal = (await tax(first, startingTax + 100)).proposal_id
  await assert.rejects(tax(first, startingTax + 50), /one national decision/)
  await assert.rejects(voteOn(first, proposal), /polls are closed/)
  assert.equal((await call(anonymous, "get_s2_decision", proposal)).yes_votes, null)
  await approve(proposal, [first, second, third])
  assert.equal((await call(anonymous, "get_s2_decision", proposal)).yes_votes, 3)
  assert.equal((await call(fifth, "get_player_state")).government.market_tax_bps, startingTax + 100)
  const order = (await call(fifth, "get_world_state")).market_orders.find((item) => item.system_operated && item.remaining_quantity >= 1)
  const trade = await call(fifth, "buy_market_order", order.id, 1, key())
  const settledTax = await value(owner, "select tax_cents::integer as value from public.market_trades where id=$1", [trade.trade_id])
  assert.equal(settledTax, Math.ceil(order.unit_price_cents * (startingTax + 100) / 10000))

  const newCitizens = []
  for (let id = 20; id < 40; id++) newCitizens.push(await citizen(id))
  await enroll(newCitizens)
  assert.equal((await government(first)).population, 25)
  await assert.rejects(call(first, "appoint_treasury_minister", secondId, key()), /eligible volunteer/)
  await call(second, "volunteer_for_treasury", true, key())
  assert.equal((await government(first)).volunteers[0].id, secondId)
  const appointment = await call(first, "appoint_treasury_minister", secondId, key())
  assert.ok(appointment.term_id)
  assert.equal((await government(second)).is_minister, true)
  assert.equal((await call(anonymous, "get_s1_citizen", secondId)).office, "Treasury minister")
  await assert.rejects(tax(second, startingTax), /serving president/)
  const project = (await government(first)).projects.find((item) => item.type === "transport")
  assert.ok(project)
  const appropriation = (client, id = project.id) => call(client, "propose_project", id, summary, key())
  await assert.rejects(appropriation(first), /serving Treasury lead/)
  await assert.rejects(appropriation(third), /serving Treasury lead/)
  const total = () => value(owner, "select sum(balance_cents)::text as value from public.accounts")
  const before = await total()
  const paid = await call(third, "contribute_to_project", project.id, 25000, key())
  assert.equal(paid.amount_cents, 25000)
  const treasury = (await government(first)).budget.available_cents
  await owner.query(`select private.civic_project_transfer($1,$2,
    (select id from public.accounts where nation_id=$1 and account_type='treasury'),
    (select id from public.accounts where nation_id=$1 and account_type='founding_reserve'),
    $3,'test_fixture','Isolated low treasury scenario','qa-s2-depleted')`, [nation, project.id, treasury - 1000000])
  await assert.rejects(appropriation(second), /protected floor/)
  await owner.query(`select private.civic_project_transfer($1,$2,
    (select id from public.accounts where nation_id=$1 and account_type='founding_reserve'),
    (select id from public.accounts where nation_id=$1 and account_type='treasury'),
    $3,'test_fixture','Restore isolated treasury','qa-s2-restored')`, [nation, project.id, treasury - 1000000])
  const secondSession = await authenticate(2)
  const concurrentFunding = await Promise.allSettled([appropriation(second), appropriation(secondSession)])
  assert.equal(concurrentFunding.filter((item) => item.status === "fulfilled").length, 1)
  const funding = concurrentFunding.find((item) => item.status === "fulfilled").value
  assert.match(concurrentFunding.find((item) => item.status === "rejected").reason.message, /one national decision/)
  assert.equal(funding.reserved_cents, project.gap_cents - 25000)
  assert.equal((await government(first)).budget.available_cents, treasury - funding.reserved_cents)
  assert.equal((await government(first)).budget.held_cents, funding.reserved_cents)
  await assert.rejects(call(third, "contribute_to_project", project.id, 100, key()), /pause/)
  await setDecisionPhase(owner, funding.proposal_id, "voting")
  await voteOn(third, funding.proposal_id, false)
  assert.equal((await call(fourth, "get_world_state")).proposals.find(({ id }) => id === funding.proposal_id).no_votes, 0)
  await setDecisionPhase(owner, funding.proposal_id, "closed")
  await advance()
  assert.equal((await call(anonymous, "get_s2_decision", funding.proposal_id)).outcome, "no_quorum")
  assert.equal((await government(first)).budget.available_cents, treasury)
  assert.equal((await government(first)).budget.held_cents, 0)

  const approved = await appropriation(second)
  await approve(approved.proposal_id, [first, second, third, fourth, fifth])
  assert.equal(await advance(), 0)
  const result = await call(anonymous, "get_s2_decision", approved.proposal_id)
  assert.equal(result.outcome, "approved")
  assert.ok(result.settlement_id)
  assert.equal(await total(), before)
  const routes = await call(newcomer, "get_geography_state")
  const completed = routes.projects.find((item) => item.id === project.id)
  assert.equal(completed.status, "complete")
  const upgradedRoutes = routes.connections.filter((route) => [route.origin_region_id, route.destination_region_id].includes(completed.region_id))
  assert.ok(upgradedRoutes.length > 0 && upgradedRoutes.every((route) => route.improvement_level >= 1))
  assert.ok((await call(anonymous, "get_s1_citizen", secondId)).recognition.some((award) => award.category === "public_service"))
  assert.ok((await call(anonymous, "get_s1_citizen", thirdId)).recognition.some((award) => award.category === "public_service"))
  assert.ok((await call(fifth, "get_s1_edition")).headlines.some((story) => story.proposal_id || story.project_id))

  const venue = (await government(first)).projects.find((item) => item.type === "market_hall")
  const venueRegion = routes.projects.find((item) => item.id === venue.id).region_id
  const starts = new Date(Date.now() + 3600000)
  const ends = new Date(starts.getTime() + 3600000)
  const announce = (type, title) => call(newcomer, "create_community_event", venueRegion, type, title,
    "A regional event with an open invitation for all citizens.", starts.toISOString(), ends.toISOString(), key())
  await announce("local_market", "First market gathering")
  await assert.rejects(announce("business_fair", "Second regional gathering"), /finish a scheduled event/)
  assert.equal((await call(newcomer, "contribute_to_project", venue.id, venue.gap_cents, key())).complete, true)
  assert.ok((await announce("business_fair", "Second regional gathering")).event_id)
  await assert.rejects(announce("business_fair", "Third regional gathering"), /finish a scheduled event/)
  assert.equal(await total(), before)

  await call(second, "resign_treasury", key())
  assert.equal((await government(first)).can_propose_project, true)
  await assert.rejects(appropriation(second), /serving Treasury lead/)
  await owner.query("update public.government_institutions set president_term_ends_at=now()-interval '1 second'")
  await owner.query("update private.civic_terms set ends_at=now()-interval '1 second' where concluded_at is null")
  await assert.rejects(tax(first, startingTax), /serving president/)
  await advance()
  assert.equal((await government(first)).president, null)
  assert.ok((await call(anonymous, "get_s1_citizen", firstId)).recognition.some((award) => award.title === "Completed a presidential term"))

  const tiedElection = await openElection()
  const aligned = await register(first, tiedElection, "A new campaign", ["jobs"])
  const opposed = await register(second, tiedElection, "A different direction", ["trade"])
  const electorate = [first, second, third, fourth, fifth, newCitizens[0]]
  await setElectionPhase(owner, tiedElection, "voting")
  await Promise.all(electorate.map((client, index) =>
    call(client, "cast_ballot", tiedElection, index < 3 ? aligned.candidate_id : opposed.candidate_id, key())))
  await setElectionPhase(owner, tiedElection, "closed")
  await advance()
  assert.equal((await call(anonymous, "get_s2_election", tiedElection)).outcome, "tie")
  assert.equal((await government(first)).president, null)
  assert.equal(await openElection(), undefined)
  await owner.query("update public.elections set certified_at=now()-interval '3 days' where id=$1", [tiedElection])
  await advance()
  const rerun = await openElection()
  await register(first, rerun, "Support regional jobs", ["jobs"])
  await setElectionPhase(owner, rerun, "closed")
  await advance()
  assert.equal((await call(anonymous, "get_s2_election", rerun)).outcome, "no_quorum")
  assert.equal((await government(first)).president, null)
  await owner.query("update public.elections set certified_at=now()-interval '3 days' where id=$1", [rerun])
  console.log("S2 decisions SQL passed: public reads, 25 citizens, appointment and resignation, tax settlement, project escrow refund and spending, balanced currency, route effects, awards and expiry.")
}
