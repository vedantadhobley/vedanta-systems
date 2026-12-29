import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useNavigate, useLocation, Navigate, Routes, Route } from 'react-router-dom'
import { RiFolder2Line, RiFolder2Fill } from '@remixicon/react'
import { GitHubContributionGraph } from '@/components/github-contribution-graph'
import { AppShell } from '@/components/app-shell'
import { PathSegment } from '@/components/filesystem-nav'
// Dormant composition option; see public/videos/README.md before retaining or removing it.
// import { MoonBackground } from '@/components/moon-background'
import { FoundFootyBrowser } from '@/components/found-footy-browser'
import { ProjectStatus } from '@/components/project-status'
import { BtopMonitor } from '@/components/btop-monitor'
import {
  foundFootyDateUrl,
  readFoundFootyRoute,
  reflectFoundFootyDateUrl,
  reflectFoundFootyVideoUrl,
} from '@/lib/found-footy-route'
import { FootyStreamProvider, useFootyStream } from '@/contexts/FootyStreamContext'
import { TimezoneProvider } from '@/contexts/timezone-context'
import './App.css'

// Project GitHub links - maps project paths to their repos
const projectGithubLinks: Record<string, string> = {
  '~/workspace/found-footy': 'https://github.com/vedantadhobley/found-footy',
  '~/workspace/vedanta-systems': 'https://github.com/vedantadhobley/vedanta-systems',
}

// Project descriptions for the workspace page
const projectDescriptions: Record<string, { name: string; blurb: string }> = {
  '~/workspace/vedanta-systems': {
    name: 'vedanta-systems',
    blurb: 'Project hub for vedanta.systems. Browse the source and read the project documentation.'
  },
  '~/workspace/found-footy': {
    name: 'found-footy',
    blurb: 'Automated football goal clip aggregator. Monitors live fixtures, detects goals, and automatically finds and archives video clips from social media.'
  },
}

interface FolderContent {
  name: string
  path: string
  type: 'folder' | 'file'
}

const folderContents: Record<string, FolderContent[]> = {
  '~': [
    { name: 'workspace', path: '~/workspace', type: 'folder' },
  ],
  '~/workspace': [
    { name: 'vedanta-systems', path: '~/workspace/vedanta-systems', type: 'folder' },
    { name: 'found-footy', path: '~/workspace/found-footy', type: 'folder' },
  ],
}

// Convert URL path to file system path
function urlToFsPath(url: string): string {
  if (url === '/' || url === '') return '~'
  // Remove leading slash and convert to ~/ format
  return '~/' + url.substring(1)
}

// Convert file system path to URL path
function fsPathToUrl(fsPath: string): string {
  if (fsPath === '~') return '/'
  // Remove ~/ prefix
  return '/' + fsPath.substring(2)
}

// Get PathSegments from URL
function getPathSegmentsFromUrl(url: string): PathSegment[] {
  const fsPath = urlToFsPath(url)
  
  const pathMap: Record<string, PathSegment[]> = {
    '~': [
      { name: '~', path: '~', icon: 'home' }
    ],
    '~/workspace': [
      { name: '~', path: '~', icon: 'home' },
      { name: 'workspace', path: '~/workspace', icon: 'folder' }
    ],
    '~/workspace/vedanta-systems': [
      { name: '~', path: '~', icon: 'home' },
      { name: 'workspace', path: '~/workspace', icon: 'folder' },
      { name: 'vedanta-systems', path: '~/workspace/vedanta-systems', icon: 'folder' }
    ],
    '~/workspace/found-footy': [
      { name: '~', path: '~', icon: 'home' },
      { name: 'workspace', path: '~/workspace', icon: 'folder' },
      { name: 'found-footy', path: '~/workspace/found-footy', icon: 'folder' }
    ],
  }

  return pathMap[fsPath] || pathMap['~']
}



