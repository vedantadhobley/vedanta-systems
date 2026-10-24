import { OverlayScrollbars } from 'overlayscrollbars'
import 'overlayscrollbars/overlayscrollbars.css'
import './document-scrollbar.css'

/** Dev comparison: replace the indicator, never the document scroll owner. */
export function mountDocumentScrollbar(slot: HTMLElement): () => void {
  const instance = OverlayScrollbars({
    target: document.body,
    scrollbars: { slot },
    // Retain the library's safeguard when body mode cannot preserve native APIs.
    cancel: { body: null },
  }, {
    overflow: { x: 'hidden', y: 'scroll' },
    scrollbars: {
      theme: 'os-theme-portal',
      visibility: 'auto',
      autoHide: 'never',
    },
  })

  const active = !instance.state().destroyed
    && instance.elements().scrollOffsetElement === document.scrollingElement
  if (!active) instance.destroy()
  if (active) document.documentElement.classList.add('shell-overlay')
  slot.dataset.documentScrollbar = active ? 'active' : 'fallback'

  // 2.17.0 cancels rail wheel events but cannot forward them from an external
  // slot. Bypass that listener; keep the browser's default wheel/zoom action.
  const keepNativeWheel = (event: WheelEvent) => event.stopPropagation()
  slot.addEventListener('wheel', keepNativeWheel, { capture: true, passive: true })

  return () => {
    slot.removeEventListener('wheel', keepNativeWheel, true)
    document.documentElement.classList.remove('shell-overlay')
    instance.destroy()
    slot.dataset.documentScrollbar = 'loading'
  }
}
