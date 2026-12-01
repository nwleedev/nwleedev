import { useEffect, useRef, type PointerEvent, type RefObject } from "react"

import "./sheet-handle.css"

type SheetHandleProps = {
  sheet: RefObject<HTMLElement | null>
  expanded: boolean
  expandLabel: string
  collapseLabel: string
  onExpandedChange: (expanded: boolean) => void
}

type Drag = { pointer: number; startY: number; offset: number; frame?: number }

const dragThreshold = 14

export function SheetHandle({ sheet, expanded, expandLabel, collapseLabel, onExpandedChange }: SheetHandleProps) {
  const drag = useRef<Drag | null>(null)
  const skipClick = useRef(false)

  useEffect(() => {
    const element = sheet.current
    if (!element) return
    return () => {
      const frame = drag.current?.frame
      if (frame !== undefined) cancelAnimationFrame(frame)
      drag.current = null
      element.style.removeProperty("--sheet-drag-offset")
    }
  }, [sheet])

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || !sheet.current) return
    skipClick.current = false
    drag.current = {
      pointer: event.pointerId,
      startY: event.clientY,
      offset: 0,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (active?.pointer !== event.pointerId) return
    const movement = active.startY - event.clientY
    if (Math.abs(movement) >= dragThreshold) skipClick.current = true
    if (!skipClick.current || movement === active.offset) return
    active.offset = movement
    if (active.frame !== undefined) return
    active.frame = requestAnimationFrame(() => {
      active.frame = undefined
      if (drag.current !== active) return
      sheet.current?.style.setProperty("--sheet-drag-offset", `${active.offset}px`)
    })
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (active?.pointer !== event.pointerId) return
    drag.current = null
    if (active.frame !== undefined) cancelAnimationFrame(active.frame)
    sheet.current?.style.removeProperty("--sheet-drag-offset")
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
