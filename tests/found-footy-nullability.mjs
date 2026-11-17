// Normal dev frontend; only this browser's REST responses and SSE are mocked.
// docker compose -f docker-compose.found-footy-browser-test.yml run --rm --no-deps \
//   -e FOOTY_BROWSER_URL=http://vedanta-systems-dev.luv/workspace/found-footy \
//   --entrypoint node browsers /app/tests/found-footy-nullability.mjs
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { fixtures } from './found-footy-connectivity/calendar.mjs'

const selectedDate = '2026-10-05'
const source = fixtures[0]
// The public consumer must not require this producer-internal legacy field.
const { debounce_count: _legacyDebounce, ...sourceEvent } = source.events[0]
const nullableId = 'aaaaaaaa-58ef-4e97-9733-41f546bda044'
const retainedId = 'bbbbbbbb-58ef-4e97-9733-41f546bda044'
const makeEvent = (id, label, overrides) => ({
  ...sourceEvent, id, period: '',
  presentation: { ...sourceEvent.presentation, label },
  ...overrides,
})
const nullable = makeEvent(nullableId, 'Nullable clock goal', {
  minute: null, extra: null,
  player: { id: null, name: 'Null Identity Scorer' },
  assist: { id: null, name: 'Null Identity Assist' },
  videos: [{ ...sourceEvent.videos[0], share_id: 's_nullable',
    url: '/api/found-footy/video/s_nullable', extracted_minute: null }],
})
const zero = makeEvent('cccccccc-58ef-4e97-9733-41f546bda044', 'Zero clock goal', {
  minute: 0, extra: 0, period: 'first_half', presentation_state: 'searching',
  player: { id: 0, name: 'Zero Scorer' }, assist: { id: 0, name: 'Zero Assist' },
  videos: [{ ...sourceEvent.videos[0], share_id: 's_zero',
    url: '/api/found-footy/video/s_zero', extracted_minute: 0 }],
})
const known = makeEvent('dddddddd-58ef-4e97-9733-41f546bda044', 'Known clock goal', {
  minute: 88, extra: null, period: 'second_half',
  player: { id: 11, name: 'Known Scorer' }, assist: null, videos: [],
})
const retained = makeEvent(retainedId, 'Removed nullable goal', {
  minute: null, extra: null, presentation_state: 'removed',
  player: { id: null, name: 'Retained Null Scorer' },
  assist: { id: null, name: 'Retained Null Assist' }, videos: [],
})
const fixture = { ...source, events: [zero, nullable, known] }
const retainedFixture = { ...source, events: [zero, known, retained] }
const subtitle = (event, clock = '') => `${clock}${event.presentation.label} - ${event.player.name}` +
  (event.assist ? ` (${event.assist.name})` : '')

