// Native-fullscreen policy regression on the normal dev page and bundled media.
// Fullscreen/orientation APIs are stubbed: this is not physical-iPhone acceptance.
// Only source-rearm policy uses controlled media; other cases decode bundled video.
// docker compose -f docker-compose.found-footy-browser-test.yml run --rm --no-deps \
//   --entrypoint node browsers /app/tests/found-footy-rotation.mjs
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fixtures } from './found-footy-connectivity/calendar.mjs'

const { chromium, webkit } = createRequire('/opt/browser/package.json')('playwright')
const baseUrl = process.env.FOOTY_BROWSER_URL
if (!baseUrl) throw new Error('FOOTY_BROWSER_URL is required')
const portrait = { width: 390, height: 844 }
const landscape = { width: 844, height: 390 }
const settle = page => page.evaluate(() => new Promise(resolve => {
  requestAnimationFrame(() => requestAnimationFrame(resolve))
}))

async function openPlayer(browser, { api = 'standard', legacy = false, touch = true,
  coarse = touch, initial = 'portrait', reject = false, terminal = false, replacement = false } = {}) {
  const context = await browser.newContext({
    viewport: initial === 'portrait' ? portrait : landscape, screen: portrait,
    isMobile: touch, hasTouch: touch, timezoneId: 'America/New_York',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.setFixedTime(new Date('2026-10-05T22:00:00Z'))
  await page.addInitScript(({ api, legacy, initial, touch, coarse, reject, replacement }) => {
    window.__rotation = {
      axis: initial, calls: [], transport: [], hidden: false,
      reject, silent: false, pending: false, pendingEntry: null, target: null,
      native: false, exits: 0, streams: 0, unhandled: [],
    }
    const state = window.__rotation
    window.addEventListener('unhandledrejection', event => state.unhandled.push(String(event.reason)))
    // Linux Playwright WebKit reports zero even with hasTouch:true. Fixture
    // this phone capability explicitly; these remain policy, not device tests.
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: touch ? 5 : 0 })
    const matchMedia = window.matchMedia.bind(window)
    window.matchMedia = query => {
      const result = matchMedia(query)
      if (query === '(any-pointer: coarse)') {
        Object.defineProperty(result, 'matches', { configurable: true, value: coarse })
      }
      return result
    }
    Object.defineProperties(document, {
      hidden: { configurable: true, get: () => state.hidden },
      visibilityState: { configurable: true, get: () => state.hidden ? 'hidden' : 'visible' },
      fullscreenElement: { configurable: true, get: () => state.target },
      fullscreenEnabled: { configurable: true, value: api === 'standard' },
    })
    const orientation = new EventTarget()
    Object.defineProperties(orientation, {
      type: { get: () => `${state.axis}-primary` },
      angle: { get: () => state.axis === 'portrait' ? 0 : 90 },
    })
    Object.defineProperty(screen, 'orientation', { configurable: true, value: legacy ? undefined : orientation })
    Object.defineProperty(window, 'orientation', {
      configurable: true, get: () => state.axis === 'portrait' ? 0 : 90,
    })
    window.__rotate = (axis, source = 'both') => {
      state.axis = axis
      if (source !== 'legacy') orientation.dispatchEvent(new Event('change'))
      if (source !== 'modern') window.dispatchEvent(new Event('orientationchange'))
    }
    window.__exitFullscreen = () => {
      state.exits++
      const target = state.target
      state.target = null
      state.native = false
      if (api === 'webkit') target?.dispatchEvent(new Event('webkitendfullscreen'))
      else document.dispatchEvent(new Event('fullscreenchange'))
      return Promise.resolve()
    }
    const enter = (target, kind) => {
      state.calls.push({ kind, paused: target.paused, ended: target.ended,
        hidden: document.hidden, ready: target.readyState })
      if (state.reject) {
        if (kind === 'webkit') throw new DOMException('Gesture required', 'NotAllowedError')
        return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'))
      }
      if (state.silent) return
      const complete = () => {
        state.target = target
        state.native = kind === 'webkit'
        if (state.native) target.dispatchEvent(new Event('webkitbeginfullscreen'))
        else document.dispatchEvent(new Event('fullscreenchange'))
      }
      if (state.pending) return new Promise(resolve => {
        state.pendingEntry = () => { complete(); resolve() }
      })
      complete()
      return kind === 'webkit' ? undefined : Promise.resolve()
    }
    Object.defineProperties(HTMLVideoElement.prototype, {
      webkitSupportsFullscreen: { configurable: true, get: () => api === 'webkit' },
      webkitDisplayingFullscreen: { configurable: true, get: () => state.native },
      webkitEnterFullscreen: { configurable: true, value: api === 'webkit'
        ? function () { return enter(this, 'webkit') } : undefined },
      webkitExitFullscreen: { configurable: true, value: window.__exitFullscreen },
      requestFullscreen: { configurable: true, value: api === 'standard'
        ? function () { return enter(this, 'standard') } : undefined },
    })
    Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: window.__exitFullscreen })
    const playback = new WeakMap()
    const mediaState = video => {
      if (!playback.has(video)) playback.set(video, { paused: true, time: 0.2 })
      return playback.get(video)
    }
    if (replacement) Object.defineProperties(HTMLMediaElement.prototype, {
      readyState: { configurable: true, get: () => 2 },
      paused: { configurable: true, get() { return mediaState(this).paused } },
      ended: { configurable: true, get: () => false },
      currentTime: { configurable: true, get() { return mediaState(this).time },
        set(value) { mediaState(this).time = value } },
      currentSrc: { configurable: true, get() { return this.src } },
    })
    for (const method of ['play', 'pause']) {
      const native = HTMLMediaElement.prototype[method]
      HTMLMediaElement.prototype[method] = function (...args) {
        state.transport.push(method)
        if (replacement) {
          mediaState(this).paused = method === 'pause'
          this.dispatchEvent(new Event(method === 'play' ? 'playing' : 'pause'))
          return method === 'play' ? Promise.resolve() : undefined
        }
        return native.apply(this, args)
      }
    }
    const NativeEventSource = window.EventSource
    window.EventSource = class {
      constructor(url, options) {
        if (new URL(url, location.href).pathname !== '/api/found-footy/stream') return new NativeEventSource(url, options)
        state.streams++
        this.closed = false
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
  }, { api, legacy, initial, touch, coarse, reject, replacement })
  await page.route('**/api/github/contributions*', route => route.fulfill({ json: { contributions: [] } }))
  await page.route('**/api/found-footy/fixtures*', route => route.fulfill({ json: { fixtures } }))
  await page.route('**/api/found-footy/event/**', route => route.fulfill({ json: {
    found: true, eventId: fixtures[0].events[0].id, fixture: fixtures[0],
    kickoff: fixtures[0].kickoff, date: '2026-10-05', media: { share_id: 's_test', state: 'removed' },
  } }))
  if (replacement) await page.route('**/api/found-footy/video/**', route => route.fulfill({
    status: 204, body: '', headers: { 'access-control-allow-origin': '*' },
  }))
  const url = new URL(baseUrl)
  url.search = terminal
    ? `?v=${fixtures[0].events[0].id}&s=s_test`
    : replacement ? '?previewClipUpdate=1' : '?previewPlayer=1'
  await page.goto(url.href, { waitUntil: 'domcontentloaded' })
  if (terminal) await page.getByText('video no longer available', { exact: true }).waitFor()
  else {
    await page.waitForFunction(() => {
      const video = document.querySelector('video')
      return video?.readyState >= 2 && !video.paused && video.currentTime > 0.1
    })
    await page.evaluate(() => {
      window.__rotation.video = document.querySelector('video')
      window.__rotation.source = window.__rotation.video.currentSrc
      window.__rotation.transport = []
    })
  }
  return { context, page, errors }
}

