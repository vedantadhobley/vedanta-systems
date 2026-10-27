// Run against the normal dev page or an exact production build; no test route:
// docker compose -f docker-compose.found-footy-browser-test.yml run --rm --no-deps \
//   -e FOOTY_BROWSER_URL=http://vedanta-systems-dev.luv/workspace/found-footy \
//   --entrypoint node browsers /app/tests/found-footy-dismissal.mjs
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { fixtures } from './found-footy-connectivity/calendar.mjs'

const selectedDate = '2026-10-05'
const source = fixtures[0]
const sourceEvent = source.events[0]
const cases = [
  ['second-yellow', 'red_card', 'second_yellow', 'Producer dismissal A', 'second_yellow'],
  ['direct-red', 'red_card', 'direct_red', 'Second yellow from producer B', 'single_red'],
  ['unknown', 'red_card', 'unknown', 'Second yellow from producer C', 'single_red'],
  ['unspecified', 'red_card', 'unspecified', 'Second yellow from producer D', 'single_red'],
  ['null', 'red_card', null, 'Second yellow from producer E', 'single_red'],
  ['missing', 'red_card', undefined, 'Second yellow from producer F', 'single_red'],
  ['future-value', 'red_card', 'future_dismissal', 'Second yellow from producer G', 'single_red'],
  ['case-sensitive', 'red_card', 'SECOND_YELLOW', 'Second yellow from producer H', 'single_red'],
  ['goal-control', 'goal', 'second_yellow', 'Producer goal control', null],
  ['penalty-control', 'missed_penalty', 'second_yellow', 'Producer penalty control', null],
  ['other-control', 'other', 'second_yellow', 'Producer other control', null],
]

const events = cases.map(([name, kind, dismissalType, label], index) => ({
  ...sourceEvent,
  id: `dismissal-${name}`,
  kind,
  minute: 50 + index,
  player: { id: 100 + index, name: `Player ${name}` },
  presentation: {
    ...sourceEvent.presentation,
    label,
    ...(dismissalType === undefined ? {} : { dismissal_type: dismissalType }),
  },
  videos: [],
}))

async function expectIcon(row, event, mode) {
  await row.waitFor()
  assert.ok((await row.innerText()).includes(event.presentation.label), 'visible text must retain the producer label')
  const icons = row.locator('[data-dismissal-icon]')
  assert.equal(await icons.count(), mode ? 1 : 0, `${event.id}: only red_card gets a dismissal icon`)
  if (!mode) return
  const icon = row.getByRole('img', { name: event.presentation.label, exact: true })
  await icon.waitFor()
  assert.equal(await icon.getAttribute('data-dismissal-icon'), mode)
  assert.equal(await icon.getAttribute('title'), event.presentation.label)
  assert.equal(await icon.locator('[data-card="red"]').count(), 1)
  assert.equal(await icon.locator('[data-card="yellow"]').count(), mode === 'second_yellow' ? 1 : 0)
  for (const card of await icon.locator('[data-card]').all()) {
    assert.equal(await card.getAttribute('aria-hidden'), 'true', 'individual cards must be decorative')
  }
  const visual = await icon.evaluate(element => {
    const card = color => {
      const item = element.querySelector(`[data-card="${color}"]`)
      if (!item) return null
      const rect = item.getBoundingClientRect()
      const style = getComputedStyle(item)
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height,
        color: style.backgroundColor, zIndex: style.zIndex }
    }
    const red = element.querySelector('[data-card="red"]')
    const yellow = element.querySelector('[data-card="yellow"]')
    return {
      red: card('red'), yellow: card('yellow'),
      redFollowsYellow: yellow ? Boolean(yellow.compareDocumentPosition(red) & Node.DOCUMENT_POSITION_FOLLOWING) : null,
    }
  })
  const channels = color => color.match(/[\d.]+/g).slice(0, 3).map(Number)
  const [redR, redG, redB] = channels(visual.red.color)
  assert.ok(redR > redG && redR > redB, 'the red card must render red')
  assert.ok(visual.red.width > 0 && visual.red.height > visual.red.width)
  if (mode === 'second_yellow') {
    const { yellow, red } = visual
    const [yellowR, yellowG, yellowB] = channels(yellow.color)
    assert.ok(yellowR > yellowB && yellowG > yellowB, 'the yellow card must render yellow')
    assert.ok(yellow.width > 0 && yellow.height > yellow.width)
    assert.ok(yellow.x < red.x && yellow.y < red.y, 'yellow must be offset above and left of red')
    assert.ok(yellow.x + yellow.width > red.x && yellow.y + yellow.height > red.y, 'the cards must overlap')
    const redZ = Number(red.zIndex)
    const yellowZ = Number(yellow.zIndex)
    assert.ok((Number.isFinite(redZ) && Number.isFinite(yellowZ) && redZ > yellowZ) ||
      (red.zIndex === yellow.zIndex && visual.redFollowsYellow), 'red must paint in front of yellow')
  }
}