async function expectSubtitle(row, event, clock = '') {
  await row.waitFor()
  const text = (await row.innerText()).replace(/\s+/g, ' ')
  assert.ok(text.includes(subtitle(event, clock)), `${event.id}: producer names and clock must survive`)
  assert.doesNotMatch(text, /(?:null|undefined|NaN)'/, 'unknown clock must never become a literal value')
  if (event.minute === null) {
    assert.doesNotMatch(text, /\d+(?:\+\d+)?'/, 'unknown clock must not become zero or another numeric clock')
  }
}

export async function testNullability(engine, name, options, baseUrl) {
  const browser = await engine.launch({ headless: true })
  try {
    for (const scenario of ['resources', 'shared-removed']) {
      const context = await browser.newContext({ ...options, timezoneId: 'America/New_York' })
      const page = await context.newPage()
      page.setDefaultTimeout(10_000)
      const errors = []
      let snapshots = 0
      let targets = 0
      let searches = 0
      let mediaRequests = 0
      let currentFixture = scenario === 'resources' ? fixture : { ...source, events: [zero, known] }
      let currentTarget = retainedFixture
      page.on('pageerror', error => errors.push(error.message))
      await page.clock.install({ time: new Date(`${selectedDate}T20:00:00Z`) })
      await page.clock.pauseAt(new Date(`${selectedDate}T20:00:01Z`))
      await page.addInitScript(() => {
        window.__footyStreams = []
        window.__initialFootyPageShown = new Promise(resolve => window.addEventListener('pageshow', resolve, { once: true }))
        window.__emitFooty = body => {
          for (const stream of window.__footyStreams) {
            if (!stream.closed) stream.onmessage?.({ data: JSON.stringify(body) })
          }
        }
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
      await page.route('**/api/found-footy/fixtures*', route => {
        snapshots++
        return route.fulfill({ json: { fixtures: [currentFixture] } })
      })
      await page.route('**/api/found-footy/event/**', route => {
        targets++
        return route.fulfill({ json: {
          found: true, eventId: retainedId, fixture: currentTarget,
          date: selectedDate, kickoff: currentTarget.kickoff,
          media: { share_id: 's_retained_nullable', state: 'removed' },
        } })
      })
      await page.route('**/api/found-footy/search*', route => {
        searches++
        const query = new URL(route.request().url()).searchParams.get('q')
        return route.fulfill({ json: { query, totalFixtures: 1, fixtures: [{
          ...currentFixture,
          // Deliberately unrelated query text: matching belongs to the producer.
          search_match: { competition: false, home_team: false, away_team: false,
            events: [{ event_id: nullableId, player: true, assist: true }] },
        }] } })
      })
      await page.route('**/api/found-footy/video/**', route => {
        mediaRequests++
        return route.fulfill({ status: 410, body: '' })
      })
      const tick = async milliseconds => {
        await page.clock.runFor(milliseconds)
        await page.evaluate(() => new Promise(resolve => queueMicrotask(resolve)))
      }
      const emit = event => page.evaluate(event => window.__emitFooty({
        type: 'event_update', fixture_id: event.fixture_id, event_id: event.id, event,
      }), event)
      const rowFor = event => page.getByRole('button', { name: new RegExp(event.presentation.label) })
      const clips = () => page.getByRole('button', { name: /Play clip 1/ })
      const historyGroup = () => page.getByRole('region', { name: 'Shared historical events' })
      const streams = () => page.evaluate(() => window.__footyStreams.length)
      const url = new URL(baseUrl)
      url.search = ''
      url.searchParams.set('d', selectedDate)
      if (scenario === 'shared-removed') {
        url.searchParams.set('v', retainedId)
        url.searchParams.set('s', 's_retained_nullable')
      }
      try {
        await page.goto(url.href, { waitUntil: 'domcontentloaded' })
        if (process.env.FOOTY_EXPECTED_BUNDLE) {
          const bundle = await page.locator('script[type="module"][src]').first().getAttribute('src')
          assert.equal(new URL(bundle, url).pathname, process.env.FOOTY_EXPECTED_BUNDLE)
        }
        await page.evaluate(() => window.__initialFootyPageShown)
        await page.waitForFunction(() => window.__footyStreams.some(stream => !stream.closed), null, { timeout: 20_000 })
        await tick(500)
        await page.locator(`time[datetime="${selectedDate}"]`).waitFor()

        if (scenario === 'resources') {
          await page.getByRole('button', { name: /La Liga/ }).click()
          await page.getByRole('button', { name: /Late Home/ }).click()
          await expectSubtitle(rowFor(nullable), nullable)
          await expectSubtitle(rowFor(zero), zero, "0' ")
          await expectSubtitle(rowFor(known), known, "88' ")
          assert.equal(await rowFor(nullable).locator('[title="Player unidentified"]').count(), 0,
            'a null player ID must not override complete presentation state')
          await rowFor(known).click()
          await page.getByText('no clips found', { exact: true }).waitFor()
          await rowFor(zero).click()
          await clips().waitFor()
          await page.getByText('extracting...', { exact: true }).waitFor()
          await rowFor(nullable).click()
          await clips().waitFor()
          assert.equal(await page.getByText('extracting...', { exact: true }).count(), 0,
            'clip presence must not invent discovery state')
          await clips().click()
          const modal = page.locator('.fixed.inset-0.z-50')
          await page.getByRole('button', { name: 'Close video' }).waitFor()
          assert.ok((await modal.innerText()).includes(subtitle(nullable)), 'modal must retain null-ID names without a clock')
          assert.doesNotMatch(await modal.innerText(), /(?:null|undefined|NaN|\b0)'/)
          await page.getByRole('button', { name: 'Close video' }).click()
          const baseline = { snapshots, targets, streams: await streams(), url: page.url() }
          await rowFor(nullable).evaluate(element => {
            element.focus()
            window.__nullableEventButton = element
          })
          const enriched = { ...nullable, minute: 68, extra: 2, period: 'second_half',
            presentation_state: 'confirming', player: { id: 200, name: 'Enriched Scorer' },
            assist: { id: 201, name: 'Enriched Assist' } }
          for (const [replacement, clock] of [[enriched, "68+2' "], [nullable, '']]) {
            await emit(replacement)
            await rowFor(replacement).filter({ hasText: replacement.player.name }).waitFor()
            await expectSubtitle(rowFor(replacement), replacement, clock)
            await clips().waitFor()
            assert.equal(await page.evaluate(() => window.__nullableEventButton.isConnected &&
              document.activeElement === window.__nullableEventButton), true,
            'same-UUID replacement must preserve the row and its keyboard focus')
          }
          assert.deepEqual({ snapshots, targets, streams: await streams(), url: page.url() }, baseline,
            'inline enrichment and null replacement must not fetch, reconnect, or navigate')

          const removed = { ...nullable, presentation_state: 'removed' }
          await emit(removed)
          await historyGroup().getByRole('button', { name: /Nullable clock goal/ }).waitFor()
          await page.getByText('event removed', { exact: true }).waitFor()
          assert.equal(await clips().count(), 0, 'removed state wins even when its projection still has a clip')

          const recovered = { ...nullable, player: { id: null, name: 'Snapshot Null Scorer' } }
          currentFixture = { ...fixture, events: [zero, recovered, known] }
          await page.evaluate(() => window.__emitFooty({ type: 'resync', reason: 'nats-reconnected' }))
          await tick(500)
          await rowFor(recovered).filter({ hasText: recovered.player.name }).waitFor()
          await expectSubtitle(rowFor(recovered), recovered)
          await clips().waitFor()
          assert.equal(snapshots, baseline.snapshots + 1, 'reconnect must accept the authoritative nullable snapshot')
          assert.equal(await streams(), baseline.streams, 'snapshot recovery must retain healthy SSE')
          assert.equal(await historyGroup().count(), 0, 'authoritative complete state removes historical classification')

          await page.getByRole('button', { name: 'Search', exact: true }).click()
          await page.getByPlaceholder('Search teams, players...').fill('producer-authoritative')
          await tick(300)
          await page.getByText('1 fixture found', { exact: true }).waitFor()
          await expectSubtitle(rowFor(recovered), recovered)
          assert.equal(await rowFor(recovered).evaluate(element => getComputedStyle(element.parentElement).boxShadow !== 'none'), true,
            'producer event provenance must highlight the null-ID match without client text matching')
          assert.equal(await rowFor(known).evaluate(element => getComputedStyle(element.parentElement).boxShadow), 'none')
          const searchCorrection = { ...recovered, assist: { id: null, name: 'Search Null Assist' } }
          await emit(searchCorrection)
          await rowFor(searchCorrection).filter({ hasText: 'Search Null Assist' }).waitFor()
          await expectSubtitle(rowFor(searchCorrection), searchCorrection)
          assert.equal(searches, 1, 'inline nullable replacement must not rerun search')
          assert.equal(await rowFor(searchCorrection).evaluate(element => getComputedStyle(element.parentElement).boxShadow !== 'none'), true,
            'inline replacement must retain authoritative search provenance')
          console.log(`PASS ${name} nullable snapshot, modal, zero clock, state, inline focus, reconnect, and search`)
        } else {
          const modal = page.locator('.fixed.inset-0.z-50')
          await page.getByText('video no longer available', { exact: true }).waitFor()
          assert.ok((await modal.innerText()).includes(subtitle(retained)), 'retained modal must omit the unknown clock')
          assert.doesNotMatch(await modal.innerText(), /(?:null|undefined|NaN|\b0)'/)
          assert.equal(await modal.locator('video').count(), 0, 'removed media must not mount a retrying player')
          await page.getByRole('button', { name: 'Close video' }).click()
          await expectSubtitle(rowFor(retained), retained)
          await historyGroup().getByText('Shared historical event — position unknown', { exact: true }).waitFor()
          assert.equal(await historyGroup().getByRole('button').count(), 1)
          const order = await rowFor(known).evaluate((element, label) => {
            const group = document.querySelector('section[aria-label="Shared historical events"]')
            const retainedRow = [...group.querySelectorAll('button')].find(button => button.textContent.includes(label))
            return { followsOrdinary: Boolean(element.compareDocumentPosition(retainedRow) & Node.DOCUMENT_POSITION_FOLLOWING),
              insideGroup: group.contains(retainedRow) }
          }, retained.presentation.label)
          assert.deepEqual(order, { followsOrdinary: true, insideGroup: true },
            'an appended unknown-clock target must be outside, not newest in, the ordinary timeline')
          const baseline = { snapshots, targets, streams: await streams(), url: page.url() }
          const enriched = { ...retained, minute: 75, extra: 0, period: 'second_half',
            player: { id: 300, name: 'Retained Enriched Scorer' } }
          for (const [replacement, clock] of [[enriched, "75' "], [retained, '']]) {
            await emit(replacement)
            await rowFor(replacement).filter({ hasText: replacement.player.name }).waitFor()
            await expectSubtitle(rowFor(replacement), replacement, clock)
            await page.getByText('event removed', { exact: true }).waitFor()
          }
          assert.deepEqual({ snapshots, targets, streams: await streams(), url: page.url() }, baseline)
          const recovered = { ...retained, assist: { id: null, name: 'Recovered Retained Assist' } }
          currentTarget = { ...retainedFixture, events: [zero, known, recovered] }
          await page.evaluate(() => window.__emitFooty({ type: 'resync', reason: 'nats-reconnected' }))
          await tick(500)
          await rowFor(recovered).filter({ hasText: recovered.assist.name }).waitFor()
          await expectSubtitle(rowFor(recovered), recovered)
          await historyGroup().getByText('Shared historical event — position unknown', { exact: true }).waitFor()
          assert.equal(snapshots, baseline.snapshots + 1)
          assert.equal(targets, baseline.targets + 1, 'reconnect must revalidate the nullable retained target')
          assert.equal(await streams(), baseline.streams)
          assert.equal(await page.getByRole('button', { name: 'Close video' }).count(), 0,
            'target revalidation must not reopen a dismissed player')
          assert.equal(mediaRequests, 0, 'authoritative removed media must not request bytes')
          assert.equal(page.url(), baseline.url)
          console.log(`PASS ${name} nullable removed shared target, historical grouping, inline correction, and reconnect`)
        }
        assert.deepEqual(errors, [])
      } catch (error) {
        console.error(JSON.stringify({ name, scenario, error: error.message, url: page.url(),
          snapshots, targets, searches, mediaRequests, errors,
          text: (await page.locator('body').innerText().catch(() => '')).slice(0, 3000) }))
        throw error
      } finally {
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const baseUrl = process.env.FOOTY_BROWSER_URL
  if (!baseUrl) throw new Error('FOOTY_BROWSER_URL is required')
  const { chromium, webkit } = createRequire('/opt/browser/package.json')('playwright')
  for (const [name, engine, options] of [
    ['chromium', chromium, { viewport: { width: 1280, height: 900 } }],
    ['webkit-mobile', webkit, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
  ]) {
    await testNullability(engine, name, options, baseUrl)
  }
  console.log('FOUND_FOOTY_NULLABILITY_ACCEPTANCE_PASS')
}