const calls = page => page.evaluate(() => window.__rotation.calls.length)
async function rotate(page, axis) {
  await page.evaluate(axis => window.__rotate(axis), axis)
  await settle(page)
}
async function assertQuiet(page, count, label) {
  await settle(page)
  assert.equal(await calls(page), count, label)
}
async function playbackEvents(page) {
  await page.locator('video').evaluate(video => {
    for (const type of ['waiting', 'playing', 'loadeddata', 'playing']) {
      video.dispatchEvent(new Event(type))
    }
  })
  await settle(page)
}
async function pauseResume(page) {
  await page.locator('video').evaluate(async video => { video.pause(); await video.play() })
  await settle(page)
}
async function assertStable(page, before, label) {
  const after = await page.evaluate(() => {
    const video = document.querySelector('video')
    return { same: video === window.__rotation.video, source: video.currentSrc,
      paused: video.paused, time: video.currentTime, transport: window.__rotation.transport,
      url: location.href, history: history.state, length: history.length, streams: window.__rotation.streams }
  })
  assert.equal(after.same, true, `${label}: keep the media element`)
  assert.equal(after.source, before.source, `${label}: keep the media source`)
  assert.equal(after.paused, false, `${label}: do not pause playback`)
  assert.ok(after.time >= before.time, `${label}: do not reset the timeline`)
  assert.deepEqual(after.transport, [], `${label}: do not call play/pause`)
  for (const key of ['url', 'history', 'length', 'streams']) assert.deepEqual(after[key], before[key], `${label}: preserve ${key}`)
}
const snapshot = page => page.evaluate(() => ({
  source: document.querySelector('video').currentSrc, time: document.querySelector('video').currentTime,
  url: location.href, history: history.state, length: history.length, streams: window.__rotation.streams,
}))
async function assertClean(page, errors) {
  assert.deepEqual(errors, [])
  assert.deepEqual(await page.evaluate(() => window.__rotation.unhandled), [])
}

