import assert from 'node:assert/strict'
import test from 'node:test'

import type {
  EventPresentationState,
  Fixture,
  FixturePresentationState,
  FixtureStatusProjection,
  FootyEvent,
} from '@/types/found-footy'
import {
  applyFixtureStatus,
  applyFootyLiveEvent,
  createFootyLiveJournal,
  navigableFootyDates,
  formatFixtureIndicator,
  isFixturesResponse,
  isFootyLiveEvent,
  isSearchResponse,
  isSharedEventTargetResponse,
  mergeSharedTargetFixture,
  recoverFootyParent,
  replaceEvent,
  replaceFixturesById,
  shouldConnectFootyStream,
} from './found-footy-live'
import { formatEventSubtitle, formatEventTitle } from './found-footy-display'

function event(id = 'a4dbb584-bda7-4495-8eea-0736d252bcf0', fixtureId = 1,
  state: EventPresentationState = 'searching'): FootyEvent {
  return {
    id,
    fixture_id: fixtureId,
    kind: 'goal',
    presentation_state: state,
    minute: 10,
    extra: null,
    period: 'first_half',
    team: { id: 2, name: 'Home' },
    player: { id: 10, name: 'Scorer' },
    assist: null,
    presentation: {
      label: 'Goal', team_side: 'home',
      score_before: { home: 0, away: 0 }, score_after: { home: 1, away: 0 },
    },
    videos: [],
  }
}

function fixture(id: number, state: FixturePresentationState, status = 'NS',
  lastActivity: string | null = null): Fixture {
  return {
    id,
    kickoff: `2026-08-30T${String(10 + id).padStart(2, '0')}:00:00Z`,
    presentation_state: state,
    clock: { minute: null, extra: null },
    status: { short: status, long: status },
    display: 'status',
    league: {
      id: 1, name: 'League', country: '', season: 2026, priority: 1,
      round_label: 'Matchweek 1', round_kind: 'regular_season',
    },
    home: { id: id * 2, name: 'Home', score: null, winner: null },
    away: { id: id * 2 + 1, name: 'Away', score: null, winner: null },
    penalty: null,
    last_activity_at: lastActivity,
    events: [],
  }
}

function projection(fixtureId: number, short: string, display: 'clock' | 'status',
  minute: number | null): FixtureStatusProjection {
  return {
    fixture_id: fixtureId,
    presentation_state: 'playing',
    clock: { minute, extra: null },
    status: { short, long: short },
    display,
  }
}

test('accepts the direct public shape and rejects the legacy adapter shape', () => {
  const current = fixture(1, 'playing', '2H')
  current.events = [event()]
  assert.equal(isFixturesResponse({ fixtures: [current] }), true)
  assert.equal(isFixturesResponse({ fixtures: [{ _id: 1, fixture: { date: current.kickoff } }] }), false)
  assert.equal(isFixturesResponse({ fixtures: [{ ...current, league: { ...current.league, priority: undefined } }] }), false)
})

test('nullable clocks and name-only actors survive every clean read shape without a diagnostic counter', () => {
  for (const state of ['confirming', 'searching', 'complete'] as const) {
    for (const period of ['', 'first_half', 'second_half', 'extra_first', 'extra_second', 'shootout'] as const) {
      const native: FootyEvent = {
        ...event(), presentation_state: state, minute: null, period,
        player: { id: null, name: 'Named scorer' }, assist: { id: null, name: 'Named assister' },
      }
      const current = { ...fixture(1, 'playing'), events: [native] }
      assert.equal('debounce_count' in native, false)
      assert.equal(isFixturesResponse({ fixtures: [current] }), true)
      assert.equal(isSearchResponse({ fixtures: [{ ...current, search_match: {
        competition: false, home_team: false, away_team: false,
        events: [{ event_id: native.id, player: true, assist: true }],
      } }], query: 'named', totalFixtures: 1 }), true)
      assert.equal(isSharedEventTargetResponse({
        eventId: native.id, found: true, date: '2026-08-30', kickoff: current.kickoff,
        fixture: current, media: null,
      }), true)
      for (const update of [
        { type: 'fixture_update', fixture_ids: [1], fixtures: [current] },
        { type: 'event_update', fixture_id: 1, event_id: native.id, event: native },
      ]) assert.equal(isFootyLiveEvent(update), true)
    }
  }
  const unidentified = { ...event(), minute: null, player: null, assist: null, presentation_state: 'unidentified' }
  assert.equal(isFixturesResponse({ fixtures: [{ ...fixture(1, 'playing'), events: [unidentified] }] }), true)
})

