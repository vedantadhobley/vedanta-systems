import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type {
  Fixture,
  SearchFixture,
  SharedEventTarget,
} from '@/types/found-footy'
import { useTimezone } from '@/contexts/timezone-context'
import {
  applyFootyLiveEvent,
  createFootyLiveJournal,
  hasEvent,
  isFixturesResponse,
  isFootyLiveEvent,
  isSearchResponse,
  isSharedEventTargetResponse,
  mergeSharedTargetFixture,
  navigableFootyDates,
  recoverFootyParent,
  shouldConnectFootyStream,
  type FootyLiveEvent,
  type EventRecovery,
} from '@/lib/found-footy-live'
import { orderFixturesForPresentation } from '@/lib/found-footy-presentation'
import { createFootyDiagnostics } from '@/lib/found-footy-diagnostics'

const API_BASE = import.meta.env.VITE_FOOTY_API_URL || '/api/found-footy'
const STREAM_STALE_MS = 75_000
const STREAM_WATCHDOG_MS = 15_000

interface FootyState {
  currentDate: string
  today: string
  availableDates: string[]
  fixtures: Fixture[]
  sharedTarget: SharedEventTarget | null
  sharedTargetStatus: 'idle' | 'loading' | 'ready' | 'not-found' | 'error'

  isConnected: boolean
  isBackendOnline: boolean
  isLoading: boolean
  isChangingDate: boolean
  error: string | null
  lastUpdate: Date | null
  parentRecoveries: EventRecovery[]

  searchMode: boolean
  searchQuery: string
  searchResults: SearchFixture[]
  isSearching: boolean
  searchTotalFixtures: number
}

interface FootyContextValue extends FootyState {
  getLiveDiagnostics: ReturnType<typeof createFootyDiagnostics>['snapshot']
  navigableDates: string[]
  setDate: (date: string) => void
  resolveSharedTarget: (eventId: string, shareId?: string) => Promise<boolean>
  clearSharedTarget: () => void
  enterSearch: () => void
  exitSearch: () => void
  executeSearch: (query: string) => void
}

const FootyStreamContext = createContext<FootyContextValue | null>(null)