async function assertExpandedGeometry(page, fullscreenAction = true) {
  await page.evaluate(() => {
    for (const [side, value] of Object.entries({ top: 9, right: 31, bottom: 21, left: 44 })) {
      document.documentElement.style.setProperty(`--shell-safe-${side}`, `${value}px`)
    }
  })
  await settle(page)
  const result = await page.evaluate(() => {
    const rect = element => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { x, y, width, height }
    }
    const stage = document.querySelector('.footy-video-stage')
    const video = document.querySelector('video')
    const rootStyle = getComputedStyle(document.documentElement)
    return {
      expanded: Boolean(document.querySelector('.footy-video-overlay-expanded')),
      viewport: { x: visualViewport?.offsetLeft ?? 0, y: visualViewport?.offsetTop ?? 0,
        width: visualViewport?.width ?? innerWidth, height: visualViewport?.height ?? innerHeight },
      windowViewport: { width: innerWidth, height: innerHeight }, stage: rect(stage),
      layoutViewport: { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight },
      rootStyle: { scrollbarGutter: rootStyle.scrollbarGutter, overflow: rootStyle.overflow,
        overflowX: rootStyle.overflowX, overflowY: rootStyle.overflowY },
      overlay: rect(document.querySelector('.footy-video-overlay')),
      panel: rect(document.querySelector('.footy-video-panel')),
      video: { ...rect(video), fit: getComputedStyle(video).objectFit },
      actions: [...document.querySelectorAll('button')]
        .filter(button => /^(Close video|Enter fullscreen)$/.test(button.getAttribute('aria-label')))
        .map(button => {
          const box = rect(button)
          return { ...box, name: button.getAttribute('aria-label'),
            reachable: document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('button') === button }
        }),
    }
  })
  assert.equal(result.expanded, true, 'blocked native entry keeps expanded in-page fallback')
  // Linux WebKit can reserve a classic scrollbar outside visualViewport even
  // under mobile emulation. Do not require drawing into browser-owned space.
  for (const [key, expected] of Object.entries(result.viewport)) {
    assert.ok(Math.abs(result.stage[key] - expected) <= 1.5, `expanded stage ${key}: ${JSON.stringify(result)}`)
    assert.ok(Math.abs(result.video[key] - expected) <= 1.5, `expanded video ${key}: ${JSON.stringify(result)}`)
  }
  assert.equal(result.video.fit, 'contain', 'expanded fallback does not crop the picture')
  assert.equal(result.actions.length, fullscreenAction ? 2 : 1)
  for (const action of result.actions) {
    assert.ok(action.width >= 44 && action.height >= 44, `${action.name}: 44px target`)
    assert.ok(action.x >= result.viewport.x + 44 && action.y >= result.viewport.y + 9 &&
      action.x + action.width <= result.viewport.x + result.viewport.width - 31 + 1.5 &&
      action.y + action.height <= result.viewport.y + result.viewport.height - 21 + 1.5,
    `${action.name}: retained inside simulated safe area`)
    assert.equal(action.reachable, true, `${action.name}: not occluded by the media or other content`)
  }
}

