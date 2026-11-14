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
  const vertical = side === "left" || side === "right"
  const x = side === "right" ? rect.x + rect.width : rect.x
  const y = side === "bottom" ? rect.y + rect.height : rect.y
  const points = [x, y, vertical ? x : x + rect.width, vertical ? y + rect.height : y]

  return <Line points={points} stroke={stroke} hitStrokeWidth={hitWidth} name="resize-handle"
    draggable={draggable}
    onDragMove={({ target }) => {
      const delta = vertical ? target.x() : target.y()
      target.position(vertical ? { x: delta, y: 0 } : { x: 0, y: delta })
      change(delta, false)
    }}
    onDragEnd={({ target }) => {
      const delta = vertical ? target.x() : target.y()
      target.position({ x: 0, y: 0 })
      if (dragCancelled()) cancel()
      else change(delta, true)
    }}
  />
}