test('nullable actors do not weaken team IDs or permit malformed scalar values or missing clean periods', () => {
  const current = { ...fixture(1, 'playing'), events: [event()] }
  const malformed = [
    { minute: '10' }, { minute: false }, { minute: undefined },
    { extra: '2' }, { extra: undefined },
    { period: undefined }, { period: null }, { period: 0 }, { period: 'third_half' },
    { player: { id: '10', name: 'Scorer' } }, { player: { name: 'Scorer' } },
    { assist: { id: false, name: 'Assister' } }, { assist: { id: null, name: 10 } },
    { team: { id: null, name: 'Home' } }, { team: { name: 'Home' } },
    { team: { id: '2', name: 'Home' } }, { fixture_id: null }, { fixture_id: '1' }, { id: null },
  ]
  for (const fields of malformed) {
    const candidate = { ...event(), ...fields }
    assert.equal(isFixturesResponse({ fixtures: [{ ...current, events: [candidate] }] }), false, JSON.stringify(fields))
    assert.equal(isFootyLiveEvent({
      type: 'event_update', fixture_id: 1, event_id: event().id, event: candidate,
    }), false, JSON.stringify(fields))
  }
  assert.equal(isFixturesResponse({ fixtures: [{ ...current, home: { ...current.home, id: null } }] }), false)
  assert.equal(isFixturesResponse({ fixtures: [{ ...current, away: { ...current.away, id: null } }] }), false)
})

test('clock and actor enrichment replaces one UUID without reordering rows or creating membership', async () => {
  const native: FootyEvent = { ...event(), minute: null, period: '',
    player: { id: null, name: 'Named scorer' }, assist: { id: null, name: 'Named assister' } }
  const source = { ...fixture(1, 'playing'), events: [event('sibling'), native] }
  const journal = createFootyLiveJournal()
  const cursor = journal.revision()
  const enriched: FootyEvent = { ...native, minute: 62, period: 'second_half',
    player: { id: 10, name: 'Named scorer' }, assist: { id: 11, name: 'Named assister' } }
  const update = { type: 'event_update' as const, fixture_id: 1, event_id: native.id, event: enriched }
  assert.equal(isFootyLiveEvent(update), true)
  journal.record(update)
  const recovered = await recoverFootyParent(1, async () => ({ fixtures: [source] }), journal, cursor)
  assert.deepEqual(recovered?.events, [source.events[0], enriched])
  assert.equal(source.events[1].minute, null)
  assert.deepEqual(applyFootyLiveEvent([source], update)[0].events, recovered?.events)
  assert.deepEqual(applyFootyLiveEvent([{ ...source, events: [] }], update)[0].events, [])

  const nativeRecovery = await recoverFootyParent(1, async () => ({ fixtures: [source] }), createFootyLiveJournal())
  assert.deepEqual(nativeRecovery?.events[1], native)
  assert.equal(nativeRecovery?.events[1].player?.id, null)
})