async function checkEntry(browser, name, api, legacy = false) {
  const { context, page, errors } = await openPlayer(browser, { api, legacy })
  try {
    const before = await snapshot(page)
    await page.setViewportSize(landscape)
    await assertQuiet(page, 0, 'viewport resize without a physical orientation signal cannot enter fullscreen')
    await rotate(page, 'landscape')
    assert.equal(await calls(page), 1, 'playing portrait-to-landscape requests native fullscreen')
    assert.equal(await page.evaluate(() => window.__rotation.calls[0].kind), api)
    assert.equal(await page.locator('video').evaluate(video => video.controls), true, 'native entry reveals browser controls')
    await rotate(page, 'landscape')
    await assertQuiet(page, 1, 'duplicate modern/legacy and unchanged-orientation events do not request twice')
    await page.evaluate(() => window.__exitFullscreen())
    await playbackEvents(page)
    await rotate(page, 'landscape')
    await assertQuiet(page, 1, 'deliberate native exit survives playing, loadeddata, buffering and duplicate orientation events')
    await assertStable(page, before, 'orientation and native exit')
    await pauseResume(page)
    await assertQuiet(page, 1, 'pause/resume after native exit does not re-enter in the same landscape visit')
    await page.evaluate(() => { window.__rotation.transport = [] })
    const resumed = await snapshot(page)
    await rotate(page, 'portrait')
    await rotate(page, 'landscape')
    assert.equal(await calls(page), 2, 'a new portrait-to-landscape transition re-arms auto entry')
    await rotate(page, 'portrait')
    assert.equal(await page.evaluate(() => window.__rotation.target), null, 'portrait exits auto-owned fullscreen')
    await assertStable(page, resumed, 're-armed orientation and native exit')
    await assertClean(page, errors)
    console.log(`PASS ${name} ${api} ${legacy ? 'legacy orientation' : 'ScreenOrientation'} playing entry, dedupe, exit and media identity`)
  } finally { await context.close() }
}

