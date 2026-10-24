import { createContext } from 'react'

/** The shell owns scrolling; dynamic regions only consume this interface. */
export interface ScrollSurface {
  element(): HTMLElement | null
  read(): { top: number; viewportTop: number; viewportHeight: number }
  scrollTo(top: number, behavior?: ScrollBehavior): void
  subscribe(listener: () => void): () => void
}

export const documentScrollSurface: ScrollSurface = {
  element: () => document.scrollingElement as HTMLElement | null,
  read() {
    const root = document.scrollingElement ?? document.documentElement
    return { top: root.scrollTop, viewportTop: 0, viewportHeight: root.clientHeight }
  },
  scrollTo(top, behavior = 'auto') {
    const root = document.scrollingElement ?? document.documentElement
    root.scrollTo({ top, behavior })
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

export function containedScrollSurface(element: () => HTMLElement | null): ScrollSurface {
  return {
    element,
    read() {
      const root = element()
      return {
        top: root?.scrollTop ?? 0,
        viewportTop: root?.getBoundingClientRect().top ?? 0,
        viewportHeight: root?.clientHeight ?? 0,
      }
    },
    scrollTo(top, behavior = 'auto') {
      element()?.scrollTo({ top, behavior })
    },
    subscribe(listener) {
      // Capture works even when a child's mount runs before the shell DOM ref
      // is attached. Filter nested README/media scrolling out of this surface.
      const onScroll = (event: Event) => {
        if (event.target === element()) listener()
      }
      window.addEventListener('scroll', onScroll, { capture: true, passive: true })
      window.addEventListener('resize', listener)
      return () => {
        window.removeEventListener('scroll', onScroll, true)
        window.removeEventListener('resize', listener)
      }
    },
  }
}

// Standalone component workbenches use the same document profile as AppShell.
// AppShell overrides this for its contained profile.
export const ScrollSurfaceContext = createContext(documentScrollSurface)