test('patches clocks and period labels inline without changing order', () => {
  let rows = [fixture(1, 'playing', '1H'), fixture(2, 'playing', '1H')]
  rows = applyFixtureStatus(rows, [projection(2, '1H', 'clock', 45)])
  assert.deepEqual(rows.map(item => item.id), [1, 2])
  assert.equal(formatFixtureIndicator(rows[1]), "45'")
  rows = applyFixtureStatus(rows, [projection(2, 'HT', 'status', 45)])
  assert.equal(formatFixtureIndicator(rows[1]), 'HT')
  rows = applyFixtureStatus(rows, [projection(2, '2H', 'clock', 46)])
  assert.equal(formatFixtureIndicator(rows[1]), "46'")
})

test('patches ET to BT to ET without interpreting provider status codes', () => {
  let rows = [fixture(1, 'playing', 'ET')]
  rows = applyFixtureStatus(rows, [projection(1, 'ET', 'clock', 105)])
  rows = applyFixtureStatus(rows, [projection(1, 'BT', 'status', 105)])
  assert.equal(formatFixtureIndicator(rows[0]), 'BT')
  rows = applyFixtureStatus(rows, [projection(1, 'ET', 'clock', 106)])
  assert.equal(formatFixtureIndicator(rows[0]), "106'")
})

test('targeted kickoff, finish, and postponed resumption replacements regroup fixtures', () => {
  let rows = [fixture(1, 'upcoming'), fixture(2, 'upcoming')]
  rows = replaceFixturesById(rows, [1], [fixture(1, 'playing', '1H', '2026-08-30T14:00:00Z')])
  assert.deepEqual(rows.map(item => [item.id, item.presentation_state]), [[1, 'playing'], [2, 'upcoming']])
  rows = replaceFixturesById(rows, [1], [fixture(1, 'finished', 'FT', '2026-08-30T15:00:00Z')])
  assert.deepEqual(rows.map(item => [item.id, item.presentation_state]), [[1, 'finished'], [2, 'upcoming']])
  rows = replaceFixturesById([...rows, fixture(3, 'deferred', 'PST')], [3], [fixture(3, 'upcoming')])
  assert.equal(rows.find(item => item.id === 3)?.presentation_state, 'upcoming')
})

test('event.update replaces existing data but never appends an unordered event', () => {
  const source = fixture(1, 'playing', '2H', '2026-08-30T11:10:00Z')
  source.events = [event()]
  const complete = { ...event(), presentation_state: 'complete' as const }
  const replaced = replaceEvent([source], 1, complete.id, complete)
  assert.equal(replaced[0].events[0].presentation_state, 'complete')
  assert.equal(replaced[0].last_activity_at, source.last_activity_at)

  const missing = event('3b414e73-58ef-4e97-9733-41f546bda044')
  const unchanged = replaceEvent(replaced, 1, missing.id, missing)
  assert.equal(unchanged[0].events.length, 1)
})

test('presentation state and video presence remain independent', () => {
  const source = fixture(1, 'playing')
  source.events = [event()]
  const completeWithoutClips = { ...event(), presentation_state: 'complete' as const, videos: [] }
  const updated = applyFootyLiveEvent([source], {
    type: 'event_update', fixture_id: 1, event_id: completeWithoutClips.id, event: completeWithoutClips,
  })
  assert.equal(updated[0].events[0].presentation_state, 'complete')
  assert.deepEqual(updated[0].events[0].videos, [])
})

test('renders backend event meaning without inventing score context or team side', () => {
  const source = fixture(1, 'finished', 'FT')
  source.home.score = 4
  source.away.score = 3
  const ambiguous = event()
  ambiguous.presentation = {
    label: 'Goal', team_side: null, score_before: null, score_after: null,
  }
  assert.equal(formatEventTitle(source, ambiguous), 'Home ? - ? Away')
  for (const kind of ['red_card', 'missed_penalty', 'other'] as const) {
    assert.equal(formatEventTitle(source, { ...ambiguous, kind }), '<<Home>>')
  }
  assert.equal(formatEventSubtitle(ambiguous), "10' Goal - <<Scorer>>")
})

