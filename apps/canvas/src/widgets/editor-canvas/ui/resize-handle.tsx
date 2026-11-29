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
  draggable: boolean
  placementId: string
  dragCancelled: () => boolean
  gesture: ResizeGesture
}

const radius = 5

function movement(position: Point, start: Point): Point {
  return { x: position.x - start.x, y: position.y - start.y }
}

export function ResizeHandle({ point, fill, stroke, draggable, placementId, dragCancelled, gesture }: ResizeHandleProps) {
  const activeDrag = useRef<{ point: Point; gesture: ResizeGesture }>(undefined)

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
