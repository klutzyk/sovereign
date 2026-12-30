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
    cityBicycle: 25_000,
    cityScooter: 90_000,
    compactCar: 350_000,
    gardenCottage: 400_000,
    businessRegistration: 450_000,
    familyCar: 850_000,
    familyHome: 1_400_000,
    premiumSedan: 2_800_000,
    sportsCar: 6_500_000,
    hilltopVilla: 5_200_000,
    luxuryVehicle: 14_000_000,
    mansion: 18_000_000,
  },
  vehicleStock: {
    bicycle: 40,
    scooter: 25,
    compact: 16,
    family: 10,
    premium: 6,
    sports: 3,
    luxury: 2,
  },
  propertyStock: { cottage: 24, family: 14, villa: 6, mansion: 2 },
  weeklyRentCents: { cottage: 25_000, family: 65_000, villa: 150_000 },
  luxuryCollections: {
    asterAtelier: [95_000, 180_000, 420_000],
    foundingCurios: [70_000, 310_000],
    eveningSet: [145_000, 260_000, 540_000],
  },
  expansionBaseCents: { staffing: 140_000, retail: 180_000, production: 250_000 },
  regionalTravel: {
    orchardRoad: { kilometres: 28, coachCents: 800, carCents: 500, coachMinutes: 5 },
    cedarWay: { kilometres: 34, coachCents: 900, carCents: 600, coachMinutes: 6 },
    foundryLine: { kilometres: 38, coachCents: 1_000, carCents: 700, coachMinutes: 6 },
    coastRoad: { kilometres: 42, coachCents: 1_100, carCents: 800, coachMinutes: 7 },
  },
  regionalSupply: {
    asterCrown: ["professional work", "consumer demand", "luxury retail"],
    willowmere: ["food", "fibre", "affordable homes"],
    greenweald: ["wood", "furniture"],
    ironvale: ["stone", "iron", "manufacturing"],
    saltmere: ["logistics", "trade", "coastal homes"],
  },
  commercialVehicles: {
    deliveryVan: { capacity: 120, priceCents: 450_000, operatingCostCents: 1_200 },
    lightTruck: { capacity: 400, priceCents: 1_100_000, operatingCostCents: 2_800 },
    heavyTruck: { capacity: 1_000, priceCents: 2_600_000, operatingCostCents: 6_500 },
  },
  fishing: {
    dailyKeepLimit: 6,
    starterRodCents: 0,
    probability: { common: 0.58, uncommon: 0.30, rare: 0.12 },
    assumedPlayerAskCents: { common: 400, uncommon: 900, rare: 2_000 },
  },
};

const netWage = (gross) => gross - Math.ceil((gross * economy.incomeTaxBps) / 10_000);
console.log("PX-1B employment projection (assumes funded contracts and 12% tax)");
console.table(Object.entries({
  "Public Works training": 6500,
  "Agriculture reference": 6500,
  "Joinery reference": 8500,
  "Counter reference": 7500,
}).flatMap(([workplace, base]) => [8, 28].map((daysWorked) => {
  let rate = base;
  let gross = 0;
  let net = 0;
  for (let shift = 1; shift <= daysWorked; shift++) {
    gross += rate;
    net += netWage(rate);
    if (shift === 5 || shift === 15) rate = Math.ceil(rate * 105 / 100);
  }
  return {
    workplace, daysWorked, employerDebitSC: (gross / 100).toFixed(2),
    standardNetSC: (net / 100).toFixed(2), assignmentNetSC: (net / 100).toFixed(2),
    treasuryTaxSC: ((gross - net) / 100).toFixed(2), assignmentStockUnits: 0,
  };
})));
console.log("First-level Public Works payroll per day for 1 / 3 / 12 workers: 65 / 195 / 780 SC.");
console.log("At 500,000 SC initial operating cash, those base-only expenses imply 7692 / 2564 / 641 whole days before depletion, excluding promotions and other movements.");
console.log("A staffed business needs the same operating margin to fund a standard or interactive shift. With unchanged stock and revenue, each lowers pre-payroll margin by the gross wage.");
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