async function checkInitialLandscape(browser, name, api, legacy = false) {
  const { context, page, errors } = await openPlayer(browser, { api, legacy, initial: 'landscape' })
  try {
    assert.equal(await calls(page), 1, 'autoplay starting in landscape requests native fullscreen')
    assert.equal(await page.evaluate(() => window.__rotation.calls[0].kind), api)
    assert.notEqual(await page.evaluate(() => window.__rotation.target), null)
    assert.equal(await page.locator('video').evaluate(video => video.controls), true,
      'initial native entry retains browser controls after playback setup')
    const before = await snapshot(page)
    await playbackEvents(page)
    await rotate(page, 'landscape')
    await assertQuiet(page, 1, 'initial landscape entry is not repeated by loading, playing or orientation events')
    await rotate(page, 'portrait')
    assert.equal(await page.evaluate(() => window.__rotation.target), null,
      'portrait exits auto-owned initial landscape fullscreen')
    await assertStable(page, before, 'initial landscape autoplay and portrait exit')
    await assertClean(page, errors)
    console.log(`PASS ${name} ${api} ${legacy ? 'legacy orientation' : 'ScreenOrientation'} initial landscape autoplay and native controls`)
  } finally { await context.close() }
}

async function checkGuards(browser, name, api) {
  const { context, page, errors } = await openPlayer(browser, { api })
  try {
    await page.locator('video').evaluate(video => video.pause())
    const pausedTime = await page.locator('video').evaluate(video => video.currentTime)
    await rotate(page, 'landscape')
    await playbackEvents(page)
    await assertQuiet(page, 0, 'paused media cannot auto-enter')
    assert.equal(await page.locator('video').evaluate(video => video.paused), true)
    assert.ok(Math.abs(await page.locator('video').evaluate(video => video.currentTime) - pausedTime) < 0.05)
    await page.locator('video').evaluate(video => video.play())
    await assertQuiet(page, 1, 'actual playback starting after paused rotation enters while already landscape')
    assert.notEqual(await page.evaluate(() => window.__rotation.target), null)
    await rotate(page, 'portrait')
    assert.equal(await page.evaluate(() => window.__rotation.target), null)
    await page.evaluate(() => { window.__rotation.hidden = true; document.dispatchEvent(new Event('visibilitychange')) })
    await rotate(page, 'landscape')
    await playbackEvents(page)
    await assertQuiet(page, 1, 'hidden document cannot auto-enter on orientation, loadeddata or playing')
    await page.evaluate(() => { window.__rotation.hidden = false; document.dispatchEvent(new Event('visibilitychange')) })
    await assertQuiet(page, 1, 'foregrounding alone does not request fullscreen')
    await rotate(page, 'portrait')
    await page.locator('video').evaluate(video => Object.defineProperty(video, 'ended', { configurable: true, value: true }))
    await rotate(page, 'landscape')
    await playbackEvents(page)
    await assertQuiet(page, 1, 'ended media cannot auto-enter on orientation, loadeddata or playing')
    await page.locator('video').evaluate(video => { delete video.ended })
    await rotate(page, 'portrait')
    await page.locator('video').evaluate(video => Object.defineProperty(video, 'readyState', { configurable: true, value: 0 }))
    await rotate(page, 'landscape')
    await playbackEvents(page)
    await assertQuiet(page, 1, 'unready media cannot auto-enter on orientation, loadeddata or playing')
    await page.locator('video').evaluate(video => {
      delete video.readyState
      video.dispatchEvent(new Event('loadeddata'))
    })
    await assertQuiet(page, 2, 'loadeddata enters when already-playing landscape media becomes ready')
    assert.notEqual(await page.evaluate(() => window.__rotation.target), null)
    await assertClean(page, errors)
    console.log(`PASS ${name} ${api} paused-landscape play, loadeddata readiness, hidden and ended guards`)
  } finally { await context.close() }
}

