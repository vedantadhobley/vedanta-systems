import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { testCalendar } from './calendar.mjs'
import { testRecovery } from './recovery.mjs'
import { testFinals } from './finals.mjs'
import { testVideoUrl } from './video-url.mjs'
import { testSearch } from './search.mjs'

const { chromium, webkit } = createRequire('/opt/browser/package.json')('playwright')
const baseUrl = process.env.FOOTY_BROWSER_URL
if (!baseUrl) throw new Error('FOOTY_BROWSER_URL is required')

const isoDay = offset => {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}
const side = (id, name, score, winner = null) => ({ id, name, score, winner })
const league = {
  id: 140, name: 'La Liga', country: 'Spain', season: 2026, priority: 20,
  round_label: 'Matchweek 5', round_kind: 'regular_season',
}
const fixture = (id, day, state, home, away, events = []) => ({
  id,
  kickoff: `${day}T20:00:00Z`,
  presentation_state: state,
  clock: { minute: state === 'playing' ? 62 : null, extra: null },
  status: { short: state === 'playing' ? '2H' : 'NS', long: state === 'playing' ? 'Second Half' : 'Not Started' },
  display: state === 'playing' ? 'clock' : 'status',
  league,
  home: side(id * 2, home, state === 'playing' ? 1 : null),
  away: side(id * 2 + 1, away, state === 'playing' ? 0 : null),
  penalty: null,
  last_activity_at: state === 'playing' ? `${day}T21:00:00Z` : null,
  events,
})
const event = {
  id: '3b414e73-58ef-4e97-9733-41f546bda044', fixture_id: 1, kind: 'goal',
  presentation_state: 'complete', minute: 55, extra: null, period: 'second_half',
  team: { id: 2, name: 'Carry Home' }, player: { id: 10, name: 'Test Scorer' }, assist: null,
  presentation: {
    label: 'Goal', team_side: 'home',
    score_before: { home: 0, away: 0 }, score_after: { home: 1, away: 0 },
  },
  videos: [{
    share_id: 's_test', url: '/api/found-footy/video/s_test', rank: 1, verified: true,
    extracted_minute: 55, popularity: 1, width: 1280, height: 720, duration_ms: 1000,
  }],
}
const fixtures = [
  fixture(1, isoDay(-1), 'playing', 'Carry Home', 'Carry Away', [event]),
  fixture(2, isoDay(-3), 'finished', 'Past Home', 'Past Away'),
  fixture(3, isoDay(1), 'upcoming', 'Future Home', 'Future Away'),
  fixture(4, isoDay(3), 'upcoming', 'Later Home', 'Later Away'),
]

for (const [name, engine, options] of [
  ['chromium', chromium, { viewport: { width: 1280, height: 900 } }],
  ['webkit-mobile', webkit, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
]) {
  const browser = await engine.launch({ headless: true })
  const context = await browser.newContext(options)
  const page = await context.newPage()
  const errors = []
  const requestFailures = []
  const consoleErrors = []
  let snapshotRequests = 0
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 500))
  })
  page.on('requestfailed', request => requestFailures.push({
    path: new URL(request.url()).pathname, error: request.failure()?.errorText,
  }))
  page.on('response', response => {
    if (response.status() >= 400) requestFailures.push({ path: new URL(response.url()).pathname, status: response.status() })
  })
  await page.addInitScript(() => {
    window.__footyStreams = []
    const Native = window.EventSource
    window.EventSource = class extends Native {
      constructor(...args) {
        super(...args)
        if (new URL(this.url).pathname !== '/api/found-footy/stream') return
        this.record = { closed: false }
        window.__footyStreams.push(this.record)
      }
      close() {
        if (this.record) this.record.closed = true
        super.close()
      }
    }
  })
  await page.route('**/api/found-footy/fixtures*', async route => {
    snapshotRequests++
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ fixtures }) })
  })
  await page.route('**/api/found-footy/video/**', route => route.fulfill({ status: 410, body: '' }))
  const activeStreams = () => page.evaluate(() => window.__footyStreams.filter(stream => !stream.closed).length)
  try {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: /La Liga/ }).waitFor({ timeout: 20_000 })
    await page.waitForFunction(() => window.__footyStreams.filter(stream => !stream.closed).length === 1)
    assert.equal(await activeStreams(), 1)
    const initialSnapshots = snapshotRequests

    await page.getByRole('button', { name: 'Previous date' }).click()
    await page.getByRole('button', { name: 'Go to today' }).waitFor()
    assert.equal(await activeStreams(), 1)
    assert.equal(snapshotRequests, initialSnapshots, 'date navigation must use the retained fixture window')

    await page.getByRole('button', { name: /La Liga/ }).click()
    await page.getByRole('button', { name: /Carry Home/ }).click()
    await page.getByRole('button', { name: /Test Scorer/ }).click()
    await page.getByRole('button', { name: /Play clip 1/ }).click()
    await page.getByRole('button', { name: 'Close video' }).waitFor()
    assert.equal(await activeStreams(), 1)
    assert.equal(snapshotRequests, initialSnapshots, 'video playback must not reconcile or restart live data')
    await page.getByRole('button', { name: 'Close video' }).click()
    assert.equal(await activeStreams(), 1)

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    assert.equal(await activeStreams(), 0)
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
      window.dispatchEvent(new Event('online'))
    })
    await page.waitForFunction(() => window.__footyStreams.filter(stream => !stream.closed).length === 1)
    await page.waitForTimeout(500)
    assert.equal(await activeStreams(), 1)
    assert.equal(snapshotRequests, initialSnapshots + 1, 'one wake burst must produce one recovery snapshot')
    assert.deepEqual(errors, [])
    console.log(`PASS ${name}`)
  } catch (error) {
    console.error(JSON.stringify({
      name, error: error.message, url: page.url(),
      text: (await page.locator('body').innerText().catch(() => '')).slice(0, 2000),
      errors, requestFailures: requestFailures.slice(0, 20), consoleErrors: consoleErrors.slice(0, 10), snapshotRequests,
      streams: await page.evaluate(() => window.__footyStreams).catch(() => null),
    }))
    throw error
  } finally {
    await browser.close()
  }
  await testFinals(engine, name, options, baseUrl)
  await testVideoUrl(engine, name, options, baseUrl)
  await testCalendar(engine, name, options, baseUrl)
  await testSearch(engine, name, options, baseUrl)
  await testRecovery(engine, name, options, baseUrl)
}

console.log('FOUND_FOOTY_CONNECTIVITY_ACCEPTANCE_PASS')
