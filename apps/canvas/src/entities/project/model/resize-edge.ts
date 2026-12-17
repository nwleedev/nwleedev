import type { ChangedSize, Rect } from "./geometry"
import type { MemoSide } from "./records"

const minimumSize = 1

export function edgePoint(frame: Rect, side: MemoSide) {
  const middleX = frame.x + frame.width / 2
  const middleY = frame.y + frame.height / 2
  switch (side) {
    case "left": return { x: frame.x, y: middleY }
    case "right": return { x: frame.x + frame.width, y: middleY }
    case "top": return { x: middleX, y: frame.y }
    case "bottom": return { x: middleX, y: frame.y + frame.height }
  }
}

export function memoSizeAtEdge(image: Rect, side: MemoSide, point: { x: number; y: number }): ChangedSize {
  switch (side) {
    case "left": return { width: Math.max(minimumSize, image.x - point.x) }
    case "right": return { width: Math.max(minimumSize, point.x - (image.x + image.width)) }
    case "top": return { height: Math.max(minimumSize, image.y - point.y) }
    case "bottom": return { height: Math.max(minimumSize, point.y - (image.y + image.height)) }
  }
}

export function resizeImageCorner(
  frame: Pick<Rect, "width" | "height"> & { keepRatio?: boolean },
  horizontalEdge: "left" | "right",
  verticalEdge: "top" | "bottom",
  delta: { x: number; y: number },
) {
  const horizontalDirection = horizontalEdge === "left" ? -1 : 1
  const verticalDirection = verticalEdge === "top" ? -1 : 1
  const width = frame.width + horizontalDirection * delta.x
  const height = frame.height + verticalDirection * delta.y
  const lock = frame.keepRatio !== false
  const ratio = frame.height / frame.width
  const projectedWidth = (width + height * ratio) / (1 + ratio ** 2)
  const nextWidth = lock ? Math.max(minimumSize, projectedWidth) : Math.max(minimumSize, width)
  const nextHeight = lock ? frame.height * (nextWidth / frame.width) : Math.max(minimumSize, height)

  return {
    width: nextWidth,
    height: nextHeight,
    dx: horizontalEdge === "left" ? frame.width - nextWidth : 0,
    dy: verticalEdge === "top" ? frame.height - nextHeight : 0,
  }
}

export function resizeImageEdge(frame: Pick<Rect, "width" | "height"> & { keepRatio?: boolean }, edge: MemoSide, delta: number) {
  const horizontal = edge === "left" || edge === "right"
  const leading = edge === "left" || edge === "top"
  const direction = leading ? -1 : 1
  const width = horizontal ? Math.max(minimumSize, frame.width + direction * delta) : frame.width
  const height = horizontal ? frame.height : Math.max(minimumSize, frame.height + direction * delta)
  const lock = frame.keepRatio !== false
  return {
    width: !horizontal && lock ? frame.width * (height / frame.height) : width,
    height: horizontal && lock ? frame.height * (width / frame.width) : height,
    dx: edge === "left" ? frame.width - width : 0,
    dy: edge === "top" ? frame.height - height : 0,
  }
}
