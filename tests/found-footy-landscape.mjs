// Uses the normal dev frontend and bundled media; no test route or server.
// docker compose -f docker-compose.found-footy-browser-test.yml run --rm --no-deps \
//   -v <task-temporary-directory>:/var/tmp \
//   -e FOOTY_BROWSER_URL=http://vedanta-systems-dev.luv/workspace/found-footy \
//   --entrypoint node browsers /app/tests/found-footy-landscape.mjs
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fixtures } from './found-footy-connectivity/calendar.mjs'

const { chromium, webkit } = createRequire('/opt/browser/package.json')('playwright')
const baseUrl = process.env.FOOTY_BROWSER_URL
if (!baseUrl) throw new Error('FOOTY_BROWSER_URL is required')
const media = await readFile(new URL('../public/videos/moon.mp4', import.meta.url))
const day = '2026-10-05'
const portrait = { width: 390, height: 844 }
const landscape = { width: 844, height: 390 }
const shortLandscape = { width: 812, height: 280 }
const frames = page => page.evaluate(() => new Promise(resolve => {
  requestAnimationFrame(() => requestAnimationFrame(resolve))
}))
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= 1.5,
  `${label}: expected ${expected}, got ${actual}`)

function fixture(longCaption) {
  const source = fixtures[0]
  return {
    ...source,
    home: { ...source.home, name: longCaption ? 'A very long home team name with multiple descriptive words' : 'Late Home' },
    away: { ...source.away, name: longCaption ? 'Another exceptionally long away team name for bounded captions' : 'Away' },
    events: [{
      ...source.events[0],
      player: { id: 10, name: longCaption ? 'A player with an exceptionally long displayed full name' : 'Test Scorer' },
      assist: longCaption ? { id: 11, name: 'An assisting player whose full name also spans several words' } : null,
    }],
  }
}

async function prepare(page, current, state, bytes, counts) {
  await page.clock.setFixedTime(new Date(`${day}T22:00:00Z`))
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
        this.timer = setInterval(() => {
          if (!this.closed) this.onmessage?.({ data: JSON.stringify({ type: 'heartbeat' }) })
        }, 1000)
      }
      close() { this.closed = true; clearInterval(this.timer) }
    }
    window.__footyOwner = () => document.querySelector('[data-shell-scroll-profile="contained"]') ?? document.scrollingElement
  })
  await page.route('**/api/github/contributions*', route => route.fulfill({ json: { contributions: [] } }))
  await page.route('**/api/found-footy/fixtures*', route => {
    counts.snapshots++
    return route.fulfill({ json: { fixtures: [current, ...Array.from({ length: 25 }, (_, index) => ({
      ...current, id: index + 100, events: [],
      home: { ...current.home, id: index + 100, name: `Other Home ${index}` },
    }))] } })
  })
  await page.route('**/api/found-footy/event/**', route => {
    counts.targets++
    return route.fulfill({ json: {
      found: true, eventId: current.events[0].id, fixture: current,
      kickoff: current.kickoff, date: day, media: { share_id: 's_test', state },
    } })
  })
  await page.route('**/api/found-footy/video/**', route => {
    const range = route.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/)
    const start = range ? Number(range[1]) : 0
    const end = range && range[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1
    return route.fulfill({
      status: range ? 206 : 200, contentType: 'video/mp4', body: bytes.subarray(start, end + 1),
      headers: { 'accept-ranges': 'bytes', 'content-length': String(end - start + 1),
        ...(range ? { 'content-range': `bytes ${start}-${end}/${bytes.length}` } : {}) },
    })
  })
}

async function geometry(page, label) {
  await frames(page)
  const result = await page.evaluate(() => {
    const box = element => {
      const rect = element.getBoundingClientRect()
      return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height }
    }
    const overlay = document.querySelector('.footy-video-overlay')
    const panel = document.querySelector('.footy-video-panel')
    const stage = document.querySelector('.footy-video-stage')
    const style = getComputedStyle(overlay)
    const video = document.querySelector('video')
    return {
      viewport: { width: innerWidth, height: innerHeight }, panel: box(panel), stage: box(stage),
      header: box(document.querySelector('.footy-video-header')),
      padding: { top: parseFloat(style.paddingTop), right: parseFloat(style.paddingRight),
        bottom: parseFloat(style.paddingBottom), left: parseFloat(style.paddingLeft) },
      actions: [...panel.querySelectorAll('.footy-video-action, .footy-video-unmute')].map(button => ({
        name: button.getAttribute('aria-label'), ...box(button),
      })),
      metadata: [...panel.querySelectorAll('.footy-video-title, .footy-video-subtitle')].map(element => ({
        fullText: element.textContent, title: element.title, clamp: getComputedStyle(element).webkitLineClamp,
      })),
      video: video ? { ...box(video), fit: getComputedStyle(video).objectFit,
        intrinsicWidth: video.videoWidth, intrinsicHeight: video.videoHeight } : null,
    }
  })
  const { panel, stage, header, viewport, padding } = result
  assert.ok(panel.left >= padding.left - 1.5 && panel.right <= viewport.width - padding.right + 1.5, `${label}: horizontal safe area`)
  assert.ok(panel.top >= padding.top - 1.5 && panel.bottom <= viewport.height - padding.bottom + 1.5,
    `${label}: panel fits the dynamic viewport: ${JSON.stringify(result)}`)
  assert.ok(stage.top >= header.bottom && stage.height > 44, `${label}: header leaves a usable media surface`)
  for (const action of result.actions) {
    assert.ok(action.width >= 44 && action.height >= 44, `${label}: ${action.name} retains a 44px target`)
    assert.ok(action.top >= panel.top && action.bottom <= panel.bottom + 1.5 &&
      action.left >= panel.left && action.right <= panel.right + 1.5, `${label}: ${action.name} is not clipped`)
  }
  for (const metadata of result.metadata) {
    assert.equal(metadata.title, metadata.fullText, `${label}: unclipped metadata remains available in full`)
    assert.equal(metadata.clamp, viewport.height <= 480 ? '1' : '2')
  }
  if (result.video) {
    near(result.video.top, stage.top + 1, `${label}: video starts inside the stage border`)
    near(result.video.bottom, stage.bottom - 1, `${label}: video ends inside the stage border`)
    assert.equal(result.video.fit, 'contain', `${label}: no picture cropping`)
  }
  return result
}

