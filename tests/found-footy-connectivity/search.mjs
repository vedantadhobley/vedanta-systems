import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { fixtures } from './calendar.mjs'

const selectedDate = '2026-10-05'
// Search meaning comes from the producer's provenance, not text matching in
// this harness. Distinct existing fixtures make stale rows/counts observable.
const result = fixture => ({
  ...fixture,
  search_match: { competition: false, home_team: true, away_team: false, events: [] },
})
const previousResults = [result(fixtures[0])]
const currentResults = [result(fixtures[2]), result(fixtures[3])]
const defaultScenarios = [
  'abort', 'older-last', 'debounce-success', 'debounce-failure',
  'clear-success', 'clear-failure', 'reenter-success', 'reenter-failure',
  'unmount-debounce', 'unmount-inflight', 'changed-query-failure',
]

export async function testSearch(engine, name, options, baseUrl, scenarios = defaultScenarios) {
  const browser = await engine.launch({ headless: true })
  try {
    for (const scenario of scenarios) {
      const context = await browser.newContext({ ...options, timezoneId: 'America/New_York' })
      const page = await context.newPage()
      const errors = []
      const searchErrors = []
      const reads = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('console', message => {
        if (message.type() === 'error' && message.text().includes('[FootyStream] Search failed:')) {
          searchErrors.push(message.text())
        }
      })
      await page.clock.install({ time: new Date(`${selectedDate}T20:00:00Z`) })
      await page.clock.pauseAt(new Date(`${selectedDate}T20:00:01Z`))
      await page.addInitScript(() => {
        window.__footyStreams = []
        window.__searchReads = []
        window.__ignoreSearchAbort = true
        window.__initialFootyPageShown = new Promise(resolve => {
          window.addEventListener('pageshow', resolve, { once: true })
        })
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
        const fetch = window.fetch.bind(window)
        window.fetch = async (url, options) => {
          if (new URL(url, location.href).pathname !== '/api/found-footy/search') return fetch(url, options)
          const read = {
            query: new URL(url, location.href).searchParams.get('q'),
            at: Date.now(), aborted: options?.signal?.aborted ?? false,
            settled: false, bodyRead: false, rejected: false,
          }
          window.__searchReads.push(read)
          options?.signal?.addEventListener('abort', () => { read.aborted = true })
          // The old response must remain deliverable after cancellation, as in
          // recovery.mjs. This proves ownership, not just native fetch abort.
          const forwarded = window.__ignoreSearchAbort ? { ...options, signal: undefined } : options
          try {
            const response = await fetch(url, forwarded)
            const json = response.json.bind(response)
            response.json = async () => {
              try { return await json() } finally { read.bodyRead = true }
            }
            return response
          } catch (error) {
            read.rejected = true
            throw error
          } finally {
            read.settled = true
          }
        }
      })
      await page.route('**/api/found-footy/fixtures*', route => route.fulfill({ json: { fixtures } }))
      await page.route('**/api/found-footy/search*', async route => {
        const read = { ordinal: reads.length + 1, query: new URL(route.request().url()).searchParams.get('q') }
        reads.push(read)
        await new Promise(resolve => { read.release = resolve })
        const rows = read.query === 'previous' ? previousResults : currentResults
        await route.fulfill({
          status: read.failed ? 502 : 200,
          json: read.failed ? { error: 'temporary upstream failure' }
            : { fixtures: rows, query: read.query, totalFixtures: rows.length },
        }).catch(() => {})
      })
      const tick = async milliseconds => {
        await page.clock.runFor(milliseconds)
        await page.evaluate(() => new Promise(resolve => queueMicrotask(resolve)))
      }
      const searching = () => page.getByText('Searching...', { exact: true })
      const prompt = () => page.getByText('Type at least 2 characters to search', { exact: true })
      const input = () => page.getByPlaceholder('Search teams, players...')
      const count = value => page.getByText(`${value} fixture${value === 1 ? '' : 's'} found`, { exact: true })
      const oldRow = () => page.getByText('Late Home', { exact: true })
      const newRow = () => page.getByText('Past Home', { exact: true })
      const fetches = () => page.evaluate(() => window.__searchReads)
      const begin = async query => {
        const request = page.waitForRequest(request =>
          new URL(request.url()).pathname === '/api/found-footy/search' &&
          new URL(request.url()).searchParams.get('q') === query)
        await input().fill(query)
        await searching().waitFor()
        await tick(300)
        await request
      }
      const complete = async (ordinal, failed = false) => {
        const read = reads[ordinal - 1]
        assert.ok(read?.release, `search ${ordinal} must have started before completion`)
        read.failed = failed
        read.release()
        await page.waitForFunction(({ index, failed }) => {
          const read = window.__searchReads[index]
          return read?.settled && (failed || read.bodyRead || read.rejected)
        }, { index: ordinal - 1, failed })
        await tick(1)
      }
      const expectNewResults = async () => {
        await count(2).waitFor()
        await newRow().waitFor()
        assert.equal(await oldRow().count(), 0, 'previous-query rows must not be published')
        assert.equal(await count(1).count(), 0, 'previous-query count must not be published')
        assert.equal(await searching().count(), 0)
      }
      const leaveRoute = async () => {
        await page.locator('.site-header button').first().click()
        await page.waitForURL(new URL('/', baseUrl).href)
        await input().waitFor({ state: 'detached' })
      }
      try {
        const url = new URL(baseUrl)
        url.search = ''
        url.searchParams.set('d', selectedDate)
        await page.goto(url.href, { waitUntil: 'domcontentloaded' })
        // Drain native startup recovery and register effects before measuring
        // search debounce, as in the existing recovery scenarios.
        await page.evaluate(() => window.__initialFootyPageShown)
        await page.waitForFunction(() => window.__footyStreams.length > 0, null, { timeout: 20_000 })
        await tick(500)
        await page.getByRole('button', { name: /La Liga/ }).waitFor({ timeout: 20_000 })
        await page.getByRole('button', { name: 'Search', exact: true }).click()
        await prompt().waitFor()
        if (scenario === 'abort') await page.evaluate(() => { window.__ignoreSearchAbort = false })

        if (scenario === 'unmount-debounce') {
          await input().fill('previous')
          await searching().waitFor()
          await tick(100)
          assert.equal(reads.length, 0)
          await leaveRoute()
          await tick(1000)
          assert.equal(reads.length, 0, 'route exit must cancel the pending search timer')
        } else {
          await begin('previous')
          assert.equal(reads.length, 1)
          if (scenario === 'unmount-inflight') {
            await leaveRoute()
            assert.equal((await fetches())[0].aborted, true, 'route exit must abort the running search')
            await complete(1)
            await tick(1000)
            assert.equal(reads.length, 1, 'late search completion must not create work after route exit')
            await page.goBack({ waitUntil: 'domcontentloaded' })
            await tick(500)
            await page.getByRole('button', { name: 'Search', exact: true }).click()
            await prompt().waitFor()
            assert.equal(await oldRow().count(), 0)
          } else if (scenario === 'changed-query-failure') {
            await complete(1)
            await count(1).waitFor()
            await oldRow().waitFor()
            await begin('current')
            await complete(2, true)
            await page.getByText('No results for "current"', { exact: true }).waitFor()
            assert.equal(await oldRow().count(), 0, 'a newer-query failure must not reveal previous-query rows')
            assert.equal(await count(1).count(), 0)
            assert.equal(searchErrors.length, 1, 'the owning request retains existing failure handling')
          } else if (scenario.startsWith('clear-') || scenario.startsWith('reenter-')) {
            if (scenario.startsWith('clear-')) {
              await page.getByRole('button', { name: 'Clear search' }).click()
            } else {
              await page.getByRole('button', { name: 'Exit search' }).click()
              assert.equal((await fetches())[0].aborted, true, 'exiting search must abort its request')
              await page.getByRole('button', { name: 'Search', exact: true }).click()
            }
            await prompt().waitFor()
            assert.equal(await input().inputValue(), '')
            assert.equal(await searching().count(), 0, 'clear/re-entry must reset loading immediately')
            assert.equal((await fetches())[0].aborted, true)
            await begin('current')
            await complete(1, scenario.endsWith('failure'))
            await searching().waitFor()
            assert.equal(await oldRow().count(), 0)
            assert.equal(await count(1).count(), 0)
            await complete(2)
            await expectNewResults()
          } else if (scenario.startsWith('debounce-')) {
            await input().fill('current')
            await searching().waitFor()
            assert.equal((await fetches())[0].aborted, true, 'query change must invalidate the old request immediately')
            await complete(1, scenario.endsWith('failure'))
            assert.equal(reads.length, 1, 'the next request must still be debounced')
            await searching().waitFor()
            assert.equal(await oldRow().count(), 0)
            assert.equal(await count(1).count(), 0)
            await tick(298)
            assert.equal(reads.length, 1, 'search must retain the 300ms debounce')
            const request = page.waitForRequest('**/api/found-footy/search*')
            await tick(1)
            await request
            assert.equal(reads.length, 2)
            await complete(2)
            await expectNewResults()
          } else {
            await begin('current')
            assert.equal((await fetches())[0].aborted, true, 'a newer query must abort its predecessor')
            await complete(2)
            await expectNewResults()
            await complete(1)
            await expectNewResults()
            if (scenario === 'abort') assert.equal((await fetches())[0].rejected, true, 'native fetch must observe cancellation')
            else assert.equal((await fetches())[0].rejected, false, 'old-last transport must ignore cancellation')
          }
        }
        if (scenario !== 'changed-query-failure') {
          assert.deepEqual(searchErrors, [], 'superseded/aborted failures must not run current failure handling')
        }
        assert.deepEqual(errors, [])
        console.log(`PASS ${name} search ${scenario}`)
      } catch (error) {
        console.error(JSON.stringify({
          name, scenario, error: error.message, url: page.url(), errors, searchErrors,
          reads: reads.map(({ ordinal, query, failed }) => ({ ordinal, query, failed })), fetches: await fetches(),
          text: (await page.locator('body').innerText().catch(() => '')).slice(0, 1800),
        }))
        throw error
      } finally {
        for (const read of reads) read.release?.()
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
    await testSearch(engine, name, options, baseUrl)
  }
  console.log('FOUND_FOOTY_SEARCH_ACCEPTANCE_PASS')
}
