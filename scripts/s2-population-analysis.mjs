import assert from "node:assert/strict"

const cases = [
  { population: 1, candidates: 0, lightTurnout: 0, expectedQuorum: null },
  { population: 5, candidates: 2, lightTurnout: 2, expectedQuorum: 3 },
  { population: 25, candidates: 3, lightTurnout: 6, expectedQuorum: 5 },
  { population: 100, candidates: 4, lightTurnout: 20, expectedQuorum: 20 },
  { population: 500, candidates: 5, lightTurnout: 45, expectedQuorum: 50 },
]

function returns(population, turnout, candidates) {
  if (population < 5) return "Founding administration"
  if (!candidates) return "No candidates"
  const quorum = Math.max(3, Math.min(25, Math.ceil(population / 5)), Math.ceil(population / 10))
  return turnout < quorum ? "Retry after 48h" : "Plurality can seat a candidate"
}

console.table(cases.map(({ population, candidates, lightTurnout, expectedQuorum }) => {
  if (expectedQuorum) {
    assert.equal(returns(population, expectedQuorum - 1, candidates), "Retry after 48h")
    assert.equal(returns(population, expectedQuorum, candidates), "Plurality can seat a candidate")
  }
  return {
    population,
    willingCandidates: candidates,
    treasury: population < 25 ? "President if elected" : "Volunteer or president",
    quorum: expectedQuorum,
    lightTurnout,
    outcome: returns(population, lightTurnout, candidates),
  }
}))

const treasury = 50_000_000
const project = 250_000
const floor = 1_000_000
const wage = 6_500
const basket = 10_000
const cost = (cents, rate) => Math.ceil(cents * rate / 10_000)
console.log({
  foundingTreasury: treasury / 100,
  maximumProjectSharePct: project / treasury * 100,
  maximumThreeProjectsSharePct: 3 * project / treasury * 100,
  canReserveAtFloor: floor >= project + floor,
  wageNetAt12Pct: (wage - cost(wage, 1200)) / 100,
  wageNetAt15Pct: (wage - cost(wage, 1500)) / 100,
  taxOn100SCAt2Pct: cost(basket, 200) / 100,
  taxOn100SCAt4Pct: cost(basket, 400) / 100,
})
