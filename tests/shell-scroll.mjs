import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fixtures as calendarFixtures } from './found-footy-connectivity/calendar.mjs'

const { chromium, webkit } = createRequire('/opt/browser/package.json')('playwright')
const baseUrl = process.env.SHELL_BROWSER_URL ?? process.env.FOOTY_BROWSER_URL
if (!baseUrl) throw new Error('SHELL_BROWSER_URL or FOOTY_BROWSER_URL is required')

const date = '2026-10-05'
const tolerance = 1.5
const seed = calendarFixtures[0]
const fixtures = Array.from({ length: 40 }, (_, index) => ({
  ...seed, id: 500 + index, kickoff: `${date}T20:00:00Z`,
  presentation_state: 'finished', display: 'status',
  status: { short: 'FT', long: 'Full Time' }, clock: { minute: null, extra: null },
  home: { ...seed.home, id: 1000 + index * 2, name: `Shell Home ${index + 1}` },
  away: { ...seed.away, id: 1001 + index * 2, name: `Shell Away ${index + 1}` },
  last_activity_at: `${date}T22:00:00Z`, events: [],
}))
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= tolerance,
  `${label}: expected ${expected}, got ${actual}`)
const frames = (page, count = 4) => page.evaluate(count => new Promise(resolve => {
  const next = () => --count <= 0 ? resolve() : requestAnimationFrame(next)
  requestAnimationFrame(next)
}), count)
const measure = page => page.evaluate(() => window.__measureShell())
const activate = locator => locator.evaluate(element => element.click())

function checkGeometry(geometry, profile, { short = false } = {}) {
  assert.equal(geometry.profile, profile, 'the selected profile remains mounted')
  near(geometry.navBottom, geometry.innerHeight, 'navigation ends at the viewport bottom')
  assert.ok(!geometry.navInsideOwner, 'navigation is outside the content surface')
  assert.ok(geometry.documentWidth <= geometry.innerWidth + tolerance, 'no outer horizontal overflow')
  if (profile === 'contained') {
    near(geometry.viewportTop, 0, 'contained surface starts at viewport top')
    near(geometry.viewportBottom, geometry.navTop, 'scrollbar track ends exactly above navigation')
    near(geometry.documentScrollTop, 0, 'outer document remains at its origin')
    assert.ok(geometry.documentHeight <= geometry.documentClientHeight + tolerance,
      `no outer document vertical overflow: ${JSON.stringify(geometry)}`)
    assert.equal(geometry.overflowY, 'auto', 'the content element owns native overflow')
    assert.equal(geometry.rootOverflowY, 'hidden', 'the document cannot act as a second scroll owner')
    assert.equal(geometry.bodyOverflowY, 'hidden', 'the body cannot act as a second scroll owner')
    assert.equal(geometry.rootOverscrollY, 'none', 'the viewport cannot bounce behind the contained surface')
    assert.equal(geometry.ownerOverscrollY, 'none', 'short content and boundaries cannot chain or bounce')
  } else {
    assert.notEqual(geometry.rootOverflowY, 'hidden', 'document profile keeps native root scrolling')
  }
  if (short) {
    near(geometry.scrollTop, 0, 'short route resets the active owner')
    assert.ok(geometry.scrollHeight <= geometry.clientHeight + tolerance,
      `short route has no false overflow: ${JSON.stringify(geometry)}`)
  }
}

