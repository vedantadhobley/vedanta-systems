import assert from 'node:assert/strict'
import { fixtures } from './calendar.mjs'

const day = '2026-10-05'
const pastDay = '2026-10-02'
const retainedDay = '2026-09-01'
const eventId = fixtures[0].events[0].id
const retained = {
  ...fixtures[0], id: 60, kickoff: `${retainedDay}T20:00:00Z`,
  presentation_state: 'finished', home: { ...fixtures[0].home, name: 'Retained Home' },
  events: [{ ...fixtures[0].events[0], fixture_id: 60 }],
}
const past = { ...fixtures[2], events: [{ ...fixtures[0].events[0], fixture_id: fixtures[2].id }] }
const windowFixtures = [
  fixtures[0], past,
  ...Array.from({ length: 20 }, (_, index) => ({
    ...fixtures[0], id: 100 + index, presentation_state: 'finished', events: [],
    home: { ...fixtures[0].home, name: `Other Home ${index}` },
  })),
]

export async function testVideoUrl(engine, name, options, baseUrl) {
  const browser = await engine.launch({ headless: true })
  try {
    for (const scenario of ['local-today', 'local-historical', 'shared', 'retained-removed']) {
      const context = await browser.newContext({ ...options, timezoneId: 'America/New_York' })
      const page = await context.newPage()
      const errors = []
      let snapshots = 0
      let targets = 0
      const isShared = scenario === 'shared' || scenario === 'retained-removed'
      const selected = scenario === 'local-historical' ? pastDay
        : scenario === 'retained-removed' ? retainedDay : day
      const target = scenario === 'retained-removed' ? retained : fixtures[0]
      page.on('pageerror', error => errors.push(error.message))
      await page.clock.install({ time: new Date('2026-10-06T02:00:00Z') })
      await page.clock.pauseAt(new Date('2026-10-06T02:00:01Z'))
      await page.addInitScript(() => {
        window.__footyStreams = []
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
      await page.route('**/api/found-footy/fixtures*', async route => {
        snapshots++
        await route.fulfill({ json: { fixtures: windowFixtures } })
      })
      await page.route('**/api/found-footy/event/**', async route => {
        targets++
        await route.fulfill({ json: {
          found: true, eventId, fixture: target, kickoff: target.kickoff, date: target.kickoff.slice(0, 10),
          media: { share_id: 's_test', state: scenario === 'retained-removed' ? 'removed' : 'available' },
        } })
      })
      await page.route('**/api/found-footy/video/**', route => route.fulfill({ status: 410, body: '' }))
      const url = new URL(baseUrl)
      const scrollProfile = url.searchParams.get('scrollProfile')
      url.search = ''
      if (scrollProfile) url.searchParams.set('scrollProfile', scrollProfile)
      if (isShared) {
        url.searchParams.set('v', eventId)
        url.searchParams.set('s', 's_test')
      } else if (selected !== day) url.searchParams.set('d', selected)
      const selection = () => page.locator(`time[datetime="${selected}"]`)
      const clip = () => page.getByRole('button', { name: /Play clip 1/ })
      const historyState = () => page.evaluate(() => ({ state: history.state, length: history.length }))
      const streamState = () => page.evaluate(() => ({
        total: window.__footyStreams.length,
        active: window.__footyStreams.filter(stream => !stream.closed).length,
      }))
      const scrollY = () => page.evaluate(() => {
        const contained = document.querySelector('[data-shell-scroll-profile="contained"]')
        return (contained ?? document.scrollingElement).scrollTop
      })
      try {
        await page.goto(url.href, { waitUntil: 'domcontentloaded' })
        if (scrollProfile === 'overlay') await page.locator('[data-document-scrollbar="active"]').waitFor()
        await page.clock.runFor(1000)
        await selection().waitFor()
        if (isShared) {
          await clip().waitFor()
          await page.clock.runFor(100)
          await page.getByRole('button', { name: 'Close video' }).waitFor()
        } else {
          await page.getByRole('button', { name: /La Liga/ }).click()
          await page.getByRole('button', { name: selected === day ? /Late Home/ : /Past Home/ }).click()
          await page.getByRole('button', { name: /Test Scorer/ }).click()
          await clip().scrollIntoViewIfNeeded()
        }
        const originalHistory = await historyState()
        const originalStreams = await streamState()
        const originalSnapshots = snapshots
        const originalTargets = targets
        const originalScroll = await scrollY()
        if (!isShared) await clip().click()
        await page.getByRole('button', { name: 'Close video' }).waitFor()
        assert.equal(new URL(page.url()).searchParams.get('v'), eventId)
        assert.equal(new URL(page.url()).searchParams.get('s'), 's_test')
        if (scenario === 'local-historical' || scenario === 'retained-removed') {
          await page.keyboard.press('Escape')
        } else if (scenario === 'shared') {
          await page.locator('.fixed.inset-0.z-50').click({ position: { x: 2, y: 2 } })
        } else await page.getByRole('button', { name: 'Close video' }).click()
        await page.getByRole('button', { name: 'Close video' }).waitFor({ state: 'detached' })
        const cleanUrl = new URL(page.url())
        assert.equal(cleanUrl.searchParams.has('v'), false)
        assert.equal(cleanUrl.searchParams.has('s'), false)
        assert.equal(cleanUrl.searchParams.get('d'), selected === day ? null : selected)
        await selection().waitFor()
        assert.equal(await clip().count(), 1, 'dismissal must preserve every disclosure, including retained context')
        assert.equal(await scrollY(), originalScroll, 'opening and dismissing must not move the active scroll surface')
        assert.deepEqual(await historyState(), originalHistory, 'dismissal preserves history length and router metadata')
        assert.deepEqual(await streamState(), originalStreams, 'dismissal must not restart SSE')
        assert.equal(snapshots, originalSnapshots, 'dismissal is not a snapshot or date change')
        assert.equal(targets, originalTargets, 'dismissal is not retained-target navigation')

        // A recovery still revalidates the mounted source context, but must
        // neither restore the video URL nor reopen the dismissed player.
        await page.evaluate(() => window.dispatchEvent(new Event('focus')))
        await page.clock.runFor(1000)
        await clip().waitFor()
        assert.equal(page.url(), cleanUrl.href)
        assert.equal(await page.getByRole('button', { name: 'Close video' }).count(), 0)
        assert.equal(snapshots, originalSnapshots + 1)
        assert.equal(targets, originalTargets + (isShared ? 1 : 0))

        // Repeated local opens must also clean up, even from a shared source.
        await clip().click()
        await page.getByRole('button', { name: 'Close video' }).click()
        assert.equal(page.url(), cleanUrl.href)

        // A later real navigation must restore the cleaned entry on Back,
        // not the Router source's former v/s values. Forward stays valid too.
        const awayDate = selected === day ? pastDay : day
        await page.getByRole('button', { name: selected === day ? 'Previous date' : 'Go to today' }).click()
        await page.locator(`time[datetime="${awayDate}"]`).waitFor()
        await page.goBack()
        await selection().waitFor()
        assert.equal(page.url(), cleanUrl.href)
        assert.equal(await page.getByRole('button', { name: 'Close video' }).count(), 0)
        await page.goForward()
        await page.locator(`time[datetime="${awayDate}"]`).waitFor()
        await page.goBack()
        await selection().waitFor()
        assert.equal(page.url(), cleanUrl.href)
        assert.equal(await page.getByRole('button', { name: 'Close video' }).count(), 0)
        const targetsBeforeReload = targets
        await page.reload({ waitUntil: 'domcontentloaded' })
        await page.clock.runFor(1000)
        await selection().waitFor()
        assert.equal(await page.getByRole('button', { name: 'Close video' }).count(), 0, 'reload must not reopen the video')
        assert.equal(targets, targetsBeforeReload, 'clean reload must not resolve the old shared target')
        assert.deepEqual(errors, [])
        console.log(`PASS ${name} video URL ${scenario}`)
      } catch (error) {
        console.error(JSON.stringify({ name, scenario, error: error.message, url: page.url(), snapshots, targets, errors,
          text: (await page.locator('body').innerText().catch(() => '')).slice(0, 1800) }))
        throw error
      } finally { await context.close() }
    }
  } finally { await browser.close() }
}
