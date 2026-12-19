const economy = {
  startingCents: 300_000,
  incomeTaxBps: 1_200,
  wages: {
    agriculture: 6_500,
    manufacturing: 9_000,
    skilledIndustry: 11_000,
  },
  goals: {
    pineTable: 36_000,
    gardenCottage: 750_000,
    businessRegistration: 1_200_000,
    familyHome: 2_500_000,
    hilltopVilla: 7_500_000,
    mansion: 25_000_000,
  },
};

const netWage = (gross) => gross - Math.ceil((gross * economy.incomeTaxBps) / 10_000);
const shiftsToGoal = (goal, gross) =>
  Math.max(0, Math.ceil((goal - economy.startingCents) / netWage(gross)));

const rows = Object.entries(economy.goals).flatMap(([goal, cents]) =>
  Object.entries(economy.wages).map(([career, gross]) => ({
    goal,
    career,
    priceSC: (cents / 100).toFixed(0),
    netShiftSC: (netWage(gross) / 100).toFixed(2),
    shiftsAfterStartingFund: shiftsToGoal(cents, gross),
  })),
);

console.log("Deterministic progression model (one optional shift per UTC day)");
console.table(rows);

const furnitureBatch = {
  outputUnits: 2,
  operatingCostCents: 1_800,
  assumedInputsCents: 3 * 720 + 1 * 1_680,
  playerPriceCents: 28_000,
};
const gross = furnitureBatch.outputUnits * furnitureBatch.playerPriceCents;
const marketTax = Math.ceil((gross * 500) / 10_000);
const batchProfit =
  gross - marketTax - furnitureBatch.operatingCostCents - furnitureBatch.assumedInputsCents;
console.table([
  {
    scenario: "Pine table batch",
    revenueSC: (gross / 100).toFixed(2),
    explicitCostsSC: ((furnitureBatch.operatingCostCents + furnitureBatch.assumedInputsCents) / 100).toFixed(2),
    marketTaxSC: (marketTax / 100).toFixed(2),
    simulatedProfitSC: (batchProfit / 100).toFixed(2),
  },
]);

if (economy.startingCents >= economy.goals.gardenCottage) {
  throw new Error("Starting money must not immediately buy the first upgraded home.");
}
if (batchProfit <= 0) throw new Error("Reference consumer batch must remain viable.");
