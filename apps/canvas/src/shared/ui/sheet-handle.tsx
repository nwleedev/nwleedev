import { useEffect, useRef, type PointerEvent, type RefObject } from "react"

import "./sheet-handle.css"

type SheetHandleProps = {
  sheet: RefObject<HTMLElement | null>
  expanded: boolean
  expandLabel: string
  collapseLabel: string
  onExpandedChange: (expanded: boolean) => void
}

type Drag = { pointer: number; startY: number; height: number }

const dragThreshold = 14
const minimumDragHeight = 156

export function SheetHandle({ sheet, expanded, expandLabel, collapseLabel, onExpandedChange }: SheetHandleProps) {
  const drag = useRef<Drag | null>(null)
  const skipClick = useRef(false)

  useEffect(() => {
    const element = sheet.current
    if (!element) return
    const viewport = window.visualViewport
    function updateViewport() {
      if (!element || !viewport) return
      const bottom = Math.max(0, window.innerHeight - (viewport.offsetTop + viewport.height))
      element.style.setProperty("--sheet-viewport", `${viewport.height}px`)
      element.style.setProperty("--sheet-offset", `${bottom}px`)
    }
    updateViewport()
    viewport?.addEventListener("resize", updateViewport)
    viewport?.addEventListener("scroll", updateViewport)
    return () => {
      viewport?.removeEventListener("resize", updateViewport)
      viewport?.removeEventListener("scroll", updateViewport)
      element.style.removeProperty("--sheet-viewport")
      element.style.removeProperty("--sheet-offset")
      element.style.removeProperty("--sheet-drag-height")
    }
  }, [sheet])

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || !sheet.current) return
    skipClick.current = false
    drag.current = {
      pointer: event.pointerId,
      startY: event.clientY,
      height: sheet.current.getBoundingClientRect().height,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (active?.pointer !== event.pointerId) return
    const movement = active.startY - event.clientY
    if (Math.abs(movement) >= dragThreshold) skipClick.current = true
    if (!skipClick.current) return
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight
    const height = Math.min(viewportHeight, Math.max(minimumDragHeight, active.height + movement))
    sheet.current?.style.setProperty("--sheet-drag-height", `${height}px`)
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (active?.pointer !== event.pointerId) return
    drag.current = null
    sheet.current?.style.removeProperty("--sheet-drag-height")
    if (event.type !== "pointerup") return
    const movement = active.startY - event.clientY
    if (Math.abs(movement) < dragThreshold) return
    skipClick.current = true
    onExpandedChange(movement > 0)
  }

  return (
    <button type="button" className="sheet-handle" aria-expanded={expanded}
      aria-label={expanded ? collapseLabel : expandLabel}
      onPointerDown={start} onPointerMove={move} onPointerUp={finish}
      onPointerCancel={finish} onLostPointerCapture={finish}
      onClick={(event) => {
        if (event.detail !== 0 && skipClick.current) return
        onExpandedChange(!expanded)
      }}>
      <span aria-hidden="true" />
    </button>
  )
}