async function checkNonPhoneGuards(browser, name) {
  const terminal = await openPlayer(browser, { terminal: true })
  try {
    await rotate(terminal.page, 'landscape')
    await assertQuiet(terminal.page, 0, 'unavailable media cannot auto-enter')
    assert.equal(await terminal.page.locator('video').count(), 0)
    await assertClean(terminal.page, terminal.errors)
  } finally { await terminal.context.close() }
  for (const api of ['webkit', 'standard']) for (const options of [
    { touch: false }, { touch: false, initial: 'landscape' },
    { touch: true, coarse: false, initial: 'landscape' },
  ]) {
    const { context, page, errors } = await openPlayer(browser, { api, ...options })
    try {
      await page.setViewportSize(landscape)
      await rotate(page, 'landscape')
      await playbackEvents(page)
      await pauseResume(page)
      await assertQuiet(page, 0, `no auto entry for ${JSON.stringify(options)}`)
      await page.getByRole('button', { name: 'Enter fullscreen', exact: true }).click()
      await assertQuiet(page, 1, 'non-phone guards do not block explicit fullscreen entry')
      await assertClean(page, errors)
    } finally { await context.close() }
  }
  console.log(`PASS ${name} unavailable media, desktop startup/resize/play and coarse-pointer guards`)
}

async function checkDenial(browser, name, api, initial = false) {
  const { context, page, errors } = await openPlayer(browser,
    { api, initial: initial ? 'landscape' : 'portrait', reject: true })
  try {
    const before = await snapshot(page)
    if (!initial) await rotate(page, 'landscape')
    assert.equal(await calls(page), 1, 'auto entry attempts a supported native API')
    assert.equal(await page.evaluate(() => window.__rotation.target), null, 'denial stays in-page')
    await page.setViewportSize(landscape)
    await playbackEvents(page)
    await rotate(page, 'landscape')
    await assertQuiet(page, 1, 'denial does not cause a retry loop')
    await assertExpandedGeometry(page)
    await assertStable(page, before, 'denied native entry')
    await pauseResume(page)
    await assertQuiet(page, 1, 'denied automatic entry does not retry after pause/resume in landscape')
    await page.evaluate(() => { window.__rotation.reject = false })
    await page.getByRole('button', { name: 'Enter fullscreen', exact: true }).click()
    await settle(page)
    assert.equal(await calls(page), 2, 'explicit fullscreen action retries after denied rotation')
    await rotate(page, 'portrait')
    assert.notEqual(await page.evaluate(() => window.__rotation.target), null, 'portrait does not exit manually-owned fullscreen')
    await page.getByRole('button', { name: 'Exit fullscreen', exact: true }).click()
    await settle(page)
    assert.equal(await page.evaluate(() => window.__rotation.target), null, 'explicit exit leaves native fullscreen')
    await assertClean(page, errors)
    console.log(`PASS ${name} ${api} ${initial ? 'initial landscape' : 'rotation'} denial, expanded fallback and explicit retry`)
  } finally { await context.close() }
}

async function checkManualEntry(browser, name, api) {
  const { context, page, errors } = await openPlayer(browser, { api })
  try {
    await page.evaluate(() => { window.__rotation.reject = true })
    await page.getByRole('button', { name: 'Enter fullscreen', exact: true }).click()
    await assertQuiet(page, 1, 'portrait permits an explicit request even when its gesture is denied')
    await page.evaluate(() => { window.__rotation.reject = false })
    await rotate(page, 'landscape')
    await assertQuiet(page, 2, 'portrait manual denial does not consume later landscape automatic entry')
    await rotate(page, 'portrait')
    assert.equal(await page.evaluate(() => window.__rotation.target), null,
      'entry after portrait manual denial remains auto-owned')

    await page.locator('video').evaluate(video => video.pause())
    await rotate(page, 'landscape')
    await assertQuiet(page, 2, 'paused landscape does not enter before an explicit gesture')
    await page.getByRole('button', { name: 'Enter fullscreen', exact: true }).click()
    await assertQuiet(page, 3, 'manual entry is available while paused in landscape')
    assert.equal(await page.locator('video').evaluate(video => video.paused), true,
      'manual fullscreen does not start playback')
    await page.evaluate(() => window.__exitFullscreen())
    await playbackEvents(page)
    await page.locator('video').evaluate(video => video.play())
    await playbackEvents(page)
    await assertQuiet(page, 3, 'exiting manually-owned fullscreen suppresses later landscape media entry')
    await rotate(page, 'portrait')
    await rotate(page, 'landscape')
    await assertQuiet(page, 4, 'portrait re-arms automatic entry after manual fullscreen exit')
    await assertClean(page, errors)
    console.log(`PASS ${name} ${api} portrait manual denial, paused manual entry and deliberate exit suppression`)
  } finally { await context.close() }
}