function DirectoryListing() {
  const location = useLocation()
  const navigate = useNavigate()
  const [hoveredItem, setHoveredItem] = useState<string | null>(null)
  const [activeItem, setActiveItem] = useState<string | null>(null)
  const [iconSize, setIconSize] = useState(window.innerWidth >= 768 ? 20 : 16)
  const recentTouchRef = useRef(false)

  const currentPath = getPathSegmentsFromUrl(location.pathname)
  const fsPath = currentPath[currentPath.length - 1].path

  // Update icon size on resize
  useEffect(() => {
    const handleResize = () => {
      setIconSize(window.innerWidth >= 768 ? 20 : 16)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Clear hover and active states when path changes
  useEffect(() => {
    setHoveredItem(null)
    setActiveItem(null)
  }, [location.pathname])

  const handleNavigate = (path: string) => {
    navigate(fsPathToUrl(path))
  }

  return (
    <AppShell currentPath={currentPath} onNavigate={handleNavigate}>
        {/* GitHub Contribution Graph - shows on all pages */}
        <div className="w-full">
          <GitHubContributionGraph username="vedantadhobley" />
        </div>
        
        <div className="portal-content w-full max-w-[1140px] mx-auto pt-4 pb-8">
          {/* Found Footy Browser - ~/workspace/found-footy */}
          {fsPath === '~/workspace/found-footy' && (
            <FoundFootyRoute />
          )}

          {/* Vedanta Systems */}
          {fsPath === '~/workspace/vedanta-systems' && (
            <>
              <ProjectStatus
                githubUrl={projectGithubLinks[fsPath]}
              />
              {import.meta.env.DEV && (
                <>
                  <BtopMonitor className="mt-4" label="luv" apiPrefix="/api/btop/luv" />
                  <BtopMonitor className="mt-4" label="joi" apiPrefix="/api/btop/joi" />
                </>
              )}
            </>
          )}

          {/* Folder Contents - Terminal style listing */}
          {folderContents[fsPath] && folderContents[fsPath].length > 0 && (
            <div className="space-y-1">
              {folderContents[fsPath].map((item) => {
                const isHovered = hoveredItem === item.path
                const isActive = activeItem === item.path
                const projectInfo = projectDescriptions[item.path]
                
                return (
                  <button
                    key={item.path}
                    onClick={() => handleNavigate(item.path)}
                    onMouseEnter={() => { if (!recentTouchRef.current) setHoveredItem(item.path) }}
                    onMouseLeave={() => {
                      if (recentTouchRef.current) return
                      setHoveredItem(null)
                      setActiveItem(null)
                    }}
                    onMouseDown={() => setActiveItem(item.path)}
                    onMouseUp={() => setActiveItem(null)}
                    onTouchStart={() => { recentTouchRef.current = true; setActiveItem(item.path); setHoveredItem(null) }}
                    onTouchEnd={() => { setActiveItem(null); setHoveredItem(null); setTimeout(() => { recentTouchRef.current = false }, 300) }}
                    onTouchCancel={() => { setActiveItem(null); setHoveredItem(null); setTimeout(() => { recentTouchRef.current = false }, 300) }}
                    className={`flex items-start gap-2 w-full text-left py-2 font-mono transition-none ${
                      isActive 
                        ? 'text-lavender' 
                        : isHovered 
                          ? 'text-corpo-light' 
                          : 'text-corpo-text'
                    }`}
                    style={{ fontSize: 'var(--text-size-base)' }}
                  >
                    <span className="flex-shrink-0 mt-0.5">
                      {isActive ? (
                        <RiFolder2Fill size={iconSize} className="text-lavender" />
                      ) : isHovered ? (
                        <RiFolder2Fill size={iconSize} className="text-corpo-light" />
                      ) : (
                        <RiFolder2Line size={iconSize} className="text-corpo-text" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <span>{item.name}/</span>
                      {/* Show project description if on projects page */}
                      {projectInfo && (
                        <div className={`text-sm mt-1 leading-relaxed ${
                          isActive ? 'text-lavender/70' : isHovered ? 'text-corpo-light/70' : 'text-corpo-text/50'
                        }`}>
                          {projectInfo.blurb}
                        </div>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
    </AppShell>
  )
}

function FoundFootyRoute() {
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

function App() {
  return (
    <TimezoneProvider>
      <Routes>
        {/* Old bookmarks resolve to the surviving directory, without old query state. */}
        <Route path="/about/*" element={<Navigate to="/" replace />} />
        <Route path="/workspace/spin-cycle/*" element={<Navigate to="/workspace" replace />} />
        <Route path="/workspace/long-exposure/*" element={<Navigate to="/workspace" replace />} />
        <Route path="*" element={<DirectoryListing />} />
      </Routes>
    </TimezoneProvider>
  )
}

export default App
