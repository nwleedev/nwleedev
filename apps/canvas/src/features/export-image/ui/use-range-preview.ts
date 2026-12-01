import { useCallback, useEffect, useRef, useState, type RefObject } from "react"

import { listenForPinch, observeKeyboardFocusBounds, trackBounds, wheelUnitInPixels } from "@/shared/input"

import { defaultPreviewZoom } from "../model/export-selection-state"
import { anchoredOffset, center, clampPreviewZoom, relativeToCenter, wheelZoomFactor, type Point } from "../model/preview-view"

type View = { contentKey: string; zoom: number; offset: Point }
type SelectionPointer = { control: Element; id: number }
type RangePreviewOptions = {
  viewport: RefObject<HTMLDivElement | null>
  contentKey: string
  enabled: boolean | undefined
}

const initialView = { zoom: defaultPreviewZoom, offset: center }
const focusClearance = 4
const selectionControl = "[data-export-selection-control]"
export const maximumRangePreviewZoom = 300

function zoomAt(view: View, requestedZoom: number, point: Point): View {
  const zoom = clampPreviewZoom(requestedZoom, maximumRangePreviewZoom)
  if (zoom === view.zoom) return view
  const factor = zoom / view.zoom
  return {
    ...view, zoom,
    offset: anchoredOffset(view.offset, factor, point),
  }
}

function pointFromCenter(event: Event, readBounds: () => DOMRect): Point {
  if (!("clientX" in event) || typeof event.clientX !== "number") return center
  if (!("clientY" in event) || typeof event.clientY !== "number") return center
  return relativeToCenter({ x: event.clientX, y: event.clientY }, readBounds())
}

function revealShift(start: number, end: number, visibleStart: number, visibleEnd: number) {
  if (start < visibleStart) return visibleStart - start
  return Math.min(0, visibleEnd - end)
}

function translateView(view: View, x: number, y: number): View {
  return { ...view, offset: { x: view.offset.x + x, y: view.offset.y + y } }
}

export function useRangePreview({ viewport, contentKey, enabled }: RangePreviewOptions) {
  const [view, setView] = useState<View>({ contentKey, ...initialView })
  const selectionPointer = useRef<SelectionPointer>(null)
  const isAdjustingSelection = useCallback(() => {
    const pointer = selectionPointer.current
    return pointer?.control.hasPointerCapture(pointer.id) ?? false
  }, [])
  const current = view.contentKey === contentKey ? view : { contentKey, ...initialView }
  if (enabled && current !== view) setView(current)

  useEffect(() => {
    const element = viewport.current
    if (!enabled || !element) return
    const bounds = trackBounds(element)
    const zoomBy = (factor: number, point: Point) => {
      setView((previous) => zoomAt(previous, previous.zoom * factor, point))
    }
    const pinch = listenForPinch(element, (factor, event, readBounds) => {
      if (isAdjustingSelection()) return
      zoomBy(factor, pointFromCenter(event, readBounds))
    })
    const wheel = (event: WheelEvent) => {
      const { deltaMode, deltaY } = event
      if (deltaY === 0) return
      const browserZoom = event.ctrlKey || event.metaKey
      if (browserZoom && event.cancelable) event.preventDefault()
      if (isAdjustingSelection() || (browserZoom && pinch.active)) return
      const unit = wheelUnitInPixels(deltaMode, () => element.clientHeight)
      zoomBy(wheelZoomFactor(deltaY * unit), pointFromCenter(event, bounds.read))
    }
    const stopRevealing = observeKeyboardFocusBounds(element, selectionControl, (area, control) => {
      if (isAdjustingSelection()) return
      const x = revealShift(control.left, control.right, area.left + focusClearance, area.right - focusClearance)
      const y = revealShift(control.top, control.bottom, area.top + focusClearance, area.bottom - focusClearance)
      if (x || y) setView((previous) => translateView(previous, x, y))
    })
    element.addEventListener("wheel", wheel, { passive: false })
    return () => {
      element.removeEventListener("wheel", wheel)
      stopRevealing()
      bounds.dispose()
      pinch.dispose()
      selectionPointer.current = null
    }
  }, [enabled, isAdjustingSelection, viewport])

  function trackSelectionPointer(target: EventTarget, id: number) {
    const control = target instanceof Element ? target.closest(selectionControl) : null
    if (!control) return false
    selectionPointer.current = { control, id }
    return true
  }

  const changeView = useCallback((update: (previous: View) => View) => {
    if (!isAdjustingSelection()) setView(update)
  }, [isAdjustingSelection])

  const setZoom = useCallback((zoom: number) => {
    changeView((previous) => zoomAt(previous, zoom, center))
  }, [changeView])

  function moveTo(x: number, y: number) {
    changeView((previous) => ({ ...previous, offset: { x, y } }))
  }

  function translate(x: number, y: number) {
    changeView((previous) => translateView(previous, x, y))
  }

  function reset() {
    changeView(() => ({ contentKey, ...initialView }))
  }

  return { zoom: current.zoom, offset: current.offset, trackSelectionPointer, setZoom, moveTo, translate, reset }
}