export function FootyStreamProvider({ children }: { children: ReactNode }) {
  const { getToday, mode, getDateForTimestamp } = useTimezone()

  const [state, setState] = useState<FootyState>(() => {
    const today = getToday()
    return {
      currentDate: today,
      today,
      availableDates: [],
      fixtures: [],
      sharedTarget: null,
      sharedTargetStatus: 'idle',
      isConnected: false,
      isBackendOnline: false,
      isLoading: true,
      isChangingDate: false,
      error: null,
      lastUpdate: null,
      parentRecoveries: [],
      searchMode: false,
      searchQuery: '',
      searchResults: [],
      isSearching: false,
      searchTotalFixtures: 0,
    }
  })

  const eventSourceRef = useRef<EventSource | null>(null)
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reconnectAttempts = useRef(0)
  const streamSuspendedRef = useRef(false)
  const streamLastMessageAtRef = useRef<number | null>(null)
  const connectSSERef = useRef<() => void>(() => {})
  const dateTransitionFrameRef = useRef<number | null>(null)
  const snapshotAbortRef = useRef<AbortController | null>(null)
  const snapshotGenerationRef = useRef(0)
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const searchAbortRef = useRef<AbortController | null>(null)
  const searchGenerationRef = useRef(0)
  const cancelSearch = useCallback(() => {
    searchGenerationRef.current++
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    searchDebounceRef.current = null
    searchAbortRef.current?.abort()
    searchAbortRef.current = null
  }, [])
  const journal = useRef(createFootyLiveJournal()).current
  const diagnostics = useRef(createFootyDiagnostics(entry => console.debug('[FootyLive]', entry))).current
  const parentRequests = useRef(new Map<number, AbortController>())
  const resyncTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const snapshotRecovery = useRef({
    pending: false,
    inFlight: false,
    failures: 0,
    retryScheduled: false,
    disposed: false,
  }).current
  const reconcileRef = useRef<(reason: string) => Promise<void>>(async () => {})
  const canUseNetwork = useCallback(() => !snapshotRecovery.disposed &&
    navigator.onLine !== false &&
    shouldConnectFootyStream(document.visibilityState, streamSuspendedRef.current), [snapshotRecovery])
  const scheduleResync = useCallback((reason: string, delay = 250, retry = false) => {
    if (resyncTimer.current || snapshotRecovery.inFlight || !snapshotRecovery.pending || !canUseNetwork()) return
    snapshotRecovery.retryScheduled = retry
    resyncTimer.current = setTimeout(() => {
      resyncTimer.current = null
      snapshotRecovery.retryScheduled = false
      void reconcileRef.current(reason)
    }, delay)
    if (retry) diagnostics.record({ stage: 'snapshot', outcome: 'retry-scheduled', reason: `backoff-${delay}ms` })
  }, [canUseNetwork, diagnostics, snapshotRecovery])
  const requestResync = useCallback((reason: string) => {
    if (snapshotRecovery.disposed) return
    snapshotRecovery.pending = true
    snapshotRecovery.failures = 0
    // A reconnect may have missed messages after an in-flight read began.
    // Invalidate that read; it cannot commit or retire the newer obligation.
    snapshotGenerationRef.current++
    snapshotAbortRef.current?.abort()
    if (snapshotRecovery.retryScheduled && resyncTimer.current) {
      clearTimeout(resyncTimer.current)
      resyncTimer.current = null
      snapshotRecovery.retryScheduled = false
    }
    scheduleResync(reason)
  }, [scheduleResync, snapshotRecovery])
  const suspendRecovery = useCallback(() => {
    snapshotRecovery.pending = true
    snapshotGenerationRef.current++
    if (resyncTimer.current) clearTimeout(resyncTimer.current)
    resyncTimer.current = null
    snapshotRecovery.retryScheduled = false
    snapshotAbortRef.current?.abort()
  }, [snapshotRecovery])
  const targetAbortRef = useRef<AbortController | null>(null)
  const targetGenerationRef = useRef(0)
  const targetRequestRef = useRef<{ eventId: string; shareId?: string } | null>(null)

  const refreshToday = useCallback(() => {
    const today = getToday()
    setState(current => current.today === today ? current : { ...current, today })
  }, [getToday])

  const fixtureDates = useCallback((fixtures: readonly Fixture[]) => (
    [...new Set(fixtures.map(fixture => getDateForTimestamp(fixture.kickoff)))].sort().reverse()
  ), [getDateForTimestamp])

  const applyLiveEvent = useCallback((event: FootyLiveEvent) => {
    const revision = journal.record(event)

    setState(current => {
      const target = current.sharedTarget
      const eventMissing = event.type === 'event_update' &&
        !hasEvent(current.fixtures, event.fixture_id, event.event_id) &&
        !(target && hasEvent([target.fixture], event.fixture_id, event.event_id)) &&
        !hasEvent(current.searchResults, event.fixture_id, event.event_id)
      const fixtures = applyFootyLiveEvent(current.fixtures, event)
      const updatedTarget = target ? applyFootyLiveEvent([target.fixture], event)
        .find(fixture => fixture.id === target.fixture.id) : undefined
      let parentRecoveries = current.parentRecoveries.filter(recovery => {
        if (event.type === 'fixture_update' && event.fixture_ids.includes(recovery.fixtureId)) return false
        return !hasEvent(fixtures, recovery.fixtureId, recovery.eventId) &&
          !(updatedTarget && hasEvent([updatedTarget], recovery.fixtureId, recovery.eventId)) &&
          !hasEvent(current.searchResults, recovery.fixtureId, recovery.eventId)
      })
      if (eventMissing && !parentRecoveries.some(item =>
        item.fixtureId === event.fixture_id && item.eventId === event.event_id)) {
        parentRecoveries = [...parentRecoveries, {
          fixtureId: event.fixture_id,
          eventId: event.event_id,
          after: revision - 1,
        }]
      }
      if (parentRecoveries.length > 16) {
        diagnostics.record({ stage: 'parent_recovery', outcome: 'overflow' })
        requestResync('parent-recovery-overflow')
      }
      const matched = event.type === 'fixture_status' ? event.fixtures.filter(projection =>
        current.fixtures.some(fixture => fixture.id === projection.fixture_id) || target?.fixture.id === projection.fixture_id).length : undefined
      diagnostics.record({ stage: 'client_apply', outcome: eventMissing ? 'missing-event' : matched === 0 ? 'ignored' : 'applied', count: matched,
        ...(event.type === 'event_update' ? { event_id: event.event_id, fixture_id: event.fixture_id } : {}) })
      return {
        ...current,
        fixtures,
        sharedTarget: target && updatedTarget ? { ...target, fixture: updatedTarget } : target,
        searchResults: event.type !== 'event_update' ? current.searchResults : current.searchResults.map(fixture => {
          const updated = applyFootyLiveEvent([fixture], event).find(item => item.id === fixture.id)
          return updated ? { ...updated, search_match: fixture.search_match } : fixture
        }),
        parentRecoveries: parentRecoveries.slice(-16),
        availableDates: event.type === 'fixture_update' ? fixtureDates(fixtures) : current.availableDates,
        lastUpdate: new Date(),
      }
    })
  }, [fixtureDates, diagnostics, journal, requestResync])

  const fetchFixtureSnapshot = useCallback(async (generation: number): Promise<boolean> => {
    const startRevision = journal.revision()
    snapshotAbortRef.current?.abort()
    const controller = new AbortController()
    snapshotAbortRef.current = controller
    let timedOut = false
    const timeout = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, 15_000)

    try {
      const response = await fetch(`${API_BASE}/fixtures`, { signal: controller.signal })
      if (!response.ok) throw new Error(`fixture snapshot returned ${response.status}`)
      const body: unknown = await response.json()
      if (!isFixturesResponse(body)) throw new Error('fixture snapshot did not match the public presentation contract')
      if (controller.signal.aborted || generation !== snapshotGenerationRef.current) {
        diagnostics.record({ stage: 'snapshot', outcome: 'ignored', reason: 'superseded' })
        return false
      }

      const fixtures = journal.replay(orderFixturesForPresentation(body.fixtures), startRevision)
      if (!fixtures) throw new Error('live replay overflow')
      diagnostics.record({ stage: 'snapshot', outcome: 'applied', count: fixtures.length })
      setState(current => {
        if (controller.signal.aborted || generation !== snapshotGenerationRef.current) return current
        const recoveries = new Map(current.parentRecoveries.map(item => [`${item.fixtureId}:${item.eventId}`, item]))
        for (const recovery of journal.missingEvents(fixtures, startRevision)) {
          const key = `${recovery.fixtureId}:${recovery.eventId}`
          if (!recoveries.has(key)) recoveries.set(key, recovery)
        }
        return {
          ...current,
          fixtures,
          availableDates: fixtureDates(fixtures),
          parentRecoveries: [...recoveries.values()].filter(({ fixtureId, eventId }) =>
            !hasEvent(fixtures, fixtureId, eventId) &&
            !(current.sharedTarget && hasEvent([current.sharedTarget.fixture], fixtureId, eventId)) &&
            !hasEvent(current.searchResults, fixtureId, eventId)).slice(-16),
          isLoading: false,
          isChangingDate: false,
          isBackendOnline: true,
          lastUpdate: new Date(),
          error: null,
        }
      })
      return true
    } catch (error) {
      if ((!timedOut && controller.signal.aborted) || generation !== snapshotGenerationRef.current) return false
      console.error('[FootyStream] Failed to fetch fixture snapshot:', error)
      diagnostics.record({ stage: 'snapshot', outcome: 'failed' })
      setState(current => generation !== snapshotGenerationRef.current ? current : {
        ...current,
        isLoading: false,
        isChangingDate: false,
        isBackendOnline: false,
        error: 'Failed to refresh fixtures',
      })
      return false
    } finally {
      clearTimeout(timeout)
      if (snapshotAbortRef.current === controller) snapshotAbortRef.current = null
    }
  }, [fixtureDates, diagnostics, journal])

  useEffect(() => {
    for (const [fixtureId, controller] of parentRequests.current) {
      if (!state.parentRecoveries.some(item => item.fixtureId === fixtureId)) {
        parentRequests.current.delete(fixtureId)
        controller.abort()
      }
    }
    for (const { fixtureId, eventId, after } of state.parentRecoveries) {
      if (parentRequests.current.has(fixtureId)) continue
      const controller = new AbortController()
      parentRequests.current.set(fixtureId, controller)
      const timeout = setTimeout(() => controller.abort(), 15_000)
      diagnostics.record({ stage: 'parent_recovery', outcome: 'started', fixture_id: fixtureId })
      void recoverFootyParent(fixtureId, async () => {
        const response = await fetch(`${API_BASE}/fixtures?ids=${fixtureId}`, { signal: controller.signal })
        if (!response.ok) throw new Error(`parent recovery returned ${response.status}`)
        return response.json()
      }, journal, after).then(fixture => {
        if (parentRequests.current.get(fixtureId) !== controller) {
          diagnostics.record({ stage: 'parent_recovery', outcome: 'ignored', fixture_id: fixtureId, reason: 'superseded' })
          return
        }
        if (controller.signal.aborted) throw new Error('parent recovery timeout')
        if (fixture && !fixture.events.some(event => event.id === eventId)) {
          throw new Error('recovered parent missing target event')
        }
        setState(current => {
          const pending = current.parentRecoveries.filter(item => item.fixtureId === fixtureId)
          const alreadyRecovered = pending.length > 0 && pending.every(item =>
            hasEvent(current.fixtures, fixtureId, item.eventId) ||
            (current.sharedTarget && hasEvent([current.sharedTarget.fixture], fixtureId, item.eventId)) ||
            hasEvent(current.searchResults, fixtureId, item.eventId))
          // A newer fixture update clears the recovery before this read commits.
          // Otherwise this complete fixture replaces any stale local parent.
          const shouldApply = !!fixture && pending.length > 0 && !alreadyRecovered
          const inSnapshot = current.fixtures.some(item => item.id === fixtureId)
          const outsideSnapshot = !inSnapshot && (
            current.sharedTarget?.fixture.id === fixtureId ||
            current.searchResults.some(item => item.id === fixtureId)
          )
          const fixtures = shouldApply && !outsideSnapshot
            ? orderFixturesForPresentation([...current.fixtures.filter(item => item.id !== fixtureId), fixture])
            : current.fixtures
          const sharedTarget = shouldApply && current.sharedTarget?.fixture.id === fixtureId
            ? { ...current.sharedTarget, fixture }
            : current.sharedTarget
          const recoveredEventIds = new Set(fixture?.events.map(event => event.id) || [])
          const searchResults = shouldApply ? current.searchResults.map(item =>
            item.id === fixtureId ? { ...fixture, search_match: item.search_match } : item) : current.searchResults
          diagnostics.record({ stage: 'parent_recovery', outcome: shouldApply ? 'applied' : 'ignored', fixture_id: fixtureId })
          return { ...current, fixtures, sharedTarget, searchResults, availableDates: fixtureDates(fixtures),
            parentRecoveries: current.parentRecoveries.filter(item => item.fixtureId !== fixtureId ||
              (!alreadyRecovered && !recoveredEventIds.has(item.eventId))) }
        })
      }).catch(() => {
        if (parentRequests.current.get(fixtureId) !== controller) return
        diagnostics.record({ stage: 'parent_recovery', outcome: 'failed', fixture_id: fixtureId })
        setState(current => ({ ...current, parentRecoveries: current.parentRecoveries.filter(item => item.fixtureId !== fixtureId) }))
        requestResync('parent-recovery-failed')
      }).finally(() => {
        clearTimeout(timeout)
        if (parentRequests.current.get(fixtureId) === controller) parentRequests.current.delete(fixtureId)
      })
    }
  }, [state.parentRecoveries, diagnostics, fixtureDates, journal, requestResync])

  const clearSharedTarget = useCallback(() => {
    targetGenerationRef.current++
    targetAbortRef.current?.abort()
    targetAbortRef.current = null
    targetRequestRef.current = null
    setState(current => ({
      ...current,
      sharedTarget: null,
      sharedTargetStatus: 'idle',
    }))
  }, [])

  const resolveSharedTarget = useCallback(async (
    eventId: string,
    shareId?: string,
    announceLoading = true,
  ): Promise<boolean> => {
    const request = { eventId, shareId }
    targetRequestRef.current = request
    const generation = ++targetGenerationRef.current
    const startRevision = journal.revision()
    targetAbortRef.current?.abort()
    const controller = new AbortController()
    targetAbortRef.current = controller
    if (announceLoading) {
      setState(current => ({ ...current, sharedTargetStatus: 'loading' }))
    }

    try {
      const query = shareId ? `?share_id=${encodeURIComponent(shareId)}` : ''
      const response = await fetch(`${API_BASE}/event/${encodeURIComponent(eventId)}${query}`, {
        signal: controller.signal,
      })
      if (controller.signal.aborted || generation !== targetGenerationRef.current) return false
      if (response.status === 400 || response.status === 404) {
        setState(current => ({
          ...current,
          sharedTarget: null,
          sharedTargetStatus: 'not-found',
          isBackendOnline: true,
        }))
        return false
      }
      if (!response.ok) throw new Error(`shared target returned ${response.status}`)
      const body: unknown = await response.json()
      if (!isSharedEventTargetResponse(body) || !body.found) {
        throw new Error('shared target did not match the portal contract')
      }
      if (controller.signal.aborted || generation !== targetGenerationRef.current) return false

      const replayed = journal.replay([body.fixture], startRevision)
      const targetFixture = replayed?.find(fixture => fixture.id === body.fixture.id)
      if (!targetFixture) {
        diagnostics.record({ stage: 'shared_target', outcome: 'ignored', reason: 'live-replay-conflict' })
        requestResync('shared-target-replay-conflict')
        throw new Error('shared target needs resynchronization')
      }
      const targetDate = getDateForTimestamp(targetFixture.kickoff)
      setState(current => ({
        ...current,
        currentDate: targetDate,
        sharedTarget: { ...body, fixture: targetFixture },
        sharedTargetStatus: 'ready',
        isChangingDate: false,
        isBackendOnline: true,
        error: null,
      }))
      return true
    } catch (error) {
      if (controller.signal.aborted || generation !== targetGenerationRef.current) return false
      console.error('[FootyStream] Failed to resolve shared target:', error)
      setState(current => {
        const hasCurrentTarget = current.sharedTarget?.eventId === eventId
        return {
          ...current,
          // Reconnect recovery is revalidation, not replacement. Keep a
          // previously committed projection visible through a transient
          // upstream failure; an authoritative 404 still clears it above.
          sharedTarget: hasCurrentTarget ? current.sharedTarget : null,
          sharedTargetStatus: hasCurrentTarget ? 'ready' : 'error',
          error: 'Failed to resolve shared event',
        }
      })
      return false
    }
  }, [getDateForTimestamp, journal, diagnostics, requestResync])

  const reconcile = useCallback(async (reason: string) => {
    if (!snapshotRecovery.pending || snapshotRecovery.inFlight || !canUseNetwork()) return
    snapshotRecovery.inFlight = true
    const generation = snapshotGenerationRef.current
    const targetRequest = targetRequestRef.current
    try {
      refreshToday()
      console.log(`[FootyStream] Reconciling fixture snapshot (${reason})`)
      const applied = await fetchFixtureSnapshot(generation)
      if (generation === snapshotGenerationRef.current && applied) {
        snapshotRecovery.pending = false
        snapshotRecovery.failures = 0
      }
    } finally {
      snapshotRecovery.inFlight = false
      if (snapshotRecovery.pending && canUseNetwork()) {
        if (generation !== snapshotGenerationRef.current) scheduleResync('superseded-snapshot')
        else {
          const delay = Math.min(1000 * 2 ** snapshotRecovery.failures, 30_000)
          snapshotRecovery.failures = Math.min(snapshotRecovery.failures + 1, 5)
          scheduleResync('snapshot-retry', delay, true)
        }
      }
    }
    // Retained-share revalidation has its own abort/generation guards. It must
    // neither clear nor block full-window snapshot recovery.
    if (generation === snapshotGenerationRef.current && canUseNetwork() &&
      targetRequestRef.current === targetRequest && targetRequest) {
      void resolveSharedTarget(targetRequest.eventId, targetRequest.shareId, false)
    }
  }, [canUseNetwork, fetchFixtureSnapshot, refreshToday, resolveSharedTarget, scheduleResync, snapshotRecovery])
  reconcileRef.current = reconcile

  const disconnectSSE = useCallback(() => {
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current)
    reconnectTimeoutRef.current = null
    eventSourceRef.current?.close()
    eventSourceRef.current = null
    streamLastMessageAtRef.current = null
    setState(current => ({ ...current, isConnected: false }))
  }, [])

  const connectSSE = useCallback(() => {
    if (
      eventSourceRef.current ||
      !canUseNetwork()
    ) return

    const eventSource = new EventSource(`${API_BASE}/stream`)
    eventSourceRef.current = eventSource
    streamLastMessageAtRef.current = Date.now()

    eventSource.onopen = () => {
      if (eventSourceRef.current !== eventSource) return
      reconnectAttempts.current = 0
      setState(current => ({ ...current, isConnected: true, error: null }))
    }

    eventSource.onmessage = message => {
      if (eventSourceRef.current !== eventSource) {
        diagnostics.record({ stage: 'client_receipt', outcome: 'ignored', reason: 'inactive-stream' })
        return
      }
      streamLastMessageAtRef.current = Date.now()
      try {
        const event: unknown = JSON.parse(message.data)
        if (!event || typeof event !== 'object') throw new Error('invalid SSE body')
        const type = (event as { type?: unknown }).type

        if (type === 'connected') {
          // Registration happens before this marker is written. Snapshot now
          // to close the initial/reconnect gap, then replay any concurrent SSE.
          requestResync('sse-connected')
        } else if (type === 'resync') {
          requestResync(String((event as { reason?: unknown }).reason || 'stream-resync'))
        } else if (isFootyLiveEvent(event)) {
          diagnostics.record({ stage: 'client_receipt', outcome: 'received',
            ...(event.type === 'event_update' ? { event_id: event.event_id, fixture_id: event.fixture_id } : {}) })
          applyLiveEvent(event)
        } else if (type === 'health') {
          const overall = (event as { health?: { overall?: unknown } }).health?.overall
          setState(current => ({ ...current, isBackendOnline: overall !== 'unhealthy' }))
        } else if (type === 'error') {
          const message = (event as { message?: unknown }).message
          setState(current => ({ ...current, error: String(message || 'Stream error') }))
        } else if (type !== 'heartbeat') {
          diagnostics.record({ stage: 'client_receipt', outcome: 'ignored', reason: 'unknown-or-invalid-message' })
          requestResync('unknown-or-invalid-message')
        }
      } catch (error) {
        diagnostics.record({ stage: 'client_receipt', outcome: 'failed', reason: 'parse-or-apply' })
        requestResync('invalid-live-message')
      }
    }

    eventSource.onerror = () => {
      if (eventSourceRef.current !== eventSource) return
      disconnectSSE()
      if (!canUseNetwork()) return

      const delay = Math.min(1000 * Math.pow(2, reconnectAttempts.current), 30000)
      reconnectAttempts.current++
      reconnectTimeoutRef.current = setTimeout(() => connectSSERef.current(), delay)
    }
  }, [applyLiveEvent, canUseNetwork, diagnostics, disconnectSSE, requestResync])
  connectSSERef.current = connectSSE

  const restartSSE = useCallback(() => {
    disconnectSSE()
    connectSSERef.current()
  }, [disconnectSSE])

  const setDate = useCallback((date: string) => {
    for (const controller of parentRequests.current.values()) controller.abort()
    parentRequests.current.clear()
    clearSharedTarget()
    setState(current => ({ ...current, currentDate: date, isChangingDate: true, parentRecoveries: [] }))
    if (dateTransitionFrameRef.current !== null) cancelAnimationFrame(dateTransitionFrameRef.current)
    dateTransitionFrameRef.current = requestAnimationFrame(() => {
      dateTransitionFrameRef.current = null
      setState(current => ({ ...current, isChangingDate: false }))
    })
  }, [clearSharedTarget])

  const navigableDates = useMemo(
    () => navigableFootyDates(state.availableDates, state.today),
    [state.availableDates, state.today],
  )

  const initialSetupDone = useRef(false)
  useEffect(() => {
    if (initialSetupDone.current) return
    initialSetupDone.current = true
    requestResync('initial')
  }, [requestResync])

  // Re-bucket in the new timezone without changing the selected calendar date.
  const previousModeRef = useRef(mode)
  useEffect(() => {
    if (previousModeRef.current === mode) return
    previousModeRef.current = mode
    refreshToday()
    requestResync('timezone-change')
  }, [mode, refreshToday, requestResync])

  useEffect(() => {
    let wakeTimer: ReturnType<typeof setTimeout> | null = null
    let forceRestart = false
    const scheduleWake = (restart: boolean) => {
      forceRestart ||= restart
      if (wakeTimer) return
      wakeTimer = setTimeout(() => {
        wakeTimer = null
        if (!canUseNetwork()) return
        refreshToday()
        reconnectAttempts.current = 0
        const shouldRestart = forceRestart
        forceRestart = false
        // Foreground can arrive without visibilitychange and with an existing
        // stream. Reconcile now, even if no new SSE marker or match follows.
        // A later connection marker still closes the registration gap.
        requestResync('browser-foreground')
        if (shouldRestart) restartSSE()
        else connectSSERef.current()
      }, 0)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') scheduleWake(false)
      else {
        suspendRecovery()
        disconnectSSE()
      }
    }
    const onPageHide = () => {
      streamSuspendedRef.current = true
      suspendRecovery()
      disconnectSSE()
    }
    const onPageShow = () => {
      streamSuspendedRef.current = false
      scheduleWake(true)
    }
    const onFocus = (event: FocusEvent) => {
      // Input/button focus is not a browser return. Keep healthy SSE on a
      // window-focus return; the snapshot still verifies authoritative data.
      if (event.target === window) scheduleWake(false)
    }
    const onOnline = () => scheduleWake(true)
    const onOffline = () => {
      suspendRecovery()
      disconnectSSE()
    }

    snapshotRecovery.disposed = false
    connectSSERef.current()
    document.addEventListener('visibilitychange', onVisibility)
    document.addEventListener('freeze', onPageHide)
    document.addEventListener('resume', onPageShow)
    window.addEventListener('focus', onFocus)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('pageshow', onPageShow)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      if (wakeTimer) clearTimeout(wakeTimer)
      document.removeEventListener('visibilitychange', onVisibility)
      document.removeEventListener('freeze', onPageHide)
      document.removeEventListener('resume', onPageShow)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', onPageShow)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [canUseNetwork, disconnectSSE, refreshToday, requestResync, restartSSE, snapshotRecovery, suspendRecovery])

  useEffect(() => {
    const watchdog = setInterval(() => {
      const lastMessageAt = streamLastMessageAtRef.current
      if (
        eventSourceRef.current &&
        lastMessageAt !== null &&
        canUseNetwork() &&
        Date.now() - lastMessageAt > STREAM_STALE_MS
      ) restartSSE()
    }, STREAM_WATCHDOG_MS)
    return () => clearInterval(watchdog)
  }, [canUseNetwork, restartSSE])

  // Midnight updates the calendar, not the user's selection. This must also
  // run for historical/future views without waiting for a match event.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      const now = new Date()
      const next = mode === 'utc'
        ? Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
        : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime()
      timer = setTimeout(() => {
        refreshToday()
        if (document.visibilityState !== 'hidden') {
          requestResync('midnight')
        }
        schedule()
      }, Math.max(1000, next - now.getTime() + 250))
    }
    schedule()
    return () => clearTimeout(timer)
  }, [mode, refreshToday, requestResync])

  useEffect(() => () => {
    snapshotRecovery.disposed = true
    snapshotRecovery.pending = false
    snapshotGenerationRef.current++
    for (const controller of parentRequests.current.values()) controller.abort()
    parentRequests.current.clear()
    if (resyncTimer.current) clearTimeout(resyncTimer.current)
    resyncTimer.current = null
    snapshotRecovery.retryScheduled = false
    if (dateTransitionFrameRef.current !== null) cancelAnimationFrame(dateTransitionFrameRef.current)
    snapshotAbortRef.current?.abort()
    targetAbortRef.current?.abort()
    cancelSearch()
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current)
    eventSourceRef.current?.close()
    eventSourceRef.current = null
  }, [cancelSearch, snapshotRecovery])

  const enterSearch = useCallback(() => {
    cancelSearch()
    setState(current => ({
      ...current, searchMode: true, searchQuery: '', searchResults: [],
      isSearching: false, searchTotalFixtures: 0,
    }))
  }, [cancelSearch])

  const exitSearch = useCallback(() => {
    cancelSearch()
    setState(current => ({
      ...current,
      searchMode: false,
      searchQuery: '',
      searchResults: [],
      isSearching: false,
      searchTotalFixtures: 0,
    }))
  }, [cancelSearch])

  const executeSearch = useCallback((query: string) => {
    // Invalidate at the keystroke, not when the next debounced fetch begins.
    // Abort saves work; the generation also rejects responses that ignore it.
    cancelSearch()
    const generation = searchGenerationRef.current
    const searchable = query.trim().length >= 2
    setState(current => ({
      ...current, searchQuery: query, searchResults: [], searchTotalFixtures: 0,
      isSearching: searchable,
    }))
    if (!searchable) return

    const controller = new AbortController()
    searchAbortRef.current = controller
    const isCurrent = () => !controller.signal.aborted && generation === searchGenerationRef.current

    searchDebounceRef.current = setTimeout(async () => {
      searchDebounceRef.current = null
      if (!isCurrent()) return
      try {
        const response = await fetch(`${API_BASE}/search?q=${encodeURIComponent(query.trim())}`, {
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(`search returned ${response.status}`)
        const data: unknown = await response.json()
        if (!isCurrent()) return
        if (!isSearchResponse(data)) throw new Error('search response did not match the public presentation contract')
        setState(current => !isCurrent() ? current : ({
          ...current,
          searchResults: data.fixtures,
          searchTotalFixtures: data.totalFixtures,
          isSearching: false,
        }))
      } catch (error) {
        if (!isCurrent()) return
        console.error('[FootyStream] Search failed:', error)
        setState(current => !isCurrent() ? current : ({ ...current, isSearching: false }))
      } finally {
        if (searchAbortRef.current === controller) searchAbortRef.current = null
      }
    }, 300)
  }, [cancelSearch])

  const renderedFixtures = useMemo(
    () => mergeSharedTargetFixture(state.fixtures, state.sharedTarget),
    [state.fixtures, state.sharedTarget],
  )

  const contextValue: FootyContextValue = {
    ...state,
    getLiveDiagnostics: diagnostics.snapshot,
    fixtures: renderedFixtures,
    navigableDates,
    setDate,
    resolveSharedTarget,
    clearSharedTarget,
    enterSearch,
    exitSearch,
    executeSearch,
  }

  return <FootyStreamContext.Provider value={contextValue}>{children}</FootyStreamContext.Provider>
}

export function useFootyStream(): FootyContextValue {
  const context = useContext(FootyStreamContext)
  if (!context) throw new Error('useFootyStream must be used within a FootyStreamProvider')
  return context
}
