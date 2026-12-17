import type { KeyboardEvent, ReactNode } from "react"

import {
  attachedMemoRect, cropCorner, cropEdge, cropSourceAtFrame,
  type Asset, type Memo, type MemoSide, type Placement, type PlacementGeometry, type PlacementResizeMode,
} from "@/entities/project"

import { useObjectActions } from "../model/object-editing"
import { edgePoint, memoSizeAtEdge, resizeImageCorner, resizeImageEdge } from "../model/resize-edge"
import type { Point, Viewport } from "../model/viewport"

const sides = { left: "왼쪽", right: "오른쪽", top: "위쪽", bottom: "아래쪽" }
const horizontalEdges = ["left", "right"] as const
const verticalEdges = ["top", "bottom"] as const
const arrows = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } }

type CanvasKeysProps = {
  placement: Placement
  asset: Asset
  memo?: Memo
  mode: PlacementResizeMode
  view: Viewport
  onEditMemo?: (id: string) => void
}

type ResizeKeyProps = {
  label: string
  point: Point
  view: Viewport
  onResize: (delta: Point) => void
}

function ResizeKey({ label, point, view, onResize }: ResizeKeyProps) {
  function resize(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.target !== event.currentTarget) return
    if (!(event.key in arrows)) return
    const delta = arrows[event.key as keyof typeof arrows]
    onResize(delta)
  }

  return <button type="button" className="canvas-resize-key" aria-label={label} onKeyDown={resize}
    style={{ left: view.x + point.x * view.scale, top: view.y + point.y * view.scale }} />
}

export function CanvasKeys({ placement, asset, memo, mode, view, onEditMemo }: CanvasKeysProps) {
  const { editPlacement, resizeMemo } = useObjectActions()
  const frame = { ...placement, keepRatio: mode === "ratio" }
  const cropFrame = { ...frame, x: 0, y: 0 }
  const source = mode === "crop" ? cropSourceAtFrame(cropFrame, asset, placement.crop) : undefined
  const note = memo && attachedMemoRect(frame, memo)

  function saveCrop(next: ReturnType<typeof cropEdge>) {
    if (next.frame === cropFrame) return
    const { x: dx, y: dy, width, height } = next.frame
    saveSize({ kind: "crop", width, height, dx, dy, crop: next.source })
  }

  function saveSize(change: PlacementGeometry) {
    void editPlacement(placement.id, change)
  }

  function edgeControl(side: MemoSide): ReactNode {
    return <ResizeKey key={side} label={`이미지 ${sides[side]} 조절점`} point={edgePoint(frame, side)} view={view}
      onResize={({ x, y }) => {
        const delta = side === "left" || side === "right" ? x : y
        if (!delta) return
        if (source) saveCrop(cropEdge(cropFrame, source, side, delta))
        else saveSize({ kind: "size", ...resizeImageEdge(frame, side, delta) })
      }} />
  }

  const edit = onEditMemo

  return (
    <div className="canvas-key-controls">
      {horizontalEdges.flatMap((horizontal) => verticalEdges.map((vertical) => {
        const corner = { x: edgePoint(frame, horizontal).x, y: edgePoint(frame, vertical).y }
        return <ResizeKey key={`${horizontal}-${vertical}`} label={`이미지 ${sides[horizontal]} ${sides[vertical]} 조절점`}
          point={corner} view={view} onResize={(delta) => {
            if (source) saveCrop(cropCorner(cropFrame, source, horizontal, vertical, delta))
            else saveSize({ kind: "size", ...resizeImageCorner(frame, horizontal, vertical, delta) })
          }} />
      }))}
      {horizontalEdges.map(edgeControl)}
      {verticalEdges.map(edgeControl)}
      {memo && note && <ResizeKey label={`메모 ${sides[memo.side ?? "bottom"]} 조절점`} point={edgePoint(note, memo.side ?? "bottom")} view={view}
        onResize={({ x, y }) => {
          const memoSide = memo.side ?? "bottom"
          const point = edgePoint(note, memoSide)
          const horizontal = memoSide === "left" || memoSide === "right"
          if (horizontal ? !x : !y) return
          void resizeMemo(memo.id, memoSizeAtEdge(frame, memoSide, { x: point.x + x, y: point.y + y }))
        }} />}
      {memo && note && edit && <button type="button" className="canvas-memo-key" aria-label="메모 편집"
        style={{ left: view.x + note.x * view.scale, top: view.y + note.y * view.scale, width: note.width * view.scale,
          height: note.height * view.scale }} onClick={() => edit(memo.id)} />}
    </div>
  )
}
