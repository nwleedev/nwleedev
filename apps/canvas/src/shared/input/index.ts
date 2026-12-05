import type { Subscription } from "@/shared/observe"

import { trackBounds } from "./track-bounds"

export { trackBounds }
export { observeKeyboardFocusBounds, observeViewportFocus, revealActiveControl, revealControl } from "./focus-bounds"

const pixelsPerWheelLine = 16

export function wheelUnitInPixels(deltaMode: number, pageSize: () => number) {
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) return pixelsPerWheelLine
  if (deltaMode === WheelEvent.DOM_DELTA_PAGE) return pageSize()
  return 1
}

export function listenForPinch(
  surface: HTMLElement,
  onScale: (factor: number, event: Event, bounds: () => DOMRect) => void,
): Subscription & { readonly active: boolean } {
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  let previousScale: number | undefined
  let surfaceBounds: ReturnType<typeof trackBounds> | undefined

  function readBounds() {
    surfaceBounds ??= trackBounds(surface)
    return surfaceBounds.read()
  }

  function reset() {
    previousScale = undefined
    surfaceBounds?.unsubscribe()
    surfaceBounds = undefined
  }

  surface.addEventListener("gesturestart", (event) => {
    reset()
    event.preventDefault()
    previousScale = 1
  }, options)
  surface.addEventListener("gesturechange", (event) => {
    if (previousScale === undefined) return
    event.preventDefault()
    if (!("scale" in event) || typeof event.scale !== "number" || !Number.isFinite(event.scale) || event.scale <= 0) return
    const factor = event.scale / previousScale
    previousScale = event.scale
    onScale(factor, event, readBounds)
  }, options)
  surface.addEventListener("gestureend", reset, { ...options, passive: true })

  return {
    get active() { return previousScale !== undefined },
    unsubscribe() {
      if (listeners.signal.aborted) return
      listeners.abort()
      reset()
    },
  }
}