test('goal scores and highlighting use only the producer projection', () => {
  const source = fixture(1, 'finished', 'FT')
  source.home.score = 4
  source.away.score = 3
  for (const [side, known, unknown] of [
    ['home', '<<Home (1)>> - 0 Away', '<<Home (?)>> - ? Away'],
    ['away', 'Home 1 - <<(0) Away>>', 'Home ? - <<(?) Away>>'],
    [null, 'Home 1 - 0 Away', 'Home ? - ? Away'],
  ] as const) {
    const goal = event()
    // Keep the event team unchanged: only team_side may select highlighting.
    goal.presentation = { ...goal.presentation, team_side: side }
    assert.equal(formatEventTitle(source, goal), known)
    goal.presentation.score_after = null
    // Even a known score_before is not a substitute for score_after.
    assert.equal(formatEventTitle(source, goal), unknown)
  }
})

for (const order of ['aggregate-first', 'event-first'] as const) {
  test(`${order} targeted updates keep event scores independent of the fixture scoreboard`, () => {
    const source = fixture(1, 'playing', '2H')
    source.home.score = 1
    source.away.score = 0
    source.events = [event()]
    const nextGoal = event('second-goal')
    nextGoal.minute = 20
    nextGoal.presentation = {
      ...nextGoal.presentation,
      score_before: { home: 1, away: 0 }, score_after: { home: 2, away: 0 },
    }
    const timeline = [source.events[0], nextGoal]
    const intermediate = order === 'aggregate-first'
      ? { ...source, home: { ...source.home, score: 2 } }
      : { ...source, events: timeline }
    let rows = applyFootyLiveEvent([source], {
      type: 'fixture_update', fixture_ids: [1], fixtures: [intermediate],
    })
    assert.equal(isFixturesResponse({ fixtures: rows }), true)
    assert.equal(formatEventTitle(rows[0], rows[0].events[0]), '<<Home (1)>> - 0 Away')
    if (order === 'event-first') {
      assert.equal(rows[0].home.score, 1)
      assert.equal(formatEventTitle(rows[0], rows[0].events[1]), '<<Home (2)>> - 0 Away')
    } else {
      assert.equal(rows[0].home.score, 2)
      assert.equal(rows[0].events.length, 1)
    }
    const settled = { ...source, home: { ...source.home, score: 2 }, events: timeline }
    rows = applyFootyLiveEvent(rows, {
      type: 'fixture_update', fixture_ids: [1], fixtures: [settled],
    })
    assert.deepEqual(rows[0].events, timeline)
    assert.equal(formatEventTitle(rows[0], rows[0].events[1]), '<<Home (2)>> - 0 Away')
    assert.equal(rows[0].home.score, 2)
    assert.equal(source.home.score, 1)
    assert.equal(source.events.length, 1)
  })
}

test('equal-clock goals keep score layouts with unknown values without inventing order', () => {
  const source = fixture(1, 'playing', '2H')
  source.home.score = 1
  source.away.score = 1
  const homeGoal = event('home-tied')
  homeGoal.minute = 45
  homeGoal.extra = 2
  homeGoal.presentation = { ...homeGoal.presentation, score_before: null, score_after: null }
  const awayGoal: FootyEvent = {
    ...homeGoal, id: 'away-tied', team: { id: 3, name: 'Away' },
    presentation: { ...homeGoal.presentation, team_side: 'away' },
  }
  // The consumer preserves the supplied array, even when clock values tie.
  source.events = [awayGoal, homeGoal]
  const rows = applyFootyLiveEvent([], {
    type: 'fixture_update', fixture_ids: [1], fixtures: [source],
  })
  assert.equal(isFixturesResponse({ fixtures: rows }), true)
  assert.deepEqual(rows[0].events.map(goal => goal.id), ['away-tied', 'home-tied'])
  assert.deepEqual(rows[0].events.map(goal => formatEventTitle(rows[0], goal)), [
    'Home ? - <<(?) Away>>', '<<Home (?)>> - ? Away',
  ])
})

