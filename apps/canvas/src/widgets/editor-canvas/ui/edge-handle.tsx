import { useRef, useState } from "react"
import { Line } from "react-konva"

import type { Memo, Rect } from "@/entities/project"

const hitWidth = 14

export function EdgeHandle({ rect, side, stroke, draggable, dragCancelled, change, cancel }: {
  rect: Rect
  side: Memo["side"]
  stroke: string
  draggable: boolean
  dragCancelled: () => boolean
  change: (delta: number, commit: boolean) => void
  cancel: () => void
}) {
  const activeChange = useRef<typeof change | undefined>(undefined)
  const [dragPoints, setDragPoints] = useState<number[]>()
  const vertical = side === "left" || side === "right"
  const x = side === "right" ? rect.x + rect.width : rect.x
  const y = side === "bottom" ? rect.y + rect.height : rect.y
  const points = [x, y, vertical ? x : x + rect.width, vertical ? y + rect.height : y]

  return <Line points={dragPoints ?? points} stroke={stroke} hitStrokeWidth={hitWidth} name="resize-handle"
    draggable={draggable}
    onDragStart={() => {
      activeChange.current = change
      setDragPoints(points)
    }}
    onDragMove={({ target }) => {
      const delta = vertical ? target.x() : target.y()
      target.position(vertical ? { x: delta, y: 0 } : { x: 0, y: delta })
      activeChange.current?.(delta, false)
    }}
    onDragEnd={({ target }) => {
      const delta = vertical ? target.x() : target.y()
      target.position({ x: 0, y: 0 })
      const finish = activeChange.current
      activeChange.current = undefined
      setDragPoints(undefined)
      if (dragCancelled()) cancel()
      else finish?.(delta, true)
    }}
  />
}
