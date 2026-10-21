import { useEffect, useRef, useCallback, useMemo } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { FoundFootyBrowser } from '@/components/found-footy-browser'
import { ProjectStatus } from '@/components/project-status'
import {
  foundFootyDateUrl,
  readFoundFootyRoute,
  reflectFoundFootyDateUrl,
  reflectFoundFootyVideoUrl,
} from '@/lib/found-footy-route'
import { FootyStreamProvider, useFootyStream } from '@/contexts/FootyStreamContext'

export default function FoundFootyRoute() {
  return (
    <FootyStreamProvider>
      <FoundFootyContent />
    </FootyStreamProvider>
  )
}

// FoundFooty content component - rendered inside its route-scoped provider
function FoundFootyContent() {
  const {
    fixtures,
    today,
    isBackendOnline,
    isLoading,
    isChangingDate,
    currentDate,
    navigableDates,
    setDate,
    resolveSharedTarget,
    clearSharedTarget,
    sharedTarget,
    sharedTargetStatus,
    searchMode,
    searchQuery,
    searchResults,
    isSearching,
    enterSearch,
    exitSearch,
    executeSearch
  } = useFootyStream()
  const location = useLocation()
  const navigate = useNavigate()

  const routeSelection = useMemo(
    () => readFoundFootyRoute(location.search, today, location.key),
    [location.search, location.key, today],
  )
  const routeTarget = routeSelection.target
  const initialVideo = routeTarget
  const eventId = routeTarget?.eventId
  const shareId = routeTarget?.shareId
  const cleanDate = routeSelection.cleanDate
  const appliedDateEntryRef = useRef<string | null>(null)

  useEffect(() => {
    if (eventId) {
      void resolveSharedTarget(eventId, shareId)
      return
    }
    clearSharedTarget()
  }, [location.key, eventId, shareId, resolveSharedTarget, clearSharedTarget])

  useEffect(() => {
    if (eventId) return
    const entry = `${location.key}:${location.search}`
    // Resolve the route's default day once per navigation, not on midnight,
    // wake, or a data render. A fresh entry/reload still resolves to today.
    if (appliedDateEntryRef.current === entry) return
    appliedDateEntryRef.current = entry
    if (currentDate !== cleanDate) setDate(cleanDate)
  }, [eventId, location.key, location.search, cleanDate, currentDate, setDate])

  const handleSelectDate = useCallback((date: string) => {
    navigate(foundFootyDateUrl(date, today))
  }, [navigate, today])

  const handleOpenVideoRoute = useCallback((targetEventId: string, targetShareId: string) => {
    // A local clip opens an overlay; it is not navigation. Reflect the
    // shareable URL without notifying React Router or changing page layout.
    // Preserve Router's history metadata so later PUSH/POP navigation works.
    reflectFoundFootyVideoUrl(window.history, targetEventId, targetShareId)
  }, [])

  const handleCloseVideoRoute = useCallback(() => {
    // Dismissing an overlay is not date navigation. Keep the source route's
    // disclosure and retained context mounted, but make reload enter without
    // a player request. Use the selected date, which may no longer be today.
    reflectFoundFootyDateUrl(window.history, currentDate, today)
  }, [currentDate, today])

  return (
    <>
      <ProjectStatus
        githubUrl="https://github.com/vedantadhobley/found-footy"
        isConnected={isBackendOnline}
      />
      <FoundFootyBrowser
        fixtures={fixtures}
        today={today}
        isLoading={isLoading}
        isChangingDate={isChangingDate}
        initialVideo={initialVideo}
        hasSharedVideoRoute={routeTarget !== null}
        currentDate={currentDate}
        navigableDates={navigableDates}
        onSelectDate={handleSelectDate}
        sharedTarget={sharedTarget}
        sharedTargetStatus={sharedTargetStatus}
        onOpenVideoRoute={handleOpenVideoRoute}
        onCloseVideoRoute={handleCloseVideoRoute}
        searchMode={searchMode}
        searchQuery={searchQuery}
        searchResults={searchResults}
        isSearching={isSearching}
        onEnterSearch={enterSearch}
        onExitSearch={exitSearch}
        onSearch={executeSearch}
      />
    </>
  )
}