async function checkPlayer(browser, name, touch, longCaption) {
  const context = await browser.newContext({ viewport: portrait, isMobile: touch, hasTouch: touch, timezoneId: 'America/New_York' })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  const errors = []
  const counts = { snapshots: 0, targets: 0 }
  page.on('pageerror', error => errors.push(error.message))
  const current = fixture(longCaption)
  const url = new URL(baseUrl)
  url.search = ''
  if (longCaption) {
    url.searchParams.set('v', current.events[0].id)
    url.searchParams.set('s', 's_test')
  }
  await prepare(page, current, 'available', media, counts)
  try {
    await page.goto(url.href, { waitUntil: 'domcontentloaded' })
    if (!longCaption) {
      await page.getByRole('button', { name: /La Liga/ }).click()
      await page.getByRole('button', { name: /Late Home/ }).click()
      await page.getByRole('button', { name: /Test Scorer/ }).click()
      await page.getByRole('button', { name: /Play clip 1/ }).scrollIntoViewIfNeeded()
    }
    const sourceScroll = await page.evaluate(() => window.__footyOwner().scrollTop)
    if (!longCaption) await page.getByRole('button', { name: /Play clip 1/ }).click()
    await page.waitForFunction(() => {
      const video = document.querySelector('video')
      return video?.readyState >= 2 && !video.paused && video.currentTime > 0.1
    })
    const initial = await page.evaluate(() => {
      const video = document.querySelector('video')
      window.__footyVideo = video
      return { url: location.href, history: history.state, historyLength: history.length,
        time: video.currentTime, controls: video.controls, muted: video.muted,
        streams: window.__footyStreams.length, source: video.currentSrc }
    })
    assert.equal(initial.controls, false, 'controls start hidden')
    assert.equal(initial.muted, true, 'clips start muted')
    const originalGeometry = await geometry(page, `${name}/${longCaption ? 'long/shared' : 'short/local'}/portrait`)
    assert.ok(originalGeometry.video.intrinsicWidth > 0 && originalGeometry.video.intrinsicHeight > 0, 'real media metadata is decoded')

    for (const size of [landscape, shortLandscape]) {
      await page.setViewportSize(size)
      await geometry(page, `${name}/${size.width}x${size.height}`)
      if (process.env.FOOTY_SCREENSHOT_DIR && name === 'chromium' && longCaption && size === shortLandscape) {
        await page.screenshot({ path: `${process.env.FOOTY_SCREENSHOT_DIR}/footy-landscape-long-caption.png` })
      }
      assert.equal(await page.evaluate(() => document.querySelector('video') === window.__footyVideo), true,
        'rotation retains the same media element')
    }
    // Simulate shell-provided insets. This verifies token consumption, not a
    // physical iPhone's actual notch or browser-bar behavior.
    await page.evaluate(() => {
      for (const [side, value] of Object.entries({ top: 9, right: 31, bottom: 21, left: 44 })) {
        document.documentElement.style.setProperty(`--shell-safe-${side}`, `${value}px`)
      }
    })
    await geometry(page, `${name}/short-safe-area`)
    await page.getByRole('button', { name: 'Unmute video' }).click()
    assert.equal(await page.locator('video').evaluate(video => video.muted), false, 'unmute remains usable in short landscape')
    assert.equal(await page.getByRole('button', { name: 'Unmute video' }).count(), 0)
    await page.waitForFunction(time => document.querySelector('video').currentTime > time + 0.1, initial.time)
    await page.locator('video').dispatchEvent('pointermove', { pointerType: 'touch' })
    assert.equal(await page.locator('video').evaluate(video => video.controls), false, 'touch movement does not reveal controls')
    if (touch) await page.locator('video').tap()
    else {
      const box = await page.locator('video').boundingBox()
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    }
    assert.equal(await page.locator('video').evaluate(video => video.controls), true, 'deliberate tap or mouse movement reveals native controls')
    await page.locator('video').evaluate(video => { video.pause(); video.muted = true })
    const pausedTime = await page.locator('video').evaluate(video => video.currentTime)
    await geometry(page, `${name}/native-controls`)
    const overlayPosition = await page.getByRole('button', { name: 'Unmute video' }).evaluate(button => {
      const stage = button.closest('.footy-video-stage').getBoundingClientRect()
      const rect = button.getBoundingClientRect()
      return { top: rect.top, stageTop: stage.top }
    })
    assert.ok(overlayPosition.top < overlayPosition.stageTop + 12, 'custom unmute leaves the native bottom transport strip unobstructed')
    await page.evaluate(() => {
      for (const side of ['top', 'right', 'bottom', 'left']) document.documentElement.style.removeProperty(`--shell-safe-${side}`)
    })
    for (const size of [landscape, portrait]) {
      await page.setViewportSize(size)
      await geometry(page, `${name}/paused-${size.width}x${size.height}`)
      const state = await page.locator('video').evaluate(video => ({
        same: video === window.__footyVideo, time: video.currentTime, paused: video.paused,
        source: video.currentSrc, controls: video.controls,
      }))
      assert.equal(state.same, true)
      assert.equal(state.paused, true, 'rotation cannot restart deliberate pause')
      assert.equal(state.controls, true)
      assert.equal(state.source, initial.source)
      assert.ok(Math.abs(state.time - pausedTime) < 0.05, 'rotation preserves the paused timeline')
    }
    assert.deepEqual(await page.evaluate(() => ({ url: location.href, history: history.state,
      historyLength: history.length, streams: window.__footyStreams.length })),
    { url: initial.url, history: initial.history, historyLength: initial.historyLength, streams: initial.streams },
    'orientation does not navigate or reconnect')
    await page.getByRole('button', { name: 'Close video' }).click()
    if (!longCaption) near(await page.evaluate(() => window.__footyOwner().scrollTop), sourceScroll,
      'local open, rotate, and close preserve underlying scroll')
    assert.deepEqual(errors, [])
    console.log(`PASS ${name} ${originalGeometry.video.intrinsicWidth}x${originalGeometry.video.intrinsicHeight} media, ${longCaption ? 'long shared' : 'short local'} viewport, safe areas, controls, playback, pause, identity and dismissal`)
  } finally { await context.close() }
}

