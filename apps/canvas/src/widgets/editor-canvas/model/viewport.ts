import type { Rect } from "@/entities/project"

export type Point = {
  x: number
  y: number
}

export type Viewport = Point & {
  scale: number
}

export const minimumZoom = 0.01
export const maximumZoom = 16
const fitPadding = 24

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
  if (boundedScale === view.scale) return view
  return zoomAt(view, point, boundedScale)
}

function fitInArea(content: Rect, area: Rect): Viewport {
  const padding = Math.min(fitPadding, area.width / 4, area.height / 4)
  const width = (area.width - (2 * padding)) / content.width
  const height = (area.height - (2 * padding)) / content.height
  const scale = Math.min(1, Math.max(Number.EPSILON, Math.min(width, height)))
  return {
    x: area.x + ((area.width - (content.width * scale)) / 2) - (content.x * scale),
    y: area.y + ((area.height - (content.height * scale)) / 2) - (content.y * scale),
    scale,
  }
}

export function fitViewport(content: Rect, area: Rect, panel?: Rect): Viewport {
  const centered = fitInArea(content, area)
  if (!panel?.width || !panel.height) return centered

  const left = centered.x + (content.x * centered.scale)
  const top = centered.y + (content.y * centered.scale)
  const right = left + (content.width * centered.scale)
  const bottom = top + (content.height * centered.scale)
  const panelRight = panel.x + panel.width
  const panelBottom = panel.y + panel.height
  if (right <= panel.x || left >= panelRight || bottom <= panel.y || top >= panelBottom) return centered

  const alternatives = [
    { ...area, width: panel.x - area.x },
    { ...area, y: panelBottom, height: (area.y + area.height) - panelBottom },
    { ...area, height: panel.y - area.y },
    { ...area, x: panelRight, width: (area.x + area.width) - panelRight },
  ]
  let best: Viewport | undefined
  for (const available of alternatives) {
    if (available.width <= 0 || available.height <= 0) continue
    const fit = fitInArea(content, available)
    if (!best || fit.scale > best.scale) best = fit
  }
  return best ?? centered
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