console.log("Deterministic progression model (up to two shifts per day and eight per UTC week)");
console.table(rows);

const participation = { casual: 3, regular: 6, engaged: 8 };
console.log("PX-1E horizon model (simulated participation, not predicted player behaviour)");
console.table([7, 14, 30, 90].flatMap((days) => Object.entries(participation).flatMap(([style, weeklyShifts]) =>
  Object.entries(economy.wages).map(([career, gross]) => {
    const shifts = Math.min(Math.floor(days / 7) * weeklyShifts + Math.min(days % 7, weeklyShifts), Math.floor(days / 7) * 8 + Math.min(days % 7, 2 * (days % 7)));
    const funds = economy.startingCents + shifts * netWage(gross);
    return { days, style, career, paidShifts: shifts, fundsSC: (funds / 100).toFixed(2), cottage: funds >= economy.goals.gardenCottage, enterprise: funds >= economy.goals.businessRegistration };
  }))));

const stockTotal = Object.values(economy.vehicleStock).reduce((total, quantity) => total + quantity, 0);
console.log("Finite founding vehicle supply (dealership stock is not replenished)");
console.table([1, 3, 12, 50, 100].map((population) => ({
  population,
  totalVehicles: stockTotal,
  vehiclesPerCitizen: (stockTotal / population).toFixed(2),
  premiumOrHigher: economy.vehicleStock.premium + economy.vehicleStock.sports + economy.vehicleStock.luxury,
  note: population <= 3 ? "Low-population founding world" : population <= 12 ? "Early town" : "Scarcity requires resale",
})));

const referenceNetWeekly = Object.fromEntries(Object.entries(economy.wages).map(([career, gross]) => [career, netWage(gross) * 7]));
console.log("Weekly rental affordability (seven optional shifts; actual income still depends on real work)");
console.table(Object.entries(economy.weeklyRentCents).flatMap(([home, rent]) => Object.entries(referenceNetWeekly).map(([career, income]) => ({
  home,
  career,
  weeklyRentSC: (rent / 100).toFixed(0),
  sevenShiftIncomeSC: (income / 100).toFixed(2),
  incomeSharePct: ((rent / income) * 100).toFixed(1),
}))));

const propertyTotal = Object.values(economy.propertyStock).reduce((sum, value) => sum + value, 0);
console.log("Finite founding property supply and low-population viability");
console.table([1, 3, 12, 50, 100].map((population) => ({
  population,
  upgradedDeeds: propertyTotal,
  deedsPerCitizen: (propertyTotal / population).toFixed(2),
  starterAccommodation: "unlimited and non-transferable",
  marketPath: population > propertyTotal ? "resale and rental become essential" : "system deeds bridge initial population",
})));

console.log("Collector and entrepreneur capital goals");
console.table([
  ...Object.entries(economy.luxuryCollections).map(([name, prices]) => ({ ambition: name, totalSC: (prices.reduce((sum, value) => sum + value, 0) / 100).toFixed(0), rule: "finite stock; no appreciation promise" })),
  ...Object.entries(economy.expansionBaseCents).map(([name, cost]) => ({ ambition: `${name} level 1`, totalSC: (cost / 100).toFixed(0), rule: "paid by business to treasury" })),
]);

