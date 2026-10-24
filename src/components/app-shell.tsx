import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import type { PathSegment } from './filesystem-nav'
import { BottomNav, Header } from './header'
import { ViewportDiagnostics } from './dev/viewport-diagnostics'
import { containedScrollSurface, documentScrollSurface, ScrollSurfaceContext } from '@/contexts/scroll-surface'

interface AppShellProps {
  children: ReactNode
  currentPath: PathSegment[]
  onNavigate: (path: string) => void
}

function initialProfile(): 'document' | 'contained' | 'overlay' {
  // Keep production and ordinary touch tabs on the accepted document profile.
  // The override allows physical-phone/standalone testing on the real dev app.
  if (!import.meta.env.DEV) return 'document'
  const override = new URLSearchParams(window.location.search).get('scrollProfile')
  if (override === 'contained' || override === 'document' || override === 'overlay') return override
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ? 'contained' : 'document'
}

/** The shell alone selects the scroll owner; the header remains inside it. */
export function AppShell({ children, currentPath, onNavigate }: AppShellProps) {
  const location = useLocation()
  const navigationType = useNavigationType()
  const [profile] = useState(initialProfile)
  const contentRef = useRef<HTMLDivElement>(null)
  const scrollbarRef = useRef<HTMLDivElement>(null)
  const surface = useMemo(() => profile === 'contained'
    ? containedScrollSurface(() => contentRef.current)
    : documentScrollSurface, [profile])
  const previousPath = useRef(location.pathname)
  const activeEntry = useRef(location.key)
  const positions = useRef(new Map<string, number>())

  useEffect(() => {
    const slot = scrollbarRef.current
    if (!import.meta.env.DEV || profile !== 'overlay' || !slot) return
    let disposed = false
    let release: (() => void) | undefined
    // Keep the experimental library and its CSS out of production builds.
    void import('./dev/document-scrollbar').then(({ mountDocumentScrollbar }) => {
      if (!disposed) release = mountDocumentScrollbar(slot)
    }).catch(error => {
      if (!disposed) {
        slot.dataset.documentScrollbar = 'error'
        console.warn('Document scrollbar preview unavailable; keeping native scrolling.', error)
      }
    })
    return () => { disposed = true; release?.() }
  }, [profile])

  useLayoutEffect(() => {
    if (profile !== 'contained') return
    // Constraining the grid alone leaves the viewport eligible for overscroll.
    // The shell, not individual routes, owns this document boundary.
    const root = document.documentElement
    root.classList.add('shell-contained')
    return () => root.classList.remove('shell-contained')
  }, [profile])

  useLayoutEffect(() => {
    if (profile !== 'contained') return
    return surface.subscribe(() => {
      positions.current.set(activeEntry.current, surface.read().top)
    })
  }, [profile, surface])

  useLayoutEffect(() => {
    activeEntry.current = location.key
    if (profile === 'contained') {
      // Native document restoration does not restore this nested scroll owner.
      // Same-path date and video navigation remain owned by the route/region.
      if (previousPath.current !== location.pathname) {
        surface.scrollTo(navigationType === 'POP' ? positions.current.get(location.key) ?? 0 : 0)
      }
      positions.current.set(location.key, surface.read().top)
      // Session-local offsets only; never retain an unbounded navigation log.
      if (positions.current.size > 100) {
        positions.current.delete(positions.current.keys().next().value!)
      }
    }
    previousPath.current = location.pathname
  }, [location.key, location.pathname, navigationType, profile, surface])

  return (
    <ScrollSurfaceContext.Provider value={surface}>
      <div className={profile === 'contained' ? 'app-shell app-shell-contained' : 'app-shell app-shell-document'}>
        <div
          ref={contentRef}
          className="content-scroll"
          data-shell-scroll-profile={profile}
          tabIndex={profile === 'contained' ? 0 : undefined}
          role={profile === 'contained' ? 'region' : undefined}
          aria-label={profile === 'contained' ? 'Page content' : undefined}
        >
          <Header currentPath={currentPath} onNavigate={onNavigate} />
          {children}
        </div>

        <BottomNav currentPath={currentPath} onNavigate={onNavigate} />
        {import.meta.env.DEV && profile === 'overlay' && (
          <div ref={scrollbarRef} className="document-scrollbar-slot" data-document-scrollbar="loading" />
        )}
        <ViewportDiagnostics />
      </div>
    </ScrollSurfaceContext.Provider>
  )
}
