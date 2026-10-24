import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fixtures as calendarFixtures } from '../found-footy-connectivity/calendar.mjs'

const { chromium, webkit } = createRequire('/opt/browser/package.json')('playwright')
const baseUrl = process.env.FOOTY_BROWSER_URL
if (!baseUrl) throw new Error('FOOTY_BROWSER_URL is required')
const profile = process.env.LAYOUT_PROFILE ?? 'document'
assert.ok(['document', 'contained', 'overlay'].includes(profile), `Unknown LAYOUT_PROFILE: ${profile}`)

const selectedDate = '2026-10-05'
const sameLeagueDate = '2026-10-06'
const absentLeagueDate = '2026-10-07'
const emptyDate = '2026-10-08'
const tolerance = 1.5
const seed = calendarFixtures[0]
const makeFixture = (id, date, name, league = seed.league) => ({
  ...seed, id, kickoff: `${date}T20:00:00Z`,
  presentation_state: 'finished', display: 'status',
  status: { short: 'FT', long: 'Full Time' }, clock: { minute: null, extra: null },
  league, events: [], last_activity_at: `${date}T22:00:00Z`,
  home: { ...seed.home, id: id * 2, name },
  away: { ...seed.away, id: id * 2 + 1, name: `Away ${id}` },
})
const longLeague = Array.from({ length: 28 }, (_, index) =>
  makeFixture(100 + index, selectedDate, `Long Home ${index + 1}`))
// These real collapsed competition headers put the retained spacer below the
// viewport when scrolling back up. No injected CSS or artificial page height.
const otherLeagues = Array.from({ length: 34 }, (_, index) =>
  makeFixture(200 + index, selectedDate, `Other Home ${index + 1}`, {
    ...seed.league, id: 1000 + index, name: `Layout League ${index + 1}`,
    country: 'Test', priority: 100 + index,
  }))
const shortFixture = makeFixture(300, sameLeagueDate, 'Short Home')
const absentFixture = makeFixture(301, absentLeagueDate, 'Different Home', otherLeagues[0].league)
const snapshotFixtures = [...longLeague, ...otherLeagues, shortFixture, absentFixture]
const asSearch = fixture => ({
  ...fixture,
  search_match: { competition: false, home_team: true, away_team: false, events: [] },
})
const longSearch = [...longLeague, ...otherLeagues].map(asSearch)
const shortSearch = [asSearch(shortFixture)]
const defaultScenarios = ['collapse', 'date-same-league', 'date-empty', 'snapshot', 'search']
const scenarios = process.env.LAYOUT_SCENARIOS?.split(',') ?? defaultScenarios
for (const scenario of scenarios) assert.ok(defaultScenarios.includes(scenario), `Unknown scenario: ${scenario}`)

