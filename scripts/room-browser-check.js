// Run with Playwright MCP's browser_run_code_unsafe filename option.
// Start Vite on 127.0.0.1:5173 before running this check.
async (page) => {
  const browser = page.context().browser()
  if (!browser) throw new Error("An isolated Playwright browser context is required")
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const preview = await context.newPage()
  const errors = []
  preview.on("pageerror", (error) => errors.push(error.message))
  preview.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text())
  })
  preview.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`)
  })
  preview.on("requestfailed", (request) => {
    const error = request.failure()?.errorText
    if (error !== "net::ERR_ABORTED") errors.push(`${request.url()}: ${error}`)
  })
  const check = (condition, message) => { if (!condition) throw new Error(message) }
  const button = (name) => preview.getByRole("button", { name, exact: true })
  const navigate = (name) => preview.getByRole("navigation", { name: "Preview navigation" }).getByRole("button", { name, exact: true }).click()
  const editor = preview.getByRole("dialog")
  const item = (id) => editor.locator(`[data-furniture-id="${id}"]`)
  const tile = (x, y) => editor.locator(`[data-cell="${x}:${y}"]`)
  const read = () => preview.evaluate(() => JSON.parse(localStorage.getItem("sovereign:px0-preview")))
  const place = async (id, x, y) => { await item(id).click(); await tile(x, y).click() }
  const hit = (control) => control.evaluate((element) => {
    const rect = element.getBoundingClientRect()
    return element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
  })

  try {
    await preview.goto("http://127.0.0.1:5173/#preview-landing")
    await preview.getByRole("button", { name: /Try the playable preview/ }).click()
    await preview.getByRole("textbox", { name: "Display name" }).fill("Rowan Alder")
    await preview.getByRole("button", { name: /Meet my citizen/ }).click()
    await navigate("Activities")
    await preview.getByRole("button", { name: /Furniture apprentice/ }).click()
    for (const name of ["Measure and mark", "Saw to length", "Sand the edges", "Finish assignment"]) {
      await button(name).click()
    }
    await preview.getByText("74.80 SC net").waitFor()
    await navigate("My Life")
    for (const name of ["Patchwork bed", "Window plant", "Aster town print"]) {
      await preview.locator(".shop-grid article").filter({ has: preview.getByRole("heading", { name, exact: true }) })
        .getByRole("button", { name: "Buy furnishing" }).click()
    }
    check((await read()).balanceCents === 297280, "Purchase total did not match earned wages and prices")

    await button("Decorate").click()
    await item("bed").click()
    await item("bed").dragTo(tile(1, 5))
    check(await editor.locator(".home-piece:not(.ghost)").count() === 1, "Desktop drag did not place the bed")
    await place("plant", 3, 5)
    await editor.getByText("Another piece occupies that space.").waitFor()
    await item("print").press("Enter")
    await editor.locator(".home-cell:focus").waitFor()
    await preview.keyboard.press("ArrowRight")
    await preview.keyboard.press("Enter")
    await button("Undo").click()
    check(await editor.locator(".home-piece:not(.ghost)").count() === 1, "Undo did not restore the previous layout")
    await button("Redo").click()
    await button("Willow sage").click()
    await button("Save room").click()
    await editor.waitFor({ state: "hidden" })
    await preview.reload()
    check((await read()).roomPlacements.length === 2, "Refresh lost the saved room")
    check((await read()).roomStyle === "sage", "Refresh lost the saved finish")

    await preview.setViewportSize({ width: 390, height: 844 })
    await preview.emulateMedia({ reducedMotion: "reduce" })
    await button("Decorate").click()
    const touch = await context.newCDPSession(preview)
    await touch.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 })
    const tap = async (control) => {
      await control.scrollIntoViewIfNeeded()
      const rect = await control.boundingBox()
      check(await hit(control), "Touch control was obstructed")
      const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] })
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    }
    await tap(item("plant"))
    await tap(tile(8, 4))
    await tap(button("Cancel changes"))
    check(await button("Save room").isDisabled(), "Cancelled draft remains dirty")
    await tap(item("plant"))
    await tap(tile(9, 4))
    await tap(button("Save room"))
    await editor.waitFor({ state: "hidden" })
    check((await read()).roomPlacements.find((piece) => piece.instanceId === "plant").x === 9, "Touch save did not persist")
    await touch.send("Emulation.setTouchEmulationEnabled", { enabled: false })
    await touch.detach()

    for (const [width, height] of [[390, 844], [768, 1024], [1440, 900], [1920, 1080]]) {
      await preview.setViewportSize({ width, height })
      await navigate("Activities")
      const game = preview.getByRole("region", { name: /Fishing at/ })
      await game.getByRole("button", { name: "Reed edge", exact: true }).click()
      const cast = game.getByRole("button", { name: "Cast line" })
      for (const align of ["start", "center", "end"]) {
        await cast.evaluate((element, block) => element.scrollIntoView({ block }), align)
        check(await hit(cast), `Cast control obstructed at ${width} × ${height}`)
      }
      await cast.click()
      await button("Lift to hook").click()
      for (const label of ["Ease line", "Hold steady", "Lift rod"]) {
        const reel = game.getByRole("button", { name: new RegExp(`^${label}`) })
        await reel.scrollIntoViewIfNeeded()
        check(await hit(reel), `Reel control obstructed at ${width} × ${height}`)
      }
      await game.getByRole("button", { name: /^Hold steady/ }).click()
      check(await preview.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Horizontal overflow at ${width} × ${height}`)
      if (width === 390 || width === 1440) {
        const layout = width === 390 ? "mobile" : "desktop"
        await preview.screenshot({ path: `artifacts/px1/homes/fishing-clear-controls-${layout}.png` })
      }
      await navigate("Home")
    }
    await preview.goBack()
    await preview.getByRole("region", { name: /Fishing at/ }).waitFor()
    check(!errors.length, errors.join("\n"))
    return "Preview placement, persistence, touch and fishing controls passed at four viewport sizes"
  } finally {
    await context.close()
  }
}
