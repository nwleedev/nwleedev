import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react"

import { observeElementBounds, trackBounds } from "@/shared/input"

type MenuStyle = CSSProperties & { "--file-menu-available-width"?: string }

const fixedMenu: CSSProperties = { position: "fixed" }
const zoomInset = 11
const anchorGap = 8

function viewportCenter() {
  const viewport = window.visualViewport
  return (viewport?.offsetLeft ?? 0) + ((viewport?.width ?? window.innerWidth) / 2)
}

function isAtStart(anchor: DOMRectReadOnly, center: number) {
  return (anchor.left + (anchor.width / 2)) < center
}

function within(value: number, start: number, end: number) {
  return Math.max(start, Math.min(value, end))
}

function zoomedMenuStyle(viewport: VisualViewport) {
  const maxWidth = Math.max(0, viewport.width - (2 * zoomInset))
  const maxHeight = Math.max(0, viewport.height - (2 * zoomInset))
  return {
    position: "fixed",
    boxSizing: "border-box",
    maxWidth,
    maxHeight,
    overflow: "auto",
    "--file-menu-available-width": `${maxWidth}px`,
  } as const satisfies MenuStyle
}

function positionInView(anchor: DOMRectReadOnly, menu: DOMRectReadOnly, viewport: VisualViewport): MenuStyle {
  const left = viewport.offsetLeft + zoomInset
  const top = viewport.offsetTop + zoomInset
  const menuStyle = zoomedMenuStyle(viewport)
  const { maxWidth, maxHeight } = menuStyle
  const width = Math.min(menu.width, maxWidth)
  const height = Math.min(menu.height, maxHeight)
  const below = anchor.bottom + anchorGap
  const above = anchor.top - anchorGap
  const spaceBelow = (top + maxHeight) - below
  const spaceAbove = above - top
  const fitsBelow = (spaceBelow >= height) || (spaceBelow >= spaceAbove)
  const idealTop = fitsBelow ? below : (above - height)
  const idealLeft = isAtStart(anchor, viewportCenter()) ? anchor.left : (anchor.right - width)
  const maxLeft = (left + maxWidth) - width
  const maxTop = (top + maxHeight) - height
  return {
    ...menuStyle,
    left: within(idealLeft, left, maxLeft),
    top: within(idealTop, top, maxTop),
    right: "auto",
    bottom: "auto",
  }
}

function samePosition(current: MenuStyle | undefined, next: MenuStyle) {
  const sameOrigin = (current?.left === next.left) && (current?.top === next.top)
  const sameSize = (current?.maxWidth === next.maxWidth) && (current?.maxHeight === next.maxHeight)
  return sameOrigin && sameSize
}

export function useFileMenuPosition(anchorRef: RefObject<HTMLElement | null> | undefined, open: boolean) {
  const [menu, menuRef] = useState<HTMLElement | null>(null)
  const [alignStart, setAlignStart] = useState<boolean>()
  const [visiblePosition, setVisiblePosition] = useState<MenuStyle>()
  const anchorBoundsRef = useRef<DOMRectReadOnly | undefined>(undefined)

  useEffect(() => {
    const anchor = anchorRef?.current
    if (!anchor) {
      anchorBoundsRef.current = undefined
      return
    }
    const subscription = observeElementBounds(anchor, (rect) => {
      anchorBoundsRef.current = rect
    })
    return () => {
      subscription.unsubscribe()
    }
  }, [anchorRef])

  useEffect(() => {
    if (!open) return
    const anchor = anchorRef?.current
    if ((!anchor) || (!menu)) return
    const viewport = window.visualViewport
    const listeners = new AbortController()
    const options = { signal: listeners.signal }
    let anchorBounds: DOMRectReadOnly | undefined = anchorBoundsRef.current
    let menuBounds: DOMRectReadOnly | undefined
    let center = viewportCenter()
    let scale = viewport?.scale

    const position = new IntersectionObserver((entries) => {
      if (listeners.signal.aborted) return
      for (const entry of entries) {
        position.unobserve(entry.target)
        if (entry.target === anchor) {
          anchorBounds = entry.boundingClientRect
          anchorBoundsRef.current = entry.boundingClientRect
        } else {
          menuBounds = entry.boundingClientRect
        }
      }
      if (!anchorBounds) return
      const isZoomed = Boolean(viewport && (viewport.scale > 1))
      if (isZoomed && viewport) {
        if (!menuBounds) return
        const next = positionInView(anchorBounds, menuBounds, viewport)
        setVisiblePosition((current) => (samePosition(current, next) ? current : next))
      } else {
        setVisiblePosition(undefined)
      }
      setAlignStart(isAtStart(anchorBounds, viewportCenter()))
    })
    const observePosition = () => {
      position.unobserve(anchor)
      position.observe(anchor)
      if (viewport && (viewport.scale > 1)) {
        position.unobserve(menu)
        position.observe(menu)
      }
    }
    const onViewportChange = () => {
      const nextCenter = viewportCenter()
      const isZoomed = Boolean(viewport && (viewport.scale > 1))
      const metricsChanged = (nextCenter !== center) || (viewport?.scale !== scale)
      if (metricsChanged || isZoomed) observePosition()
      center = nextCenter
      scale = viewport?.scale
    }
    const resize = new ResizeObserver(observePosition)
    resize.observe(anchor)
    resize.observe(menu)
    window.addEventListener("resize", observePosition, options)
    viewport?.addEventListener("resize", onViewportChange, options)
    viewport?.addEventListener("scroll", onViewportChange, options)
    return () => {
      listeners.abort()
      resize.disconnect()
      position.disconnect()
    }
  }, [anchorRef, open, menu])

  function readAnchorBounds(): DOMRectReadOnly | undefined {
    if (anchorBoundsRef.current) return anchorBoundsRef.current
    const anchor = anchorRef?.current
    if (!anchor) return undefined
    const probe = trackBounds(anchor)
    const measured = probe.read()
    probe.unsubscribe()
    anchorBoundsRef.current = measured
    return measured
  }

  function prepareToOpen() {
    const viewport = window.visualViewport
    const zoomed = Boolean(viewport && (viewport.scale > 1))
    const cachedBounds = readAnchorBounds()
    if ((!zoomed) && cachedBounds) {
      setAlignStart(isAtStart(cachedBounds, viewportCenter()))
      setVisiblePosition(undefined)
      return
    }
    setAlignStart(undefined)
    setVisiblePosition((zoomed && viewport) ? zoomedMenuStyle(viewport) : undefined)
  }

  const style = visiblePosition ?? fixedMenu
  return {
    menuRef,
    prepareToOpen,
    placement: alignStart ? "bottom start" as const : "bottom end" as const,
    style: alignStart === undefined ? { ...style, opacity: 0, pointerEvents: "none" as const } : style,
    shouldUpdatePosition: visiblePosition?.top === undefined,
  }
}
