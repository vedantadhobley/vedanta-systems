import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const { chromium, webkit } = createRequire('/opt/browser/package.json')('playwright')
const baseUrl = process.env.FOOTY_BROWSER_URL
if (!baseUrl) throw new Error('FOOTY_BROWSER_URL is required')

// Real frontend, SSE, and successful REST reads. Fail only this browser's
// snapshot requests; never interrupt a production service or mutate its data.
for (const [name, engine, options] of [
  ['chromium', chromium, { viewport: { width: 1280, height: 900 } }],
  ['webkit-mobile', webkit, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
]) {
  const browser = await engine.launch({ headless: true })
  const context = await browser.newContext({ ...options, timezoneId: 'America/New_York' })
  const page = await context.newPage()
  const errors = []
  let reads = 0
  let failuresRemaining = 0
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    window.__footyStreams = []
    window.__snapshotDiagnostics = []
    const debug = console.debug.bind(console)
    console.debug = (tag, entry, ...rest) => {
      if (tag === '[FootyLive]' && entry.stage === 'snapshot') window.__snapshotDiagnostics.push(entry)
      debug(tag, entry, ...rest)
    }
    const Native = window.EventSource
    window.EventSource = class extends Native {
      constructor(...args) {
        super(...args)
        if (new URL(this.url).pathname !== '/api/found-footy/stream') return
        this.record = { closed: false, markers: 0, heartbeats: 0, lastHeartbeatAt: null }
        window.__footyStreams.push(this.record)
        this.addEventListener('message', message => {
          const body = JSON.parse(message.data)
          if (body.type === 'connected') this.record.markers++
          if (body.type === 'heartbeat') {
            this.record.heartbeats++
            this.record.lastHeartbeatAt = Date.now()
          }
        })
      }
      close() {
        if (this.record) this.record.closed = true
        super.close()
      }
    }
  })
  await page.route('**/api/found-footy/fixtures*', async route => {
    if (new URL(route.request().url()).search) return route.continue()
    reads++
    // Five failures produce retries at 1/2/4/8/16 seconds. The real BFF's
    // 30-second heartbeat must arrive while recovery is still pending.
    if (failuresRemaining > 0) {
      failuresRemaining--
      await route.fulfill({
        status: 502, contentType: 'application/json',
        body: JSON.stringify({ error: 'browser-local recovery acceptance failure' }),
      })
    } else await route.continue()
  })
  try {
    const url = new URL(baseUrl)
    const selectedDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })
      .format(new Date(Date.now() - 86_400_000))
    url.searchParams.set('d', selectedDate)
    await page.goto(url.href, { waitUntil: 'load' })
    const bundle = new URL(await page.locator('script[type="module"][src]').first().getAttribute('src'), url).pathname
    if (process.env.FOOTY_EXPECTED_BUNDLE) assert.equal(bundle, process.env.FOOTY_EXPECTED_BUNDLE)
    await page.waitForFunction(() => window.__snapshotDiagnostics.some(entry => entry.outcome === 'applied'))
    await page.locator(`time[datetime="${selectedDate}"]`).waitFor()
    await page.waitForTimeout(500)
    const initialReads = reads
    const initialApplies = await page.evaluate(() => window.__snapshotDiagnostics.filter(entry => entry.outcome === 'applied').length)
    failuresRemaining = 5
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    assert.equal(await page.evaluate(() => window.__footyStreams.filter(stream => !stream.closed).length), 0)
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
      window.dispatchEvent(new Event('online'))
    })
    await page.waitForFunction(() => window.__snapshotDiagnostics.some(entry => entry.outcome === 'failed'))
    // Native initial pageshow can replace a startup connection. Count from
    // the first failed wake read, not from the beginning of page loading.
    const wakeStreamCount = await page.evaluate(() => window.__footyStreams.length)
    await page.waitForFunction(() => {
      const stream = window.__footyStreams.at(-1)
      return stream?.heartbeats > 0 && window.__snapshotDiagnostics.filter(entry => entry.outcome === 'failed').length >= 5
    }, null, { timeout: 50_000 })
    await page.waitForFunction(count => window.__snapshotDiagnostics.filter(entry => entry.outcome === 'applied').length === count + 1,
      initialApplies, { timeout: 20_000 })
    assert.equal(reads, initialReads + 6, 'failed recovery must retry despite healthy real SSE')
    const streams = await page.evaluate(() => window.__footyStreams)
    assert.equal(streams.length, wakeStreamCount, 'REST failure must not restart healthy SSE')
    assert.equal(streams.at(-1).markers, 1)
    assert.equal(streams.at(-1).closed, false)
    const recoveredAt = await page.evaluate(() => window.__snapshotDiagnostics.filter(entry => entry.outcome === 'applied').at(-1).at)
    assert.ok(streams.at(-1).lastHeartbeatAt <= recoveredAt, 'real heartbeat must arrive before recovery completes')
    await page.waitForTimeout(35_000)
    assert.equal(reads, initialReads + 6, 'successful recovery must stop retrying')
    assert.equal(await page.evaluate(() => window.__footyStreams.length), wakeStreamCount)
    assert.equal(page.url(), url.href)
    await page.locator(`time[datetime="${selectedDate}"]`).waitFor()
    assert.deepEqual(errors, [])
    console.log(`PASS ${name} live SSE/REST recovery ${bundle}`)
  } catch (error) {
    console.error(JSON.stringify({ name, error: error.message, reads, errors,
      diagnostics: await page.evaluate(() => window.__snapshotDiagnostics),
      streams: await page.evaluate(() => window.__footyStreams),
    }))
    throw error
  } finally {
    await browser.close()
  }
}
console.log('FOUND_FOOTY_LIVE_RECOVERY_ACCEPTANCE_PASS')