const frames = (page, count = 4) => page.evaluate(count => new Promise(resolve => {
  const next = () => --count <= 0 ? resolve() : requestAnimationFrame(next)
  requestAnimationFrame(next)
}), count)
const measure = page => page.evaluate(() => window.__measureLayout())
const beginProbe = page => page.evaluate(() => {
  window.__layoutProbe?.stop()
  const samples = [window.__measureLayout()]
  let frame
  let stopped = false
  const next = () => {
    if (stopped) return
    samples.push(window.__measureLayout())
    frame = requestAnimationFrame(next)
  }
  frame = requestAnimationFrame(next)
  window.__layoutProbe = {
    samples,
    stop() { stopped = true; cancelAnimationFrame(frame) },
  }
  return samples[0]
})
const endProbe = async page => {
  await frames(page)
  return page.evaluate(() => {
    window.__layoutProbe.stop()
    window.__layoutProbe.samples.push(window.__measureLayout())
    return window.__layoutProbe.samples
  })
}
const near = (actual, expected, message) => assert.ok(
  Math.abs(actual - expected) <= tolerance, `${message}: expected ${expected}, got ${actual}`,
)
function expectStable(before, samples, label) {
  assert.ok(samples.length >= 2, `${label}: capture before and after frames`)
  for (const [index, sample] of samples.entries()) {
    assert.ok(sample, `${label}: dynamic region remains mounted (frame ${index})`)
    near(sample.scrollTop, before.scrollTop, `${label}: scroll-owner position (frame ${index})`)
    near(sample.boundaryTop, before.boundaryTop, `${label}: result boundary (frame ${index})`)
    near(sample.controlsTop, before.controlsTop, `${label}: date/search controls (frame ${index})`)
    if (profile === 'contained') {
      near(sample.viewportTop, 0, `${label}: viewport top (frame ${index})`)
      near(sample.viewportBottom, sample.navTop, `${label}: navigation boundary (frame ${index})`)
      near(sample.documentScrollTop, 0, `${label}: outer document position (frame ${index})`)
      assert.ok(sample.documentScrollHeight <= sample.documentViewportHeight + tolerance,
        `${label}: no outer document overflow (frame ${index})`)
    } else if (profile === 'overlay') {
      expectOverlay(sample, `${label} (frame ${index})`)
    }
  }
}
function expectOverlay(geometry, label) {
  assert.equal(geometry.scrollbarState, 'active', `${label}: overlay initializes without fallback`)
  assert.ok(geometry.ownerIsDocument, `${label}: document remains the scroll owner`)
  near(geometry.scrollTop, geometry.documentScrollTop, `${label}: active offset is the document offset`)
  assert.ok(!['hidden', 'clip'].includes(geometry.rootOverflowY), `${label}: root scrolling stays unlocked`)
  assert.ok(!['hidden', 'clip'].includes(geometry.bodyOverflowY), `${label}: body scrolling stays unlocked`)
  near(geometry.railBottom, geometry.navTop, `${label}: overlay rail ends above navigation`)
}
// DOM activation deliberately avoids Playwright's scroll-into-view. The
// controls can be above the viewport while the bottom of their results is in
// view; automatically scrolling to them would invalidate the measurement.
const activate = locator => locator.evaluate(element => element.click())
const setQueryWithoutScrolling = (page, query) => page.getByPlaceholder('Search teams, players...')
  .evaluate((input, query) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, query)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }, query)
async function nearBottom(page) {
  await page.evaluate(() => {
    const geometry = window.__measureLayout()
    window.__layoutScrollTo(geometry.scrollHeight - geometry.viewportHeight - 180)
  })
  await frames(page)
  const geometry = await measure(page)
  assert.ok(geometry.scrollTop > 500, 'fixture window must create a real active-owner scroll range')
  return geometry
}
async function openLongLeague(page) {
  await activate(page.getByRole('button', { name: /Spain - La Liga/ }))
  await page.getByRole('button', { name: /Long Home 28/ }).waitFor()
  await frames(page)
  const geometry = await measure(page)
  near(geometry.spacerHeight, 0, 'fresh expansion has no retained height')
  return nearBottom(page)
}

