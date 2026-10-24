import { Component, createRef, type ContextType, type ReactNode } from 'react'
import { ScrollSurfaceContext } from '@/contexts/scroll-surface'

interface LayoutSnapshot {
  top: number
  height: number
}

/**
 * Preserve the region's top boundary and exact removed extent across commits.
 * Children must be composed by the owner of structural state so the region
 * updates with it. Descendant-only updates and intrinsic image/font resizing
 * are not layout transactions.
 *
 * React's pre-mutation snapshot API has no hook equivalent. Capturing here
 * avoids stale request-time measurements and covers both user and data changes.
 */
export class DynamicRegion extends Component<{ children: ReactNode }> {
  static contextType = ScrollSurfaceContext
  declare context: ContextType<typeof ScrollSurfaceContext>
  private region = createRef<HTMLDivElement>()
  private content = createRef<HTMLDivElement>()
  private spacer = createRef<HTMLDivElement>()
  private unsubscribe: (() => void) | undefined
  private releaseFrame: number | null = null

  componentDidMount() {
    this.unsubscribe = this.context.subscribe(this.onScroll)
  }

  componentWillUnmount() {
    this.unsubscribe?.()
    if (this.releaseFrame !== null) cancelAnimationFrame(this.releaseFrame)
  }

  getSnapshotBeforeUpdate(): LayoutSnapshot | null {
    const rect = this.region.current?.getBoundingClientRect()
    return rect ? { top: rect.top, height: rect.height } : null
  }

  componentDidUpdate(_previousProps: Readonly<{ children: ReactNode }>, _previousState: unknown, snapshot: LayoutSnapshot | null) {
    const region = this.region.current
    const content = this.content.current
    const spacer = this.spacer.current
    if (!snapshot || !region || !content || !spacer) return

    // Existing retained space is consumed by growth, never added a second time.
    const retained = Math.max(0, snapshot.height - content.getBoundingClientRect().height)
    spacer.style.height = `${retained}px`

    // Adding extent back first allows the old position even if the browser
    // clamped it while replacing children. Preserve the boundary, not a removed
    // row or an arbitrary scroll position saved when an HTTP request began.
    const delta = region.getBoundingClientRect().top - snapshot.top
    if (Math.abs(delta) > 0.5) {
      this.context.scrollTo(this.context.read().top + delta)
    }
    this.releaseOutsideViewport()
  }

  private releaseOutsideViewport = () => {
    const spacer = this.spacer.current
    const { viewportTop, viewportHeight } = this.context.read()
    if (spacer && spacer.getBoundingClientRect().top >= viewportTop + viewportHeight) {
      spacer.style.height = '0px'
    }
  }

  private onScroll = () => {
    if (this.releaseFrame !== null) return
    this.releaseFrame = requestAnimationFrame(() => {
      this.releaseFrame = null
      this.releaseOutsideViewport()
    })
  }

  render() {
    return (
      <div ref={this.region} data-dynamic-region style={{ display: 'flow-root', overflowAnchor: 'none' }}>
        <div ref={this.content} data-dynamic-content style={{ display: 'flow-root' }}>
          {this.props.children}
        </div>
        <div ref={this.spacer} data-layout-spacer aria-hidden="true" />
      </div>
    )
  }
}
