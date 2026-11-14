import type { Memo, Rect } from "@/entities/project"

const minimumSize = 1

export function memoSizeAtEdge(image: Rect, side: Memo["side"], point: { x: number; y: number }) {
  const horizontal = side === "left" || side === "right"
  const width = horizontal
    ? side === "left" ? image.x - point.x : point.x - (image.x + image.width)
    : image.width
  const height = horizontal
    ? image.height
    : side === "top" ? image.y - point.y : point.y - (image.y + image.height)
  return { width: Math.max(minimumSize, width), height: Math.max(minimumSize, height) }
}


export function resizeImageEdge(frame: Pick<Rect, "width" | "height"> & { keepRatio?: boolean }, edge: Memo["side"], delta: number) {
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
