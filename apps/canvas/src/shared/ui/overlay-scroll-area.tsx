import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  type Ref,
  type UIEvent,
} from "react"

import { observeSize, type Subscription } from "@/shared/observe"

import "./overlay-scroll-area.css"

const minimumThumbSize = 24
const scrollIdleDelayMs = 650

type ScrollMetrics = {
  overflowing: boolean
  thumbHeight: number
  thumbOffset: number
  scrollPercent: number
}

type DragSession = {
  pointerId: number
  startY: number
  startScrollTop: number
  maxScrollTop: number
  maxThumbTravel: number
  thumbHeight: number
}

type OverlayScrollAreaStyle = CSSProperties & {
  "--overlay-scroll-thumb-rest"?: string
  "--overlay-scroll-thumb-active"?: string
}

type OverlayScrollThumbStyle = CSSProperties & {
  "--overlay-scroll-thumb-size": string
  "--overlay-scroll-thumb-offset": string
}

export type OverlayScrollAreaProps = {
  viewportRef?: Ref<HTMLDivElement>
  onScroll?: (event: UIEvent<HTMLDivElement>) => void
  thumbColor?: string
  thumbActiveColor?: string
  children: ReactNode
}

const emptyMetrics: ScrollMetrics = {
  overflowing: false,
  thumbHeight: 0,
  thumbOffset: 0,
  scrollPercent: 0,
}

function assignRef(ref: Ref<HTMLDivElement> | undefined, node: HTMLDivElement | null) {
  if (typeof ref === "function") {
    ref(node)
    return
  }
  if (ref) {
    ref.current = node
  }
}

function measureScrollMetrics(viewport: HTMLDivElement, track: HTMLDivElement | null): ScrollMetrics {
  const clientHeight = viewport.clientHeight
  const scrollHeight = viewport.scrollHeight
  const isOverflowing = scrollHeight > (clientHeight + 1)
  if (!isOverflowing) return emptyMetrics

  const trackHeight = track ? track.clientHeight : clientHeight
  if (trackHeight <= 0) return emptyMetrics

  const proportionalThumb = (clientHeight / scrollHeight) * trackHeight
  const clampedMinThumb = Math.max(minimumThumbSize, proportionalThumb)
  const thumbHeight = Math.min(trackHeight, clampedMinThumb)
  const maxScrollTop = Math.max(0, scrollHeight - clientHeight)
  const maxThumbTravel = Math.max(0, trackHeight - thumbHeight)
  const scrollRatio = maxScrollTop > 0 ? (viewport.scrollTop / maxScrollTop) : 0
  const thumbOffset = scrollRatio * maxThumbTravel
  const scrollPercent = Math.round(scrollRatio * 100)

  return {
    overflowing: true,
    thumbHeight,
    thumbOffset,
    scrollPercent,
  }
}

function computeDragMetrics(scrollTop: number, drag: DragSession): ScrollMetrics {
  const scrollRatio = drag.maxScrollTop > 0 ? (scrollTop / drag.maxScrollTop) : 0
  const thumbOffset = scrollRatio * drag.maxThumbTravel
  const scrollPercent = Math.round(scrollRatio * 100)
  return {
    overflowing: true,
    thumbHeight: drag.thumbHeight,
    thumbOffset,
    scrollPercent,
  }
}

function sameMetrics(first: ScrollMetrics, second: ScrollMetrics): boolean {
  if (first.overflowing !== second.overflowing) return false
  if (first.scrollPercent !== second.scrollPercent) return false
  const heightDiff = Math.abs(first.thumbHeight - second.thumbHeight)
  const offsetDiff = Math.abs(first.thumbOffset - second.thumbOffset)
  return (heightDiff < 0.5) && (offsetDiff < 0.5)
}

function observeScrollElements(
  viewport: HTMLDivElement,
  content: HTMLDivElement,
  track: HTMLDivElement | null,
  onLayoutChange: () => void,
): Subscription {
  const subscriptions: Subscription[] = [
    observeSize(viewport, onLayoutChange),
    observeSize(content, onLayoutChange),
  ]
  if (track) {
    subscriptions.push(observeSize(track, onLayoutChange))
  }
  const frameId = requestAnimationFrame(onLayoutChange)

  return {
    unsubscribe() {
      cancelAnimationFrame(frameId)
      for (const subscription of subscriptions) {
        subscription.unsubscribe()
      }
    },
  }
}

