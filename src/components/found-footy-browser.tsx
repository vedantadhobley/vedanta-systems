import { useState, useCallback, useEffect, useRef, memo, useMemo } from 'react'
import { RiCloseLine, RiCloseFill, RiShareBoxLine, RiShareBoxFill, RiDownload2Line, RiDownload2Fill, RiCheckFill, RiVidiconFill, RiScan2Line, RiHourglass2Line, RiHourglass2Fill, RiExpandUpDownLine, RiExpandUpDownFill, RiContractUpDownLine, RiContractUpDownFill, RiVolumeMuteLine, RiPlayFill, RiErrorWarningLine, RiArrowLeftSLine, RiArrowLeftSFill, RiArrowRightSLine, RiArrowRightSFill, RiArrowGoBackLine, RiArrowGoBackFill, RiArrowGoForwardLine, RiArrowGoForwardFill, RiSearchLine, RiSearchFill } from '@remixicon/react'
import type {
  Fixture,
  FootyEvent,
  FootyVideo,
  SearchDateGroup,
  SearchFixture,
  SharedEventTarget,
  SharedMediaState,
} from '@/types/found-footy'
import { cn } from '@/lib/utils'
import { EventCardIcon } from '@/components/event-card-icon'
import { useTimezone } from '@/contexts/timezone-context'
import { DynamicRegion } from '@/components/dynamic-region'
import {
  formatKickoffCountdown,
  getFixturePresentationState,
  orderFixturesForPresentation,
} from '@/lib/found-footy-presentation'
import { formatFixtureIndicator } from '@/lib/found-footy-live'
import { formatEventSubtitle, formatEventTitle } from '@/lib/found-footy-display'
import { RiFullscreenLine, RiFullscreenFill, RiFullscreenExitLine, RiFullscreenExitFill } from '@remixicon/react'
import { useVideoFullscreen } from '@/lib/use-video-fullscreen'

// Competition group label: "{country} - {name}". League only — NO round: fixtures within one
// league can span matchweeks on the same day, so round is a per-fixture property, not a group
// one. country is blank for some continental comps (UEFA CL / Super Cup — found-footy leaves it
// empty, not "World"), so fall back to name alone.
function competitionLabel(league: Fixture['league']): string {
  return league.country ? `${league.country} - ${league.name}` : league.name
}

// Matchweek/round for a fixture ROW. In the grouped view the header carries the league, so the
// row only shows the part that varies per fixture: "Regular Season - 5" -> "MW 5"; cup rounds
// ("Round of 64", "Final", "Group Stage") shown as-is; roundless comps -> "" (no line).
function formatRound(league: Fixture['league']): string {
  return league.round_label
}

// Synced pulse animation - all icons sync to wall clock
// Each icon calculates delay at mount: -(Date.now() % duration)
// This makes all icons appear to have started at the same epoch-aligned time
const PULSE_DURATION_MS = 2000

// Hook to get synced animation delay - calculated once at mount
function useSyncedPulseDelay(): string {
  const [delay] = useState(() => `-${Date.now() % PULSE_DURATION_MS}ms`)
  return delay
}

// Animated icons for scanning states - synced to wall clock
function ValidatingIcon({ className }: { className?: string }) {
  const delay = useSyncedPulseDelay()
  return <RiScan2Line className={cn("animate-pulse", className)} style={{ animationDelay: delay }} />
}

function ExtractingIcon({ className }: { className?: string }) {
  const delay = useSyncedPulseDelay()
  return <RiVidiconFill className={cn("animate-pulse", className)} style={{ animationDelay: delay }} />
}

// Icon for the producer's unidentified-player presentation state.
function UnknownPlayerIcon({ className }: { className?: string }) {
  return (
    <RiErrorWarningLine className={className} />
  )
}