async function checkSourceChange(browser, name, api) {
  const { context, page, errors } = await openPlayer(browser,
    { api, initial: 'landscape', replacement: true })
  const crash = () => console.error(`CRASH ${name} ${api} source-change page`)
  const disconnected = () => console.error(`DISCONNECTED ${name} ${api} source-change browser`)
  page.on('crash', crash)
  browser.on('disconnected', disconnected)
  try {
    assert.equal(await calls(page), 1)
    await page.evaluate(() => window.__exitFullscreen())
    await playbackEvents(page)
    await assertQuiet(page, 1, 'the exited source stays suppressed in landscape')
    const before = await snapshot(page)
    await page.evaluate(() => {
      // Let the removed node follow the real application's cleanup lifecycle.
      window.__rotation.previousVideo = new WeakRef(window.__rotation.video)
      window.__rotation.video = null
    })
    await page.getByRole('button', { name: 'Watch updated clip', exact: true }).click()
    await page.waitForFunction(() => {
      const video = document.querySelector('video')
      return video !== window.__rotation.previousVideo.deref() && video?.readyState >= 2
        && !video.paused && video.currentTime > 0.1
    })
    await assertQuiet(page, 2, 'a different source re-arms landscape autoplay without a rotation')
    const after = await snapshot(page)
    assert.notEqual(after.source, before.source, 'the replacement source URL changes')
    for (const key of ['url', 'history', 'length', 'streams']) {
      assert.deepEqual(after[key], before[key], `source change preserves ${key}`)
    }
    await playbackEvents(page)
    await assertQuiet(page, 2, 'replacement source also has one automatic attempt per landscape visit')
    assert.equal(await page.locator('video').evaluate(video => video.controls), true,
      'replacement landscape entry retains native controls')
    await rotate(page, 'portrait')
    assert.equal(await page.evaluate(() => window.__rotation.target), null)
    await assertClean(page, errors)
    console.log(`PASS ${name} ${api} source change re-arms landscape autoplay without route or feed changes (controlled media)`)
  } catch (error) {
    console.error(`SOURCE_CHANGE_DIAGNOSTIC ${JSON.stringify({ name, api,
      pageClosed: page.isClosed(), browserConnected: browser.isConnected(), errors })}`)
    throw error
  } finally {
    page.off('crash', crash)
    browser.off('disconnected', disconnected)
    await context.close()
  }
}

async function checkSilentNativeDenial(browser, name) {
  const { context, page, errors } = await openPlayer(browser, { api: 'webkit' })
  try {
    await page.evaluate(() => { window.__rotation.silent = true })
    await rotate(page, 'landscape')
    assert.equal(await calls(page), 1)
    assert.equal(await page.evaluate(() => window.__rotation.target), null)
    await playbackEvents(page)
    await pauseResume(page)
    await assertQuiet(page, 1, 'silent native denial does not retry on buffering or pause/resume')
    await rotate(page, 'portrait')
    await rotate(page, 'landscape')
    assert.equal(await calls(page), 2, 'a new physical rotation retries after a silent native denial')
    await page.evaluate(() => { window.__rotation.silent = false })
    await page.getByRole('button', { name: 'Enter fullscreen', exact: true }).click()
    await settle(page)
    assert.equal(await calls(page), 3, 'a silent native denial does not swallow a later explicit request')
    assert.notEqual(await page.evaluate(() => window.__rotation.target), null)
    await assertClean(page, errors)
    console.log(`PASS ${name} silent WebKit denial permits a later explicit request`)
  } finally { await context.close() }
}