test('scorer correction and removal accept revised provisional scores from the parent', () => {
  const source = fixture(1, 'playing', '2H')
  source.home.score = 2
  source.away.score = 4
  const original = event('original-scorer')
  original.minute = 66
  original.presentation = {
    ...original.presentation,
    score_before: { home: 1, away: 3 }, score_after: { home: 2, away: 3 },
  }
  source.events = [original]
  assert.equal(formatEventTitle(source, original), '<<Home (2)>> - 3 Away')
  const corrected: FootyEvent = {
    ...original, id: 'corrected-scorer', player: { id: 20, name: 'Corrected Scorer' },
    presentation: { ...original.presentation, score_before: null, score_after: null },
  }
  let rows = applyFootyLiveEvent([source], {
    type: 'fixture_update', fixture_ids: [1],
    fixtures: [{ ...source, events: [
      { ...original, presentation: { ...corrected.presentation } }, corrected,
    ] }],
  })
  assert.deepEqual(rows[0].events.map(goal => formatEventTitle(rows[0], goal)), [
    '<<Home (?)>> - ? Away', '<<Home (?)>> - ? Away',
  ])
  rows = applyFootyLiveEvent(rows, {
    type: 'fixture_update', fixture_ids: [1],
    fixtures: [{ ...source, events: [{ ...corrected, presentation: original.presentation }] }],
  })
  assert.deepEqual(rows[0].events.map(goal => goal.id), [corrected.id])
  assert.equal(formatEventTitle(rows[0], rows[0].events[0]), '<<Home (2)>> - 3 Away')
  assert.equal(formatEventSubtitle(rows[0].events[0]), "66' Goal - <<Corrected Scorer>>")
  assert.equal(rows[0].away.score, 4)
})

test('targeted event replacements accept known, unknown, and corrected score contexts', () => {
  const source = fixture(1, 'playing', '2H', '2026-08-30T11:10:00Z')
  source.home.score = 4
  source.away.score = 3
  source.events = [event(), event('other-event')]
  let rows = [source]
  for (const [score, expected] of [
    [null, '<<Home (?)>> - ? Away'],
    [{ home: 2, away: 1 }, '<<Home (2)>> - 1 Away'],
    [null, '<<Home (?)>> - ? Away'],
  ] as const) {
    const replacement = event()
    replacement.presentation = {
      ...replacement.presentation, score_before: null, score_after: score,
    }
    const update = {
      type: 'event_update' as const, fixture_id: 1, event_id: replacement.id, event: replacement,
    }
    assert.equal(isFootyLiveEvent(update), true)
    rows = applyFootyLiveEvent(rows, update)
    assert.equal(formatEventTitle(rows[0], rows[0].events[0]), expected)
    assert.deepEqual(rows[0].events[0].presentation, replacement.presentation)
    assert.deepEqual(rows[0].events.map(goal => goal.id), source.events.map(goal => goal.id))
    assert.equal(rows[0].events[1], source.events[1])
    assert.equal(rows[0].home.score, 4)
    assert.equal(rows[0].away.score, 3)
    assert.equal(rows[0].last_activity_at, source.last_activity_at)
  }
})