// Copy text to the clipboard, working in dev too. navigator.clipboard only exists in a secure
// context (HTTPS / localhost); dev is served over plain HTTP on the tailnet, where it's
// undefined — so fall back to the legacy execCommand textarea hack. Prod (HTTPS) uses the
// modern API.
async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (window.isSecureContext && navigator.clipboard) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch { /* fall through to the legacy path */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.top = '0'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

// Video info for modal and sharing
interface VideoInfo {
  url: string
  shareId: string
  title: string
  subtitle: string
  eventId: string
  mediaState?: SharedMediaState
  availableReplacement?: { url: string; shareId: string }
}

// URL params for deep linking
interface InitialVideoParams {
  eventId: string
  shareId?: string  // clip share_id from ?s= — if provided, open that clip (self-upgrades)
  navigationKey: string
}

interface FoundFootyBrowserProps {
  fixtures: Fixture[]
  today: string               // Reactive current day; independent of selection
  isLoading: boolean  // True until the first authoritative fixture snapshot settles
  isChangingDate?: boolean  // True during date navigation (prevents scroll reset)
  initialVideo?: InitialVideoParams | null  // From URL params
  hasSharedVideoRoute: boolean  // Router entry has v; local overlay URL reflection does not
  // Calendar navigation
  currentDate: string          // YYYY-MM-DD format
  navigableDates: string[]     // Dates the user can navigate to (descending). See FootyStreamContext.
  onSelectDate: (date: string) => void
  sharedTarget: SharedEventTarget | null
  sharedTargetStatus: 'idle' | 'loading' | 'ready' | 'not-found' | 'error'
  onOpenVideoRoute?: (eventId: string, shareId: string) => void
  onCloseVideoRoute?: () => void
  // Search
  searchMode: boolean
  searchQuery: string
  searchResults: SearchFixture[]
  isSearching: boolean
  onEnterSearch: () => void
  onExitSearch: () => void
  onSearch: (query: string) => void
}

export function FoundFootyBrowser({ 
  fixtures,
  today,
  isLoading,
  isChangingDate,
  initialVideo,
  hasSharedVideoRoute,
  currentDate,
  navigableDates,
  onSelectDate,
  sharedTarget,
  sharedTargetStatus,
  onOpenVideoRoute,
  onCloseVideoRoute,
  searchMode,
  searchQuery,
  searchResults,
  isSearching,
  onEnterSearch,
  onExitSearch,
  onSearch
}: FoundFootyBrowserProps) {
  const [expandedCompetition, setExpandedCompetition] = useState<number | null>(null)
  const [expandedFixture, setExpandedFixture] = useState<number | null>(null)
  const [expandedEvent, setExpandedEvent] = useState<string | null>(null)
  const [videoModal, setVideoModal] = useState<VideoInfo | null>(null)
  const autoOpenedTargetRef = useRef<string | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  
  const { mode, formatTime, getTimezoneAbbr, getDateForTimestamp } = useTimezone()
  
  // Format date for display (e.g., "Sat, Jan 25") - respects timezone mode
  const formatDateDisplay = useCallback((dateStr: string): string => {
    const date = new Date(dateStr + 'T12:00:00Z')
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: mode === 'utc' ? 'UTC' : undefined
    })
  }, [mode])
  
  // Check if viewing today (timezone-aware)
  const isToday = currentDate === today

  // Timezone-scoped search: filter staging fixtures to only those within viewable date range
  const { filteredSearchResults, filteredSearchCount } = useMemo(() => {
    if (!searchResults.length) return { filteredSearchResults: [] as SearchDateGroup[], filteredSearchCount: 0 }

    // Cutoff: max date in navigableDates (today or next future date with fixtures)
    const cutoffDate = navigableDates.length > 0
      ? navigableDates[0]  // Already sorted newest-first
      : today
    
    // Flatten, filter, and regroup by timezone-local date
    const groupMap = new Map<string, SearchDateGroup['fixtures']>()
    let count = 0
    
    for (const fixture of searchResults) {
      const localDate = getDateForTimestamp(fixture.kickoff)
      const isStaging = getFixturePresentationState(fixture) === 'upcoming'

      // Skip staging fixtures beyond the timezone-scoped cutoff
      if (isStaging && localDate > cutoffDate) continue

      count++
      const existing = groupMap.get(localDate)
      if (existing) {
        existing.push(fixture)
      } else {
        groupMap.set(localDate, [fixture])
      }
    }
    
    // Sort groups by date descending (newest first)
    const sorted = [...groupMap.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, fixtures]) => ({
        date,
        fixtures: orderFixturesForPresentation(fixtures),
      }))
    
    return { filteredSearchResults: sorted, filteredSearchCount: count }
  }, [searchResults, navigableDates, today, getDateForTimestamp])

  // Check if we can navigate
  const currentIndex = navigableDates.indexOf(currentDate)
  const olderDate = currentIndex >= 0
    ? navigableDates[currentIndex + 1]
    : navigableDates.find(date => date < currentDate)
  const newerDates = currentIndex === -1 ? navigableDates.filter(date => date > currentDate) : []
  const newerDate = currentIndex > 0
    ? navigableDates[currentIndex - 1]
    : newerDates[newerDates.length - 1]
  const canGoNext = !!newerDate
  const canGoPrevious = !!olderDate
  
  // Memoize close handler to prevent VideoModal re-renders
  const closeVideoModal = useCallback(() => {
    setVideoModal(null)
    onCloseVideoRoute?.()
  }, [onCloseVideoRoute])

  const watchUpdatedClip = useCallback(() => {
    setVideoModal(current => current?.availableReplacement ? {
      ...current,
      url: current.availableReplacement.url,
      shareId: current.availableReplacement.shareId,
      availableReplacement: undefined,
    } : current)
  }, [])
  
  // Video playback and live data have independent lifecycles.
  const openVideoModal = useCallback((info: VideoInfo) => {
    if (info.shareId) onOpenVideoRoute?.(info.eventId, info.shareId)
    setVideoModal(info)
  }, [onOpenVideoRoute])

  const allFixtures = useMemo(() => orderFixturesForPresentation(fixtures), [fixtures])

  // Toggle fixture - close others
  const toggleFixture = useCallback((fixtureId: number) => {
    setExpandedFixture(prev => prev === fixtureId ? null : fixtureId)
    setExpandedEvent(null) // Close any open event
  }, [])

  // Toggle event - close others
  const toggleEvent = useCallback((eventId: string) => {
    setExpandedEvent(prev => prev === eventId ? null : eventId)
  }, [])

  // Toggle competition — one league open at a time (same accordion rule as fixtures/events).
  // Switching leagues resets the inner fixture/event accordion; their path belongs to the
  // league being collapsed.
  const toggleCompetition = useCallback((leagueId: number) => {
    setExpandedCompetition(prev => prev === leagueId ? null : leagueId)
    setExpandedFixture(null)
    setExpandedEvent(null)
  }, [])

  // The controls above the fixture region are a stable visual boundary. Keep
  // them at the same viewport position while the selected date and disclosure
  // state change together; only the fixture region below is allowed to resize.
  const prepareDateChange = useCallback(() => {
    setExpandedCompetition(null)
    setExpandedFixture(null)
    setExpandedEvent(null)
  }, [])

  const handleGoToToday = useCallback(() => {
    prepareDateChange()
    onSelectDate(today)
  }, [today, onSelectDate, prepareDateChange])

  const handlePreviousDate = useCallback(() => {
    if (!olderDate) return
    prepareDateChange()
    onSelectDate(olderDate)
  }, [olderDate, onSelectDate, prepareDateChange])

  const handleNextDate = useCallback(() => {
    if (!newerDate) return
    prepareDateChange()
    onSelectDate(newerDate)
  }, [newerDate, onSelectDate, prepareDateChange])

  // A route target owns its projection independently of the bounded snapshot.
  // Open it once per browser-history entry after the projection commits.
  useEffect(() => {
    if (!initialVideo || sharedTargetStatus !== 'ready' || !sharedTarget) return
    const targetKey = `${initialVideo.navigationKey}:${initialVideo.eventId}:${initialVideo.shareId || ''}`
    if (autoOpenedTargetRef.current === targetKey) return
    const fixture = sharedTarget.fixture
    const event = fixture.events.find(candidate => candidate.id === initialVideo.eventId)
    if (!event) return
    autoOpenedTargetRef.current = targetKey

    setExpandedCompetition(fixture.league.id)
    setExpandedFixture(fixture.id)
    setExpandedEvent(event.id)

    const shareId = initialVideo.shareId
    if (!shareId) return
    const mediaState = sharedTarget.media?.state || 'unknown'
    const matched = event.videos.find(video => video.share_id === shareId)
    const url = matched?.url || `/api/found-footy/video/${shareId}`
    let cancelled = false
    let secondFrame = 0
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        if (cancelled) return
        setVideoModal({
          url,
          shareId,
          title: formatEventTitle(fixture, event),
          subtitle: formatEventSubtitle(event),
          eventId: event.id,
          mediaState,
        })
      })
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(firstFrame)
      if (secondFrame) cancelAnimationFrame(secondFrame)
    }
  }, [initialVideo, sharedTarget, sharedTargetStatus])

  // Format kickoff time like "19:30 EST" - respects timezone toggle
  const formatKickoff = useCallback((dateStr: string) => {
    const date = new Date(dateStr)
    return `${formatTime(date)} ${getTimezoneAbbr()}`
  }, [formatTime, getTimezoneAbbr])

  // Only the actual current-day view includes playing carryover. Midnight
  // changes that relationship without navigating or resetting disclosures.
  const currentFilteredFixtures = useMemo(
    () => orderFixturesForPresentation(allFixtures.filter(fixture => (
      isToday && fixture.presentation_state === 'playing'
    ) || getDateForTimestamp(fixture.kickoff) === currentDate)),
    [allFixtures, currentDate, isToday, getDateForTimestamp],
  )
  
  // Disclosure belongs to the selected date, not to video-route changes. A
  // local clip updates v/s while the existing accordion remains authoritative.
  const previousDateRef = useRef(currentDate)
  useEffect(() => {
    const previousDate = previousDateRef.current
    previousDateRef.current = currentDate
    if (previousDate === currentDate) return
    if (initialVideo && sharedTargetStatus === 'ready' && sharedTarget) return
    setExpandedCompetition(null)
    setExpandedFixture(null)
    setExpandedEvent(null)
    // Don't close video modal - let user finish watching
  }, [currentDate, initialVideo, sharedTarget, sharedTargetStatus])

  // A clean history entry can select the same date as the target it replaces,
  // so currentDate alone cannot detect that transition. Route intent owns this
  // reset; Back can then reopen the target and Forward restores a closed date.
  useEffect(() => {
    if (hasSharedVideoRoute) return
    autoOpenedTargetRef.current = null
    setExpandedCompetition(null)
    setExpandedFixture(null)
    setExpandedEvent(null)
    setVideoModal(null)
  }, [hasSharedVideoRoute])

  // Visual-only workbench on the existing dev page. These are two public clips
  // of the same event; no live replacement detection or backend change is implied.
  const previewUpdatedClip = import.meta.env.DEV &&
    new URLSearchParams(window.location.search).get('previewClipUpdate') === '1'
  // Bundled media keeps layout review usable when the dev API or old shared
  // clips are unavailable. This is not fixture data and never ships as a route.
  const previewPlayer = import.meta.env.DEV &&
    new URLSearchParams(window.location.search).get('previewPlayer') === '1'
  useEffect(() => {
    if (previewPlayer) {
      setVideoModal({
        url: '/videos/moon.mp4',
        shareId: '',
        eventId: '',
        title: 'Player layout preview',
        subtitle: 'Bundled sample video — rotate your phone to compare layouts',
      })
      return
    }
    if (!previewUpdatedClip) return
    setVideoModal({
      url: 'https://vedanta.systems/api/found-footy/video/s_485b6fbff747',
      shareId: 's_485b6fbff747',
      title: 'Joao Felix (Pedro Neto) — Norway 0 - (1) Portugal',
      subtitle: "17' Goal - Joao Felix (Pedro Neto)",
      eventId: '03457654-2840-496a-8547-94b21049d771',
      availableReplacement: {
        url: 'https://vedanta.systems/api/found-footy/video/s_38e9f9e0d9ab',
        shareId: 's_38e9f9e0d9ab',
      },
    })
  }, [previewUpdatedClip, previewPlayer])
  
  // Geometry belongs to DynamicRegion; never show another date's fixtures to
  // preserve height while the selected date changes.
  const allDateFixtures = currentFilteredFixtures

  // Group by competition while preserving Found Footy's explicit priority.
  const competitionGroups = useMemo(() => {
    const groups = new Map<number, { league: Fixture['league']; fixtures: Fixture[] }>()
    for (const f of allDateFixtures) {
      const id = f.league.id
      let grp = groups.get(id)
      if (!grp) { grp = { league: f.league, fixtures: [] }; groups.set(id, grp) }
      grp.fixtures.push(f)
    }
    return Array.from(groups.values())
      .map(g => ({
        ...g,
        liveCount: g.fixtures.filter(f => getFixturePresentationState(f) === 'playing').length,
        hasFinal: g.fixtures.some(f => f.league.round_kind === 'final'),
      }))
      .sort((a, b) => a.league.priority - b.league.priority || a.league.id - b.league.id)
  }, [allDateFixtures])

  // Check if we have any fixtures for this date
  const hasFixtures = allDateFixtures.length > 0
  const isResolvingSharedTarget = !!initialVideo && (
    sharedTargetStatus === 'idle' || sharedTargetStatus === 'loading'
  )

  return (
    <div className="font-mono" style={{ fontSize: 'var(--text-size-base)' }}>
      {/* System advisory */}
      <div className="mb-6 border border-corpo-border/50 bg-corpo-bg/50 p-4">
        <div className="space-y-2 text-corpo-text/60 text-sm font-light">
          <div className="text-corpo-text/40 uppercase tracking-wider text-xs">
            // SYSTEM ADVISORY
          </div>
          <p>
            Automated content aggregation system. Video feeds are not manually filtered.
            Content may include material unsuitable for all viewers. Viewer discretion advised.
          </p>
          <p className="text-corpo-text/40">
            No endorsement implied. All footage property of respective rights holders.
          </p>
        </div>
      </div>

      {/* Navigation bar - uses global .nav-btn CSS from header.tsx */}
      <div className="mb-4 flex items-center justify-between border border-corpo-border bg-corpo-bg/50 px-3 py-2">
        {searchMode ? (
          <>
            {/* Search mode: back button, input, clear */}
            <button
              onClick={onExitSearch}
              onTouchStart={() => {}}
              className="nav-btn flex items-center p-1"
              aria-label="Exit search"
            >
              <RiArrowLeftSLine className="icon-line w-5 h-5" />
              <RiArrowLeftSFill className="icon-fill w-5 h-5" />
            </button>
            
            <form
              className="flex-1 flex mx-2"
              onSubmit={(e) => {
                e.preventDefault()
                searchInputRef.current?.blur()
              }}
            >
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => onSearch(e.target.value)}
                placeholder="Search teams, players..."
                className="flex-1 bg-transparent border-none outline-none text-corpo-text font-medium text-center placeholder:text-corpo-text/30 [&::-webkit-search-cancel-button]:hidden"
                style={{ fontSize: 'var(--text-size-base)' }}
                autoFocus
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
              />
            </form>
            
            <button
              onMouseDown={(e) => {
                // Prevent button from stealing focus from input (keeps keyboard open on mobile)
                e.preventDefault()
              }}
              onClick={() => {
                onSearch('')
                searchInputRef.current?.focus()
              }}
              onTouchStart={() => {}}
              disabled={!searchQuery}
              className="nav-btn flex items-center p-1"
              aria-label="Clear search"
            >
              <RiCloseLine className="icon-line w-5 h-5" />
              <RiCloseFill className="icon-fill w-5 h-5" />
            </button>
          </>
        ) : (
          <>
            {/* Normal mode: < Date with search/today icons > */}
            <button
              onClick={handlePreviousDate}
              onTouchStart={() => {}}
              disabled={!canGoPrevious}
              className="nav-btn flex items-center p-1"
              aria-label="Previous date"
            >
              <RiArrowLeftSLine className="icon-line w-5 h-5" />
              <RiArrowLeftSFill className="icon-fill w-5 h-5" />
            </button>
            
            {/* Center group: search icon, date, today icon */}
            <div className="flex items-center gap-3">
              <button
                onClick={onEnterSearch}
                onTouchStart={() => {}}
                className="nav-btn flex items-center p-1"
                aria-label="Search"
              >
                <RiSearchLine className="icon-line w-4 h-4" />
                <RiSearchFill className="icon-fill w-4 h-4" />
              </button>
              <time dateTime={currentDate} className="text-corpo-text font-medium">
                {formatDateDisplay(currentDate)}
              </time>
              {isToday ? (
                <span className="p-1 text-lavender" aria-label="Currently on today">
                  <RiCheckFill className="w-4 h-4" />
                </span>
              ) : currentDate < today ? (
                <button
                  onClick={handleGoToToday}
                  onTouchStart={() => {}}
                  className="nav-btn flex items-center p-1"
                  aria-label="Go to today"
                  title="Go forward to today"
                >
                  <RiArrowGoForwardLine className="icon-line w-4 h-4" />
                  <RiArrowGoForwardFill className="icon-fill w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={handleGoToToday}
                  onTouchStart={() => {}}
                  className="nav-btn flex items-center p-1"
                  aria-label="Go to today"
                  title="Go back to today"
                >
                  <RiArrowGoBackLine className="icon-line w-4 h-4" />
                  <RiArrowGoBackFill className="icon-fill w-4 h-4" />
                </button>
              )}
            </div>
            
            {/* Next button */}
            <button
              onClick={handleNextDate}
              onTouchStart={() => {}}
              disabled={!canGoNext}
              className="nav-btn flex items-center p-1"
              aria-label="Next date"
            >
              <RiArrowRightSLine className="icon-line w-5 h-5" />
              <RiArrowRightSFill className="icon-fill w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* Content: search results or normal fixture list */}
      <DynamicRegion>
      {isResolvingSharedTarget ? (
        <div className="text-corpo-text/50 py-8 text-center" role="status">
          <span className="animate-pulse">Loading shared event...</span>
        </div>
      ) : initialVideo && sharedTargetStatus === 'not-found' ? (
        <div className="text-corpo-text/50 py-8 text-center" role="status">
          Shared event not found
        </div>
      ) : initialVideo && sharedTargetStatus === 'error' ? (
        <div className="text-corpo-text/50 py-8 text-center" role="status">
          Shared event is temporarily unavailable
        </div>
      ) : searchMode ? (
        <div>
          {isSearching ? (
            <div className="text-corpo-text/50 py-8 text-center">
              <span className="animate-pulse">Searching...</span>
            </div>
          ) : searchQuery.trim().length < 2 ? (
            <div className="text-corpo-text/40 py-8 text-center font-light">
              Type at least 2 characters to search
            </div>
          ) : filteredSearchResults.length === 0 ? (
            <div className="text-corpo-text/50 py-8 text-center">
              No results for "{searchQuery}"
            </div>
          ) : (
            <>
              <div className="text-lavender text-sm font-light mb-3 px-1">
                {filteredSearchCount} fixture{filteredSearchCount !== 1 ? 's' : ''} found
              </div>
              {filteredSearchResults.map((group, groupIndex) => (
                <div key={group.date} className={cn("mb-3", groupIndex > 0 && "mt-6")}>
                  {/* Date header */}
                  <div className="text-corpo-text/50 text-sm font-light mb-1 px-1 uppercase tracking-wider">
                    {formatDateDisplay(group.date)}
                  </div>
                  <div className="space-y-1">
                    {group.fixtures.map(fixture => {
                      const isPending = getFixturePresentationState(fixture) === 'upcoming'
                      return isPending ? (
                        <StagingFixtureItem
                          key={fixture.id}
                          fixture={fixture}
                          formatKickoff={formatKickoff}
                          searchTeamMatch={fixture.search_match.home_team || fixture.search_match.away_team}
                        />
                      ) : (
                        <FixtureItem
                          key={fixture.id}
                          fixture={fixture}
                          formatKickoff={formatKickoff}
                          isExpanded={expandedFixture === fixture.id}
                          expandedEvent={expandedEvent}
                          onToggle={() => toggleFixture(fixture.id)}
                          onToggleEvent={toggleEvent}
                          onOpenVideo={openVideoModal}
                          searchMatchedEventIds={fixture.search_match.events.map(match => match.event_id)}
                          searchTeamMatch={fixture.search_match.home_team || fixture.search_match.away_team}
                        />
                      )
                    })}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      ) : (
        /* Normal fixtures list for current date */
        <div className="space-y-1">
          {isLoading ? (
            <div className="text-corpo-text/50 py-8 text-center">
              <span className="animate-pulse">Loading fixtures...</span>
            </div>
          ) : !hasFixtures && !isChangingDate ? (
            <div className="text-corpo-text/50 py-8 text-center">
              No fixtures for {formatDateDisplay(currentDate)}
            </div>
          ) : (
            <>
              {competitionGroups.map(group => {
                const isLockedOpen = group.hasFinal
                const isOpen = isLockedOpen || expandedCompetition === group.league.id
                return (
                  <div key={group.league.id}>
                    {isLockedOpen ? (
                      /* A final locks its competition open, including a same-day third-place match. No toggle. */
                      <div
                        className="w-full flex items-center gap-2 px-1 py-1.5"
                        style={{ fontSize: 'var(--text-size-base)' }}
                      >
                        <RiArrowRightSFill className="w-4 h-4 transition-none flex-shrink-0 text-lavender/70 rotate-90" />
                        <span className="flex-1 min-w-0 truncate text-lavender/70 font-light uppercase tracking-wider">
                          {competitionLabel(group.league)}
                        </span>
                        {group.liveCount > 0 && (
                          <span className="flex-shrink-0 text-xs font-light uppercase tracking-wider tabular-nums" style={{ color: '#e5484d' }}>
                            {group.liveCount} live
                          </span>
                        )}
                      </div>
                    ) : (
                      /* Competition header — collapsible; one league open at a time */
                      <button
                        onClick={() => toggleCompetition(group.league.id)}
                        onTouchStart={() => {}} // required for iOS :active (group-active) to fire
                        className="group w-full flex items-center gap-2 px-1 py-1.5 text-left transition-none"
                        style={{ fontSize: 'var(--text-size-base)' }}
                      >
                        {/* Line by default, Fill on hover/active — same pattern as the fixture
                            icons, but color held at lavender (no dim→bright). Rotates to point
                            down when open. */}
                        <RiArrowRightSLine className={cn(
                          "w-4 h-4 transition-none flex-shrink-0 text-lavender/70 group-hover:hidden group-active:hidden",
                          isOpen && "rotate-90"
                        )} />
                        <RiArrowRightSFill className={cn(
                          "w-4 h-4 transition-none flex-shrink-0 text-lavender/70 hidden group-hover:block group-active:block",
                          isOpen && "rotate-90"
                        )} />
                        <span className="flex-1 min-w-0 truncate text-lavender/70 font-light uppercase tracking-wider">
                          {competitionLabel(group.league)}
                        </span>
                        {group.liveCount > 0 && (
                          <span className="flex-shrink-0 text-xs font-light uppercase tracking-wider tabular-nums" style={{ color: '#e5484d' }}>
                            {group.liveCount} live
                          </span>
                        )}
                        <span className="flex-shrink-0 tabular-nums text-corpo-text/40 text-sm">
                          [{group.fixtures.length}]
                        </span>
                      </button>
                    )}
                    {isOpen && (
                      <div className="space-y-1 mt-1 mb-2">
                        {group.fixtures.map(fixture => {
                          // Check if fixture is still pending (not started)
                          const isPending = getFixturePresentationState(fixture) === 'upcoming'

                          return isPending ? (
                            <StagingFixtureItem
                              key={fixture.id}
                              fixture={fixture}
                              formatKickoff={formatKickoff}
                              roundOnly
                            />
                          ) : (
                            <FixtureItem
                              key={fixture.id}
                              fixture={fixture}
                              formatKickoff={formatKickoff}
                              isExpanded={expandedFixture === fixture.id}
                              expandedEvent={expandedEvent}
                              onToggle={() => toggleFixture(fixture.id)}
                              onToggleEvent={toggleEvent}
                              onOpenVideo={openVideoModal}
                              roundOnly
                            />
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </>
          )}
        </div>
      )}

      </DynamicRegion>

      {/* Video Modal */}
      {videoModal && (
        <MemoizedVideoModal 
          url={videoModal.url} 
          shareId={videoModal.shareId}
          title={videoModal.title}
          subtitle={videoModal.subtitle}
          eventId={videoModal.eventId}
          mediaState={videoModal.mediaState || 'available'}
          replacementKey={videoModal.availableReplacement?.shareId}
          onWatchReplacement={watchUpdatedClip}
          previewOnly={previewUpdatedClip || previewPlayer}
          onClose={closeVideoModal} 
        />
      )}
    </div>
  )
}

// Keep schedule metadata on its own row in every presentation state. Its width
// must not take space from the team names or the live clock/status above it.
function FixtureMetadata({ competitionText, date, kickoffTime, countdown }: {
  competitionText: string
  date: string
  kickoffTime: string
  countdown?: string
}) {
  return (
    <span className="flex items-baseline gap-2 min-w-0 text-sm font-light">
      {competitionText && (
        <span className={cn("truncate flex-1 min-w-0", competitionText === 'Final' ? "text-lavender" : "text-corpo-text/40")}>{competitionText}</span>
      )}
      <span className="ml-auto text-corpo-text/40 flex-shrink-0 tabular-nums">
        {countdown && <span data-fixture-countdown>{countdown} · </span>}
        <time dateTime={date} aria-label={`Scheduled kickoff ${kickoffTime}`}>{kickoffTime}</time>
      </span>
    </span>
  )
}

// Staging fixture item - matches FixtureItem style but shows countdown to kickoff
interface StagingFixtureItemProps {
  fixture: Fixture
  formatKickoff: (dateStr: string) => string
  searchTeamMatch?: boolean
  roundOnly?: boolean   // grouped view: header owns the league, so the row shows only the matchweek
}

function StagingFixtureItem({ fixture, formatKickoff, searchTeamMatch, roundOnly }: StagingFixtureItemProps) {
  const [countdown, setCountdown] = useState<string>('')

  const { home, away, league } = fixture
  const kickoffTime = formatKickoff(fixture.kickoff)
  const competitionText = roundOnly
    ? formatRound(league)
    : `${competitionLabel(league)}${league.round_label ? ` (${league.round_label})` : ''}`
  
  // Calculate and update countdown - synced to minute boundary
  useEffect(() => {
    let intervalId: NodeJS.Timeout | null = null
    
    const updateCountdown = () => {
      setCountdown(formatKickoffCountdown(fixture.kickoff))
    }
    
    updateCountdown()
    
    // Calculate ms until next minute boundary
    const now = new Date()
    const msUntilNextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds()
    
    // First timeout syncs to minute boundary, then interval every 60s
    const timeoutId = setTimeout(() => {
      updateCountdown()
      intervalId = setInterval(updateCountdown, 60000)
    }, msUntilNextMinute)
    
    return () => {
      clearTimeout(timeoutId)
      if (intervalId) clearInterval(intervalId)
    }
  }, [fixture.kickoff])

  return (
    <div className={cn("border border-corpo-border", searchTeamMatch && "shadow-[inset_2px_0_0_0_hsl(var(--lavender))]")}>
      <div
        className="group w-full flex items-center gap-2 px-3 py-2 text-left transition-none text-corpo-text hover:text-corpo-light"
        style={{ fontSize: 'var(--text-size-base)' }}
      >
        {/* Hourglass icon for pending fixtures - filled on hover via CSS */}
        <RiHourglass2Line className="w-4 h-4 flex-shrink-0 text-corpo-text/50 group-hover:hidden" />
        <RiHourglass2Fill className="w-4 h-4 flex-shrink-0 text-corpo-text/50 hidden group-hover:block" />
        
        {/* Each row owns its right-hand content independently. The longer
            schedule must not reserve that width beside the team names. */}
        <span className="flex-1 flex flex-col min-w-0">
          <span className="flex items-center gap-2 min-w-0">
            <span className="truncate flex-1 min-w-0">
              <span>{home.name}</span>
              <span className="text-corpo-text/50 mx-2">vs</span>
              <span>{away.name}</span>
            </span>
            <span className="text-corpo-text/60 flex-shrink-0 font-light" title={fixture.status.long}>
              {formatFixtureIndicator(fixture)}
            </span>
          </span>
          <FixtureMetadata competitionText={competitionText} date={fixture.kickoff} kickoffTime={kickoffTime} countdown={countdown} />
        </span>
      </div>
    </div>
  )
}

// Date section header - UNUSED since calendar nav shows one day at a time
// Keeping for potential future use with week view
// interface DateSectionProps {
//   dateKey: string
//   date: Date
//   fixtureCount: number
//   formatDate: (date: Date) => string
//   children: React.ReactNode
// }
// function DateSection({ date, fixtureCount, formatDate, children }: DateSectionProps) { ... }

interface FixtureItemProps {
  fixture: Fixture
  formatKickoff: (dateStr: string) => string
  isExpanded: boolean
  expandedEvent: string | null
  onToggle: () => void
  onToggleEvent: (eventId: string) => void
  onOpenVideo: (info: VideoInfo) => void
  searchMatchedEventIds?: string[]  // Event IDs that matched the search query
  searchTeamMatch?: boolean          // True if fixture matched via team name
  roundOnly?: boolean                // grouped view: row shows only the matchweek
}

function FixtureItem({ 
  fixture, 
  formatKickoff,
  isExpanded, 
  expandedEvent, 
  onToggle, 
  onToggleEvent,
  onOpenVideo,
  searchMatchedEventIds,
  searchTeamMatch,
  roundOnly
}: FixtureItemProps) {
  
  const { home, away, penalty, events, league } = fixture
  const kickoffTime = formatKickoff(fixture.kickoff)
  const competitionText = roundOnly
    ? formatRound(league)
    : `${competitionLabel(league)}${league.round_label ? ` (${league.round_label})` : ''}`
  const isLive = getFixturePresentationState(fixture) === 'playing'
  const hasScore = home.score != null && away.score != null
  const showPenaltyScore = hasScore && penalty != null
  const isFinished = getFixturePresentationState(fixture) === 'finished'
  const homeWins = isFinished && home.winner === true
  const awayWins = isFinished && away.winner === true

  // Empty deferred fixtures have nothing to expand. This is data-driven; the
  // browser does not interpret provider status codes to decide interactivity.
  if (
    getFixturePresentationState(fixture) === 'deferred' &&
    events.length === 0 &&
    (home.score == null || home.score === 0) &&
    (away.score == null || away.score === 0)
  ) {
    return (
      <div className="border border-corpo-border">
        <div className="w-full flex items-center gap-2 px-3 py-2 text-corpo-text/50" style={{ fontSize: 'var(--text-size-base)' }}>
          {/* spacer keeps teams aligned with the other rows; no toggle — not clickable */}
          <span className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
          {/* Teams with 'vs' (same layout as a not-started match) + competition subtitle */}
          <span className="flex-1 flex flex-col min-w-0">
            <span className="flex items-center gap-2 min-w-0">
              <span className="truncate flex-1 min-w-0">
                <span>{home.name}</span>
                <span className="text-corpo-text/50 mx-2">vs</span>
                <span>{away.name}</span>
              </span>
              <span
                className="flex-shrink-0 text-sm uppercase tracking-wider text-corpo-text/40"
                title={fixture.status.long}
              >
                {formatFixtureIndicator(fixture)}
              </span>
            </span>
            <FixtureMetadata competitionText={competitionText} date={fixture.kickoff} kickoffTime={kickoffTime} />
          </span>
        </div>
      </div>
    )
  }

  // Preserve the producer's ordinary event order, reversed for recent-first
  // display. Removed shared targets are retained context, not a position in
  // that timeline (their clock may be unknown).
  const sortedEvents = events.filter(event => event.presentation_state !== 'removed').reverse()
  const historicalEvents = events.filter(event => event.presentation_state === 'removed')

  const renderEvent = (event: FootyEvent) => (
    <EventItem
      key={event.id}
      event={event}
      fixture={fixture}
      isExpanded={expandedEvent === event.id}
      onToggle={() => onToggleEvent(event.id)}
      onOpenVideo={onOpenVideo}
      isSearchMatch={searchMatchedEventIds?.includes(event.id)}
    />
  )
  
  // Check if any event in this fixture is still scanning
  const hasValidating = sortedEvents.some(e => e.presentation_state === 'confirming')
  const hasExtracting = sortedEvents.some(e => e.presentation_state === 'searching')
  const hasActiveScanning = hasValidating || hasExtracting

  return (
    <div className={cn("border border-corpo-border", searchTeamMatch && "shadow-[inset_2px_0_0_0_hsl(var(--lavender))]")}>
      <button
        onClick={onToggle}
        className="group w-full flex items-center gap-2 px-3 py-2 text-left transition-none text-corpo-text hover:text-corpo-light active:text-lavender"
        style={{ fontSize: 'var(--text-size-base)' }}
      >
        {/* Icons: Line version by default, Fill version on hover/active via CSS */}
        {isExpanded ? (
          <>
            <RiContractUpDownLine className="w-4 h-4 transition-none flex-shrink-0 text-corpo-text/50 group-hover:hidden group-active:hidden" />
            <RiContractUpDownFill className="w-4 h-4 transition-none flex-shrink-0 hidden group-hover:block group-hover:text-corpo-light group-active:block group-active:text-lavender" />
          </>
        ) : (
          <>
            <RiExpandUpDownLine className="w-4 h-4 transition-none flex-shrink-0 text-corpo-text/50 group-hover:hidden group-active:hidden" />
            <RiExpandUpDownFill className="w-4 h-4 transition-none flex-shrink-0 hidden group-hover:block group-hover:text-corpo-light group-active:block group-active:text-lavender" />
          </>
        )}
        
        {/* Two independent rows, matching upcoming fixtures: teams/status,
            then competition/kickoff. Countdown ends when the match starts. */}
        <span className="flex-1 flex flex-col min-w-0">
          <span className="flex items-center gap-2 min-w-0">
            <span className="truncate flex-1 min-w-0">
              <span className={cn(homeWins && "text-lavender")}>{home.name}</span>
              <span className="text-corpo-text/50 mx-2">
                {showPenaltyScore
                  ? `${home.score} (${penalty!.home}) - (${penalty!.away}) ${away.score}`
                  : hasScore ? `${home.score} - ${away.score}` : 'vs'
                }
              </span>
              <span className={cn(awayWins && "text-lavender")}>{away.name}</span>
            </span>

            {/* One discovery icon at fixture level: extracting > validating. */}
            {hasActiveScanning && (
              <span className="text-lavender/70 flex-shrink-0">
                {hasExtracting ? (
                  <ExtractingIcon className="w-4 h-4" />
                ) : hasValidating ? (
                  <ValidatingIcon className="w-4 h-4" />
                ) : null}
              </span>
            )}

            {searchMatchedEventIds && searchMatchedEventIds.length > 0 && (
              <span className="text-lavender flex items-center gap-1 flex-shrink-0">
                <RiSearchFill className="w-4 h-4" />
                <span className="text-sm font-light">{searchMatchedEventIds.length}</span>
              </span>
            )}

            <span className={cn(
              "text-corpo-text/60 flex-shrink-0 font-light",
              isLive && "text-lavender"
            )} title={fixture.status.long}>
              {formatFixtureIndicator(fixture)}
            </span>
          </span>
          <FixtureMetadata competitionText={competitionText} date={fixture.kickoff} kickoffTime={kickoffTime} />
        </span>
      </button>

      {/* Events (goals) - collapsed content with vertical line */}
      {isExpanded && (
        <div className="ml-4 border-l border-corpo-border">
          {events.length === 0 ? (
            <div className="pl-4 pr-3 py-3 text-corpo-text/40 font-light" style={{ fontSize: 'var(--text-size-base)' }}>
              No events yet
            </div>
          ) : (
            <div>
              {sortedEvents.map(renderEvent)}
              {historicalEvents.length > 0 && (
                <section aria-label="Shared historical events" className="border-t border-corpo-border">
                  <div className="pl-4 pr-3 py-2 text-sm text-corpo-text/50">
                    Shared historical event
                    {historicalEvents.some(event => event.minute === null) && ' — position unknown'}
                  </div>
                  {historicalEvents.map(renderEvent)}
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// Helper to parse <<highlighted>> markers and render with lavender color
function HighlightedText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/(<<.+?>>)/g)
  
  return (
    <span className={className}>
      {parts.map((part, i) => {
        const match = part.match(/^<<(.+?)>>$/)
        if (match) {
          return <span key={i} className="text-lavender">{match[1]}</span>
        }
        return <span key={i}>{part}</span>
      })}
    </span>
  )
}

interface EventItemProps {
  event: FootyEvent
  fixture: Fixture
  isExpanded: boolean
  onToggle: () => void
  onOpenVideo: (info: VideoInfo) => void
  isSearchMatch?: boolean
}

function EventItem({ event, fixture, isExpanded, onToggle, onOpenVideo, isSearchMatch }: EventItemProps) {
  const isRemoved = event.presentation_state === 'removed'
  
  const rankedVideos: FootyVideo[] = [...event.videos].sort((a, b) => a.rank - b.rank)
  
  const videoCount = rankedVideos.length
  
  const hasUnknownPlayer = event.presentation_state === 'unidentified'
  const isValidating = event.presentation_state === 'confirming'
  const isExtracting = event.presentation_state === 'searching'
  const isStillScanning = isValidating || isExtracting

  // Use generated display strings for video modal
  const videoTitle = formatEventTitle(fixture, event)
  const videoSubtitle = formatEventSubtitle(event)

  // Create VideoInfo for a specific video
  const makeVideoInfo = (video: typeof rankedVideos[0]): VideoInfo => ({
    url: video.url,
    shareId: video.share_id,
    title: videoTitle,
    subtitle: videoSubtitle,
    eventId: event.id
  })

  return (
    <div className={cn(isSearchMatch && "shadow-[inset_2px_0_0_0_hsl(var(--lavender))]")}>
      {/* Event header - two lines: title and subtitle */}
      <button
        onClick={onToggle}
        className="group w-full flex items-center gap-2 px-3 py-2 text-left transition-none text-corpo-text hover:text-corpo-light active:text-lavender"
        style={{ fontSize: 'var(--text-size-base)' }}
      >
        {/* Icons: Line version by default, Fill version on hover/active via CSS */}
        {isExpanded ? (
          <>
            <RiContractUpDownLine className="w-4 h-4 transition-none flex-shrink-0 text-corpo-text/50 group-hover:hidden group-active:hidden" />
            <RiContractUpDownFill className="w-4 h-4 transition-none flex-shrink-0 hidden group-hover:block group-hover:text-corpo-light group-active:block group-active:text-lavender" />
          </>
        ) : (
          <>
            <RiExpandUpDownLine className="w-4 h-4 transition-none flex-shrink-0 text-corpo-text/50 group-hover:hidden group-active:hidden" />
            <RiExpandUpDownFill className="w-4 h-4 transition-none flex-shrink-0 hidden group-hover:block group-hover:text-corpo-light group-active:block group-active:text-lavender" />
          </>
        )}
        
        {/* Two-line content: title on top, subtitle below */}
        <div className="flex-1 min-w-0">
          {/* Title line: score at moment of goal (or carded team for a red card) */}
          <div className="flex items-center gap-2">
            <EventCardIcon event={event} />
            {event.kind === 'missed_penalty' && (
              <span className="inline-flex flex-shrink-0" title="Penalty missed">
                <RiCloseFill className="w-3.5 h-3.5" style={{ color: '#e5484d' }} />
              </span>
            )}
            <span className="truncate">
              <HighlightedText text={formatEventTitle(fixture, event)} />
            </span>
            {isRemoved && (
              <span className="text-corpo-text/40 flex-shrink-0 text-xs uppercase tracking-wider">
                overturned
              </span>
            )}
            {/* Status indicators - right of title */}
            {!isRemoved && hasUnknownPlayer && (
              <span className="text-corpo-text/50 flex-shrink-0" title="Player unidentified">
                <UnknownPlayerIcon className="w-4 h-4" />
              </span>
            )}
            {isStillScanning && (
              <span className="text-lavender/70 flex-shrink-0" title={isValidating ? "Confirming event..." : "Extracting clips..."}>
                {isValidating ? (
                  <ValidatingIcon className="w-4 h-4" />
                ) : (
                  <ExtractingIcon className="w-4 h-4" />
                )}
              </span>
            )}
          </div>
          {/* Subtitle line: time, player, assist - with <<highlighted>> scorer */}
          <div className="text-corpo-text/50 truncate text-sm">
            <HighlightedText text={formatEventSubtitle(event)} />
          </div>
        </div>
        
        {/* Clip count on far right */}
        <span className={cn(
          "tabular-nums flex-shrink-0 mt-0.5",
          videoCount > 0 ? "text-corpo-text/60" : "text-corpo-text/30"
        )}>
          [{videoCount}]
        </span>
      </button>

      {/* Videos - collapsed content */}
      {isExpanded && (
        <div className="ml-4">
          <div className="pl-4 pr-3 py-2" style={{ fontSize: 'var(--text-size-base)' }}>
            {/* 
              Three states:
              1. isStillScanning + no clips: Still scanning, clips may appear
              2. !isStillScanning + no clips: Scan complete, no clips found  
              3. Has clips: Show them (with optional "still scanning" indicator)
            */}
            {isRemoved ? (
              <span className="text-corpo-text/40">event removed</span>
            ) : hasUnknownPlayer && videoCount === 0 ? (
              <span className="text-corpo-text/40">player unidentified</span>
            ) : isValidating && videoCount === 0 ? (
              // State 1a: Validating - event just detected, checking if real
              <div className="flex items-center gap-2 text-lavender/70">
                <ValidatingIcon className="w-4 h-4" />
                <span>confirming...</span>
              </div>
            ) : isExtracting && videoCount === 0 ? (
              // State 1b: Extracting - actively fetching clips from Twitter
              <div className="flex items-center gap-2 text-lavender/70">
                <ExtractingIcon className="w-4 h-4" />
                <span>extracting...</span>
              </div>
            ) : videoCount === 0 ? (
              // State 2: Scan complete, nothing found
              <span className="text-corpo-text/40">no clips found</span>
            ) : (
              // State 3: We have clips
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2 items-center">
                  {rankedVideos.map((video) => (
                    <ClipButton 
                      key={video.url} 
                      index={video.rank}
                      isBest={video.rank === 1}
                      onClick={() => onOpenVideo(makeVideoInfo(video))}
                    />
                  ))}
                </div>
                {/* Still scanning indicator AFTER clips - shows status text in dropdown */}
                {isStillScanning && (
                  <div className="flex items-center gap-2 text-lavender/60 text-sm">
                    {isValidating ? (
                      <>
                        <ValidatingIcon className="w-3.5 h-3.5" />
                        <span>confirming...</span>
                      </>
                    ) : (
                      <>
                        <ExtractingIcon className="w-3.5 h-3.5" />
                        <span>extracting...</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

interface ClipButtonProps {
  index: number
  isBest?: boolean
  onClick: () => void
}

function ClipButton({ index, isBest, onClick }: ClipButtonProps) {
  return (
    <button
      onClick={onClick}
      aria-label={`Play clip ${index}${isBest ? ', best available clip' : ''}`}
      className={cn(
        "w-7 h-7 border flex items-center justify-center transition-none font-mono leading-none",
        "hover:border-corpo-light hover:text-corpo-light",
        "active:border-lavender active:text-lavender active:bg-lavender/10",
        isBest
          ? "border-lavender/50 text-lavender"  // Highlight best clip
          : "border-corpo-border text-corpo-text/60"
      )}
      style={{ fontSize: 'var(--text-size-base)' }}
    >
      <span className="relative" style={{ top: '-1px' }}>{index}</span>
    </button>
  )
}

interface VideoModalProps {
  url: string
  shareId: string
  title: string
  subtitle: string
  eventId: string
  mediaState: SharedMediaState
  replacementKey?: string
  onWatchReplacement?: () => void
  previewOnly?: boolean
  onClose: () => void
}

type PlaybackStatus =
  | 'initializing'
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'autoplay-blocked'
  | 'false-playing'
  | 'media-error'

const MemoizedVideoModal = memo(function VideoModal({
  url,
  shareId,
  title,
  subtitle,
  eventId,
  mediaState,
  replacementKey,
  onWatchReplacement,
  previewOnly = false,
  onClose,
}: VideoModalProps) {
  const [copied, setCopied] = useState(false)
  const [isMuted, setIsMuted] = useState(true) // Always start muted — never takes audio focus, never appears on lockscreen
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('initializing')
  const [controlsEnabled, setControlsEnabled] = useState(false)
  const [dismissedReplacement, setDismissedReplacement] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const showControls = useCallback(() => setControlsEnabled(true), [])
  const mountedAtRef = useRef(performance.now())
  const lastCurrentTimeRef = useRef(0)
  const lastProgressAtRef = useRef(performance.now())
  const automaticRecoveryAttemptedRef = useRef(false)
  const startupProgressObservedRef = useRef(false)
  const bufferingRef = useRef(false)
  const seekInProgressRef = useRef(false)
  const playAttemptIDRef = useRef(0)

  useEffect(() => setDismissedReplacement(false), [replacementKey])

  const invalidatePlaybackAttempts = useCallback(() => {
    playAttemptIDRef.current++
  }, [])

  // Set both the current and default mute state as soon as React binds the
  // element. WebKit makes its autoplay decision during media initialization,
  // before passive effects run, so muting only in useEffect is too late on
  // some iPhones. The JSX `muted` prop keeps later renders consistent.
  const bindVideoRef = useCallback((video: HTMLVideoElement | null) => {
    videoRef.current = video
    if (video) {
      video.defaultMuted = true
      video.muted = true
    }
  }, [])

  const attemptPlayback = useCallback(async (video: HTMLVideoElement, trigger: string) => {
    const attemptID = ++playAttemptIDRef.current
    setPlaybackStatus('initializing')
    try {
      await video.play()
    } catch (error) {
      // A recovery pause intentionally rejects an older pending play promise.
      // Only the newest attempt may change the visible playback state.
      if (attemptID !== playAttemptIDRef.current) return
      const reason = error instanceof DOMException
        ? `${error.name}: ${error.message}`
        : String(error)
      console.warn('[FoundFooty] video playback attempt failed', {
        trigger,
        reason,
        readyState: video.readyState,
        networkState: video.networkState,
        muted: video.muted,
      })
      setPlaybackStatus('autoplay-blocked')
    }
  }, [])

  // Start every clip muted. `autoPlay` handles the normal path; the explicit
  // play call gives us a promise so a blocked attempt becomes visible instead
  // of silently leaving a frozen player.
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    video.defaultMuted = true
    video.muted = true
    setIsMuted(true)
    setPlaybackStatus('initializing')
    setControlsEnabled(false)
    mountedAtRef.current = performance.now()
    lastCurrentTimeRef.current = 0
    lastProgressAtRef.current = performance.now()
    automaticRecoveryAttemptedRef.current = false
    startupProgressObservedRef.current = false
    bufferingRef.current = false
    seekInProgressRef.current = false
    void attemptPlayback(video, 'mount')

    // Native controls and the custom unmute affordance share one mute state.
    // Persist volume only while audible so a native mute does not overwrite the
    // user's last useful volume.
    const handleVolumeChange = () => {
      setIsMuted(video.muted)
      if (!video.muted) {
        localStorage.setItem('footy-video-volume', video.volume.toString())
      }
    }
    
    video.addEventListener('volumechange', handleVolumeChange)
    return () => {
      invalidatePlaybackAttempts()
      video.removeEventListener('volumechange', handleVolumeChange)
      video.muted = true
      video.pause()
    }
  }, [url, attemptPlayback, invalidatePlaybackAttempts])

  // Initialize local playback/controls first. A video that is already ready
  // can enter fullscreen during this hook's initial eligibility check.
  const { isFullscreen, isExpanded, canFullscreen, toggleFullscreen } = useVideoFullscreen(
    videoRef, url, mediaState === 'available', showControls,
  )

  // Some browsers resolve play() and report `paused=false` without advancing
  // the timeline. Detect only that narrow startup failure. Normal buffering is
  // excluded until future media is buffered and the network is no longer
  // loading. Once playback advances or native controls are visible, the
  // browser owns transport and this watchdog cannot mutate it.
  useEffect(() => {
    const watchdog = window.setInterval(() => {
      const video = videoRef.current
      if (!video || document.hidden || video.ended || controlsEnabled) return

      const now = performance.now()
      const currentTime = video.currentTime

      // A paused timeline is obeying the user. Loading, buffering, and seeking
      // are insufficient data, not playback failures. Reset the deadline so a
      // later transition into an eligible state starts a fresh observation.
      if (
        video.paused ||
        video.seeking ||
        seekInProgressRef.current ||
        bufferingRef.current ||
        video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA ||
        video.networkState === HTMLMediaElement.NETWORK_LOADING
      ) {
        lastCurrentTimeRef.current = currentTime
        lastProgressAtRef.current = now
        return
      }

      if (currentTime > lastCurrentTimeRef.current + 0.05) {
        lastCurrentTimeRef.current = currentTime
        lastProgressAtRef.current = now
        startupProgressObservedRef.current = true
        setPlaybackStatus('playing')
        return
      }

      // A readyState can still overstate usable data. Require a contiguous
      // buffered range ahead of the playhead before calling a stationary
      // startup false-playing.
      let bufferedAhead = 0
      for (let index = 0; index < video.buffered.length; index++) {
        const start = video.buffered.start(index)
        const end = video.buffered.end(index)
        if (start <= currentTime + 0.05 && end >= currentTime) {
          bufferedAhead = end - currentTime
          break
        }
      }

      if (bufferedAhead < 0.75 || startupProgressObservedRef.current) {
        lastProgressAtRef.current = now
        return
      }

      if (now - lastProgressAtRef.current < 4000) return

      if (video.muted && !automaticRecoveryAttemptedRef.current) {
        automaticRecoveryAttemptedRef.current = true
        lastProgressAtRef.current = now
        video.pause()
        void attemptPlayback(video, 'frozen-autoplay-recovery')
        return
      }

      setPlaybackStatus(status =>
        status === 'media-error' || status === 'autoplay-blocked'
          ? status
          : 'false-playing'
      )
    }, 500)

    return () => window.clearInterval(watchdog)
  }, [url, controlsEnabled, attemptPlayback])
  
  // Handle ESC key to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  // The producer supplies the durable share identity explicitly. It self-upgrades
  // to the current best clip; 410 means removed and 404 means never minted.
  const getShareUrl = () => {
    const baseUrl = window.location.origin
    return shareId
      ? `${baseUrl}/workspace/found-footy?v=${encodeURIComponent(eventId)}&s=${encodeURIComponent(shareId)}`
      : `${baseUrl}/workspace/found-footy?v=${encodeURIComponent(eventId)}`
  }

  const handleShare = async () => {
    const ok = await copyToClipboard(getShareUrl())
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 3000)
    } else {
      console.error('[FoundFooty] clipboard copy failed')
    }
  }

  const handleDownload = () => {
    // Filesystem-safe name from the event title (e.g. "Fiorentina-1-0-Benevento.mp4"); the
    // shim also sets Content-Disposition, which is authoritative.
    const base = (title || 'clip').replace(/<<|>>/g, '').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'clip'
    const filename = `${base}.mp4`
    const downloadUrl = `${url.replace('/video/', '/download/')}?filename=${encodeURIComponent(filename)}`
    // Programmatic same-origin anchor click: with the attachment header it downloads in place,
    // no new tab (the old window.open('_blank') behavior).
    const a = document.createElement('a')
    a.href = downloadUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  const handleUnmute = (e: React.MouseEvent) => {
    e.stopPropagation() // Prevent click from bubbling

    const video = videoRef.current
    if (!video) return

    const savedVolume = localStorage.getItem('footy-video-volume')
    const targetVolume = savedVolume !== null ? parseFloat(savedVolume) : 1

    video.muted = false
    video.volume = targetVolume
    setIsMuted(false)
    if (video.paused) void attemptPlayback(video, 'unmute')
  }

  const handlePlayRecovery = (e: React.MouseEvent) => {
    e.stopPropagation()
    const video = videoRef.current
    if (!video) return

    automaticRecoveryAttemptedRef.current = true
    lastCurrentTimeRef.current = video.currentTime
    lastProgressAtRef.current = performance.now()
    if (playbackStatus === 'media-error') video.load()
    // Reset only a session already proven false-playing. A rejected autoplay
    // needs a direct gesture-bound play(), not another unconditional pause.
    if (playbackStatus === 'false-playing') video.pause()
    void attemptPlayback(video, 'user-recovery')
  }

  // Keep the player visually clean until the user deliberately asks for the
  // browser controls. Prevent the first revealing click from also becoming a
  // native pause/play action. The short mount guard retains the existing iOS
  // protection against a delayed tap on the clip button bleeding into the
  // newly-mounted video element.
  const handleShowControls = (e: React.MouseEvent<HTMLVideoElement>) => {
    if (controlsEnabled) return
    e.preventDefault()
    if (performance.now() - mountedAtRef.current < 300) return
    setControlsEnabled(true)
  }

  // Desktop users expect transport controls to surface when they move the
  // pointer over the picture. Touch movement is usually scrolling or a gesture,
  // so mobile keeps the deliberate-tap contract above. Checking the event's
  // actual pointer type also handles hybrid laptops without classifying the
  // whole device as either "desktop" or "mobile".
  const handlePointerMove = (e: React.PointerEvent<HTMLVideoElement>) => {
    if (controlsEnabled || e.pointerType !== 'mouse') return
    setControlsEnabled(true)
  }

  return (
    <div 
      className={cn('footy-video-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/80',
        isExpanded && 'footy-video-overlay-expanded')}
      onClick={onClose}
    >
      <div 
        className={cn('footy-video-panel relative w-full max-w-4xl', previewOnly && 'bg-black')}
        onClick={e => e.stopPropagation()}
      >
        {/* Title/subtitle and buttons row */}
        <div className="footy-video-header flex items-end justify-between gap-4">
          {/* Title and subtitle - left side */}
          <div className="footy-video-metadata font-mono min-w-0">
            {/* Title: score at moment */}
            <div 
              className="footy-video-title text-corpo-text"
              style={{ fontSize: 'var(--text-size-base)' }}
              title={title.replace(/<<|>>/g, '')}
            >
              <HighlightedText text={title} />
            </div>
            {/* Subtitle: goal details */}
            <div 
              className="footy-video-subtitle text-corpo-text/50 text-sm font-light"
              title={subtitle.replace(/<<|>>/g, '')}
            >
              <HighlightedText text={subtitle} />
            </div>
          </div>

          {/* Action buttons - right side */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Share button */}
          {!previewOnly && <button
            onClick={handleShare}
            onTouchStart={() => {}} // Required for iOS :active to work
            className={copied ? "footy-video-action p-1 text-lavender" : "footy-video-action nav-btn p-1"}
            aria-label="Copy share link"
          >
            {copied ? (
              <RiCheckFill className="w-5 h-5" />
            ) : (
              <>
                <RiShareBoxLine className="icon-line w-5 h-5" />
                <RiShareBoxFill className="icon-fill w-5 h-5" />
              </>
            )}
          </button>}
          {/* Download is meaningful only when the media resource exists. */}
          {!previewOnly && mediaState === 'available' && (
            <button
              onClick={handleDownload}
              onTouchStart={() => {}} // Required for iOS :active to work
              className="footy-video-action nav-btn p-1"
              aria-label="Download video"
            >
              <RiDownload2Line className="icon-line w-5 h-5" />
              <RiDownload2Fill className="icon-fill w-5 h-5" />
            </button>
          )}
          {mediaState === 'available' && canFullscreen && (
            <button
              onClick={toggleFullscreen}
              onTouchStart={() => {}}
              className="footy-video-action nav-btn p-1"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            >
              {isFullscreen ? <>
                <RiFullscreenExitLine className="icon-line w-5 h-5" />
                <RiFullscreenExitFill className="icon-fill w-5 h-5" />
              </> : <>
                <RiFullscreenLine className="icon-line w-5 h-5" />
                <RiFullscreenFill className="icon-fill w-5 h-5" />
              </>}
            </button>
          )}
          {/* Close button */}
          <button
            onClick={onClose}
            onTouchStart={() => {}} // Required for iOS :active to work
            className="footy-video-action nav-btn p-1"
            aria-label="Close video"
          >
            <RiCloseLine className="icon-line w-6 h-6" />
            <RiCloseFill className="icon-fill w-6 h-6" />
          </button>
          </div>
        </div>
        
        {/* Terminal share states are authoritative and never mount a retrying player. */}
        {mediaState !== 'available' ? (
          <div
            className="footy-video-stage footy-video-unavailable flex items-center justify-center border border-corpo-border bg-black px-4 text-center font-mono text-corpo-text/60"
            role="status"
          >
            {mediaState === 'removed' ? 'video no longer available' : 'video not found'}
          </div>
        ) : (
          /* Video player with unmute overlay - outer div has black bg to mask any flicker */
          <div className="footy-video-stage relative border border-corpo-border bg-black overflow-hidden">
            <video
              key={url} // Stable key prevents re-mounting on state changes
              ref={bindVideoRef}
              autoPlay
              muted={isMuted}
              src={url}
              controls={controlsEnabled}
              playsInline
              tabIndex={0}
              preload="auto"
              crossOrigin="anonymous"
              disableRemotePlayback // Hide Chromecast button
              aria-label={`${title} — ${subtitle}`.replace(/<<|>>/g, '')}
              className="footy-video-media block bg-black"
              onClick={handleShowControls}
              onPointerMove={handlePointerMove}
              onFocus={() => setControlsEnabled(true)}
              onPlaying={() => {
                bufferingRef.current = false
                lastCurrentTimeRef.current = videoRef.current?.currentTime ?? 0
                lastProgressAtRef.current = performance.now()
                setPlaybackStatus('playing')
              }}
              onTimeUpdate={e => {
                bufferingRef.current = false
                if (e.currentTarget.currentTime > lastCurrentTimeRef.current + 0.05) {
                  startupProgressObservedRef.current = true
                }
                lastCurrentTimeRef.current = e.currentTarget.currentTime
                lastProgressAtRef.current = performance.now()
                setPlaybackStatus('playing')
              }}
              onPause={() => setPlaybackStatus(status =>
                status === 'autoplay-blocked' || status === 'false-playing' || status === 'media-error'
                  ? status
                  : 'paused'
              )}
              onWaiting={e => {
                bufferingRef.current = true
                lastCurrentTimeRef.current = e.currentTarget.currentTime
                lastProgressAtRef.current = performance.now()
                setPlaybackStatus(status =>
                  status === 'autoplay-blocked' || status === 'false-playing' || status === 'media-error'
                    ? status
                    : 'buffering'
                )
              }}
              onCanPlay={e => {
                bufferingRef.current = false
                lastCurrentTimeRef.current = e.currentTarget.currentTime
                lastProgressAtRef.current = performance.now()
              }}
              onSeeking={e => {
                seekInProgressRef.current = true
                lastCurrentTimeRef.current = e.currentTarget.currentTime
                lastProgressAtRef.current = performance.now()
              }}
              onSeeked={e => {
                seekInProgressRef.current = false
                lastCurrentTimeRef.current = e.currentTarget.currentTime
                lastProgressAtRef.current = performance.now()
              }}
              onError={e => {
                const mediaError = e.currentTarget.error
                console.error('[FoundFooty] video media error', {
                  code: mediaError?.code,
                  message: mediaError?.message,
                  networkState: e.currentTarget.networkState,
                })
                setPlaybackStatus('media-error')
              }}
            />
            {replacementKey && !dismissedReplacement && onWatchReplacement && (
              <div className="absolute top-2 right-2 z-30 flex max-w-[calc(100%-1rem)] items-center border border-corpo-text/70 bg-black/95 font-mono text-xs text-corpo-text" aria-label="Updated clip available">
                <span className="min-w-0 px-2 text-lavender">updated clip</span>
                <button
                  type="button"
                  onClick={onWatchReplacement}
                  className="h-11 shrink-0 border-l border-corpo-text/50 px-2 text-lavender hover:bg-lavender/10 active:bg-lavender/20 focus-visible:outline focus-visible:outline-1 focus-visible:outline-lavender"
                  aria-label="Watch updated clip"
                >
                  switch
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedReplacement(true)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center border-l border-corpo-text/50 text-corpo-text/60 hover:text-corpo-text active:text-lavender focus-visible:outline focus-visible:outline-1 focus-visible:outline-lavender"
                  aria-label="Dismiss updated clip notice"
                >
                  <RiCloseLine className="h-4 w-4" />
                </button>
              </div>
            )}
            {(playbackStatus === 'autoplay-blocked' || playbackStatus === 'false-playing' || playbackStatus === 'media-error') && (
              <button
                onClick={handlePlayRecovery}
                onTouchStart={() => {}}
                className="absolute inset-0 z-10 flex items-center justify-center bg-black/20 text-corpo-text"
                aria-label={playbackStatus === 'media-error' ? 'Retry video' : 'Play video'}
              >
                <span className="flex items-center gap-2 border border-corpo-border bg-black/80 px-3 py-2 font-mono text-sm text-corpo-text hover:border-lavender hover:text-lavender active:border-lavender active:text-lavender">
                  <RiPlayFill className="w-5 h-5" />
                  {playbackStatus === 'media-error' ? 'retry video' : 'play video'}
                </span>
              </button>
            )}
            {/* Unmute button overlay - square to bottom-left corner */}
            {isMuted === true && (
              <button
                onClick={handleUnmute}
                onTouchStart={() => {}} // Required for iOS :active to work
                className={cn('footy-video-unmute absolute bottom-2 left-2 z-20 rounded bg-black/70 text-corpo-text/70 hover:text-corpo-text active:text-lavender transition-none', controlsEnabled && 'footy-video-unmute-with-controls')}
                aria-label="Unmute video"
              >
                <RiVolumeMuteLine className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
// Custom comparison - only re-render if url/title/subtitle/eventId change (ignore onClose function reference)
}, (prevProps, nextProps) => {
  return prevProps.url === nextProps.url &&
         prevProps.shareId === nextProps.shareId &&
         prevProps.title === nextProps.title &&
         prevProps.subtitle === nextProps.subtitle &&
         prevProps.eventId === nextProps.eventId &&
         prevProps.mediaState === nextProps.mediaState &&
         prevProps.replacementKey === nextProps.replacementKey &&
         prevProps.previewOnly === nextProps.previewOnly
})