async function run(engine, name, options, scenario) {
  const browser = await engine.launch({ headless: true })
  const context = await browser.newContext({ ...options, timezoneId: 'America/New_York' })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  const errors = []
  const traces = []
  const searchReads = []
  let fixtures = snapshotFixtures
  let snapshotRequests = 0
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.setFixedTime(new Date(`${emptyDate}T16:00:00Z`))
  await page.addInitScript(() => {
    window.__footyStreams = []
    window.__initialFootyPageShown = new Promise(resolve => {
      window.addEventListener('pageshow', resolve, { once: true })
    })
    window.__emitFooty = body => {
      for (const stream of window.__footyStreams) {
        if (!stream.closed) stream.onmessage?.({ data: JSON.stringify(body) })
      }
    }
    const Native = window.EventSource
    window.EventSource = class {
      constructor(url, options) {
        if (new URL(url, location.href).pathname !== '/api/found-footy/stream') return new Native(url, options)
        this.closed = false
        window.__footyStreams.push(this)
        setTimeout(() => {
          if (this.closed) return
          this.onopen?.()
          this.onmessage?.({ data: JSON.stringify({ type: 'connected' }) })
        }, 0)
      }
      close() { this.closed = true }
    }
    window.__layoutScrollOwner = () => {
      const surface = document.querySelector('[data-shell-scroll-profile]')
      return surface?.dataset.shellScrollProfile === 'contained' ? surface : document.scrollingElement
    }
    window.__layoutScrollTo = top => window.__layoutScrollOwner().scrollTo({ top, behavior: 'instant' })
    window.__layoutScrollBy = top => window.__layoutScrollOwner().scrollBy({ top, behavior: 'instant' })
    window.__measureLayout = () => {
      const region = document.querySelector('[data-dynamic-region]')
      const content = region?.querySelector('[data-dynamic-content]')
      const spacer = region?.querySelector('[data-layout-spacer]')
      if (!region || !content || !spacer) return null
      const controls = region.previousElementSibling
      const owner = window.__layoutScrollOwner()
      const root = document.scrollingElement
      const rect = element => element.getBoundingClientRect()
      const viewportTop = owner === root ? 0 : rect(owner).top
      const nav = document.querySelector('.site-bottom-nav')
      const slot = document.querySelector('[data-document-scrollbar]')
      const rail = slot?.querySelector('.os-scrollbar-vertical')
      return {
        ownerIsDocument: owner === document.documentElement,
        scrollTop: owner.scrollTop, scrollHeight: owner.scrollHeight, viewportHeight: owner.clientHeight,
        viewportTop, viewportBottom: viewportTop + owner.clientHeight,
        documentScrollTop: root.scrollTop, documentScrollHeight: root.scrollHeight,
        documentViewportHeight: root.clientHeight, navTop: rect(nav).top,
        rootOverflowY: getComputedStyle(document.documentElement).overflowY,
        bodyOverflowY: getComputedStyle(document.body).overflowY,
        scrollbarState: slot?.dataset.documentScrollbar, railBottom: rail ? rect(rail).bottom : null,
        boundaryTop: rect(region).top, regionHeight: rect(region).height,
        contentHeight: rect(content).height,
        controlsTop: controls ? rect(controls).top : null,
        spacerTop: rect(spacer).top, spacerHeight: rect(spacer).height,
      }
    }
  })
  await page.route('**/api/found-footy/fixtures*', route => {
    snapshotRequests++
    return route.fulfill({ json: { fixtures } })
  })
  await page.route('**/api/found-footy/search*', async route => {
    const query = new URL(route.request().url()).searchParams.get('q')
    const read = { query }
    searchReads.push(read)
    if (query === 'short') await new Promise(resolve => { read.release = resolve })
    const rows = query === 'long' ? longSearch : shortSearch
    await route.fulfill({ json: { fixtures: rows, query, totalFixtures: rows.length } }).catch(() => {})
  })
  try {
    const url = new URL(baseUrl)
    url.search = ''
    url.searchParams.set('d', selectedDate)
    url.searchParams.set('scrollProfile', profile)
    await page.goto(url.href, { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => window.__initialFootyPageShown)
    await page.getByRole('button', { name: /Spain - La Liga/ }).waitFor({ timeout: 20_000 })
    await page.waitForFunction(() => window.__footyStreams.some(stream => !stream.closed))
    await frames(page)
    assert.equal(await page.locator('[data-dynamic-region]').count(), 1)
    assert.equal(await page.locator('[data-shell-scroll-profile]').getAttribute('data-shell-scroll-profile'), profile)
    assert.equal(await page.evaluate(() => document.scrollingElement === document.documentElement), true)
    if (profile === 'overlay') {
      await page.waitForFunction(() => {
        const state = document.querySelector('[data-document-scrollbar]')?.dataset.documentScrollbar
        return state && state !== 'loading'
      })
      expectOverlay(await measure(page), 'initial overlay geometry')
    }
    if (profile === 'contained') {
      const geometry = await measure(page)
      near(geometry.viewportTop, 0, 'contained viewport starts at the top')
      near(geometry.viewportBottom, geometry.navTop, 'contained scrollbar ends at the navigation boundary')
      near(geometry.documentScrollTop, 0, 'outer document does not scroll')
      assert.ok(geometry.documentScrollHeight <= geometry.documentViewportHeight + tolerance,
        'contained profile leaves no outer document overflow')
    }

    if (scenario === 'collapse') {
      const expanded = await openLongLeague(page)
      const before = await beginProbe(page)
      await activate(page.getByRole('button', { name: /Spain - La Liga/ }))
      await page.getByRole('button', { name: /Long Home 28/ }).waitFor({ state: 'detached' })
      const collapseTrace = await endProbe(page)
      traces.push({ operation: 'collapse', samples: collapseTrace })
      expectStable(before, collapseTrace, 'bottom collapse')
      const collapsed = await measure(page)
      assert.ok(collapsed.spacerHeight > 500, 'collapse retains the removed result extent')
      near(collapsed.spacerHeight, expanded.contentHeight - collapsed.contentHeight, 'retained extent is local removed height')
      near(collapsed.regionHeight, expanded.regionHeight, 'collapse keeps the outgoing region extent')

      const downStart = await beginProbe(page)
      // Playwright intentionally rejects wheel input in mobile WebKit. Keep
      // its document-scrolling check, without claiming native touch delivery.
      const scrollDown = delta => name === 'webkit-mobile'
        ? page.evaluate(delta => window.__layoutScrollBy(delta), delta)
        : page.mouse.wheel(0, delta)
      await scrollDown(48)
      await frames(page, 6)
      await scrollDown(240)
      const downTrace = await endProbe(page)
      traces.push({ operation: 'wheel-down', samples: downTrace })
      for (let index = 1; index < downTrace.length; index++) {
        assert.ok(downTrace[index].scrollTop >= downTrace[index - 1].scrollTop - tolerance,
          'native downward scrolling cannot reverse active-owner scroll')
      }
      assert.ok(downTrace.at(-1).scrollTop > downStart.scrollTop + 10, 'native scrolling moves the active owner down')
      assert.ok(downTrace.at(-1).spacerHeight > 0, 'scrolling down cannot consume visible retained extent')

      // A few repeated transactions while retained extent is visible must
      // replace that extent, not add another route-lifetime height maximum.
      for (let index = 0; index < 4; index++) {
        const beforeExpand = await beginProbe(page)
        await activate(page.getByRole('button', { name: /Spain - La Liga/ }))
        await page.getByRole('button', { name: /Long Home 28/ }).waitFor()
        const expandTrace = await endProbe(page)
        expectStable(beforeExpand, expandTrace, `repeat ${index + 1} expansion`)
        const beforeCollapse = await beginProbe(page)
        await activate(page.getByRole('button', { name: /Spain - La Liga/ }))
        await page.getByRole('button', { name: /Long Home 28/ }).waitFor({ state: 'detached' })
        const repeatTrace = await endProbe(page)
        expectStable(beforeCollapse, repeatTrace, `repeat ${index + 1} collapse`)
        const geometry = repeatTrace.at(-1)
        assert.ok(geometry.regionHeight <= expanded.regionHeight + tolerance, 'repeated operations cannot grow retained extent')
        assert.ok(geometry.scrollHeight <= expanded.scrollHeight + tolerance, 'repeated operations cannot grow scroll-owner extent')
      }

      const retained = await measure(page)
      const releaseAt = Math.max(0, retained.spacerTop + retained.scrollTop - retained.viewportTop - retained.viewportHeight - 24)
      assert.ok(releaseAt > 0, 'real competition headers allow spacer to pass fully below the viewport')
      // Stop just before the release boundary first. A partially visible
      // spacer must remain intact, including while scrolling upwards.
      await page.evaluate(y => window.__layoutScrollTo(y), releaseAt + 48)
      await frames(page)
      const partial = await measure(page)
      assert.ok(partial.spacerTop < partial.viewportBottom, 'spacer is still partially visible')
      near(partial.spacerHeight, retained.spacerHeight, 'upward scrolling retains visible extent')
      await page.evaluate(y => window.__layoutScrollTo(y), releaseAt)
      await page.waitForFunction(() => window.__measureLayout().spacerHeight === 0)
      await frames(page)
      const released = await measure(page)
      near(released.scrollTop, releaseAt, 'offscreen spacer release does not snap the active owner')
      near(released.controlsTop, retained.controlsTop + retained.scrollTop - releaseAt, 'release does not move stable controls')
      assert.ok(released.scrollHeight < retained.scrollHeight - 500, 'release removes temporary overflow')

      await openLongLeague(page)
      await activate(page.getByRole('button', { name: /Spain - La Liga/ }))
      await frames(page)
      const resizeRetained = await measure(page)
      const partialAt = resizeRetained.spacerTop + resizeRetained.scrollTop - resizeRetained.viewportTop - resizeRetained.viewportHeight + 24
      await page.evaluate(y => window.__layoutScrollTo(y), partialAt)
      await frames(page)
      const beforeResize = await beginProbe(page)
      assert.ok(beforeResize.spacerHeight > 0 && beforeResize.spacerTop < beforeResize.viewportBottom,
        'resize starts with retained spacer still intersecting the viewport')
      await page.setViewportSize({ ...options.viewport, height: options.viewport.height - 80 })
      await page.waitForFunction(() => window.__measureLayout().spacerHeight === 0)
      const resizeTrace = await endProbe(page)
      traces.push({ operation: 'resize-release', samples: resizeTrace })
      expectStable(beforeResize, resizeTrace, 'resize moves spacer outside viewport and releases without snap')
      await page.setViewportSize(options.viewport)
      await frames(page)

      // Leave one more held spacer to prove route exit removes it entirely.
      await openLongLeague(page)
      await activate(page.getByRole('button', { name: /Spain - La Liga/ }))
      await frames(page)
      assert.ok((await measure(page)).spacerHeight > 0)
    } else if (scenario.startsWith('date-')) {
      await openLongLeague(page)
      const before = await beginProbe(page)
      const target = scenario === 'date-empty' ? emptyDate : sameLeagueDate
      await activate(page.getByRole('button', { name: scenario === 'date-empty' ? 'Go to today' : 'Next date', exact: true }))
      await page.locator(`time[datetime="${target}"]`).waitFor()
      if (scenario === 'date-empty') await page.getByText('No fixtures for Thu, Oct 8', { exact: true }).waitFor()
      else await page.getByRole('button', { name: /Spain - La Liga/ }).waitFor()
      const dateTrace = await endProbe(page)
      traces.push({ operation: scenario, samples: dateTrace })
      expectStable(before, dateTrace, scenario)
      assert.ok(dateTrace.at(-1).spacerHeight > 500, 'date replacement retains removed results')
      assert.equal(await page.getByRole('button', { name: /Long Home/ }).count(), 0)
      if (scenario === 'date-same-league') {
        assert.equal(await page.getByRole('button', { name: /Short Home/ }).count(), 0, 'same league on new date starts closed')
        await activate(page.getByRole('button', { name: /Spain - La Liga/ }))
        await page.getByRole('button', { name: /Short Home/ }).waitFor()
        await activate(page.getByRole('button', { name: 'Next date', exact: true }))
        await page.locator(`time[datetime="${absentLeagueDate}"]`).waitFor()
        assert.equal(await page.getByRole('button', { name: /Spain - La Liga/ }).count(), 0)
        await activate(page.getByRole('button', { name: 'Previous date', exact: true }))
        await page.locator(`time[datetime="${sameLeagueDate}"]`).waitFor()
        assert.equal(await page.getByRole('button', { name: /Short Home/ }).count(), 0, 'absent league cannot retain disclosure')
      }
    } else if (scenario === 'snapshot') {
      await openLongLeague(page)
      const before = await beginProbe(page)
      const previousRequests = snapshotRequests
      fixtures = [longLeague[0], ...otherLeagues, shortFixture, absentFixture]
      await page.evaluate(() => window.__emitFooty({ type: 'resync', reason: 'layout-acceptance' }))
      await page.getByRole('button', { name: /Long Home 28/ }).waitFor({ state: 'detached' })
      await page.getByRole('button', { name: /Long Home 1/ }).waitFor()
      const snapshotTrace = await endProbe(page)
      traces.push({ operation: 'snapshot-shrink', samples: snapshotTrace })
      expectStable(before, snapshotTrace, 'authoritative snapshot shrink')
      assert.ok(snapshotRequests > previousRequests, 'SSE resync must fetch an authoritative public snapshot')
      assert.ok(snapshotTrace.at(-1).spacerHeight > 500)
    } else if (scenario === 'search') {
      await activate(page.getByRole('button', { name: 'Search', exact: true }))
      await page.getByPlaceholder('Search teams, players...').fill('long')
      await page.getByText(`${longSearch.length} fixtures found`, { exact: true }).waitFor()
      // The offscreen update below tests structural layout, not a browser's
      // native reveal of a still-focused input (notably contained WebKit).
      await page.getByPlaceholder('Search teams, players...').evaluate(input => input.blur())
      await nearBottom(page)
      const before = await beginProbe(page)
      const shortRequest = page.waitForRequest(request =>
        new URL(request.url()).pathname === '/api/found-footy/search' &&
        new URL(request.url()).searchParams.get('q') === 'short')
      await setQueryWithoutScrolling(page, 'short')
      await page.getByText('Searching...', { exact: true }).waitFor()
      await shortRequest
      const loadingTrace = await endProbe(page)
      traces.push({ operation: 'search-loading', samples: loadingTrace })
      expectStable(before, loadingTrace, 'search results to loading')
      assert.ok(loadingTrace.at(-1).spacerHeight > 500)
      const beforeResult = await beginProbe(page)
      const read = searchReads.find(read => read.query === 'short')
      assert.ok(read?.release, 'short search is held until loading geometry is checked')
      read.release()
      await page.getByText('1 fixture found', { exact: true }).waitFor()
      await page.getByRole('button', { name: /Short Home/ }).waitFor()
      const resultTrace = await endProbe(page)
      traces.push({ operation: 'search-short-result', samples: resultTrace })
      expectStable(beforeResult, resultTrace, 'search loading to short result')
      near(resultTrace.at(-1).regionHeight, before.regionHeight, 'search transitions reuse the outgoing extent')
      assert.equal(await page.getByRole('button', { name: /Long Home/ }).count(), 0)
    }

    await activate(page.locator('.site-header button').first())
    await page.waitForURL(new URL('/', baseUrl).href)
    await page.locator('[data-dynamic-region]').waitFor({ state: 'detached' })
    await frames(page)
    const home = await page.evaluate(() => ({
      profile: document.querySelector('[data-shell-scroll-profile]').dataset.shellScrollProfile,
      scrollTop: window.__layoutScrollOwner().scrollTop,
      scrollHeight: window.__layoutScrollOwner().scrollHeight,
      viewportHeight: window.__layoutScrollOwner().clientHeight,
      spacers: document.querySelectorAll('[data-layout-spacer]').length,
      oldTransitionClass: document.documentElement.classList.contains('scroll-space-transition'),
    }))
    assert.equal(home.spacers, 0, 'route exit removes retained region extent')
    assert.equal(home.profile, profile, 'SPA navigation retains the shell profile after removing its query override')
    assert.equal(home.oldTransitionClass, false, 'route exit leaves no root transition override')
    near(home.scrollTop, 0, 'home is not left scrolled into temporary extent')
    assert.ok(home.scrollHeight <= home.viewportHeight + tolerance, `home has no false vertical overflow: ${JSON.stringify(home)}`)
    assert.deepEqual(errors, [])
    console.log(`PASS ${name} ${profile} layout ${scenario}`)
  } catch (error) {
    console.error(JSON.stringify({
      name, profile, scenario, error: error.message, url: page.url(), errors, snapshotRequests,
      geometry: await measure(page).catch(() => null), traces,
      text: (await page.locator('body').innerText().catch(() => '')).slice(0, 1800),
    }))
    throw error
  } finally {
    for (const read of searchReads) read.release?.()
    await context.close()
    await browser.close()
  }
}

for (const [name, engine, options] of [
  ['chromium', chromium, { viewport: { width: 1280, height: 900 } }],
  ['webkit-mobile', webkit, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
]) {
  if (process.env.LAYOUT_ENGINE && process.env.LAYOUT_ENGINE !== name) continue
  for (const scenario of scenarios) await run(engine, name, options, scenario)
}
console.log('LAYOUT_STABILITY_ACCEPTANCE_PASS')
