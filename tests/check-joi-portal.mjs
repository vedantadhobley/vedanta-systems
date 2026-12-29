// Run with the browser test image on an isolated portal ingress bridge.
// Requires the synthetic Found Footy fixture, never a live site or real credentials.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const { chromium, webkit } = createRequire('/opt/browser/package.json')('playwright')
const origin = 'http://vedanta-systems:3000'
const legacyAPI = /^\/api\/(?:btop|spin-cycle|long-exposure|legal-tender|health)(?:[-/]|$)/i
const legacyFile = /^\/(?:photos|videos)(?:\/|$)|\.pdf$/i

for (const [name, engine, options] of [
  ['chromium', chromium, { viewport: { width: 1280, height: 900 } }],
  ['webkit-mobile', webkit, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
]) {
  const browser = await engine.launch({ headless: true })
  try {
    const page = await browser.newPage(options)
    page.setDefaultTimeout(12_000)
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    page.on('response', res => {
      const path = new URL(res.url()).pathname
      // The trial deliberately has no calendar credential or GitHub egress.
      if (path === '/api/github/contributions' && res.status() === 503) return
      if (res.status() >= 400) errors.push(path + ' HTTP ' + res.status())
    })
    // Observe native SSE messages. WebKit may not report a response
    // completion for a stream that stays open.
    await page.addInitScript(() => {
      // WebKit treats an internal Docker network without a default route
      // as offline even when nginx is reachable. Keep the bridge isolated
      // and provide only the OS connectivity hint. All requests stay real.
      if (!navigator.onLine) Object.defineProperty(navigator, 'onLine', { value: true })
      window.portalEvents = []
      window.EventSource = class ObservedEventSource extends window.EventSource {
        constructor(url, options) {
          super(url, options)
          this.addEventListener('message', event => {
            const data = JSON.parse(event.data)
            if (data.type === 'connected' || data.health?.overall === 'healthy') window.portalEvents.push(data.type)
          })
        }
      }
    })
    page.on('request', request => {
      const url = new URL(request.url())
      if (url.origin !== origin || legacyAPI.test(url.pathname) || legacyFile.test(url.pathname)) {
        errors.push('Unexpected request ' + url.origin + url.pathname)
      }
    })
    const button = name => page.getByRole('button', { name })
    const listing = async count => assert.equal(await page.locator('.portal-content button').count(), count)
    await page.goto(origin)
    await button(/^workspace\//).waitFor()
    await listing(1)
    await button(/^workspace\//).click()
    await button(/^found-footy\//).waitFor()
    await listing(2)
    await button(/^vedanta-systems\//).click()
    await page.getByRole('link', { name: /repository/i }).waitFor()
    assert.equal(new URL(page.url()).pathname, '/workspace/vedanta-systems')
    assert.doesNotMatch(await page.locator('body').innerText(), /(?:btop|\bluv\b|\bjoi\b)/i)
    await page.goBack()
    await button(/^found-footy\//).click()
    await page.waitForFunction(() => window.portalEvents.includes('connected') && window.portalEvents.includes('health'))
    await button(/Rehearsal Cup/).waitFor()
    await page.getByText('online', { exact: true }).first().waitFor()
    assert.equal(new URL(page.url()).pathname, '/workspace/found-footy')
    assert.deepEqual(errors, [])
    for (const path of ['/api/spin-cycle/health', '/api/long-exposure/latest', '/api/btop/nodes',
      '/api/btop-luv/health', '/api/found-footy/refresh/', '/api/found-footy/og', '/photos/', '/old.pdf']) {
      const response = await page.request.get(origin + path)
      assert.equal(response.status(), 404, path)
    }
    console.log(name + ': Workspace, project, fixture, live connection and retired route checks passed.')
  } finally {
    await browser.close()
  }
}
