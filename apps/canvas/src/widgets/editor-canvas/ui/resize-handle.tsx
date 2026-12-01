import { createContext, useContext, useRef, type PropsWithChildren } from "react"
import { Rect } from "react-konva"

import type { Memo } from "@/entities/project"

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
  mobile: boolean
  touchDirection?: Memo["side"]
  neighbors: readonly Point[]
  draggable: boolean
  placementId: string
  dragCancelled: () => boolean
  gesture: ResizeGesture
}

type HandleScaleProps = PropsWithChildren<{ scale: number }>

const HandleScaleContext = createContext(1)

export function HandleScale({ scale, children }: HandleScaleProps) {
  return <HandleScaleContext value={scale}>{children}</HandleScaleContext>
}

const markerSize = 8
const desktopTarget = 24
const mobileTarget = 44
const touchOverlap = 4
const directions = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
}

function movement(position: Point, start: Point): Point {
  return { x: position.x - start.x, y: position.y - start.y }
}

function hitArea(point: Point, neighbors: readonly Point[], radius: number, center: Point) {
  const { x, y } = center
  let polygon = [
    { x: x - radius, y: y - radius }, { x: x + radius, y: y - radius },
    { x: x + radius, y: y + radius }, { x: x - radius, y: y + radius },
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

export function ResizeHandle({ point, fill, stroke, mobile, touchDirection, neighbors, draggable, placementId,
  dragCancelled, gesture }: ResizeHandleProps) {
  const scale = useContext(HandleScaleContext)
  const activeDrag = useRef<{ point: Point; gesture: ResizeGesture }>(undefined)
  const radius = markerSize / (2 * scale)
  const target = (mobile ? mobileTarget : desktopTarget) / (2 * scale)
  const direction = mobile && touchDirection ? directions[touchDirection] : undefined
  const shift = target - (touchOverlap / scale)
  const center = direction ? { x: direction.x * shift, y: direction.y * shift } : { x: 0, y: 0 }
  const polygon = hitArea(point, neighbors, target, center)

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
      onDragStart={() => {
        activeDrag.current = { point, gesture }
      }}
      onDragMove={(event) => {
        const start = activeDrag.current
        if (!start) return
        const delta = movement(event.target.position(), start.point)
        const position = start.gesture.onPreview(delta)
        event.target.position(position)
      }}
      onDragEnd={(event) => {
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
