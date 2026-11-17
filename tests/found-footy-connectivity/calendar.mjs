import assert from 'node:assert/strict'

const day = '2026-10-05'
const nextDay = '2026-10-06'
const eventId = '3b414e73-58ef-4e97-9733-41f546bda044'
const retainedEventId = 'bbbbbbbb-58ef-4e97-9733-41f546bda044'
const league = {
  id: 140, name: 'La Liga', country: 'Spain', season: 2026, priority: 20,
  round_label: 'Matchweek 5', round_kind: 'regular_season',
}
const event = (id, fixtureId, shareId) => ({
  id, fixture_id: fixtureId, kind: 'goal', presentation_state: 'complete',
  minute: 55, extra: null, period: 'second_half', team: { id: fixtureId * 2, name: 'Home' },
  player: { id: 10, name: 'Test Scorer' }, assist: null,
  presentation: {
    label: 'Goal', team_side: 'home',
    score_before: { home: 0, away: 0 }, score_after: { home: 1, away: 0 },
  },
  videos: [{
    share_id: shareId, url: `/api/found-footy/video/${shareId}`, rank: 1,
    verified: true, extracted_minute: 55, popularity: 1,
    width: 1280, height: 720, duration_ms: 1000,
  }],
})
const fixture = (id, date, state, home, events = []) => ({
  id, kickoff: `${date}T20:00:00Z`, presentation_state: state,
  clock: { minute: state === 'playing' ? 62 : null, extra: null },
  status: {
    short: state === 'playing' ? '2H' : 'NS',
    long: state === 'playing' ? 'Second Half' : 'Not Started',
  },
  display: state === 'playing' ? 'clock' : 'status', league,
  home: { id: id * 2, name: home, score: 1, winner: null },
  away: { id: id * 2 + 1, name: 'Away', score: 0, winner: null },
  penalty: null, last_activity_at: `${date}T21:00:00Z`, events,
})
export const fixtures = [
  fixture(1, day, 'playing', 'Late Home', [event(eventId, 1, 's_test')]),
  fixture(2, '2026-10-04', 'playing', 'Older Home'),
  fixture(3, '2026-10-02', 'finished', 'Past Home'),
  fixture(4, nextDay, 'upcoming', 'Next Home'),
  fixture(5, '2026-10-07', 'upcoming', 'Later Home'),
]
const retained = fixture(6, '2026-09-01', 'finished', 'Retained Home', [
  event(retainedEventId, 6, 's_retained'),
])

