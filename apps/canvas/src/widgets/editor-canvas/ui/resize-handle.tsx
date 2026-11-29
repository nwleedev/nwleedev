import { useRef } from "react"
import { Rect } from "react-konva"

type Point = { x: number; y: number }

type ResizeHandleProps = {
  point: Point
  fill: string
  stroke: string
  draggable: boolean
  placementId: string
  dragCancelled: () => boolean
  onCancel: () => void
  onPreview: (delta: Point) => Point
  onCommit: (delta: Point) => void
}

type Gesture = Pick<ResizeHandleProps, "point" | "onCancel" | "onPreview" | "onCommit">

const radius = 5

function movement(position: Point, start: Point): Point {
  return { x: position.x - start.x, y: position.y - start.y }
}

export function ResizeHandle({ point, fill, stroke, draggable, placementId, dragCancelled, onCancel, onPreview, onCommit }: ResizeHandleProps) {
  const gesture = useRef<Gesture>(undefined)

  return (
    <Rect
      {...point}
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
        gesture.current = { point, onCancel, onPreview, onCommit }
      }}
      onDragMove={(event) => {
        event.cancelBubble = true
        const start = gesture.current
        if (start) event.target.position(start.onPreview(movement(event.target.position(), start.point)))
      }}
      onDragEnd={(event) => {
        event.cancelBubble = true
        const start = gesture.current
        gesture.current = undefined
        if (!start) return
        if (dragCancelled()) {
          event.target.position(start.point)
          start.onCancel()
          return
        }
        start.onCommit(movement(event.target.position(), start.point))
      }}
    />
  )
}