const expectedFishAsk = Object.entries(economy.fishing.probability).reduce((total, [rarity, probability]) => total + probability * economy.fishing.assumedPlayerAskCents[rarity], 0);
const maximumAssumedDailyFishingGross = expectedFishAsk * economy.fishing.dailyKeepLimit;
console.log("PX-1C fishing sustainability (player asking prices are sensitivity assumptions; there is no system buyer or guaranteed demand)");
console.table([
  { case: "Expected mix", commonPct: 58, uncommonPct: 30, rarePct: 12, keptUnits: 6, assumedGrossSC: (maximumAssumedDailyFishingGross / 100).toFixed(2), demand: "requires six real buyers" },
  { case: "No player demand", commonPct: 58, uncommonPct: 30, rarePct: 12, keptUnits: 6, assumedGrossSC: "0.00", demand: "inventory remains owned; release play continues" },
  { case: "Saltmere round trip", commonPct: 58, uncommonPct: 30, rarePct: 12, keptUnits: 6, assumedGrossSC: ((maximumAssumedDailyFishingGross - economy.regionalTravel.coastRoad.coachCents * 2) / 100).toFixed(2), demand: "illustrative before any market tax" },
]);
console.log(`At the sensitivity prices, six sold catches would gross ${(maximumAssumedDailyFishingGross / 100).toFixed(2)} SC before tax and travel, below the ${ (netWage(economy.wages.agriculture) / 100).toFixed(2)} SC entry-work net shift. Practice and catch-and-release remain available after the extraction cap.`);

console.log("Regional travel affordability (public transport remains the universal fallback)");
console.table(Object.entries(economy.regionalTravel).map(([route, values]) => ({
  route,
  kilometres: values.kilometres,
  coachSC: (values.coachCents / 100).toFixed(2),
  ordinaryNetShiftSharePct: ((values.coachCents / netWage(economy.wages.agriculture)) * 100).toFixed(1),
  browserMinutes: values.coachMinutes,
})));

const shipmentScenarios = [
  { route: "Willowmere → Aster Crown", distanceKm: 28, units: 12, inputValueCents: 1_200, destinationPriceCents: 1_650 },
  { route: "Greenweald → Aster Crown", distanceKm: 34, units: 8, inputValueCents: 2_000, destinationPriceCents: 2_650 },
  { route: "Ironvale → Saltmere", distanceKm: 30, units: 10, inputValueCents: 2_400, destinationPriceCents: 2_850 },
];
console.log("Illustrative system-freight scenarios (not guaranteed market profits)");
console.table(shipmentScenarios.map((item) => {
  const freight = 500 + item.distanceKm * item.units * 8;
  const margin = item.units * (item.destinationPriceCents - item.inputValueCents) - freight;
  return { route: item.route, units: item.units, freightSC: (freight / 100).toFixed(2), assumedMarginSC: (margin / 100).toFixed(2), warning: "prices are assumptions, not system bids" };
}));

console.log("Player logistics viability (demand and chosen prices are assumptions, not guaranteed profit)");
console.table([1, 3, 12, 50, 100].flatMap((population) => Object.entries(economy.commercialVehicles).map(([vehicle, values]) => {
  const utilisation = population <= 3 ? 0.15 : population <= 12 ? 0.45 : 0.7;
  const jobs = Math.max(1, Math.round(population * utilisation));
  const averagePrice = values.operatingCostCents * 2.25;
  const operatingProfit = jobs * (averagePrice - values.operatingCostCents);
  return { population, vehicle, capacity: values.capacity, assumedJobsPerCycle: jobs, assumedRevenueSC: (jobs * averagePrice / 100).toFixed(2), assumedOperatingProfitSC: (operatingProfit / 100).toFixed(2), concentrationRisk: population <= 3 ? "high; system freight remains essential" : population <= 12 ? "moderate" : "lower if several carriers enter" };
})));

console.log("Bounded regional advantages");
console.table([
  { activity: "farm, fibre farm, timber, quarry, ironworks", advantage: "10% operating-cost rebate", ceiling: "10%" },
  { activity: "forest furniture workshop", advantage: "5% operating-cost rebate", ceiling: "5%" },
  { activity: "coastal carrier + improved route", advantage: "10% coastal plus 5% per route level", ceiling: "20%" },
]);