export async function testCalendar(engine, name, options, baseUrl,
  scenarios = ['today', 'historical', 'future', 'shared', 'sleep', 'local', 'utc']) {
  const browser = await engine.launch({ headless: true })
  try {
    for (const scenario of scenarios) {
      const context = await browser.newContext({ ...options, timezoneId: 'America/New_York' })
      const page = await context.newPage()
      const errors = []
      let snapshotRequests = 0
      let targetRequests = 0
      let minute = 62
      page.on('pageerror', error => errors.push(error.message))
      // Local midnight is 04:00Z. The UTC case toggles mode before its boundary.
      const start = scenario === 'utc' ? `${day}T23:59:40Z` : `${nextDay}T03:59:40Z`
      await page.clock.install({ time: new Date(start) })
      await page.clock.pauseAt(new Date(Date.parse(start) + 1000))
      await page.addInitScript(() => {
        window.__footyStreams = []
        const Native = window.EventSource
        window.__emitFooty = body => {
          for (const stream of window.__footyStreams) {
            if (!stream.closed) stream.onmessage?.({ data: JSON.stringify(body) })
          }
        }
        // Calendar tests control stream delivery: no real match or heartbeat
        // may accidentally cause the render that hides a midnight regression.
        window.EventSource = class {
          constructor(url, options) {
            if (new URL(url, location.href).pathname !== '/api/found-footy/stream') return new Native(url, options)
            this.url = url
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
      await page.route('**/api/found-footy/fixtures*', async route => {
        snapshotRequests++
        await route.fulfill({
          status: 200, contentType: 'application/json',
          body: JSON.stringify({ fixtures: fixtures.map(item => item.id === 1
            ? { ...item, clock: { minute, extra: null } } : item) }),
        })
      })
      await page.route('**/api/found-footy/event/**', async route => {
        targetRequests++
        await route.fulfill({
          status: 200, contentType: 'application/json',
          body: JSON.stringify({
            found: true, eventId: retainedEventId, fixture: retained,
            date: '2026-09-01', kickoff: retained.kickoff,
            media: { share_id: 's_retained', state: 'removed' },
          }),
        })
      })
      await page.route('**/api/found-footy/video/**', route => route.fulfill({ status: 410, body: '' }))
      const selection = date => page.locator(`time[datetime="${date}"]`)
      const streamCount = () => page.evaluate(() => window.__footyStreams.length)
      const activeStreams = () => page.evaluate(() => window.__footyStreams.filter(stream => !stream.closed).length)
      const selected = scenario === 'historical' ? '2026-10-02'
        : scenario === 'future' ? nextDay : scenario === 'shared' ? '2026-09-01' : day
      const url = new URL(baseUrl)
      if (scenario === 'historical' || scenario === 'future') url.searchParams.set('d', selected)
      if (scenario === 'shared') {
        url.searchParams.set('v', retainedEventId)
        url.searchParams.set('s', 's_retained')
      }
      try {
        await page.goto(url.href, { waitUntil: 'domcontentloaded' })
        await page.clock.runFor(1000)
        await page.getByRole('button', { name: /La Liga/ }).waitFor({ timeout: 20_000 })
        await selection(selected).waitFor()
        if (scenario === 'utc') {
          await page.locator('.site-header button').last().click()
          await page.clock.runFor(500)
        }
        if (scenario === 'shared') {
          await page.getByRole('button', { name: 'Close video' }).waitFor()
          await page.getByRole('button', { name: 'Close video' }).click()
          assert.equal(new URL(page.url()).searchParams.has('v'), false)
          assert.equal(new URL(page.url()).searchParams.has('s'), false)
          assert.equal(new URL(page.url()).searchParams.get('d'), selected)
        } else {
          await page.getByRole('button', { name: /La Liga/ }).click()
          if (selected === day) {
            await page.getByRole('button', { name: /Late Home/ }).click()
            await page.getByRole('button', { name: /Test Scorer/ }).click()
            assert.equal(await page.getByRole('button', { name: /Play clip 1/ }).count(), 1)
          }
        }
        if (scenario === 'future') {
          assert.equal(await page.getByRole('button', { name: /Late Home/ }).count(), 0)
          assert.equal(await page.getByRole('button', { name: 'Go to today' }).getAttribute('title'), 'Go back to today')
        }
        const initialSnapshots = snapshotRequests
        const initialStreams = await streamCount()
        const initialTargets = targetRequests
        const navUrl = page.url()
        if (scenario === 'sleep') {
          await page.evaluate(() => {
            Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
            document.dispatchEvent(new Event('visibilitychange'))
            window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
          })
          await page.clock.runFor(50)
          assert.equal(await activeStreams(), 0)
          minute = 73
          // Move wall time with timers paused, as on a suspended phone. Wake
          // must refresh the marker and snapshot even though midnight never ran.
          await page.clock.setSystemTime(new Date(`${nextDay}T04:09:40Z`))
          await page.evaluate(() => {
            Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
            document.dispatchEvent(new Event('visibilitychange'))
            window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
            window.dispatchEvent(new Event('online'))
          })
          await page.clock.runFor(1000)
          await page.waitForFunction(() => window.__footyStreams.filter(stream => !stream.closed).length === 1)
          assert.equal(await streamCount(), initialStreams + 1)
          await page.getByRole('button', { name: /Late Home/ }).filter({ hasText: "73'" }).waitFor()
        } else {
          await page.clock.fastForward(25_000)
          await page.clock.runFor(1000)
          assert.equal(await streamCount(), initialStreams, 'midnight must not restart SSE')
        }
        await selection(selected).waitFor()
        assert.equal(page.url(), navUrl, 'calendar recovery must not navigate')
        assert.equal(snapshotRequests, initialSnapshots + 1, 'midnight/wake must take one snapshot without a match event')
        if (scenario === 'shared') {
          assert.equal(targetRequests, initialTargets + 1, 'shared context must be revalidated')
          assert.equal(await page.getByRole('button', { name: /Play clip 1/ }).count(), 1)
          assert.equal(await page.getByRole('button', { name: 'Close video' }).count(), 0, 'revalidation must not reopen the overlay')
        } else if (selected === day) {
          assert.equal(await page.getByRole('button', { name: /Play clip 1/ }).count(), 1, 'midnight/wake must preserve all disclosures')
        }
        if (selected === day) {
          await page.evaluate(() => window.__emitFooty({
            type: 'fixture_status', fixtures: [{
              fixture_id: 1, presentation_state: 'playing', clock: { minute: 74, extra: null },
              status: { short: '2H', long: 'Second Half' }, display: 'clock',
            }],
          }))
          await page.getByRole('button', { name: /Late Home/ }).filter({ hasText: "74'" }).waitFor()
          await selection(day).waitFor()
          assert.equal(snapshotRequests, initialSnapshots + 1, 'historical inline updates must not refetch')
        }
        if (scenario === 'future') {
          await page.getByLabel('Currently on today').waitFor()
          await page.getByRole('button', { name: /Late Home/ }).waitFor()
          await page.getByRole('button', { name: /Older Home/ }).waitFor()
        } else {
          assert.equal(await page.getByLabel('Currently on today').count(), 0)
          assert.equal(await page.getByRole('button', { name: 'Go to today' }).getAttribute('title'), 'Go forward to today')
        }
        if (scenario === 'today') {
          // Local opening continues to be an overlay, not calendar navigation.
          await page.getByRole('button', { name: /Play clip 1/ }).click()
          await page.getByRole('button', { name: 'Close video' }).waitFor()
          await selection(day).waitFor()
          await page.getByRole('button', { name: 'Close video' }).click()
          assert.equal(new URL(page.url()).searchParams.has('v'), false)
          assert.equal(new URL(page.url()).searchParams.has('s'), false)
          assert.equal(new URL(page.url()).searchParams.get('d'), day, 'dismissal after midnight retains the selected historical date')
          await page.getByRole('button', { name: 'Go to today' }).click()
          await selection(nextDay).waitFor()
          await page.getByRole('button', { name: /La Liga/ }).click()
          await page.getByRole('button', { name: /Late Home/ }).waitFor()
          await page.getByRole('button', { name: /Older Home/ }).waitFor()
          assert.equal(await page.getByRole('button', { name: /Play clip 1/ }).count(), 0, 'deliberate date navigation resets disclosures')
          // A real group change removes carryover, while status patches remain
          // live on dates that have become historical.
          await page.evaluate(item => window.__emitFooty({
            type: 'fixture_update', fixture_ids: [1], fixtures: [item],
          }), { ...fixtures[0], presentation_state: 'finished' })
          await page.getByRole('button', { name: /Late Home/ }).waitFor({ state: 'detached' })
          await page.getByRole('button', { name: 'Previous date' }).click()
          await selection(day).waitFor()
          await page.getByRole('button', { name: /La Liga/ }).click()
          await page.getByRole('button', { name: /Late Home/ }).waitFor()
          await page.goBack()
          await selection(nextDay).waitFor()
          await page.goForward()
          await selection(day).waitFor()
        }
        if (scenario === 'local' || scenario === 'utc') {
          await page.reload({ waitUntil: 'domcontentloaded' })
          await page.clock.runFor(1000)
          // Timezone mode is component state; reload returns to local mode.
          await selection(scenario === 'utc' ? day : nextDay).waitFor()
        }
        if (scenario === 'historical' || scenario === 'shared') {
          await page.reload({ waitUntil: 'domcontentloaded' })
          await page.clock.runFor(1000)
          await selection(selected).waitFor()
          assert.equal(await page.getByRole('button', { name: 'Close video' }).count(), 0, 'clean reload must not reopen a dismissed share')
        }
        assert.deepEqual(errors, [])
        console.log(`PASS ${name} calendar ${scenario}`)
      } catch (error) {
        console.error(JSON.stringify({
          name, scenario, error: error.message, url: page.url(), snapshotRequests, targetRequests,
          text: (await page.locator('body').innerText().catch(() => '')).slice(0, 1800), errors,
          streams: await page.evaluate(() => window.__footyStreams.map(stream => ({ url: stream.url, closed: stream.closed }))),
        }))
        throw error
      } finally {
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
}
