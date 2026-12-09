export type Point = { x: number; y: number }

export const center = { x: 0, y: 0 }
export const minimumPreviewZoom = 50
export const maximumPreviewZoom = 400

const wheelRate = 0.003

export function clampPreviewZoom(zoom: number, maximum = maximumPreviewZoom) {
  return Math.min(maximum, Math.max(minimumPreviewZoom, zoom))
}

export function anchoredOffset(offset: Point, factor: number, from: Point = center, to: Point = from): Point {
  return {
    x: to.x - factor * (from.x - offset.x),
    y: to.y - factor * (from.y - offset.y),
  }
}

export function wheelZoomFactor(delta: number) {
  return Math.exp(-delta * wheelRate)
}

export function relativeToCenter(point: Point, bounds: Pick<DOMRectReadOnly, "x" | "y" | "width" | "height">): Point {
  const { x, y, width, height } = bounds
  return { x: point.x - (x + width / 2), y: point.y - (y + height / 2) }
}