console.log("Deterministic regional identities and low-population fallbacks");
console.table(Object.entries(economy.regionalSupply).map(([region, strengths]) => ({ region, strengths: strengths.join(", "), fallback: region === "saltmere" ? "system freight" : "public coach + existing founding services" })));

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
if (economy.startingCents < economy.goals.cityScooter || economy.startingCents >= economy.goals.compactCar) {
  throw new Error("Starting money should support early mobility without immediately buying a car.");
}
if (economy.vehicleStock.luxury >= economy.vehicleStock.compact) {
  throw new Error("Luxury vehicle supply must remain meaningfully scarcer than everyday cars.");
}
if (economy.weeklyRentCents.cottage / referenceNetWeekly.agriculture > 0.65) {
  throw new Error("Reference cottage rent is not viable for an ordinary worker completing seven shifts.");
}
if (economy.propertyStock.mansion >= economy.propertyStock.cottage) {
  throw new Error("Prestige property must remain scarcer than ordinary upgraded homes.");
}
if (economy.expansionBaseCents.production >= 350_000) {
  throw new Error("A first production expansion must fit inside founding business operating cash before other expenses.");
}
if (batchProfit <= 0) throw new Error("Reference consumer batch must remain viable.");
if (Math.max(...Object.values(economy.regionalTravel).map((route) => route.coachCents)) / netWage(economy.wages.agriculture) > 0.2) {
  throw new Error("A one-way public journey exceeds 20% of an entry-level net shift.");
}
if (Object.keys(economy.regionalSupply).length !== 5) throw new Error("The founding geography must retain exactly five distinct regions.");
if (maximumAssumedDailyFishingGross >= netWage(economy.wages.agriculture)) throw new Error("Fishing sensitivity gross must not dominate entry employment before tax and travel.");
if (economy.fishing.dailyKeepLimit > 6) throw new Error("Fishing extraction limit exceeds the reviewed daily bound.");
if (shiftsToGoal(economy.goals.gardenCottage, economy.wages.agriculture) > 18) throw new Error("Entry cottage exceeds the two-to-three week engaged target.");
if (shiftsToGoal(economy.goals.businessRegistration, economy.wages.agriculture) > 28) throw new Error("First enterprise exceeds the four-week engaged target.");

console.log("Extraction and concentration bounds");
console.table([1, 3, 12, 50, 100].map((population) => ({
  population,
  maximumPaidShiftsPerWeek: population * 8,
  entryPayrollSC: (population * 8 * economy.wages.agriculture / 100).toFixed(0),
  foundingPayrollRunwayWeeks: (50_000_000 / (population * 8 * economy.wages.agriculture)).toFixed(1),
  upgradedDeedsPerCitizen: (Object.values(economy.propertyStock).reduce((a, b) => a + b, 0) / population).toFixed(2),
  concentrationRisk: population <= 3 ? "high: one owner can dominate thin markets" : population <= 12 ? "material" : population <= 50 ? "moderate" : "scarcity and resale pressure",
})));

const starterFurnishings = [
  { name: "Window plant", cents: 2500, supply: 120 },
  { name: "Patchwork bed", cents: 3500, supply: 120 },
  { name: "Kiln clay vase", cents: 3200, supply: 60 },
  { name: "Oak dining chair", cents: 4800, supply: 60 },
  { name: "Willow Valley rug", cents: 5600, supply: 60 },
];
const sc = (cents) => (cents / 100).toFixed(2);
const firstShift = netWage(economy.wages.agriculture);
console.log("PX-1D furnishings from one entry shift, assuming founding stock is available");
console.table(starterFurnishings.map(({ name, cents, supply }) => ({
  furnishing: name, priceSC: sc(cents), netShiftSharePct: Math.round(100 * cents / firstShift),
  wageLeftSC: sc(firstShift - cents), finiteSystemUnits: supply,
})));
if (starterFurnishings.some(({ cents }) => cents > firstShift)) throw new Error("A starter furnishing exceeds one reference net shift.");