async function checkUnsupported(browser, name) {
  const { context, page, errors } = await openPlayer(browser, { api: 'none' })
  try {
    const before = await snapshot(page)
    await page.setViewportSize(landscape)
    await rotate(page, 'landscape')
    await assertQuiet(page, 0, 'unsupported native APIs leave in-page fallback only')
    await assertExpandedGeometry(page, false)
    await assertStable(page, before, 'unsupported fullscreen API')
    await assertClean(page, errors)
    console.log(`PASS ${name} unsupported API keeps full-viewport contained fallback and safe close`)
  } finally { await context.close() }
}

async function checkPending(browser, name) {
  for (const api of ['standard', 'webkit']) for (const close of [false, true]) {
    const { context, page, errors } = await openPlayer(browser, { api })
    try {
      await page.evaluate(() => { window.__rotation.pending = true })
      await rotate(page, 'landscape')
      assert.equal(await calls(page), 1)
      if (close) await page.getByRole('button', { name: 'Close video', exact: true }).click()
      else await rotate(page, 'portrait')
      await page.evaluate(() => window.__rotation.pendingEntry())
      await settle(page)
      assert.equal(await page.evaluate(() => window.__rotation.target), null,
        `late ${api} entry is exited after ${close ? 'modal dismissal' : 'portrait rotation'}`)
      await assertClean(page, errors)
    } finally { await context.close() }
  }
  console.log(`PASS ${name} pending WebKit/standard request cannot outlive portrait rotation or modal dismissal`)
}

const engines = [['chromium', chromium], ['webkit-mobile', webkit]]
if (process.env.FOOTY_ROTATION_ENGINE && !engines.some(([name]) => name === process.env.FOOTY_ROTATION_ENGINE)) {
  throw new Error(`Unknown FOOTY_ROTATION_ENGINE: ${process.env.FOOTY_ROTATION_ENGINE}`)
}
if (process.env.FOOTY_ROTATION_CASE && process.env.FOOTY_ROTATION_CASE !== 'source-change') {
  throw new Error(`Unknown FOOTY_ROTATION_CASE: ${process.env.FOOTY_ROTATION_CASE}`)
}
for (const [name, engine] of engines.filter(([name]) => !process.env.FOOTY_ROTATION_ENGINE || name === process.env.FOOTY_ROTATION_ENGINE)) {
  // Recycle browser processes between cases. WebKit media-process resources
  // can outlive closed contexts and otherwise exceed the runner's 1 GiB cap.
  const run = async check => {
    const browser = await engine.launch({ headless: true })
    try { await check(browser) } finally { await browser.close() }
  }
  if (process.env.FOOTY_ROTATION_CASE === 'source-change') {
    for (const api of ['webkit', 'standard']) await run(browser => checkSourceChange(browser, name, api))
    continue
  }
  await run(browser => checkEntry(browser, name, 'webkit'))
  await run(browser => checkEntry(browser, name, 'standard'))
  await run(browser => checkEntry(browser, name, 'webkit', true))
  await run(browser => checkInitialLandscape(browser, name, 'webkit', true))
  for (const api of ['webkit', 'standard']) {
    await run(browser => checkInitialLandscape(browser, name, api))
    await run(browser => checkGuards(browser, name, api))
    await run(browser => checkDenial(browser, name, api))
    await run(browser => checkDenial(browser, name, api, true))
    await run(browser => checkManualEntry(browser, name, api))
    await run(browser => checkSourceChange(browser, name, api))
  }
  await run(browser => checkNonPhoneGuards(browser, name))
  await run(browser => checkSilentNativeDenial(browser, name))
  await run(browser => checkUnsupported(browser, name))
  await run(browser => checkPending(browser, name))
}
console.log('FOUND_FOOTY_ROTATION_POLICY_PASS (stubbed native APIs; physical iPhone acceptance remains required)')