test('dismissal subtype survives validation and authoritative fixture and event replacements unchanged', () => {
  const source = fixture(1, 'playing', '2H', '2026-08-30T11:10:00Z')
  source.events = [{ ...event(), kind: 'red_card', presentation: {
    ...event().presentation, label: 'Second Yellow Card', score_before: null, score_after: null,
  } }]
  for (const dismissalType of ['second_yellow', 'unspecified', null, undefined, 'future_subtype']) {
    const replacement = {
      ...source.events[0], presentation: {
        ...source.events[0].presentation,
        ...(dismissalType === undefined ? {} : { dismissal_type: dismissalType }),
      },
    }
    const snapshot: unknown = { fixtures: [{ ...source, events: [replacement] }] }
    assert.ok(isFixturesResponse(snapshot))
    assert.deepEqual(snapshot.fixtures[0].events[0].presentation, replacement.presentation)
    const search: unknown = { ...snapshot, query: 'scorer', totalFixtures: 1,
      fixtures: snapshot.fixtures.map(item => ({ ...item, search_match: {
        competition: false, home_team: false, away_team: false, events: [],
      } })),
    }
    assert.equal(isSearchResponse(search), true)
    for (const update of [
      { type: 'fixture_update', fixture_ids: [1], fixtures: snapshot.fixtures },
      { type: 'event_update', fixture_id: 1, event_id: replacement.id, event: replacement },
    ]) {
      assert.ok(isFootyLiveEvent(update))
      const rows = applyFootyLiveEvent([source], update)
      assert.deepEqual(rows[0].events[0].presentation, replacement.presentation)
      assert.equal(rows[0].events[0].kind, 'red_card')
      assert.equal(rows[0].last_activity_at, source.last_activity_at)
    }
  }
})

test('live validation rejects mismatched and legacy event updates', () => {
  const update = { type: 'event_update', fixture_id: 1, event_id: event().id, event: event() }
  assert.equal(isFootyLiveEvent(update), true)
  assert.equal(isFootyLiveEvent({ ...update, event_id: 'different' }), false)
  assert.equal(isFootyLiveEvent({ ...update, type: 'event_video' }), false)
  assert.equal(isFootyLiveEvent({ ...update, event: { _event_id: event().id } }), false)
})

test('search validation requires direct producer provenance', () => {
  const source = fixture(1, 'finished')
  const direct = {
    ...source,
    search_match: { competition: false, home_team: true, away_team: false, events: [] },
  }
  assert.equal(isSearchResponse({ fixtures: [direct], query: 'home', totalFixtures: 1 }), true)
  assert.equal(isSearchResponse({ results: [{ fixtures: [direct] }], query: 'home', totalFixtures: 1 }), false)
  assert.equal(isSearchResponse({ fixtures: [{ ...source, _search: {} }], query: 'home', totalFixtures: 1 }), false)
})

test('retained targets merge direct event presentation without mutating the snapshot', () => {
  const current = fixture(1, 'finished', 'FT')
  const targetFixture = fixture(1, 'finished', 'FT')
  targetFixture.events = [{ ...event(), presentation_state: 'removed', minute: null, period: '',
    player: { id: null, name: 'Retained scorer' }, assist: { id: null, name: 'Retained assister' } }]
  const target = {
    eventId: event().id, found: true as const, date: '2026-08-30', kickoff: targetFixture.kickoff,
    fixture: targetFixture, media: { share_id: 's_5b7b39d48133', state: 'removed' as const },
  }
  const merged = mergeSharedTargetFixture([current], target)
  assert.equal(merged[0].events[0].presentation_state, 'removed')
  assert.equal(merged[0].events[0].minute, null)
  assert.deepEqual(merged[0].events[0].player, { id: null, name: 'Retained scorer' })
  assert.equal(current.events.length, 0)
  assert.equal(isSharedEventTargetResponse(target), true)
})

test('journal flags a missing event until an authoritative fixture update supersedes it', () => {
  const journal = createFootyLiveJournal()
  const cursor = journal.revision()
  const update = { type: 'event_update' as const, fixture_id: 1, event_id: event().id, event: event() }
  journal.record(update)
  assert.deepEqual(journal.missingEvents([], cursor), [{ fixtureId: 1, eventId: event().id, after: 0 }])
  journal.record({ type: 'fixture_update', fixture_ids: [1], fixtures: [] })
  assert.deepEqual(journal.missingEvents([], cursor), [])
})

