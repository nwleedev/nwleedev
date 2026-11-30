export { trackBounds } from "./track-bounds"

const pixelsPerWheelLine = 16

export function wheelUnitInPixels(deltaMode: number, pageSize: () => number) {
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) return pixelsPerWheelLine
  if (deltaMode === WheelEvent.DOM_DELTA_PAGE) return pageSize()
  return 1
}

export function listenForPinch(surface: HTMLElement, onScale: (factor: number, event: Event) => void) {
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  let previousScale: number | undefined

  surface.addEventListener("gesturestart", (event) => {
    event.preventDefault()
    previousScale = 1
  }, options)
  surface.addEventListener("gesturechange", (event) => {
    if (previousScale === undefined) return
    event.preventDefault()
    if (!("scale" in event) || typeof event.scale !== "number" || !Number.isFinite(event.scale) || event.scale <= 0) return
    const factor = event.scale / previousScale
    previousScale = event.scale
    onScale(factor, event)
  }, options)
  surface.addEventListener("gestureend", (event) => {
    if (previousScale === undefined) return
    event.preventDefault()
    previousScale = undefined
  }, options)

  return {
    get active() { return previousScale !== undefined },
    dispose() {
      previousScale = undefined
      listeners.abort()
    },
  }
}
