import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

interface NativeFullscreenVideo extends HTMLVideoElement {
  webkitSupportsFullscreen?: boolean
  webkitDisplayingFullscreen?: boolean
  webkitEnterFullscreen?: () => void
  webkitExitFullscreen?: () => void
}

type Orientation = 'portrait' | 'landscape' | null
type Ownership = 'auto' | 'manual'

function screenOrientation(): Orientation {
  const type = window.screen.orientation?.type
  if (type?.startsWith('portrait')) return 'portrait'
  if (type?.startsWith('landscape')) return 'landscape'
  // Older iPhones expose display orientation here. Neither API measures
  // handset posture through OS rotation lock; viewport resize is not rotation.
  if (typeof window.orientation === 'number') {
    return Math.abs(window.orientation) % 180 === 90 ? 'landscape' : 'portrait'
  }
  return null
}

export function useVideoFullscreen(
  videoRef: RefObject<HTMLVideoElement>,
  source: string,
  available: boolean,
  showControls: () => void,
) {
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const [canFullscreen, setCanFullscreen] = useState(false)
  const toggleRef = useRef<(() => void) | null>(null)
  const toggleFullscreen = useCallback(() => toggleRef.current?.(), [])

  useEffect(() => {
    setIsFullscreen(false)
    setIsExpanded(false)
    setCanFullscreen(false)
    const video = videoRef.current as NativeFullscreenVideo | null
    if (!available || !video) return

    let active = true
    let orientation = screenOrientation()
    let nativeFullscreen = video.webkitDisplayingFullscreen === true
    let ownership: Ownership | null = null
    let pending: { kind: 'native' | 'standard'; owner: Ownership } | null = null
    // Playing can fire again after buffering or pause/resume. One automatic
    // attempt per landscape visit respects denial and deliberate native exit.
    let automaticEntryAttempted = false
    let wasFullscreen = nativeFullscreen || document.fullscreenElement === video

    const supportsNative = () => typeof video.webkitEnterFullscreen === 'function'
      && video.webkitSupportsFullscreen !== false
    const supportsStandard = () => typeof video.requestFullscreen === 'function'
      && document.fullscreenEnabled !== false
    const updateCapability = () => setCanFullscreen(supportsNative() || supportsStandard())
    const isCurrentFullscreen = () => nativeFullscreen
      || video.webkitDisplayingFullscreen === true
      || document.fullscreenElement === video

    const exitFullscreen = () => {
      try {
        if (nativeFullscreen || video.webkitDisplayingFullscreen === true) {
          video.webkitExitFullscreen?.()
        } else if (document.fullscreenElement === video) {
          void document.exitFullscreen().catch(() => {})
        }
      } catch {
        // A browser transition can reject an exit. Its actual events remain
        // authoritative; never repair that transition with playback changes.
      }
    }

    const syncFullscreen = () => {
      if (!active) return
      const fullscreen = isCurrentFullscreen()
      if (wasFullscreen && !fullscreen && screenOrientation() === 'landscape') {
        automaticEntryAttempted = true
      }
      wasFullscreen = fullscreen
      if (fullscreen && pending) {
        ownership = pending.owner
        pending = null
      } else if (!fullscreen) {
        ownership = null
      }
      setIsFullscreen(fullscreen)
      // Entry is asynchronous. A completed request may arrive after the phone
      // has already returned to portrait.
      if (fullscreen && ownership === 'auto' && screenOrientation() === 'portrait') {
        exitFullscreen()
      }
    }

    const handleNativeBegin = () => {
      nativeFullscreen = true
      if (!active) {
        exitFullscreen()
        video.removeEventListener('webkitbeginfullscreen', handleNativeBegin)
        return
      }
      syncFullscreen()
    }
    const handleNativeEnd = () => {
      nativeFullscreen = false
      syncFullscreen()
    }

    const requestFullscreen = (owner: Ownership) => {
      if (!active || isCurrentFullscreen()) return
      if (owner === 'manual' && screenOrientation() === 'landscape') automaticEntryAttempted = true
      showControls()
      if (screenOrientation() === 'landscape') setIsExpanded(true)
      if (pending?.kind === 'standard') {
        if (owner === 'manual') pending.owner = owner
        return
      }
      if (!supportsNative() && !supportsStandard()) return
      // The native void API may silently decline without an event. It cannot
      // block an explicit retry or a later portrait-to-landscape edge.
      const previousPending = pending
      if (previousPending && owner === 'manual') previousPending.owner = owner
      const request = { kind: supportsNative() ? 'native' as const : 'standard' as const, owner }
      pending = request
      try {
        if (request.kind === 'native') {
          // Native video fullscreen can remain available on iPhone when the
          // standard API is absent or still requires transient activation.
          video.webkitEnterFullscreen!()
        } else {
          void video.requestFullscreen().then(() => {
            if (!active) {
              exitFullscreen()
              return
            }
            syncFullscreen()
          }).catch(() => {
            if (pending === request) pending = null
          })
        }
      } catch {
        if (pending === request) pending = previousPending
        // Gesture policy can reject rotation. Keep the expanded inline video
        // and allow a later explicit fullscreen click; do not retry or play.
      }
    }

    const maybeEnterFullscreen = () => {
      if (
        !active || automaticEntryAttempted || screenOrientation() !== 'landscape'
        || navigator.maxTouchPoints <= 0
        || !window.matchMedia('(any-pointer: coarse)').matches
        || document.visibilityState !== 'visible'
        || video.paused || video.ended || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
      ) return
      automaticEntryAttempted = true
      requestFullscreen('auto')
    }

    const handleOrientationChange = () => {
      const next = screenOrientation()
      if (next === orientation) return
      orientation = next
      if (next === 'portrait') {
        automaticEntryAttempted = false
        setIsExpanded(false)
        if (ownership === 'auto') exitFullscreen()
        return
      }
      maybeEnterFullscreen()
    }

    toggleRef.current = () => {
      if (isCurrentFullscreen()) exitFullscreen()
      else requestFullscreen('manual')
    }
    video.addEventListener('loadedmetadata', updateCapability)
    video.addEventListener('emptied', updateCapability)
    video.addEventListener('loadeddata', maybeEnterFullscreen)
    video.addEventListener('playing', maybeEnterFullscreen)
    video.addEventListener('webkitbeginfullscreen', handleNativeBegin)
    video.addEventListener('webkitendfullscreen', handleNativeEnd)
    document.addEventListener('fullscreenchange', syncFullscreen)
    const screen = window.screen.orientation
    const modernOrientation = typeof screen?.addEventListener === 'function'
    if (modernOrientation) screen.addEventListener('change', handleOrientationChange)
    else window.addEventListener('orientationchange', handleOrientationChange)
    updateCapability()
    syncFullscreen()
    // Playback may have started before the effect installed its listeners.
    maybeEnterFullscreen()

    return () => {
      active = false
      toggleRef.current = null
      video.removeEventListener('loadedmetadata', updateCapability)
      video.removeEventListener('emptied', updateCapability)
      video.removeEventListener('loadeddata', maybeEnterFullscreen)
      video.removeEventListener('playing', maybeEnterFullscreen)
      video.removeEventListener('webkitendfullscreen', handleNativeEnd)
      document.removeEventListener('fullscreenchange', syncFullscreen)
      if (modernOrientation) screen.removeEventListener('change', handleOrientationChange)
      else window.removeEventListener('orientationchange', handleOrientationChange)
      // A native call returns void before entry completes. Retain only its
      // late-entry guard on the old video until that pending event arrives.
      if (pending?.kind !== 'native') {
        video.removeEventListener('webkitbeginfullscreen', handleNativeBegin)
      }
      exitFullscreen()
    }
  }, [videoRef, source, available, showControls])

  return { isFullscreen, isExpanded, canFullscreen, toggleFullscreen }
}