const roomStock = starterFurnishings.reduce((sum, { supply }) => sum + supply, 0);
console.log("Low-population availability with untouched stock. Trades and resales determine availability after depletion.");
console.table([1, 3, 12, 60, 120].map((population) => ({
  citizens: population, availableSystemPieces: roomStock,
  starterStylesAvailableToEverybody: starterFurnishings.filter(({ supply }) => supply >= population).length,
  workshopOnlyNewProducts: 5, guaranteedSystemBuybackSC: "0.00",
})));

// Prices are illustrative input acquisition and listed asks. Sold volume is
// independent of production, and no rent, wages, fees beyond market tax, or freight are included.
const inputQuote = { wood: 720, fibre: 530, iron: 1680, stone: 680 };
const recipes = [
  ["Oak dining chair", 2, 1400, { wood: 2 }, 4800],
  ["Willow Valley rug", 2, 1800, { fibre: 3 }, 5600],
  ["Kiln clay vase", 2, 1200, { stone: 2 }, 3200],
  ["Civic bookshelf", 1, 2400, { wood: 3 }, 15500],
  ["Copper pendant", 1, 1700, { iron: 2 }, 11500],
  ["Linen settee", 1, 3000, { wood: 3, fibre: 3 }, 19500],
  ["Painted sideboard", 1, 2500, { wood: 4 }, 17500],
  ["Valley tapestry", 1, 2000, { fibre: 4 }, 12500],
];
console.log("Illustrative workshop batches at 5% sales tax. Unsold stock earns zero revenue.");
console.table(recipes.map(([item, units, operations, inputs, ask]) => {
  const materials = Object.entries(inputs).reduce((sum, [name, quantity]) => sum + inputQuote[name] * quantity, 0);
  const cost = materials + operations;
  const receipt = ask - Math.ceil(ask * 500 / 10000);
  const breakEvenAsk = Math.ceil(Math.ceil(cost / units) * 10000 / 9500);
  return {
    item, units, inputSC: sc(materials), operationSC: sc(operations), breakEvenAskSC: sc(breakEvenAsk),
    assumedAskSC: sc(ask), soldOutMarginSC: sc(receipt * units - cost), unsoldCashFlowSC: sc(-cost),
  };
}));
const allStarterSpend = starterFurnishings.reduce((sum, { cents }) => sum + cents, 0);
const cottageWeekly = economy.weeklyRentCents.cottage;
console.log(`Five starter pieces cost ${sc(allStarterSpend)} SC. A reference cottage renter with seven entry shifts has ${sc(firstShift * 7 - cottageWeekly)} SC after rent, before all other spending.`);
console.log("Rooms and finishes create no currency or stock. An item stays owned through placement and removal, remains unavailable for trade while placed, and returns to its owner after a tenancy.");

console.log("PX-1E2 fish resale sensitivity. Asking prices and sell-through are scenario inputs.");
const referenceMarketTaxBps = 500;
const saleNet = (price) => price - Math.ceil(price * referenceMarketTaxBps / 10000);
const fishMixes = {
  common: saleNet(economy.fishing.assumedPlayerAskCents.common),
  mixed: Object.entries(economy.fishing.probability).reduce((total, [rarity, chance]) => total + chance * saleNet(economy.fishing.assumedPlayerAskCents[rarity]), 0),
  rare: saleNet(economy.fishing.assumedPlayerAskCents.rare),
};
console.table(Object.entries(fishMixes).flatMap(([mix, expectedUnitNet]) => [0, .5, 1].map((sellThrough) => {
  const sellerNet = Math.round(economy.fishing.dailyKeepLimit * sellThrough * expectedUnitNet);
  return {
    mix, sellThrough, sellerNetSC: sc(sellerNet),
    afterOrchardCoachReturnSC: sc(sellerNet - 2 * economy.regionalTravel.orchardRoad.coachCents),
    afterCoastCoachReturnSC: sc(sellerNet - 2 * economy.regionalTravel.coastRoad.coachCents),
    entryShiftSC: sc(firstShift),
  };
})));
console.table([1, 3, 12, 50, 100].map((population) => ({
  population, maximumNewSpecimensPerUTCday: population * economy.fishing.dailyKeepLimit,
  localBuyerCeiling: population - 1,
  liquidity: population === 1 ? "none" : population === 3 ? "one buyer can set the market" : "depends on active buyers, location and budgets",
})));
if (Math.round(fishMixes.mixed * economy.fishing.dailyKeepLimit) >= firstShift) {
  throw new Error("A mixed day at full sell-through exceeds the reference entry shift after market tax.");
}

