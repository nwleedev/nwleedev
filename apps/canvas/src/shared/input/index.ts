export { observeKeyboardFocusBounds, revealActiveControl, revealControl } from "./focus-bounds"
export { observeElementBounds, trackBounds } from "./track-bounds"
export { listenForBrowserZoomWheel, listenForPinch } from "./wheel-zoom"

const pixelsPerWheelLine = 16

export function wheelUnitInPixels(deltaMode: number, pageSize: () => number) {
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) return pixelsPerWheelLine
  if (deltaMode === WheelEvent.DOM_DELTA_PAGE) return pageSize()
  return 1
}