export function OverlayScrollArea({
  viewportRef,
  onScroll,
  thumbColor,
  thumbActiveColor,
  children,
}: OverlayScrollAreaProps) {
  const viewportId = useId()
  const internalViewportRef = useRef<HTMLDivElement | null>(null)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<DragSession | null>(null)
  const dragFrameRef = useRef<number | null>(null)
  const pendingDragScrollRef = useRef<number | null>(null)
  const scrollTimerRef = useRef<number | null>(null)
  const [metrics, setMetrics] = useState<ScrollMetrics>(emptyMetrics)
  const [scrolling, setScrolling] = useState(false)
  const [dragging, setDragging] = useState(false)

  const setViewportNode = useCallback(
    (node: HTMLDivElement | null) => {
      internalViewportRef.current = node
      assignRef(viewportRef, node)
    },
    [viewportRef],
  )

  const syncMetrics = useCallback(() => {
    const viewport = internalViewportRef.current
    if (!viewport) return
    const next = measureScrollMetrics(viewport, trackRef.current)
    setMetrics((prev) => (sameMetrics(prev, next) ? prev : next))
  }, [])

  useEffect(() => {
    const viewport = internalViewportRef.current
    const content = contentRef.current
    if (!viewport || !content) return

    const subscription = observeScrollElements(viewport, content, trackRef.current, syncMetrics)
    return () => {
      subscription.unsubscribe()
    }
  }, [syncMetrics])

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current)
        scrollTimerRef.current = null
      }
      if (dragFrameRef.current !== null) {
        cancelAnimationFrame(dragFrameRef.current)
        dragFrameRef.current = null
      }
      pendingDragScrollRef.current = null
    }
  }, [])

  function markScrolling() {
    setScrolling(true)
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current)
    }
    scrollTimerRef.current = window.setTimeout(() => {
      scrollTimerRef.current = null
      setScrolling(false)
    }, scrollIdleDelayMs)
  }

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    if (dragRef.current === null) {
      syncMetrics()
    }
    markScrolling()
    onScroll?.(event)
  }

  function handleThumbPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    const viewport = internalViewportRef.current
    const track = trackRef.current
    if (!viewport || !track) return

    const maxScrollTop = viewport.scrollHeight - viewport.clientHeight
    const maxThumbTravel = track.clientHeight - metrics.thumbHeight
    if ((maxScrollTop <= 0) || (maxThumbTravel <= 0)) return

    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startScrollTop: viewport.scrollTop,
      maxScrollTop,
      maxThumbTravel,
      thumbHeight: metrics.thumbHeight,
    }
    setDragging(true)
  }

  function applyDragScroll(scrollTop: number, drag: DragSession) {
    const viewport = internalViewportRef.current
    if (!viewport) return
    viewport.scrollTop = scrollTop
    const next = computeDragMetrics(scrollTop, drag)
    setMetrics((prev) => (sameMetrics(prev, next) ? prev : next))
  }

  function handleThumbPointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if ((!drag) || (drag.pointerId !== event.pointerId)) return

    const deltaY = event.clientY - drag.startY
    const scrollDelta = (deltaY * drag.maxScrollTop) / drag.maxThumbTravel
    const rawScrollTop = drag.startScrollTop + scrollDelta
    const nextScrollTop = Math.max(0, Math.min(drag.maxScrollTop, rawScrollTop))
    pendingDragScrollRef.current = nextScrollTop

    if (dragFrameRef.current !== null) return
    dragFrameRef.current = requestAnimationFrame(() => {
      dragFrameRef.current = null
      const pendingScroll = pendingDragScrollRef.current
      pendingDragScrollRef.current = null
      const activeDrag = dragRef.current
      if ((pendingScroll === null) || (!activeDrag)) return
      applyDragScroll(pendingScroll, activeDrag)
    })
  }

  function finishThumbDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if ((!drag) || (drag.pointerId !== event.pointerId)) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (dragFrameRef.current !== null) {
      cancelAnimationFrame(dragFrameRef.current)
      dragFrameRef.current = null
    }
    const pendingScroll = pendingDragScrollRef.current
    pendingDragScrollRef.current = null
    const viewport = internalViewportRef.current
    if ((pendingScroll !== null) && viewport) {
      viewport.scrollTop = pendingScroll
    }
    dragRef.current = null
    setDragging(false)
    syncMetrics()
  }

  const areaStyle: OverlayScrollAreaStyle = {}
  if (thumbColor) {
    areaStyle["--overlay-scroll-thumb-rest"] = thumbColor
  }
  if (thumbActiveColor) {
    areaStyle["--overlay-scroll-thumb-active"] = thumbActiveColor
  }

  const thumbStyle: OverlayScrollThumbStyle = {
    "--overlay-scroll-thumb-size": `${metrics.thumbHeight}px`,
    "--overlay-scroll-thumb-offset": `${metrics.thumbOffset}px`,
  }

  const isScrolling = scrolling || dragging

  return (
    <div
      className="overlay-scroll-area"
      style={areaStyle}
      data-overflow={metrics.overflowing ? "true" : "false"}
      data-scrolling={isScrolling ? "true" : "false"}
      data-dragging={dragging ? "true" : "false"}
    >
      <div
        id={viewportId}
        ref={setViewportNode}
        className="overlay-scroll-viewport"
        onScroll={handleScroll}
      >
        <div ref={contentRef} className="overlay-scroll-content">
          {children}
        </div>
      </div>

      <div ref={trackRef} className="overlay-scroll-track" aria-hidden={metrics.overflowing ? undefined : true}>
        {metrics.overflowing && (
          <div
            role="scrollbar"
            aria-orientation="vertical"
            aria-controls={viewportId}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={metrics.scrollPercent}
            aria-label="스크롤바"
            className="overlay-scroll-thumb"
            style={thumbStyle}
            onPointerDown={handleThumbPointerDown}
            onPointerMove={handleThumbPointerMove}
            onPointerUp={finishThumbDrag}
            onPointerCancel={finishThumbDrag}
          />
        )}
      </div>
    </div>
  )
}
