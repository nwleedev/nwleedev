import type { Rect } from "@/entities/project"
import type { Region } from "./request"

const scanHeight = 64
const rgbaStride = 4
const alphaChannel = 3

function ellipseGeometry(bounds: Rect) {
  const rx = bounds.width / 2
  const ry = bounds.height / 2
  return { rx, ry, cx: bounds.x + rx, cy: bounds.y + ry }
}

export function clipShape(region: Region | undefined, bounds: Rect) {
  if (!region || region.kind === "rectangle") return undefined
  const path = new Path2D()
  if (region.kind === "ellipse") {
    const { cx, cy, rx, ry } = ellipseGeometry(bounds)
    path.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
    return { path, svg: `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>` }
  }
  const [first, ...rest] = region.points
  if (!first) return undefined
  path.moveTo(first.x, first.y)
  for (const point of rest) path.lineTo(point.x, point.y)
  path.closePath()
  const points = region.points.map(({ x, y }) => `${x},${y}`).join(" ")
  return { path, svg: `<polygon points="${points}"/>` }
}

function overlapsEllipse(bounds: Rect, rect: Rect) {
  const { cx, cy, rx, ry } = ellipseGeometry(bounds)
  const x = Math.max(rect.x, Math.min(cx, rect.x + rect.width))
  const y = Math.max(rect.y, Math.min(cy, rect.y + rect.height))
  return Math.hypot((x - cx) / rx, (y - cy) / ry) < 1
}

function overlapsPath(bounds: Rect, rect: Rect, path: Path2D) {
  const left = Math.max(bounds.x, Math.floor(rect.x))
  const top = Math.max(bounds.y, Math.floor(rect.y))
  const right = Math.min(bounds.x + bounds.width, Math.ceil(rect.x + rect.width))
  const bottom = Math.min(bounds.y + bounds.height, Math.ceil(rect.y + rect.height))
  const width = right - left
  if (width <= 0 || bottom <= top) return false
  const canvas = new OffscreenCanvas(width, Math.min(scanHeight, bottom - top))
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) return false

  for (let y = top; y < bottom; y += scanHeight) {
    const height = Math.min(scanHeight, bottom - y)
    context.clearRect(0, 0, width, height)
    context.save()
    context.translate(-left, -y)
    context.clip(path)
    context.fillRect(rect.x, rect.y, rect.width, rect.height)
    context.restore()
    const pixels = context.getImageData(0, 0, width, height).data
    for (let i = alphaChannel; i < pixels.length; i += rgbaStride) {
      if (pixels[i]) return true
    }
  }
  return false
}

export function selectionOverlap(bounds: Rect, region?: Region) {
  if (region?.kind === "ellipse") return (rect: Rect) => overlapsEllipse(bounds, rect)
  const path = clipShape(region, bounds)?.path
  return path ? (rect: Rect) => overlapsPath(bounds, rect, path) : () => true
}
