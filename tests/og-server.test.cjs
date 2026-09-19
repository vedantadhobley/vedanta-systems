const assert = require('node:assert/strict')
const test = require('node:test')

const {
  generateEventTitle,
  generateVideoOgHtml,
  selectRetainedEvent,
} = require('../og-server.cjs')

const eventId = '3b414e73-58ef-4e97-9733-41f546bda044'
const shareId = 's_5b7b39d48133'
const fixture = {
  id: 1622621,
  home: { id: 611, name: 'Fenerbahçe', score: 1 },
  away: { id: 80, name: 'Lyon', score: 1 },
  league: { name: 'UEFA Champions League' },
  events: [],
}
const event = {
  id: eventId,
  fixture_id: fixture.id,
  kind: 'goal',
  minute: 47,
  extra: null,
  team: { id: 611, name: 'Fenerbahçe' },
  player: { id: 897, name: 'M. Greenwood' },
  assist: { id: 142959, name: 'K. Akturkoglu' },
  presentation: {
    label: 'Goal',
    team_side: 'home',
    score_before: { home: 0, away: 1 },
    score_after: { home: 1, away: 1 },
  },
  videos: [{ share_id: shareId, width: 720, height: 1280 }],
}

test('retained event selection uses the direct producer event id', () => {
  assert.equal(selectRetainedEvent({ events: [event] }, eventId), event)
  assert.equal(selectRetainedEvent({ events: [event] }, 'missing'), null)
})

test('available shares emit event-specific video card metadata from the direct contract', () => {
  const html = generateVideoOgHtml(fixture, event, shareId, 'available')

  assert.match(html, /M\. Greenwood \(K\. Akturkoglu\) — Fenerbahçe \(1\) - 1 Lyon/)
  assert.match(html, /47&#039; Goal - M\. Greenwood \(K\. Akturkoglu\)/)
  assert.match(html, new RegExp(`og:video[^>]+${shareId}`))
  assert.match(html, /og:video:width" content="720"/)
  assert.match(html, /og:video:height" content="1280"/)
  assert.match(html, new RegExp(`v=${eventId}&s=${shareId}`))
})

test('removed shares retain event metadata without advertising unavailable video', () => {
  const html = generateVideoOgHtml(fixture, event, shareId, 'removed')

  assert.match(html, /M\. Greenwood/)
  assert.match(html, /UEFA Champions League/)
  assert.doesNotMatch(html, /property="og:video"/)
  assert.match(html, /twitter:card" content="summary_large_image"/)
})

test('unknown goal order never falls back to the fixture final score', () => {
  const ambiguous = {
    ...event,
    presentation: { ...event.presentation, score_before: null, score_after: null },
  }
  const scoredFixture = {
    ...fixture,
    home: { ...fixture.home, score: 7 },
    away: { ...fixture.away, score: 6 },
  }

  assert.equal(generateEventTitle(scoredFixture, ambiguous), 'M. Greenwood (Fenerbahçe) — Goal')
})
