// Run on the existing dev app (no frontend/BFF creation):
// docker compose -f docker-compose.found-footy-browser-test.yml run --rm --no-deps \
//   --entrypoint node browsers /app/tests/portal-scope.mjs
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fixtures } from './found-footy-connectivity/calendar.mjs'

const { chromium, webkit } = createRequire('/opt/browser/package.json')('playwright')
const baseUrl = new URL(process.env.PORTAL_BROWSER_URL || 'http://vedanta-systems-dev.luv')
const retiredApi = /^\/api\/(?:spin-cycle|long-exposure)(?:\/|$)/
const retiredAsset = /(?:spin-cycle-browser|long-exposure-browser|SpinCycleStreamContext|resume-viewer|react[-_]pdf|pdfjs|\.pdf(?:$|\?))/i

for (const [name, engine, options] of [
  ['chromium', chromium, { viewport: { width: 1280, height: 900 } }],
  ['webkit-mobile', webkit, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
]) {
  const browser = await engine.launch({ headless: true })
  const page = await browser.newPage(options)
  const errors = []
  const retiredRequests = []
  const snapshotRoutes = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const url = new URL(request.url())
    if (retiredApi.test(url.pathname) || retiredAsset.test(url.pathname + url.search)) {
      retiredRequests.push(url.pathname)
    }
  })
  // Keep the real dev app and route lifecycle; control only its read transports.
  await page.addInitScript(() => {
    window.__portalStreams = []
    const nativeFetch = window.fetch.bind(window)
    window.fetch = (url, options) => new URL(url, location.href).pathname === '/api/github/contributions'
      ? Promise.resolve(new Response(JSON.stringify({ contributions: [] }), { headers: { 'Content-Type': 'application/json' } }))
      : nativeFetch(url, options)
    const Native = window.EventSource
    const fullFrame = { t: 'f', c: Array.from({ length: 132 * 43 }, () => [' ', null, null, 0]) }
    window.EventSource = class {
      constructor(url, options) {
        this.path = new URL(url, location.href).pathname
        if (!/^\/api\/(?:found-footy|btop\/(?:luv|joi))\/stream$/.test(this.path)) return new Native(url, options)
        this.closed = false
        window.__portalStreams.push(this)
        const footy = this.path === '/api/found-footy/stream'
        setTimeout(() => {
          if (this.closed) return
          this.onopen?.()
          this.onmessage?.({ data: JSON.stringify(footy ? { type: 'connected' } : fullFrame) })
        }, 0)
        this.timer = setInterval(() => {
          if (!this.closed) this.onmessage?.({ data: JSON.stringify(footy ? { type: 'heartbeat' } : { t: 'd', d: [] }) })
        }, 1000)
      }
      close() { this.closed = true; clearInterval(this.timer) }
    }
  })
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/found-footy/fixtures') {
      snapshotRoutes.push(new URL(page.url()).pathname)
      const now = new Date().toISOString()
      return route.fulfill({ json: { fixtures: [{ ...fixtures[0], kickoff: now, last_activity_at: now, events: [] }] } })
    }
    // A regression must not start retired project work on the live BFF.
    if (retiredApi.test(path)) return route.fulfill({ status: 410, json: {} })
    return route.continue()
  })
  const activeStreams = () => page.evaluate(() => window.__portalStreams.filter(stream => !stream.closed).map(stream => stream.path).sort())
  const waitStreams = expected => page.waitForFunction(expected => {
    const active = window.__portalStreams.filter(stream => !stream.closed).map(stream => stream.path).sort()
    return JSON.stringify(active) === JSON.stringify(expected)
  }, [...expected].sort())
  const listing = async names => {
    await page.getByRole('button', { name: `${names[0]}/`, exact: names[0] === 'workspace' }).waitFor()
    const buttons = page.locator('.portal-content').getByRole('button')
    assert.equal(await buttons.count(), names.length)
    for (const item of names) assert.equal(await buttons.filter({ hasText: `${item}/` }).count(), 1)
    assert.doesNotMatch(await page.locator('body').innerText(), /(?:about\/|spin-cycle|long-exposure)/i)
  }
  const workspace = () => page.getByRole('navigation', { name: 'breadcrumb' }).getByText('workspace', { exact: true }).click()
  try {
    // Direct entry must replace the retired history entry and drop old query/hash.
    for (const [retired, target] of [
      ['/about', '/'], ['/about/old-resume', '/'],
      ['/workspace/spin-cycle', '/workspace'], ['/workspace/spin-cycle/old-item', '/workspace'],
      ['/workspace/long-exposure', '/workspace'], ['/workspace/long-exposure/old-day', '/workspace'],
    ]) {
      const previous = '/?portal-scope=before-redirect'
      await page.goto(new URL(previous, baseUrl).href, { waitUntil: 'load' })
      await listing(['workspace'])
      await page.goto(new URL(`${retired}?legacy=1#retired`, baseUrl).href, { waitUntil: 'load' })
      await page.waitForURL(new URL(target, baseUrl).href)
      await listing(target === '/' ? ['workspace'] : ['vedanta-systems', 'found-footy'])
      assert.deepEqual(await activeStreams(), [], 'redirect targets must not start project streams')
      await page.goBack({ waitUntil: 'load' })
      await page.waitForURL(new URL(previous, baseUrl).href)
    }

    await page.goto(baseUrl.href, { waitUntil: 'load' })
    await listing(['workspace'])
    await page.getByRole('button', { name: 'workspace/', exact: true }).click()
    await page.waitForURL('**/workspace')
    await listing(['vedanta-systems', 'found-footy'])
    assert.equal(snapshotRoutes.length, 0, 'home, workspace, and retired entries must not fetch Found Footy')
    assert.deepEqual(await activeStreams(), [])

    await page.getByRole('button', { name: /^found-footy\// }).click()
    await page.getByRole('button', { name: /La Liga/ }).waitFor({ timeout: 20_000 })
    await waitStreams(['/api/found-footy/stream'])
    assert.ok(snapshotRoutes.length > 0, 'Found Footy must fetch its snapshot on entry')
    await workspace()
    await listing(['vedanta-systems', 'found-footy'])
    await waitStreams([])
    const snapshotsAfterExit = snapshotRoutes.length

    await page.getByRole('button', { name: /^vedanta-systems\// }).click()
    await waitStreams(['/api/btop/luv/stream', '/api/btop/joi/stream'])
    for (const node of ['luv', 'joi']) await page.getByRole('status', { name: `${node}: live`, exact: true }).waitFor()
    await workspace()
    await listing(['vedanta-systems', 'found-footy'])
    await waitStreams([])
    await page.getByRole('button', { name: 'vedanta.systems', exact: true }).click()
    await listing(['workspace'])
    await page.waitForTimeout(500)
    assert.deepEqual(await activeStreams(), [], 'route exit must close all project streams')
    assert.equal(snapshotRoutes.length, snapshotsAfterExit, 'Found Footy must stop snapshot work on exit')
    assert.ok(snapshotRoutes.every(path => path === '/workspace/found-footy'))
    assert.deepEqual(retiredRequests, [], 'retired API, browser/provider, and PDF assets must never load')
    assert.deepEqual(errors, [])
    console.log(`PASS ${name}: offerings, replace redirects, route-owned transports, no retired requests`)
  } catch (error) {
    console.error(JSON.stringify({ name, error: error.message, url: page.url(), errors, retiredRequests, snapshotRoutes,
      streams: await activeStreams().catch(() => null), text: (await page.locator('body').innerText().catch(() => '')).slice(0, 1500) }))
    throw error
  } finally {
    await browser.close()
  }
}
console.log('PORTAL_SCOPE_ACCEPTANCE_PASS')
