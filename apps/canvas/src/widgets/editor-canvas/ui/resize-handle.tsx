import { useRef } from "react"
import { Rect } from "react-konva"

type Point = { x: number; y: number }

type ResizeGesture = {
  onCancel: () => void
  onPreview: (delta: Point) => Point
  onCommit: (delta: Point) => void
}

type ResizeHandleProps = {
  point: Point
  fill: string
  stroke: string
  scale: number
  mobile: boolean
  neighbors: readonly Point[]
  draggable: boolean
  placementId: string
  dragCancelled: () => boolean
  gesture: ResizeGesture
}

const desktopSize = 8
const mobileSize = 10
const desktopTarget = 24
const mobileTarget = 44

function movement(position: Point, start: Point): Point {
  return { x: position.x - start.x, y: position.y - start.y }
}

function hitArea(point: Point, neighbors: readonly Point[], radius: number) {
  let polygon = [
    { x: -radius, y: -radius }, { x: radius, y: -radius },
    { x: radius, y: radius }, { x: -radius, y: radius },
  ]
  for (const neighbor of neighbors) {
    const offset = movement(neighbor, point)
    const limit = (offset.x ** 2 + offset.y ** 2) / 2
    if (!limit || !polygon.length) continue
    const outside = (vertex: Point) => vertex.x * offset.x + vertex.y * offset.y - limit
    polygon = polygon.flatMap((start, index, vertices) => {
      const end = vertices[(index + 1) % vertices.length]
      const from = outside(start)
      const to = outside(end)
      if ((from <= 0) === (to <= 0)) return from <= 0 ? [start] : []
      const fraction = from / (from - to)
      const crossing = { x: start.x + (end.x - start.x) * fraction, y: start.y + (end.y - start.y) * fraction }
      return from <= 0 ? [start, crossing] : [crossing]
    })
  }
  return polygon
}

export function ResizeHandle({ point, fill, stroke, scale, mobile, neighbors, draggable, placementId,
  dragCancelled, gesture }: ResizeHandleProps) {
  const activeDrag = useRef<{ point: Point; gesture: ResizeGesture }>(undefined)
  const radius = (mobile ? mobileSize : desktopSize) / (2 * scale)
  const target = (mobile ? mobileTarget : desktopTarget) / (2 * scale)
  const polygon = hitArea(point, neighbors, target)

  return (
    <Rect
      x={point.x}
      y={point.y}
      width={radius * 2}
      height={radius * 2}
      offsetX={radius}
      offsetY={radius}
      fill={fill}
      stroke={stroke}
      strokeWidth={1}
      strokeScaleEnabled={false}
      hitFunc={(context, shape) => {
        const [first, ...rest] = polygon
        if (!first) return
        context.beginPath()
        context.moveTo(first.x + radius, first.y + radius)
        for (const point of rest) context.lineTo(point.x + radius, point.y + radius)
        context.closePath()
        context.fillShape(shape)
      }}
      name="resize-handle"
      placementId={placementId}
      draggable={draggable}
      onDragStart={(event) => {
        event.cancelBubble = true
        activeDrag.current = { point, gesture }
      }}
      onDragMove={(event) => {
        event.cancelBubble = true
        const start = activeDrag.current
        if (!start) return
        const delta = movement(event.target.position(), start.point)
        const position = start.gesture.onPreview(delta)
        event.target.position(position)
      }}
      onDragEnd={(event) => {
        event.cancelBubble = true
        const start = activeDrag.current
        activeDrag.current = undefined
        if (!start) return
        if (dragCancelled()) {
          event.target.position(start.point)
          start.gesture.onCancel()
          return
        }
        const delta = movement(event.target.position(), start.point)
        start.gesture.onCommit(delta)
      }}
    />
  )
}