async function run({ name, engine, options, profile, override }) {
  // Chromium's headless defaults hide native scrollbars. Keep them enabled
  // here so scrollbar drag tests exercise browser chrome, not a fake control.
  const browser = await engine.launch({ headless: true,
    ...(engine === chromium ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {}),
  })
  const context = await browser.newContext({ ...options, timezoneId: 'America/New_York' })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  const errors = []
  const evidence = []
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.setFixedTime(new Date(`${date}T16:00:00Z`))
  await page.addInitScript(() => {
    const Native = window.EventSource
    const fullFrame = { t: 'f', c: Array.from({ length: 132 * 43 }, () => [' ', null, null, 0]) }
    window.EventSource = class {
      constructor(url, options) {
        const path = new URL(url, location.href).pathname
        if (!/^\/api\/(?:found-footy|btop\/(?:luv|joi))\/stream$/.test(path)) return new Native(url, options)
        const footy = path === '/api/found-footy/stream'
        this.closed = false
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
    window.__shellOwner = () => {
      const surface = document.querySelector('[data-shell-scroll-profile]')
      return surface?.dataset.shellScrollProfile === 'contained' ? surface : document.scrollingElement
    }
    window.__measureShell = () => {
      const surface = document.querySelector('[data-shell-scroll-profile]')
      const owner = window.__shellOwner()
      const root = document.scrollingElement
      const nav = document.querySelector('.site-bottom-nav')
      const header = document.querySelector('.site-header')
      if (!surface || !nav || !header) return null
      const rect = owner.getBoundingClientRect()
      const navRect = nav.getBoundingClientRect()
      const headerRect = header.getBoundingClientRect()
      const contained = owner !== root
      const viewportTop = contained ? rect.top : 0
      return {
        profile: surface.dataset.shellScrollProfile,
        scrollTop: owner.scrollTop, scrollHeight: owner.scrollHeight, clientHeight: owner.clientHeight,
        viewportTop, viewportBottom: viewportTop + owner.clientHeight,
        viewportRight: contained ? rect.right : innerWidth,
        gutterWidth: contained ? owner.offsetWidth - owner.clientWidth : innerWidth - root.clientWidth,
        overflowY: getComputedStyle(owner).overflowY,
        rootOverflowY: getComputedStyle(document.documentElement).overflowY,
        bodyOverflowY: getComputedStyle(document.body).overflowY,
        rootOverscrollY: getComputedStyle(document.documentElement).overscrollBehaviorY,
        ownerOverscrollY: getComputedStyle(owner).overscrollBehaviorY,
        navTop: navRect.top, navBottom: navRect.bottom, navInsideOwner: surface.contains(nav),
        headerTop: headerRect.top, headerBottom: headerRect.bottom,
        documentScrollTop: root.scrollTop, documentHeight: root.scrollHeight,
        documentClientHeight: root.clientHeight, documentWidth: root.scrollWidth,
        innerHeight, innerWidth,
        finePointer: matchMedia('(hover: hover) and (pointer: fine)').matches,
      }
    }
  })
  await page.route('**/api/github/contributions*', route => route.fulfill({ json: { contributions: [] } }))
  await page.route('**/api/found-footy/fixtures*', route => route.fulfill({ json: { fixtures } }))
  const url = path => {
    const target = new URL(path, baseUrl)
    if (override) target.searchParams.set('scrollProfile', override)
    return target.href
  }
  const check = async (operation, short = false) => {
    await frames(page)
    const geometry = await measure(page)
    checkGeometry(geometry, profile, { short })
    evidence.push({ operation, ...geometry })
    return geometry
  }
  const waitTop = () => page.waitForFunction(() => window.__shellOwner().scrollTop <= 1)
  try {
    await page.goto(url('/'), { waitUntil: 'load' })
    await page.getByRole('button', { name: 'workspace/', exact: true }).waitFor()
    const home = await check('cold-home', true)
    assert.equal(home.finePointer, engine === chromium, 'profile test has the intended input capability')
    await page.getByRole('button', { name: 'workspace/', exact: true }).click()
    await page.waitForURL(new URL('/workspace', baseUrl).href)
    await page.getByRole('button', { name: /^found-footy\// }).waitFor()
    await check('home-to-workspace', true)

    await page.goto(url('/workspace'), { waitUntil: 'load' })
    await page.getByRole('button', { name: /^found-footy\// }).waitFor()
    await check('cold-workspace', true)
    await page.getByRole('button', { name: /^found-footy\// }).click()
    await page.getByRole('button', { name: /Spain - La Liga/ }).waitFor({ timeout: 20_000 })
    assert.equal(new URL(page.url()).searchParams.has('scrollProfile'), false,
      'SPA navigation drops the dev query while retaining its mounted profile')
    await page.getByRole('button', { name: /Spain - La Liga/ }).click()
    await page.getByRole('button', { name: /Shell Home 40/ }).waitFor()
    const start = await check('long-found-footy')
    assert.ok(start.scrollHeight - start.clientHeight > 1000, 'real fixture rows create long content')

    if (engine === chromium) {
      await page.mouse.move(Math.min(300, options.viewport.width / 2), Math.min(350, start.clientHeight / 2))
      for (const delta of [48, 320]) {
        const before = await measure(page)
        await page.mouse.wheel(0, delta)
        await page.waitForFunction(top => window.__shellOwner().scrollTop > top + 10, before.scrollTop)
        const after = await check(`wheel-${delta}`)
        near(after.navTop, start.navTop, 'navigation stays stationary during wheel scrolling')
        near(after.headerTop, start.headerTop - after.scrollTop, 'header scrolls inside the content owner')
      }
      // A normal content click gives the browser its native keyboard scroll
      // target. Do not synthesize key handlers or add focusability to the app.
      await page.locator('[data-shell-scroll-profile]').click({ position: { x: 8, y: 100 } })
      const beforePageDown = await measure(page)
      await page.keyboard.press('PageDown')
      await page.waitForFunction(top => window.__shellOwner().scrollTop > top + 100, beforePageDown.scrollTop)
      await check('keyboard-pagedown')
      await page.keyboard.press('End')
      await page.waitForFunction(() => {
        const owner = window.__shellOwner()
        return Math.abs(owner.scrollTop - (owner.scrollHeight - owner.clientHeight)) <= 1
      })
      const end = await check('keyboard-end')
      assert.ok(end.headerBottom < end.viewportTop, 'the top header scrolls entirely away')
      near(end.navTop, start.navTop, 'navigation stays stationary at the end')
      await page.keyboard.press('Home')
      await waitTop()
      const top = await check('keyboard-home')
      if (top.gutterWidth > 0) {
        const x = top.viewportRight - top.gutterWidth / 2
        await page.mouse.move(x, top.viewportTop + 12)
        await page.mouse.down()
        await page.mouse.move(x, top.viewportTop + top.clientHeight * 0.55, { steps: 8 })
        await page.mouse.up()
        await page.waitForFunction(() => window.__shellOwner().scrollTop > 100)
        await check('native-scrollbar-drag')
      } else {
        evidence.push({ operation: 'native-scrollbar-drag', skipped: 'browser exposes no scrollbar gutter' })
      }
    } else {
      // Playwright cannot deliver wheel input to mobile WebKit. This verifies
      // owner geometry only, not physical touch or mobile keyboard behavior.
      await page.evaluate(() => window.__shellOwner().scrollTo({ top: 700, behavior: 'instant' }))
      const scrolled = await check('mobile-owner-scroll')
      near(scrolled.headerTop, start.headerTop - scrolled.scrollTop, 'mobile preview header follows its owner')
      near(scrolled.navTop, start.navTop, 'mobile preview navigation stays stationary')
    }

    await page.getByRole('button', { name: 'Scroll to top', exact: true }).click()
    await waitTop()
    await check('navigation-scroll-to-top')
    await page.evaluate(() => window.__shellOwner().scrollTo({ top: 600, behavior: 'instant' }))
    const resizedViewport = {
      width: options.viewport.width < 768 ? 1024 : 540,
      height: options.viewport.height - 100,
    }
    await page.setViewportSize(resizedViewport)
    await check('resize-across-width-breakpoint')
    await page.setViewportSize(options.viewport)
    await check('restore-viewport')

    // Use the fixed breadcrumb, not an offscreen header that Playwright would
    // first scroll into view. Route replacement itself must clear old extent.
    await page.getByRole('navigation', { name: 'breadcrumb' }).getByText('workspace', { exact: true }).click()
    await page.waitForURL(new URL('/workspace', baseUrl).href)
    await page.getByRole('button', { name: /^found-footy\// }).waitFor()
    await check('long-route-to-workspace', true)
    await activate(page.getByRole('button', { name: 'vedanta.systems', exact: true }))
    await page.waitForURL(new URL('/', baseUrl).href)
    await page.getByRole('button', { name: 'workspace/', exact: true }).waitFor()
    await check('workspace-to-home', true)
    if (name === 'chromium-default') {
      await page.getByRole('button', { name: 'workspace/', exact: true }).click()
      await page.getByRole('button', { name: /^vedanta-systems\// }).click()
      for (const node of ['luv', 'joi']) await page.getByRole('status', { name: `${node}: live`, exact: true }).waitFor()
      await page.evaluate(() => window.__shellOwner().scrollTo({ top: 200, behavior: 'instant' }))
      const beforeHistory = await check('btop-before-history')
      near(beforeHistory.scrollTop, 200, 'controlled btop content supports the history offset')
      await page.getByRole('navigation', { name: 'breadcrumb' }).getByText('workspace', { exact: true }).click()
      await page.waitForURL(new URL('/workspace', baseUrl).href)
      await check('btop-to-workspace', true)
      await page.goBack()
      await page.waitForURL(new URL('/workspace/vedanta-systems', baseUrl).href)
      for (const node of ['luv', 'joi']) await page.getByRole('status', { name: `${node}: live`, exact: true }).waitFor()
      const restored = await check('btop-history-back')
      near(restored.scrollTop, beforeHistory.scrollTop, 'cross-path Back restores the btop offset')
      await page.goForward()
      await page.waitForURL(new URL('/workspace', baseUrl).href)
      await check('btop-history-forward', true)
      await page.goBack()
      await page.waitForURL(new URL('/workspace/vedanta-systems', baseUrl).href)
      for (const node of ['luv', 'joi']) await page.getByRole('status', { name: `${node}: live`, exact: true }).waitFor()
      const restoredAgain = await check('btop-history-back-again')
      near(restoredAgain.scrollTop, beforeHistory.scrollTop, 'repeated Back restores the same btop offset')
    }
    assert.deepEqual(errors, [])
    console.log(`PASS ${name}: ${profile}, cold short routes, long content, ${engine === chromium ? 'native scrolling' : 'owner geometry'}, navigation boundary, resize, route reset`)
    console.log(JSON.stringify({ name, evidence: evidence.map(({ operation, scrollTop, viewportBottom, navTop, gutterWidth, skipped }) =>
      ({ operation, scrollTop, viewportBottom, navTop, gutterWidth, skipped })) }))
  } catch (error) {
    console.error(JSON.stringify({ name, profile, error: error.message, url: page.url(), errors, evidence,
      geometry: await measure(page).catch(() => null),
      text: (await page.locator('body').innerText().catch(() => '')).slice(0, 1500) }))
    throw error
  } finally {
    await context.close()
    await browser.close()
  }
}

for (const test of [
  { name: 'chromium-default', engine: chromium, options: { viewport: { width: 1280, height: 900 } }, profile: 'contained' },
  { name: 'chromium-narrow-default', engine: chromium, options: { viewport: { width: 390, height: 844 } }, profile: 'contained' },
  { name: 'chromium-document', engine: chromium, options: { viewport: { width: 1280, height: 900 } }, profile: 'document', override: 'document' },
  { name: 'webkit-mobile-default', engine: webkit, options: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, profile: 'document' },
  { name: 'webkit-mobile-wide-default', engine: webkit, options: { viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true }, profile: 'document' },
  { name: 'webkit-mobile-contained', engine: webkit, options: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, profile: 'contained', override: 'contained' },
]) {
  if (process.env.SHELL_CASE && !process.env.SHELL_CASE.split(',').includes(test.name)) continue
  await run(test)
}
console.log('SHELL_SCROLL_ACCEPTANCE_PASS')
