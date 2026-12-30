async (page) => {
  const browser = page.context().browser()
  const origin = 'http://127.0.0.1:5177'
  const fixture = 'http://127.0.0.1:5176'
  const metadataOrigin = 'http://127.0.0.1:5178'
  const home = origin + '/?mode=multiplayer'
  const fishing = '#/activities/fishing'
  const faults = []
  const contexts = []
  const widths = [1440, 1024, 768, 390]
  const folder = 'docs/s3c-screenshots'
  const assert = (condition, message) => { if (!condition) throw new Error(message) }
  const heading = (tab, name) => tab.getByRole('heading', { name, exact: true }).waitFor()
  const rpc = async (tab, name, act) => {
    const response = tab.waitForResponse((item) => item.request().method() === 'POST' && item.url().endsWith('/rpc/' + name))
    await act()
    const result = await response
    assert(result.ok(), name + ' failed: ' + await result.text())
    return result.json()
  }
  const open = async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, acceptDownloads: true })
    contexts.push(context)
    // The managed headless browser does not retain native clipboard contents.
    // Capture the payload passed to the real copy controls.
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: async (value) => { window.copiedText = value },
        readText: async () => window.copiedText,
      } })
    })
    const tab = await context.newPage()
    tab.on('pageerror', (error) => faults.push(error.message))
    tab.on('console', (entry) => { if (entry.type() === 'error') faults.push(entry.text()) })
    tab.on('response', (response) => { if (response.status() >= 400) faults.push(response.status() + ' ' + response.url()) })
    tab.on('requestfailed', (request) => {
      if (request.failure()?.errorText !== 'net::ERR_ABORTED') faults.push(request.failure()?.errorText + ' ' + request.url())
    })
    return tab
  }
  const signIn = async (alias, path) => {
    const tab = await open()
    await tab.goto(home + path)
    await tab.getByLabel('Email address').fill(alias + '@fixture.local')
    await tab.getByLabel('Password').fill('local-fixture')
    await tab.getByRole('button', { name: 'Sign in', exact: true }).click()
    return tab
  }
  const sizes = async (tab, label, viewports = widths, section = null) => {
    for (const width of viewports) {
      await tab.setViewportSize({ width, height: width === 390 ? 900 : 1000 })
      await tab.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0) })
      if (section) await tab.locator(section).evaluate((element) => element.scrollIntoView({ block: 'start' }))
      const overflow = await tab.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
      assert(!overflow, label + ' overflow at ' + width + 'px')
      await tab.screenshot({ path: folder + '/' + label + '-' + width + '.jpg', quality: 83, animations: 'disabled' })
    }
  }
  const cast = async (tab) => {
    await tab.locator('.spot-buttons button').first().click()
    const castButton = tab.getByRole('button', { name: 'Cast line', exact: true })
    await rpc(tab, 'begin_fishing', () => castButton.click())
    let { session } = await rpc(tab, 'hook_fish', () => tab.getByRole('button', { name: 'Lift to hook' }).click())
    const buttons = { left: /Ease line/, steady: /Hold steady/, right: /Lift rod/ }
    while (session.status === 'reeling') {
      await tab.locator('.reel-readout .cue-' + session.cue).waitFor()
      const reply = await rpc(tab, 'reel_fish', () => tab.getByRole('button', { name: buttons[session.cue] }).click())
      session = reply.session
    }
    const released = await rpc(tab, 'settle_fishing', () => tab.getByRole('button', { name: 'Release gently' }).click())
    assert(released.settled_specimen.kept === false, 'Release should leave no owned specimen')
    return released.settled_specimen
  }
  const phase = async (tab, phase) => {
    const result = await tab.request.post(fixture + '/fixture/competition-phase', { data: { phase } })
    assert(result.ok(), 'Fixture phase failed: ' + await result.text())
    return result.json()
  }

  try {
    const angler = await signIn('angler', '#/activities')
    await heading(angler, 'Activities')
    await angler.getByRole('button', { name: /Fish or enter the Cup/ }).click()
    await heading(angler, 'Go fishing')
    await heading(angler, 'Aster Anglers’ Cup')
    const rival = await signIn('buyer', fishing)
    const visitor = await open()
    const enter = (tab) => tab.getByRole('button', { name: /Enter this week’s Cup/ })
    await Promise.all([enter(angler).waitFor(), enter(rival).waitFor()])
    const publicLink = angler.getByRole('link', { name: 'Public standings' })
    const path = await publicLink.getAttribute('href')
    await visitor.goto(origin + path)
    await heading(visitor, 'Aster Anglers’ Cup')
    await visitor.getByText('No qualifying catches yet.').waitFor()

    const currentState = await rpc(angler, 'get_player_state', () => enter(angler).click())
    assert(currentState.account.balance_cents > 0, 'The player needs an account')
    await angler.getByText('2 of 2 scoring casts left today (UTC)').waitFor()
    await angler.getByRole('button', { name: 'Go to the water' }).click()
    assert(await angler.locator('.fishing-water-target').evaluate((element) => document.activeElement === element),
      'The water shortcut should move focus to fishing')
    const caught = await cast(angler)
    await angler.getByText('New Cup personal best.').waitFor()
    await angler.getByText('1 of 2 scoring casts left today (UTC)').waitFor()
    await rpc(rival, 'join_s3_competition', () => enter(rival).click())
    await cast(rival)
    await rival.getByText('New Cup personal best.').waitFor()
    const current = await rpc(angler, 'get_player_state', () => angler.reload())
    await angler.getByText('2 anglers scored').waitFor()
    assert(current.account.balance_cents === currentState.account.balance_cents, 'Cup and releases should move no currency')
    await sizes(angler, 'fishing')
    await publicLink.click()
    await heading(angler, 'Current standings')
    await angler.goBack()
    await heading(angler, 'Go fishing')
    assert(angler.url().endsWith(fishing), 'Browser back should return to Fishing')

    await phase(angler, 'close')
    await visitor.reload()
    await visitor.getByText('Awaiting certification').waitFor()
    await phase(angler, 'certify')
    await visitor.reload()
    await heading(visitor, 'Final standings')
    const list = visitor.getByRole('list', { name: 'Public standings' })
    assert(await list.getByRole('listitem').count() === 2, 'Expected two real qualifying anglers')
    const titleLink = list.getByRole('link', { name: 'View title' }).first()
    const titlePath = await titleLink.getAttribute('href')
    const winnerName = await list.getByRole('listitem').first().getByRole('link').first().textContent()
    await sizes(visitor, 'results')
    await titleLink.click()
    await visitor.getByRole('heading', { name: /fishing champion/i }).waitFor()
    await visitor.getByRole('link', { name: 'See the certified standings' }).waitFor()
    await sizes(visitor, 'title')
    const composer = new URL(await visitor.getByRole('link', { name: 'Open X composer' }).getAttribute('href'))
    assert(composer.searchParams.get('url') === origin + titlePath, 'Composer must open the public accomplishment')
    assert(composer.searchParams.get('text').includes(winnerName), 'Composer must identify the actual winner')
    await visitor.getByRole('button', { name: 'Copy public link' }).click()
    await visitor.getByText('Link copied.').waitFor()
    assert(await visitor.evaluate(() => navigator.clipboard.readText()) === origin + titlePath, 'Public link was not copied')
    await visitor.getByRole('button', { name: 'Copy post text' }).click()
    await visitor.getByText('Post text copied.').waitFor()
    assert((await visitor.evaluate(() => navigator.clipboard.readText())).includes(winnerName), 'Suggested post was not copied')
    const downloaded = visitor.waitForEvent('download')
    await visitor.getByRole('button', { name: 'Download social card' }).click()
    const card = await downloaded
    assert(card.suggestedFilename().endsWith('.png'), 'Social card must be PNG')
    await card.saveAs(folder + '/winner-card.png')

    const metadata = await visitor.request.get(metadataOrigin + path)
    assert(metadata.ok(), 'Production competition metadata response failed')
    const html = await metadata.text()
    assert(html.includes('og:title') && html.includes('Aster Anglers') && html.includes('noindex') &&
      html.includes(metadataOrigin + path) && html.includes('sovereign-anglers-cup.png'), 'Missing initial-HTML metadata')
    const cover = await visitor.request.get(metadataOrigin + '/sovereign-anglers-cup.png')
    assert(cover.ok() && cover.headers()['content-type'] === 'image/png', 'Competition preview image unavailable')
    const missing = await visitor.request.get(metadataOrigin + '/competitions/9223372036854775807')
    assert(missing.status() === 404, 'Unlisted competition should return 404')

    await angler.goto(home + '#/home')
    await heading(angler, 'The Aster Times')
    await angler.getByRole('link', { name: 'Aster Anglers’ Cup', exact: true }).waitFor()
    if (!await visitor.getByRole('heading', { name: /joint/i }).count()) {
      await angler.getByRole('link', { name: 'Weekly fishing champion', exact: true }).first().waitFor()
    }
    await sizes(angler, 'edition', widths, '.s1-edition')
    await angler.goto(home + fishing)
    await angler.getByText('Past Cups and your results', { exact: true }).click()
    await angler.getByText(/Your result: place/).first().waitFor()
    await angler.getByText('National fishing records', { exact: true }).click()
    const nationalRecord = angler.locator('.cup-details').filter({ hasText: 'National fishing records' }).getByRole('link', { name: /cm .* · / }).first()
    const recordPath = await nationalRecord.getAttribute('href')
    await visitor.goto(origin + recordPath)
    await visitor.getByRole('heading', { name: /length record/ }).waitFor()
    await sizes(visitor, 'record')
    const winnerTab = winnerName === 'RoomTester7' ? angler : rival
    await winnerTab.goto(home + '#/account')
    const visibility = winnerTab.getByLabel('List recognition in profiles, news and rankings')
    await visibility.uncheck()
    const settings = await rpc(winnerTab, 'set_s1_profile_settings', () =>
      winnerTab.getByRole('button', { name: 'Save visibility' }).click())
    assert(settings.show_recognition === false, 'Visibility change did not save')
    const privateAward = await visitor.request.get(metadataOrigin + titlePath)
    assert(privateAward.status() === 404, 'Hidden titles should be removed from initial HTML')
    await visitor.goto(origin + path)
    await heading(visitor, 'Final standings')
    assert(await visitor.getByRole('list', { name: 'Public standings' }).getByRole('listitem').count() === 1,
      'Opt-out should hide the winner without renumbering the other score')
    assert(faults.length === 0, 'Browser console or network failures: ' + faults.join('; '))
    return { path, titlePath, recordPath, firstCatch: caught.length_mm, winnerName, faults }
  } finally {
    await Promise.all(contexts.map((context) => context.close()))
  }
}
