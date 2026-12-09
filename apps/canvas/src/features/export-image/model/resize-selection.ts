import type { Rect } from "@/entities/project"

export type Handle = readonly [horizontal: -1 | 0 | 1, vertical: -1 | 0 | 1]

function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value))
}

export function resizeSelection(region: Rect, bounds: Rect, [horizontal, vertical]: Handle, dx: number, dy: number): Rect {
  const right = region.x + region.width
  const bottom = region.y + region.height
  const x = horizontal < 0 ? clamp(region.x + dx, bounds.x, right - 1) : region.x
  const y = vertical < 0 ? clamp(region.y + dy, bounds.y, bottom - 1) : region.y
  const nextRight = horizontal > 0 ? clamp(right + dx, x + 1, bounds.x + bounds.width) : right
  const nextBottom = vertical > 0 ? clamp(bottom + dy, y + 1, bounds.y + bounds.height) : bottom
  return { x, y, width: nextRight - x, height: nextBottom - y }
}

export function selectionInBounds(region: Rect | undefined, bounds: Rect): Rect {
  if (!region) return bounds
  const x = Math.max(region.x, bounds.x)
  const y = Math.max(region.y, bounds.y)
  const right = Math.min(region.x + region.width, bounds.x + bounds.width)
  const bottom = Math.min(region.y + region.height, bounds.y + bounds.height)
  return right > x && bottom > y ? { x, y, width: right - x, height: bottom - y } : bounds
}
