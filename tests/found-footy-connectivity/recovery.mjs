import assert from 'node:assert/strict'
import { fixtures } from './calendar.mjs'

const selectedDate = '2026-10-05'
const snapshot = minute => ({ fixtures: fixtures.map(item => item.id === 1
  ? { ...item, clock: { minute, extra: null } } : item) })

export async function testRecovery(engine, name, options, baseUrl,
  scenarios = ['healthy-stream', 'initial', 'backoff', 'new-signal', 'hidden', 'offline', 'stale', 'replay', 'timeout', 'unmount', 'unmount-inflight',
    'focus', 'resume', 'resume-no-marker', 'freeze', 'foreground-burst', 'foreground-hidden', 'foreground-offline', 'element-focus', 'focus-retry']) {
  const browser = await engine.launch({ headless: true })
  try {
    for (const scenario of scenarios) {
      const context = await browser.newContext({ ...options, timezoneId: 'America/New_York' })
      const page = await context.newPage()
      const errors = []
      const reads = []
      const held = new Map()
      page.on('pageerror', error => errors.push(error.message))
      await page.clock.install({ time: new Date(`${selectedDate}T20:00:00Z`) })
      await page.clock.pauseAt(new Date(`${selectedDate}T20:00:01Z`))
      await page.addInitScript(() => {
        window.__footyStreams = []
        window.__snapshotReads = []
        window.__snapshotDiagnostics = []
        window.__footyLifecycle = []
        window.__initialFootyPageShown = new Promise(resolve => {
          window.addEventListener('pageshow', () => resolve(), { once: true })
        })
        for (const type of ['pageshow', 'pagehide', 'focus', 'online', 'offline']) {
          window.addEventListener(type, event => window.__footyLifecycle.push({
            type, at: Date.now(), target: event.target === window ? 'window' : 'element', trusted: event.isTrusted,
          }))
        }
        const debug = console.debug.bind(console)
        console.debug = (tag, entry, ...rest) => {
          if (tag === '[FootyLive]' && entry.stage === 'snapshot') window.__snapshotDiagnostics.push(entry)
          debug(tag, entry, ...rest)
        }
        const Native = window.EventSource
        window.__emitFooty = body => {
          for (const stream of window.__footyStreams) {
            if (!stream.closed) stream.onmessage?.({ data: JSON.stringify(body) })
          }
        }
        window.EventSource = class {
          constructor(url, options) {
            if (new URL(url, location.href).pathname !== '/api/found-footy/stream') return new Native(url, options)
            this.url = url
            this.closed = false
            window.__footyStreams.push(this)
            setTimeout(() => {
              if (this.closed) return
              this.onopen?.()
              if (!window.__holdFootyMarker) this.onmessage?.({ data: JSON.stringify({ type: 'connected' }) })
            }, 0)
            this.heartbeat = setInterval(() => {
              if (!this.closed) this.onmessage?.({ data: JSON.stringify({ type: 'heartbeat' }) })
            }, 30_000)
          }
          close() { this.closed = true; clearInterval(this.heartbeat) }
        }
        const fetch = window.fetch.bind(window)
        window.fetch = (url, options) => {
          if (new URL(url, location.href).pathname !== '/api/found-footy/fixtures') return fetch(url, options)
          const read = { at: Date.now(), aborted: false, settled: false }
          window.__snapshotReads.push(read)
          options?.signal?.addEventListener('abort', () => { read.aborted = true })
          // Exercise the generation guard even when a transport fails to
          // cooperate with cancellation. Stale-read and route-exit cases use it.
          const forwarded = window.__ignoreSnapshotAbort ? { ...options, signal: undefined } : options
          return fetch(url, forwarded).finally(() => { read.settled = true })
        }
      })
      await page.route('**/api/found-footy/fixtures*', async route => {
        const ordinal = reads.length + 1
        const failed = (scenario === 'initial' && ordinal === 1) ||
          (scenario === 'backoff' && ordinal >= 2 && ordinal <= 8) ||
          (['healthy-stream', 'new-signal', 'hidden', 'offline', 'unmount', 'focus-retry'].includes(scenario) && ordinal === 2)
        reads.push({ ordinal, failed })
        if ((['stale', 'replay', 'timeout', 'unmount-inflight'].includes(scenario) && ordinal === 2) ||
          (scenario === 'stale' && ordinal === 3)) {
          await new Promise(resolve => held.set(ordinal, resolve))
        }
        const minute = ordinal === 1 && scenario !== 'initial' ? 62
          : scenario === 'stale' && ordinal === 2 ? 99
          : scenario === 'replay' && ordinal === 2 ? 65 : 75
        // A cancelled browser request may reject fulfillment; it must not
        // become an unhandled exception in this test runner.
        await route.fulfill({
          status: failed ? 502 : 200, contentType: 'application/json',
          body: JSON.stringify(failed ? { error: 'temporary upstream failure' } : snapshot(minute)),
        }).catch(() => {})
      })
      const tick = async milliseconds => {
        await page.clock.runFor(milliseconds)
        // Let real HTTP promise/body processing finish without advancing
        // simulated timers into the next scheduled retry.
        await page.evaluate(() => new Promise(resolve => queueMicrotask(resolve)))
      }
      const retry = () => page.evaluate(() => window.__snapshotDiagnostics.filter(entry => entry.outcome === 'retry-scheduled').at(-1))
      const streams = () => page.evaluate(() => window.__footyStreams.map(stream => ({ closed: stream.closed })))
      const emit = body => page.evaluate(body => window.__emitFooty(body), body)
      const fixtureAt = minute => page.getByRole('button', { name: /Late Home/ }).filter({ hasText: `${minute}'` })
      const select = () => page.locator(`time[datetime="${selectedDate}"]`)
      const failedRead = () => page.waitForEvent('console', { predicate: message => message.text().includes('Failed to fetch fixture snapshot') })
      const wake = async () => {
        await page.evaluate(() => {
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
          document.dispatchEvent(new Event('visibilitychange'))
        })
        await page.evaluate(() => {
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
          document.dispatchEvent(new Event('visibilitychange'))
          window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
          window.dispatchEvent(new Event('online'))
        })
        await tick(300)
      }
      try {
        const url = new URL(baseUrl)
        url.searchParams.set('d', selectedDate)
        const initialFailure = scenario === 'initial' ? failedRead() : null
        await page.goto(url.href, { waitUntil: 'domcontentloaded' })
        // Production assets may finish loading after DOMContentLoaded. Drain
        // the real initial pageshow before measuring a deliberate interaction;
        // its valid recovery must not be mistaken for element-focus recovery.
        await page.evaluate(() => window.__initialFootyPageShown)
        // React's effects can run after page load. Ensure the provider has
        // registered its stream and snapshot timer before advancing the clock.
        await page.waitForFunction(() => window.__footyStreams.length > 0, null, { timeout: 20_000 })
        await tick(500)
        if (initialFailure) {
          await initialFailure
          assert.equal(reads.length, 1)
          await tick(1000)
        }
        await page.getByRole('button', { name: /La Liga/ }).waitFor({ timeout: 20_000 })
        await page.getByRole('button', { name: /La Liga/ }).click()
        await page.getByRole('button', { name: /Late Home/ }).click()
        await page.getByRole('button', { name: /Test Scorer/ }).click()
        await page.getByRole('button', { name: /Play clip 1/ }).waitFor()
        const navUrl = page.url()
        const initialStreams = (await streams()).length

        const foreground = ['focus', 'resume', 'resume-no-marker', 'freeze', 'foreground-burst', 'foreground-hidden', 'foreground-offline', 'element-focus', 'focus-retry'].includes(scenario)
        if (foreground) {
          if (scenario === 'element-focus') {
            await fixtureAt(62).focus()
            await page.evaluate(() => {
              document.querySelector('button').dispatchEvent(new FocusEvent('focus', { bubbles: true }))
            })
            await tick(500)
            assert.equal(reads.length, 1, 'element focus must not trigger a recovery snapshot')
            assert.equal((await streams()).length, initialStreams)
            await fixtureAt(62).waitFor()
          } else {
            if (scenario === 'freeze') {
              await page.evaluate(() => document.dispatchEvent(new Event('freeze')))
              assert.equal((await streams()).filter(stream => !stream.closed).length, 0)
            }
            await page.evaluate(kind => {
              if (kind === 'foreground-hidden') {
                Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
              } else if (kind === 'foreground-offline') {
                Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
              }
              // Deliberately do not send visibilitychange or pageshow. This
              // is the foreground gap, not the already-covered hide/show path.
              if (kind === 'resume-no-marker') window.__holdFootyMarker = true
              if (kind === 'resume' || kind === 'resume-no-marker' || kind === 'freeze') document.dispatchEvent(new Event('resume'))
              else if (kind === 'foreground-burst') {
                document.dispatchEvent(new Event('resume'))
                window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
                window.dispatchEvent(new Event('online'))
                window.dispatchEvent(new FocusEvent('focus'))
              } else window.dispatchEvent(new FocusEvent('focus'))
            }, scenario)
            const failure = scenario === 'focus-retry' ? failedRead() : null
            await tick(300)
            if (['foreground-hidden', 'foreground-offline'].includes(scenario)) {
              assert.equal(reads.length, 1, 'hidden/offline foreground signals must not fetch')
              await fixtureAt(62).waitFor()
              await page.evaluate(() => {
                Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
                Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
                window.dispatchEvent(new FocusEvent('focus'))
              })
              await tick(300)
            }
            if (failure) {
              await failure
              await fixtureAt(62).waitFor()
              await tick(1000)
            }
            await fixtureAt(75).waitFor()
            assert.equal(reads.length, scenario === 'focus-retry' ? 3 : 2,
              'foreground must acquire one authoritative snapshot without a match update')
            const replacesStream = ['resume', 'resume-no-marker', 'freeze', 'foreground-burst'].includes(scenario)
            assert.equal((await streams()).length, initialStreams + (replacesStream ? 1 : 0),
              'only an actual resume/restore replaces SSE; focus retains the healthy stream')
          }
        } else if (scenario !== 'initial') {
          const failure = ['healthy-stream', 'backoff', 'new-signal', 'hidden', 'offline', 'unmount'].includes(scenario) ? failedRead() : null
          if (scenario === 'stale' || scenario === 'unmount-inflight') await page.evaluate(() => { window.__ignoreSnapshotAbort = true })
          await wake()
          if (failure) await failure
          assert.equal(reads.length, 2)
          assert.equal((await streams()).length, initialStreams + 1)
          await fixtureAt(62).waitFor()
        }

        if (scenario === 'healthy-stream') {
          await emit({ type: 'health', health: { overall: 'healthy' } })
          await emit({ type: 'heartbeat' })
          await emit({ type: 'fixture_status', fixtures: [{
            fixture_id: 1, presentation_state: 'playing', clock: { minute: 64, extra: null },
            status: { short: '2H', long: 'Second Half' }, display: 'clock',
          }] })
          await fixtureAt(64).waitFor()
          await tick(1000)
          await fixtureAt(75).waitFor()
          assert.equal(reads.length, 3, 'healthy transport and inline updates must not cancel full-window recovery')
        } else if (scenario === 'backoff') {
          for (const delay of [1000, 2000, 4000, 8000, 16000, 30000, 30000]) {
            const scheduled = await retry()
            assert.equal(scheduled.reason, `backoff-${delay}ms`)
            const now = await page.evaluate(() => Date.now())
            const before = reads.length
            const remaining = scheduled.at + delay - now
            assert.ok(remaining > 0)
            await tick(remaining - 1)
            assert.equal(reads.length, before, 'retry must respect its delay')
            const failure = before < 8 ? failedRead() : null
            await tick(1)
            if (failure) await failure
            else await fixtureAt(75).waitFor()
            assert.equal(reads.length, before + 1)
          }
          assert.equal((await streams()).length, initialStreams + 1, 'REST retries must not churn healthy SSE')
        } else if (scenario === 'new-signal') {
          await emit({ type: 'resync', reason: 'nats-reconnected' })
          await emit({ type: 'resync', reason: 'nats-reconnected' })
          await tick(249)
          assert.equal(reads.length, 2, 'new signals must coalesce rather than start overlapping reads')
          await tick(1)
          await fixtureAt(75).waitFor()
          assert.equal(reads.length, 3, 'new recovery signal must bring a delayed retry forward')
        } else if (scenario === 'hidden' || scenario === 'offline') {
          await page.evaluate(kind => {
            if (kind === 'hidden') {
              Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
              document.dispatchEvent(new Event('visibilitychange'))
            } else {
              Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
              window.dispatchEvent(new Event('offline'))
            }
          }, scenario)
          await tick(40_000)
          assert.equal(reads.length, 2, 'suspended retry must make no network request')
          assert.equal((await streams()).filter(stream => !stream.closed).length, 0)
          await page.evaluate(() => {
            Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
            Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
            document.dispatchEvent(new Event('visibilitychange'))
            window.dispatchEvent(new Event('online'))
          })
          await tick(300)
          await fixtureAt(75).waitFor()
          assert.equal(reads.length, 3, 'resume must retry promptly rather than retain an old backoff delay')
        } else if (scenario === 'stale') {
          await emit({ type: 'resync', reason: 'nats-reconnected' })
          await emit({ type: 'resync', reason: 'nats-reconnected' })
          await tick(500)
          assert.equal(reads.length, 2, 'new recovery signals must not overlap an in-flight read')
          assert.equal(await page.evaluate(() => window.__snapshotReads[1].aborted), true)
          held.get(2)()
          await page.waitForFunction(() => window.__snapshotReads[1].settled)
          await tick(300)
          assert.equal(reads.length, 3, 'superseded read must retain the newer recovery obligation')
          assert.equal(await fixtureAt(99).count(), 0, 'stale response must not commit')
          await fixtureAt(62).waitFor()
          await page.evaluate(() => { window.__ignoreSnapshotAbort = false })
          held.get(3)()
          await fixtureAt(75).waitFor()
        } else if (scenario === 'replay') {
          await emit({ type: 'fixture_status', fixtures: [{
            fixture_id: 1, presentation_state: 'playing', clock: { minute: 80, extra: null },
            status: { short: '2H', long: 'Second Half' }, display: 'clock',
          }] })
          await fixtureAt(80).waitFor()
          held.get(2)()
          await page.waitForFunction(() => window.__snapshotReads[1].settled)
          await tick(50)
          await fixtureAt(80).waitFor()
          assert.equal(reads.length, 2)
        } else if (scenario === 'timeout') {
          const failure = failedRead()
          await tick(15_000)
          await failure
          assert.equal(await page.evaluate(() => window.__snapshotReads[1].aborted), true)
          await tick(1000)
          await fixtureAt(75).waitFor()
          assert.equal(reads.length, 3)
          held.get(2)()
        } else if (scenario === 'unmount' || scenario === 'unmount-inflight') {
          await page.locator('.site-header button').first().click()
          await page.waitForURL(new URL('/', baseUrl).href)
          await tick(100)
          await select().waitFor({ state: 'detached' })
          if (scenario === 'unmount-inflight') {
            assert.equal(await page.evaluate(() => window.__snapshotReads[1].aborted), true)
            held.get(2)()
            await page.waitForFunction(() => window.__snapshotReads[1].settled)
          }
          await page.evaluate(() => {
            window.dispatchEvent(new FocusEvent('focus'))
            document.dispatchEvent(new Event('resume'))
          })
          await tick(40_000)
          assert.equal(reads.length, 2, 'route exit must not leave a retry or late-read recovery behind')
          assert.equal((await streams()).filter(stream => !stream.closed).length, 0)
        }

        const settledReads = reads.length
        await tick(40_000)
        assert.equal(reads.length, settledReads, 'successful recovery must stop retrying; there is no ongoing poll')
        if (!scenario.startsWith('unmount')) {
          assert.equal(page.url(), navUrl)
          await select().waitFor()
          await page.getByRole('button', { name: /Play clip 1/ }).waitFor()
          assert.equal((await streams()).filter(stream => !stream.closed).length, 1)
        }
        assert.deepEqual(errors, [])
        console.log(`PASS ${name} recovery ${scenario}`)
      } catch (error) {
        console.error(JSON.stringify({
          name, scenario, error: error.message, url: page.url(), reads, errors,
          text: (await page.locator('body').innerText().catch(() => '')).slice(0, 1600),
          diagnostics: await page.evaluate(() => window.__snapshotDiagnostics),
          lifecycle: await page.evaluate(() => window.__footyLifecycle),
          fetches: await page.evaluate(() => window.__snapshotReads), streams: await streams(),
        }))
        throw error
      } finally {
        for (const release of held.values()) release()
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
}
