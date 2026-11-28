export type Point = {
  x: number
  y: number
}

export type Viewport = Point & {
  scale: number
}

export const minimumZoom = 0.01
export const maximumZoom = 16

export const initialViewport: Viewport = {
  x: 0,
  y: 0,
  scale: 1,
}

export function zoomAt(view: Viewport, point: Point, scale: number): Viewport {
  const documentX = (point.x - view.x) / view.scale
  const documentY = (point.y - view.y) / view.scale

  return {
    x: point.x - documentX * scale,
    y: point.y - documentY * scale,
    scale,
  }
}

export function zoomTo(view: Viewport, point: Point, scale: number): Viewport {
  const boundedScale = Math.max(minimumZoom, Math.min(maximumZoom, scale))
  return zoomAt(view, point, boundedScale)
}

export function classifyPointerStart(input: {
  hit?: { kind: "asset" | "resize"; id: string }
  selected?: string
  touch: boolean
  handMode: boolean
}): { action: "pan" | "move" | "resize"; select?: string } {
  if (input.handMode || !input.hit) return { action: "pan" }
  if (input.hit.kind === "resize") return { action: "resize", select: input.hit.id }
  if (!input.touch) return { action: "move", select: input.hit.id }
  if (input.selected === input.hit.id) return { action: "move" }
  return { action: "pan" }
}

export function shouldCancelGesture(event: "down" | "up" | "cancel", contactCount: number): boolean {
  return event === "cancel" || (event === "down" && contactCount > 1)
}
