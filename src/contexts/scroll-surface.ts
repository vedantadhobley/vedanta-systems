import { createContext } from 'react'

/** The shell owns scrolling; dynamic regions only consume this interface. */
export interface ScrollSurface {
  read(): { top: number; viewportHeight: number }
  scrollTo(top: number): void
  subscribe(listener: () => void): () => void
}

export const documentScrollSurface: ScrollSurface = {
  read() {
    const root = document.scrollingElement ?? document.documentElement
    return { top: root.scrollTop, viewportHeight: root.clientHeight }
  },
  scrollTo(top) {
    const root = document.scrollingElement ?? document.documentElement
    root.scrollTop = top
  },
  subscribe(listener) {
    window.addEventListener('scroll', listener, { passive: true })
    window.addEventListener('resize', listener)
    return () => {
      window.removeEventListener('scroll', listener)
      window.removeEventListener('resize', listener)
    }
  },
}

// Standalone component workbenches use the same document profile as AppShell.
// A future contained profile must provide its own surface at the shell boundary.
export const ScrollSurfaceContext = createContext(documentScrollSurface)
