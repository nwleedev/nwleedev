import type { Subscription } from "@/shared/observe"

import { trackBounds } from "./track-bounds"

export function listenForBrowserZoomWheel(
  surface: HTMLElement,
  onWheel: (event: WheelEvent) => void,
): Subscription {
  const listeners = new AbortController()

  function listener(event: WheelEvent) {
    if ((event.ctrlKey || event.metaKey) && event.cancelable) event.preventDefault()
    onWheel(event)
  }

  surface.addEventListener("wheel", listener, { passive: false, signal: listeners.signal })

  return {
    unsubscribe() {
      if (!listeners.signal.aborted) listeners.abort()
    },
  }
}

export function listenForPinch(
  surface: HTMLElement,
  onScale: (factor: number, event: Event, bounds: () => DOMRect) => void,
  readExternalBounds?: () => DOMRect,
): Subscription & { readonly active: boolean } {
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  let previousScale: number | undefined
  let surfaceBounds: ReturnType<typeof trackBounds> | undefined
  let readBounds: () => DOMRect

  if (readExternalBounds) {
    readBounds = readExternalBounds
  } else {
    const tracked = trackBounds(surface)
    surfaceBounds = tracked
    readBounds = tracked.read
  }

  function reset() {
    previousScale = undefined
  }

  surface.addEventListener("gesturestart", (event) => {
    reset()
    event.preventDefault()
    previousScale = 1
  }, options)
  surface.addEventListener("gesturechange", (event) => {
    if (previousScale === undefined) return
    event.preventDefault()
    if (!("scale" in event) || (typeof event.scale !== "number")) return
    if (!Number.isFinite(event.scale) || (event.scale <= 0)) return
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
      surfaceBounds?.unsubscribe()
      surfaceBounds = undefined
    },
  }
}
