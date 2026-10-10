import assert from 'node:assert/strict'
import { fixtures } from './calendar.mjs'

export async function testFinals(engine, name, options, baseUrl) {
  const browser = await engine.launch({ headless: true })
  try {
    for (const scenario of ['final-only', 'final-third-place', 'no-final', 'final-other-date']) {
      const context = await browser.newContext({ ...options, timezoneId: 'America/New_York' })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      const final = {
        ...fixtures[0], home: { ...fixtures[0].home, name: 'Final Home' },
        league: { ...fixtures[0].league, name: 'Test Cup', round_label: 'Final',
          round_kind: scenario === 'no-final' ? 'unknown' : 'final' },
        ...(scenario === 'final-other-date' ? {
          kickoff: '2026-10-06T20:00:00Z', presentation_state: 'upcoming',
        } : {}),
      }
      const thirdPlace = {
        ...fixtures[1], kickoff: fixtures[0].kickoff,
        home: { ...fixtures[1].home, name: 'Third Place Home' },
        league: { ...final.league, round_label: 'Third place', round_kind: 'other' },
      }
      const ordinary = {
        ...fixtures[2], kickoff: fixtures[0].kickoff,
        league: { ...fixtures[2].league, id: 999, name: 'Control Competition' },
      }
      await page.addInitScript(() => {
        // No match messages can open a group or alter the controlled snapshot.
        const Native = window.EventSource
        window.EventSource = class {
          constructor(url, options) {
            if (new URL(url, location.href).pathname !== '/api/found-footy/stream') return new Native(url, options)
          }
          close() {}
        }
      })
      await page.route('**/api/found-footy/fixtures*', route => route.fulfill({
        status: 200, contentType: 'application/json',
        // Third place deliberately precedes the final: the header's first
        // fixture cannot decide whether the whole group stays open.
        body: JSON.stringify({ fixtures: [
          ...(scenario === 'final-only' ? [] : [thirdPlace]), final, ordinary,
        ] }),
      }))
      try {
        const url = new URL(baseUrl)
        url.searchParams.set('d', '2026-10-05')
        await page.goto(url.href, { waitUntil: 'domcontentloaded' })
        await page.getByRole('button', { name: /Control Competition/ }).waitFor({ timeout: 20_000 })
        const finalRow = page.getByRole('button', { name: /Final Home/ })
          .filter({ has: page.locator('time[aria-label^="Scheduled kickoff"]') })
        const locked = scenario === 'final-only' || scenario === 'final-third-place'
        assert.equal(await page.getByRole('button', { name: /Test Cup/ }).count(), locked ? 0 : 1)
        if (locked) {
          await finalRow.waitFor()
          if (scenario === 'final-third-place') await page.getByRole('button', { name: /Third Place Home/ }).waitFor()
          assert.equal(await page.getByRole('button', { name: /Test Scorer/ }).count(), 0,
            'locking the competition must not auto-expand its fixtures or events')
          await page.getByRole('button', { name: /Control Competition/ }).click()
          await finalRow.waitFor()
          await finalRow.click()
          await page.getByRole('button', { name: /Test Scorer/ }).waitFor()
          await finalRow.click()
          assert.equal(await page.getByRole('button', { name: /Test Scorer/ }).count(), 0)
        } else {
          assert.equal(await finalRow.count(), 0)
          await page.getByRole('button', { name: /Test Cup/ }).click()
          await page.getByRole('button', { name: /Third Place Home/ }).waitFor()
          await page.getByRole('button', { name: /Test Cup/ }).click()
          assert.equal(await page.getByRole('button', { name: /Third Place Home/ }).count(), 0)
        }
        assert.deepEqual(errors, [])
        console.log(`PASS ${name} finals ${scenario}`)
      } finally {
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
}