async function checkTerminal(browser, name, touch, state) {
  const context = await browser.newContext({ viewport: shortLandscape, isMobile: touch, hasTouch: touch, timezoneId: 'America/New_York' })
  const page = await context.newPage()
  const current = fixture(true)
  await prepare(page, current, state, media, { snapshots: 0, targets: 0 })
  const url = new URL(baseUrl)
  url.search = ''
  url.searchParams.set('v', current.events[0].id)
  url.searchParams.set('s', 's_test')
  try {
    await page.goto(url.href, { waitUntil: 'domcontentloaded' })
    await page.getByText(state === 'removed' ? 'video no longer available' : 'video not found', { exact: true }).waitFor()
    await geometry(page, `${name}/${state}/short-landscape`)
    assert.equal(await page.locator('video').count(), 0)
    assert.equal(await page.getByRole('button', { name: /Unmute video|Download video|Retry video/ }).count(), 0)
    await page.getByRole('button', { name: 'Close video' }).click()
    console.log(`PASS ${name} ${state} terminal player fits short landscape`)
  } finally { await context.close() }
}

async function checkDevPreview(browser) {
  const page = await browser.newPage({ viewport: shortLandscape })
  const url = new URL(baseUrl)
  url.search = '?previewPlayer=1'
  try {
    await page.goto(url.href, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => {
      const video = document.querySelector('video')
      return video?.readyState >= 2 && !video.paused && video.currentTime > 0.1
    })
    const result = await geometry(page, 'actual-dev-preview/812x280')
    assert.ok(result.video.intrinsicWidth > 0)
    await page.getByRole('button', { name: 'Close video' }).click()
    console.log('PASS actual dev ?previewPlayer=1 bundled playback and visible short-landscape close')
  } finally { await page.close() }
}

for (const [name, engine, touch] of [['chromium', chromium, false], ['webkit-mobile', webkit, true]]) {
  const browser = await engine.launch({ headless: true })
  try {
    for (const longCaption of [false, true]) await checkPlayer(browser, name, touch, longCaption)
    for (const state of ['removed', 'unknown']) await checkTerminal(browser, name, touch, state)
    if (name === 'chromium') await checkDevPreview(browser)
  } finally { await browser.close() }
}
console.log('FOUND_FOOTY_LANDSCAPE_ACCEPTANCE_PASS')
