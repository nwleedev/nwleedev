import type { Rect } from "./geometry"
import type { SourceRect } from "./records"

const minimumFrameSize = 1

type OriginalSize = { originalWidth: number; originalHeight: number }
type CropEdge = "left" | "right" | "top" | "bottom"

function validateRect(rect: Rect) {
  if (
    !Number.isFinite(rect.x) || !Number.isFinite(rect.y) ||
    !Number.isFinite(rect.width) || !Number.isFinite(rect.height) ||
    rect.width <= 0 || rect.height <= 0 ||
    !Number.isFinite(rect.x + rect.width) || !Number.isFinite(rect.y + rect.height)
  ) throw new Error("Invalid crop rectangle")
}

export function initialCrop(frame: Rect, original: OriginalSize): SourceRect {
  validateRect(frame)
  if (
    !Number.isFinite(original.originalWidth) || !Number.isFinite(original.originalHeight) ||
    original.originalWidth <= 0 || original.originalHeight <= 0
  ) throw new Error("Invalid original size")

  const widthScale = frame.width / original.originalWidth
  const heightScale = frame.height / original.originalHeight
  if (!Number.isFinite(widthScale) || !Number.isFinite(heightScale)) {
    throw new Error("Invalid crop scale")
  }

  let width = original.originalWidth
  let height = original.originalHeight
  if (widthScale > heightScale) {
    height = frame.height / widthScale
  } else if (heightScale > widthScale) {
    width = frame.width / heightScale
  }

  const source = {
    x: (original.originalWidth - width) / 2,
    y: (original.originalHeight - height) / 2,
    width,
    height,
  }
  validateRect(source)
  return source
}

export function cropSourceAtFrame(frame: Rect, original: OriginalSize, saved?: SourceRect): SourceRect {
  const bounds = saved
    ? { originalWidth: saved.width, originalHeight: saved.height }
    : original
  const fitted = initialCrop(frame, bounds)
  return {
    ...fitted,
    x: fitted.x + (saved?.x ?? 0),
    y: fitted.y + (saved?.y ?? 0),
  }
}

export function cropEdge(frame: Rect, source: SourceRect, edge: CropEdge, delta: number) {
  validateRect(frame)
  validateRect(source)
  if (
    source.x < 0 || source.y < 0 || !Number.isFinite(delta) ||
    (edge !== "left" && edge !== "right" && edge !== "top" && edge !== "bottom")
  ) {
    throw new Error("Invalid crop input")
  }

  const horizontal = edge === "left" || edge === "right"
  const inwardDelta = edge === "left" || edge === "top" ? delta : -delta
  const frameSize = horizontal ? frame.width : frame.height
  const sourceSize = horizontal ? source.width : source.height
  const movement = Math.min(Math.max(0, inwardDelta), Math.max(0, frameSize - minimumFrameSize))
  if (movement === 0) return { frame, source }

  const sourceClip = sourceSize * (movement / frameSize)
  if (edge === "left") {
    return {
      frame: { ...frame, x: frame.x + movement, width: frame.width - movement },
      source: { ...source, x: source.x + sourceClip, width: source.width - sourceClip },
    }
  }
  if (edge === "right") {
    return {
      frame: { ...frame, width: frame.width - movement },
      source: { ...source, width: source.width - sourceClip },
    }
  }
  if (edge === "top") {
    return {
      frame: { ...frame, y: frame.y + movement, height: frame.height - movement },
      source: { ...source, y: source.y + sourceClip, height: source.height - sourceClip },
    }
  }
  if (edge === "bottom") {
    return {
      frame: { ...frame, height: frame.height - movement },
      source: { ...source, height: source.height - sourceClip },
    }
  }
  throw new Error("Invalid crop edge")
}

export function cropCorner(
  frame: Rect,
  source: SourceRect,
  horizontalEdge: "left" | "right",
  verticalEdge: "top" | "bottom",
  delta: { x: number; y: number },
) {
  const horizontalCrop = cropEdge(frame, source, horizontalEdge, delta.x)
  return cropEdge(horizontalCrop.frame, horizontalCrop.source, verticalEdge, delta.y)
}

export function cropToDimension(
  frame: Rect,
  source: SourceRect,
  dimension: "width" | "height",
  value: number,
) {
  if ((dimension !== "width" && dimension !== "height") || !Number.isFinite(value)) {
    throw new Error("Invalid crop dimension")
  }

  const current = frame[dimension]
  const next = Math.min(current, Math.max(minimumFrameSize, value))
  const edge = dimension === "width" ? "right" : "bottom"
  return cropEdge(frame, source, edge, next - current)
}