console.log("S3A qualification during two funded assignment shifts on distinct UTC days, at reference wages and tax");
console.table([
  ["Public Works both days", economy.wages.agriculture, economy.wages.agriculture],
  ["Public Works then furniture workshop", economy.wages.agriculture, economy.wages.manufacturing],
  ["Furniture workshop both days", economy.wages.manufacturing, economy.wages.manufacturing],
].map(([path, firstGross, secondGross]) => {
  const net = netWage(firstGross) + netWage(secondGross);
  return {
    path, employerPayrollSC: sc(firstGross + secondGross), citizenNetSC: sc(net),
    treasuryTaxSC: sc(firstGross + secondGross - net), credentialBonusSC: sc(0),
  };
}));

console.log("Furniture-shop sensitivity for a single 155 SC bookshelf and one 90 SC shift, before freight and other sales");
const shelfCost = 3 * inputQuote.wood + 2400;
console.table([0, 0.5, 1].map((sellThrough) => ({
  sellThrough,
  stockAndOperationsSC: sc(shelfCost),
  afterOneShiftSC: sc(Math.round(saleNet(15500) * sellThrough) - shelfCost - economy.wages.manufacturing),
})));

console.log("S3B shelf batches at the same 155 SC asking price. A single paid shift can make one, two or three batches.");
const shelfOperatingCost = 2400;
const cedarWayFreight = (woodUnits) => 500 + 34 * woodUnits * 8;
const crewShelfScenarios = [
  ["Owner only", 1, 0],
  ["Crew, one batch", 1, economy.wages.manufacturing],
  ["Crew, two batches", 2, economy.wages.manufacturing],
  ["Credential, three batches", 3, economy.wages.manufacturing],
];
console.table(crewShelfScenarios.flatMap(([route, units, payroll]) =>
  Array.from({ length: units + 1 }, (_, sold) => {
    const cost = units * shelfCost + payroll;
    const revenue = sold * saleNet(15500);
    const greenwealdRebate = Math.floor(units * shelfOperatingCost * 500 / 10000);
    return {
      route, units, sold, unsold: units - sold,
      baseCashFlowSC: sc(revenue - cost),
      greenwealdLocalSC: sc(revenue - cost + greenwealdRebate),
      greenwealdFreightSC: sc(revenue - cost + greenwealdRebate - cedarWayFreight(units * 3)),
    };
  })
));
console.log("Population scenarios with one workshop. A bookshelf has one ownership slot per citizen, and previous buyers may still own one.");
console.table([
  [1, 0, 0, "Owner can make stock solo and work at Public Works. Zero player sell-through."],
  [3, 1, 1, "One worker and one outside buyer. A two-unit crew batch may leave one unit after the only available sale."],
  [12, 3, 2, "Five regions can leave one or two independent buyers in reach. Small batches and local input sourcing matter."],
  [25, 5, 4, "One small shop can reach the independent-customer threshold. Several shops can exhaust the same local pool."],
  [100, 15, 12, "More repeat staffing and routes. Household ownership caps still constrain identical durable goods."],
  [500, 60, 40, "Prices, stock and reliable staffing can differentiate firms. Established brands can concentrate attention."],
].map(([activeCitizens, exampleReachableBuyers, exampleQualifiedBuyers, dynamics]) => ({
  activeCitizens, exampleReachableBuyers, exampleQualifiedBuyers, dynamics,
})));

