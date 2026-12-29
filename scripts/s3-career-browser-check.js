async (page) => {
  const context = page.context()
  const origin = "http://127.0.0.1:5177"
  const base = `${origin}/?mode=multiplayer`
  const output = "docs/s3-screenshots/"
  const failures = []
  const watch = (tab) => {
    tab.on("pageerror", (error) => failures.push(error.message))
    tab.on("console", (entry) => { if (entry.type() === "error") failures.push(entry.text()) })
    tab.on("response", (response) => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`) })
    tab.on("requestfailed", (request) => {
      if (request.failure()?.errorText !== "net::ERR_ABORTED") failures.push(`${request.failure()?.errorText} ${request.url()}`)
    })
  }
  const assert = (condition, detail) => { if (!condition) throw new Error(detail) }
  const heading = (tab, name) => tab.getByRole("heading", { name, exact: true }).waitFor()
  const rpc = (tab, name) => tab.waitForResponse((response) => response.url().endsWith(`/rpc/${name}`) && response.request().method() === "POST")
  const layout = async (tab, name, width, directory = output) => {
    await tab.setViewportSize({ width, height: width === 390 ? 940 : 1050 })
    await tab.evaluate(() => window.scrollTo(0, 0))
    await tab.evaluate(() => document.fonts.ready)
    const overflow = await tab.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    assert(overflow <= 0, `${name} overflow at ${width}px`)
    await tab.screenshot({ path: `${directory}${name}-${width}.jpg`, quality: 88, animations: "disabled" })
  }
  const signin = async (tab, alias) => {
    watch(tab)
    await tab.goto(base)
    await tab.getByLabel("Email address").fill(`${alias}@fixture.local`)
    await tab.getByLabel("Password").fill("local-fixture")
    await tab.getByRole("button", { name: "Sign in", exact: true }).click()
    await heading(tab, "The Aster Times")
  }
  const acceptJob = async (tab, employer) => {
    const job = tab.locator(".job-row").filter({ hasText: employer })
    await job.getByRole("button", { name: "Accept", exact: true }).click()
    await tab.getByRole("button", { name: "Resign", exact: true }).waitFor()
  }
  const finish = async (tab, expected, balanceBefore) => {
    const result = rpc(tab, "finish_work_assignment")
    const player = rpc(tab, "get_player_state")
    await tab.getByRole("button", { name: "Finish assignment", exact: true }).click()
    const receipt = await (await result).json()
    const { account } = await (await player).json()
    assert(receipt.brief_result === expected, `Expected ${expected}, got ${receipt.brief_result}`)
    assert(receipt.gross_cents === receipt.tax_cents + receipt.net_cents, "Unbalanced pay slip")
    assert(account.balance_cents === balanceBefore + receipt.net_cents, "The assigned wages did not arrive exactly once")
  }
  const isolatedContext = () => context.browser().newContext({ viewport: { width: 390, height: 940 } })
  const returning = await isolatedContext()
  const visitor = await isolatedContext()
  try {
    await page.setViewportSize({ width: 390, height: 940 })
    await signin(page, "visitor")
    for (const width of [1440, 390]) await layout(page, "home", width, "artifacts/s3/")
    await page.getByRole("button", { name: "Find work", exact: true }).click()
    await heading(page, "Current vacancies")
    assert(await page.getByRole("button", { name: "Activities", exact: true }).getAttribute("aria-current") === "location",
      "Work should mark Activities as the current section")
    const firstContract = rpc(page, "get_player_state")
    await acceptJob(page, "Aster Public Works")
    const firstState = await (await firstContract).json()
    await page.getByRole("button", { name: /Save the seed bed/ }).click()
    const submit = page.getByRole("button", { name: "Finish assignment", exact: true })
    await submit.waitFor()
    assert(await submit.isDisabled(), "Incomplete plan was submittable")
    const water = page.getByRole("button", { name: "Add one to Water seedlings", exact: true })
    await water.click()
    await water.click()
    await page.getByRole("button", { name: "Add one to Save seed", exact: true }).click()
    await page.getByRole("button", { name: "Add one to Harvest rows", exact: true }).click()
    await finish(page, "credited", firstState.account.balance_cents)
    await heading(page, "Career brief credited")
    await page.getByRole("button", { name: "Choose another assignment" }).click()
    await page.locator(".career-track").filter({ hasText: "Field Steward" }).getByText(/Opens .* UTC/).waitFor()
    assert(await page.getByRole("button", { name: /Bring in the harvest/ }).count() === 0, "A second field brief was offered on the same UTC day")
    await page.getByRole("button", { name: "All activities" }).click()
    await heading(page, "Activities")
    for (const width of [1440, 390]) await layout(page, "activities", width, "artifacts/s3/")
    await page.goBack()
    await heading(page, "Work")
    await page.getByText(/Credited .* UTC/).waitFor()

    const trade = await returning.newPage()
    await signin(trade, "angler")
    await trade.getByRole("button", { name: "Find work", exact: true }).click()
    const hiringShop = trade.locator(".job-row").filter({ hasText: "Room Check Joinery" })
    const founder = hiringShop.getByRole("link", { name: "RoomTester3" })
    await founder.waitFor()
    assert(/^\/citizens\/\d+$/.test(await founder.getAttribute("href")), "The vacancy lost its player owner link")
    const newContract = rpc(trade, "get_player_state")
    await acceptJob(trade, "Room Check Joinery")
    const tradeState = await (await newContract).json()
    await trade.getByRole("button", { name: /Keep the bench moving/ }).waitFor()
    await trade.locator(".toast").waitFor({ state: "hidden" })
    for (const width of [1440, 1024, 768, 390]) await layout(trade, "career", width)
    await trade.getByRole("button", { name: /Keep the bench moving/ }).click()
    await trade.getByRole("button", { name: "Saw to length" }).click()
    await trade.getByRole("button", { name: "Measure and mark" }).click()
    await trade.getByRole("button", { name: "Sand the edges" }).click()
    await finish(trade, "qualified", tradeState.account.balance_cents)
    await heading(trade, "Trade credential earned")
    const link = trade.getByRole("link", { name: "View credential" })
    await link.waitFor()
    const awardPath = await link.getAttribute("href")
    assert(/^\/accomplishments\/\d+$/.test(awardPath), "Missing durable credential address")
    await link.click()
    await heading(trade, "Certified Joiner")
    await trade.goBack()
    await heading(trade, "Work")
    await trade.getByRole("link", { name: "View credential" }).waitFor()

    const publicTab = await visitor.newPage()
    watch(publicTab)
    await publicTab.goto(`${origin}${awardPath}`)
    await heading(publicTab, "Certified Joiner")
    await layout(publicTab, "credential", 390)
    const xLink = publicTab.getByRole("link", { name: "Open X composer" })
    const xUrl = new URL(await xLink.getAttribute("href"))
    assert(xUrl.searchParams.get("url") === `${origin}${awardPath}`, "X composer omitted the credential URL")
    assert(xUrl.searchParams.get("text")?.includes("Certified Joiner"), "X composer omitted the credential title")
    const [card] = await Promise.all([
      publicTab.waitForEvent("download"),
      publicTab.getByRole("button", { name: "Download social card" }).click(),
    ])
    assert(card.suggestedFilename().endsWith(".png") && await card.failure() === null, "Credential card download failed")

    await page.getByRole("button", { name: "Home", exact: true }).click()
    const news = page.locator(".s1-edition").getByRole("link", { name: "Certified Joiner", exact: true })
    await news.waitFor()
    assert(await news.getAttribute("href") === awardPath, "National news must link to the verified credential")
    await page.getByRole("button", { name: "National rankings" }).click()
    await page.getByLabel("Category").selectOption("career")
    await page.getByRole("row").filter({ hasText: "RoomTester7" }).waitFor()
    assert(failures.length === 0, failures.join("\n"))
    return { firstBrief: "credited", returningWorker: "qualified", awardPath, widths: [1440, 1024, 768, 390], failures }
  } finally {
    await returning.close()
    await visitor.close()
  }
}