test('parent recovery replaces from a complete fixture and replays newer event updates', async () => {
  const journal = createFootyLiveJournal()
  const source = fixture(1, 'playing')
  source.events = [event()]
  const cursor = journal.revision()
  const completed = { ...event(), presentation_state: 'complete' as const }
  journal.record({ type: 'event_update', fixture_id: 1, event_id: completed.id, event: completed })
  const recovered = await recoverFootyParent(1, async () => ({ fixtures: [source] }), journal, cursor)
  assert.equal(recovered?.events[0].presentation_state, 'complete')
})

test('missing-parent recovery preserves dismissal subtype and replays a later correction', async () => {
  const source = fixture(1, 'playing', '2H', '2026-08-30T11:10:00Z')
  const card: FootyEvent = { ...event(), kind: 'red_card', presentation: {
    ...event().presentation, label: 'Red Card', dismissal_type: 'unspecified',
    score_before: null, score_after: null,
  } }
  source.events = [card]
  const journal = createFootyLiveJournal()
  const cursor = journal.revision()
  journal.record({ type: 'event_update', fixture_id: 1, event_id: card.id, event: card })
  assert.deepEqual(journal.missingEvents([], cursor), [{ fixtureId: 1, eventId: card.id, after: cursor }])
  const corrected: FootyEvent = { ...card, presentation: {
    ...card.presentation, label: 'Second Yellow Card', dismissal_type: 'second_yellow',
  } }
  journal.record({ type: 'event_update', fixture_id: 1, event_id: card.id, event: corrected })
  const recovered = await recoverFootyParent(1, async () => ({ fixtures: [source] }), journal, cursor)
  assert.deepEqual(recovered?.events[0].presentation, corrected.presentation)
  assert.equal(recovered?.events[0].id, card.id)
  assert.equal(recovered?.last_activity_at, source.last_activity_at)
  assert.equal(source.events[0].presentation.dismissal_type, 'unspecified')
})

test('parent recovery never invents a missing event and honors authoritative removal', async () => {
  const journal = createFootyLiveJournal()
  const cursor = journal.revision()
  journal.record({ type: 'event_update', fixture_id: 1, event_id: event().id, event: event() })
  const absent = await recoverFootyParent(1, async () => ({ fixtures: [fixture(1, 'playing')] }), journal, cursor)
  assert.deepEqual(absent?.events, [])

  const removalJournal = createFootyLiveJournal()
  const removalCursor = removalJournal.revision()
  removalJournal.record({ type: 'fixture_update', fixture_ids: [1], fixtures: [] })
  assert.equal(await recoverFootyParent(1, async () => ({ fixtures: [sourceWithEvent()] }), removalJournal, removalCursor), null)
})

function sourceWithEvent(): Fixture {
  const source = fixture(1, 'playing')
  source.events = [event()]
  return source
}

test('date navigation omits empty history, always includes today, and exposes one fixture-bearing future day', () => {
  assert.deepEqual(
    navigableFootyDates(
      ['2026-08-31', '2026-08-28', '2026-09-03', '2026-08-28', '2026-09-01'],
      '2026-08-30',
    ),
    ['2026-08-31', '2026-08-30', '2026-08-28'],
  )
  assert.deepEqual(navigableFootyDates([], '2026-08-30'), ['2026-08-30'])
})

test('midnight refreshes the date index without inventing empty historical days', () => {
  const dates = ['2026-08-29', '2026-08-31', '2026-09-02']
  assert.deepEqual(navigableFootyDates(dates, '2026-08-30'), ['2026-08-31', '2026-08-30', '2026-08-29'])
  assert.deepEqual(navigableFootyDates(dates, '2026-08-31'), ['2026-09-02', '2026-08-31', '2026-08-29'])
})

test('route visibility owns the Found Footy stream independently of date selection', () => {
  assert.equal(shouldConnectFootyStream('visible', false), true)
  assert.equal(shouldConnectFootyStream('hidden', false), false)
  assert.equal(shouldConnectFootyStream('visible', true), false)
})