export async function testDismissal(engine, name, options, baseUrl) {
  const browser = await engine.launch({ headless: true })
  const context = await browser.newContext({ ...options, timezoneId: 'America/New_York' })
  const page = await context.newPage()
  const errors = []
  let snapshotRequests = 0
  let currentFixture = { ...source, events }
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.install({ time: new Date(`${selectedDate}T20:00:00Z`) })
  await page.clock.pauseAt(new Date(`${selectedDate}T20:00:01Z`))
  await page.addInitScript(() => {
    window.__footyStreams = []
    window.__initialFootyPageShown = new Promise(resolve => window.addEventListener('pageshow', resolve, { once: true }))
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
  })
  await page.route('**/api/found-footy/fixtures*', route => {
    snapshotRequests++
    return route.fulfill({ json: { fixtures: [currentFixture] } })
  })
  const tick = async milliseconds => {
    await page.clock.runFor(milliseconds)
    await page.evaluate(() => new Promise(resolve => queueMicrotask(resolve)))
  }
  const rowFor = event => page.getByRole('button', { name: new RegExp(event.player.name) })
  try {
    const url = new URL(baseUrl)
    url.search = ''
    url.searchParams.set('d', selectedDate)
    await page.goto(url.href, { waitUntil: 'domcontentloaded' })
    if (process.env.FOOTY_EXPECTED_BUNDLE) {
      const bundle = await page.locator('script[type="module"][src]').first().getAttribute('src')
      assert.equal(new URL(bundle, url).pathname, process.env.FOOTY_EXPECTED_BUNDLE)
    }
    await page.evaluate(() => window.__initialFootyPageShown)
    await page.waitForFunction(() => window.__footyStreams.some(stream => !stream.closed), null, { timeout: 20_000 })
    await tick(500)
    await page.getByRole('button', { name: /La Liga/ }).click()
    await page.getByRole('button', { name: /Late Home/ }).click()
    for (let index = 0; index < cases.length; index++) {
      await expectIcon(rowFor(events[index]), events[index], cases[index][4])
    }
    console.log(`PASS ${name} dismissal initial contract and stacked geometry`)

    const target = events[0]
    await rowFor(target).click()
    await page.getByText('no clips found', { exact: true }).waitFor()
    const baseline = {
      snapshots: snapshotRequests,
      streams: await page.evaluate(() => window.__footyStreams.length),
      url: page.url(),
    }
    // A complete event replacement must change the icon without a reload,
    // label parsing, an added snapshot, or collapsing the event disclosure.
    for (const [dismissalType, mode] of [
      ['unknown', 'single_red'], ['second_yellow', 'second_yellow'], [null, 'single_red'],
    ]) {
      const replacement = {
        ...target,
        presentation: { ...target.presentation, dismissal_type: dismissalType,
          label: `Producer correction ${dismissalType}` },
      }
      await page.evaluate(event => window.__emitFooty({
        type: 'event_update', fixture_id: event.fixture_id, event_id: event.id, event,
      }), replacement)
      await rowFor(target).getByRole('img', { name: replacement.presentation.label, exact: true }).waitFor()
      await expectIcon(rowFor(target), replacement, mode)
      await page.getByText('no clips found', { exact: true }).waitFor()
    }
    const authoritative = {
      ...target, presentation: { ...target.presentation, label: 'Producer fixture correction', dismissal_type: 'second_yellow' },
    }
    currentFixture = { ...currentFixture, events: currentFixture.events.map(event => event.id === target.id ? authoritative : event) }
    await page.evaluate(fixture => window.__emitFooty({
      type: 'fixture_update', fixture_ids: [fixture.id], fixtures: [fixture],
    }), currentFixture)
    await rowFor(target).getByRole('img', { name: authoritative.presentation.label, exact: true }).waitFor()
    await expectIcon(rowFor(target), authoritative, 'second_yellow')
    await page.getByText('no clips found', { exact: true }).waitFor()
    assert.equal(snapshotRequests, baseline.snapshots, 'inline replacements must not refetch fixtures')
    assert.equal(await page.evaluate(() => window.__footyStreams.length), baseline.streams, 'inline replacements must not restart SSE')
    assert.equal(page.url(), baseline.url, 'inline replacements must not navigate')
    assert.deepEqual(errors, [])
    console.log(`PASS ${name} dismissal live event and authoritative fixture replacements`)
  } catch (error) {
    console.error(JSON.stringify({
      name, error: error.message, url: page.url(), snapshotRequests, errors,
      text: (await page.locator('body').innerText().catch(() => '')).slice(0, 2500),
    }))
    throw error
  } finally {
    await context.close()
    await browser.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const baseUrl = process.env.FOOTY_BROWSER_URL
  if (!baseUrl) throw new Error('FOOTY_BROWSER_URL is required')
  const { chromium, webkit } = createRequire('/opt/browser/package.json')('playwright')
  for (const [name, engine, options] of [
    ['chromium', chromium, { viewport: { width: 1280, height: 900 } }],
    ['webkit-mobile', webkit, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
  ]) {
    await testDismissal(engine, name, options, baseUrl)
  }
  console.log('FOUND_FOOTY_DISMISSAL_ACCEPTANCE_PASS')
}