console.log("S2 project capacity under the current floor and cap, assuming a qualifying funding gap");
const projectCap = 250_000;
const protectedFloor = 1_000_000;
console.table([50_000_000, 5_000_000, 1_100_000, protectedFloor].map((spendable) => {
  const headroom = Math.max(0, spendable - protectedFloor);
  return {
    spendableSC: sc(spendable), singleProjectSC: sc(Math.min(projectCap, headroom)),
    threeProjectsSC: sc(Math.min(3 * projectCap, headroom)),
  };
}));

console.log("S3C fishing competition sensitivity. These are game-rule scenarios, not turnout or enjoyment forecasts.")
const scoringRegions = {
  "Aster Crown": [[151], [451], [581]],
  Willowmere: [[211], [451, 281], [341]],
  Greenweald: [[71], [411], [431]],
  Ironvale: [[131], [621], [431, 521]],
  Saltmere: [[91], [311], [531]],
}
const rarityWeights = [0.58, 0.42 * 0.72, 0.42 * 0.28]
const qualityEligibility = 0.9
const scoreCdf = (dimensions) => {
  const mass = Array(1001).fill(0)
  for (const [rarity, ranges] of dimensions.entries()) {
    for (const span of ranges) {
      const measurements = span * 1000
      for (let score = 0; score <= 1000; score++) {
        const frequencies = Math.ceil((score + 1) * measurements / 1001) - Math.ceil(score * measurements / 1001)
        mass[score] += frequencies * rarityWeights[rarity] / (ranges.length * measurements)
      }
    }
  }
  let sum = 1 - qualityEligibility
  return mass.map((probability) => {
    sum += qualityEligibility * probability
    return Math.min(1, sum)
  })
}
const distributions = Object.fromEntries(Object.entries(scoringRegions).map(([region, dimensions]) => [region, scoreCdf(dimensions)]))
const percent = (value) => (100 * value).toFixed(1) + "%"
const averageBest = (cdf, casts) => Math.round(
  cdf.slice(0, -1).reduce((sum, probability) => sum + 1 - probability ** casts, 0) /
  (1 - (1 - qualityEligibility) ** casts),
)
console.table([2, 6, 14, 42].map((casts) => {
  const cdf = distributions["Aster Crown"]
  return {
    casts,
    profile: ["One day", "Three days", "Weekly maximum", "Uncapped comparison"][[2, 6, 14, 42].indexOf(casts)],
    qualifies: percent(1 - (1 - qualityEligibility) ** casts),
    bestPointsWhenQualified: averageBest(cdf, casts),
    atLeast900: percent(1 - cdf[899] ** casts),
    purseSC: 0,
  }
}))
console.table(Object.entries(distributions).map(([region, cdf]) => ({
  region,
  twoCastsBestWhenQualified: averageBest(cdf, 2),
  weeklyChanceOf1000: percent(1 - cdf[999] ** 14),
})))
const atLeastTwo = (active, rate) => {
  const empty = (1 - rate) ** active
  const solo = active * rate * (1 - rate) ** (active - 1)
  return percent(Math.max(0, 1 - empty - solo))
}
const perfectCup = 1 - distributions["Aster Crown"][999] ** 14
console.table([1, 3, 12, 25, 100, 500].map((active) => ({
    active,
    meanQualifyingAt30Percent: Number((active * 0.3).toFixed(1)),
    chanceOfContestAt15Percent: atLeastTwo(active, 0.15),
    chanceOfContestAt30Percent: atLeastTwo(active, 0.3),
    chanceOfContestAt60Percent: atLeastTwo(active, 0.6),
    perfectScoreTieAt30PercentAnd14Casts: atLeastTwo(active, 0.3 * perfectCup),
})))
