import { useEffect, useState, type RefObject } from "react"

import { listenForPinch, trackBounds, wheelUnitInPixels } from "@/shared/input"

import { defaultPreviewZoom } from "../model/export-selection-state"
import { minimumPreviewZoom } from "./use-preview-gestures"

type Point = { x: number; y: number }
type View = { contentKey: string; zoom: number; offset: Point }
type RangePreviewOptions = {
  viewport: RefObject<HTMLDivElement | null>
  contentKey: string
  enabled: boolean | undefined
}

const center = { x: 0, y: 0 }
const initialView = { zoom: defaultPreviewZoom, offset: center }
const wheelRate = 0.003
const focusClearance = 4
export const maximumRangePreviewZoom = 300

function zoomAt(view: View, requestedZoom: number, point: Point): View {
  const zoom = Math.max(minimumPreviewZoom, Math.min(maximumRangePreviewZoom, requestedZoom))
  if (zoom === view.zoom) return view
  const factor = zoom / view.zoom
  return {
    ...view, zoom,
    offset: {
      x: point.x + factor * (view.offset.x - point.x),
      y: point.y + factor * (view.offset.y - point.y),
    },
  }
}

function pointFromCenter(event: Event, readBounds: () => DOMRect): Point {
  if (!("clientX" in event) || typeof event.clientX !== "number") return center
  if (!("clientY" in event) || typeof event.clientY !== "number") return center
  const { x, y, width, height } = readBounds()
  return { x: event.clientX - (x + width / 2), y: event.clientY - (y + height / 2) }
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
  const current = view.contentKey === contentKey ? view : { contentKey, ...initialView }
  if (enabled && current !== view) setView(current)

  useEffect(() => {
    const element = viewport.current
    if (!enabled || !element) return
    const bounds = trackBounds(element)
    let focusObserver: IntersectionObserver | undefined
    const zoomBy = (factor: number, point: Point) => {
      setView((previous) => zoomAt(previous, previous.zoom * factor, point))
    }
    const pinch = listenForPinch(element, (factor, event, readBounds) => {
      zoomBy(factor, pointFromCenter(event, readBounds))
    })
    const wheel = (event: WheelEvent) => {
      const { deltaMode, deltaY } = event
      if (deltaY === 0) return
      const browserZoom = event.ctrlKey || event.metaKey
      if (browserZoom && event.cancelable) event.preventDefault()
      if (browserZoom && pinch.active) return
      const unit = wheelUnitInPixels(deltaMode, () => element.clientHeight)
      zoomBy(Math.exp(-deltaY * unit * wheelRate), pointFromCenter(event, bounds.read))
    }
    const revealControl = (event: FocusEvent) => {
      focusObserver?.disconnect()
      focusObserver = undefined

      const target = event.target
      if (!(target instanceof HTMLElement) || !target.matches("[data-export-selection-control]:focus-visible")) return

      const observer = new IntersectionObserver(([entry]) => {
        if (focusObserver !== observer) return
        observer.disconnect()
        focusObserver = undefined
        if (!entry?.rootBounds || !target.matches(":focus-visible")) return

        const { rootBounds: area, boundingClientRect: control } = entry
        const x = revealShift(control.left, control.right, area.left + focusClearance, area.right - focusClearance)
        const y = revealShift(control.top, control.bottom, area.top + focusClearance, area.bottom - focusClearance)
        if (x || y) setView((previous) => translateView(previous, x, y))
      }, { root: element })
      focusObserver = observer
      observer.observe(target)
    }
    element.addEventListener("wheel", wheel, { passive: false })
    element.addEventListener("focusin", revealControl)
    return () => {
      element.removeEventListener("wheel", wheel)
      element.removeEventListener("focusin", revealControl)
      focusObserver?.disconnect()
      focusObserver = undefined
      bounds.dispose()
      pinch.dispose()
    }
  }, [enabled, viewport])

  function setZoom(zoom: number) {
    setView((previous) => zoomAt(previous, zoom, center))
  }

  function moveTo(x: number, y: number) {
    setView((previous) => ({ ...previous, offset: { x, y } }))
  }

  function translate(x: number, y: number) {
    setView((previous) => translateView(previous, x, y))
  }

  function reset() {
    setView({ contentKey, ...initialView })
  }

  return { zoom: current.zoom, offset: current.offset, setZoom, moveTo, translate, reset }
}
