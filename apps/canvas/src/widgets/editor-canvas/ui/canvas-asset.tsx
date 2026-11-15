import { useEffect, useEffectEvent, useState } from "react"
import { Group, Image, Line, Rect, Text } from "react-konva"

import { attachedMemoRect, cropCorner, cropEdge, initialCrop, memoTextRect, type Asset, type Memo, type Placement, type PlacementGeometry, type Rect as Frame, type Size } from "@/entities/project"

import { memoSizeAtEdge, resizeImageCorner, resizeImageEdge } from "../model/resize-edge"
import { ResizeHandle } from "./resize-handle"

const sides = ["left", "right", "top", "bottom"] as const
const corners = [
  { key: "top-left", horizontalEdge: "left", verticalEdge: "top" },
  { key: "top-right", horizontalEdge: "right", verticalEdge: "top" },
  { key: "bottom-left", horizontalEdge: "left", verticalEdge: "bottom" },
  { key: "bottom-right", horizontalEdge: "right", verticalEdge: "bottom" },
] as const

type Side = Memo["side"]

const selectionStroke = 2
const seamStroke = 1

function cornerPoint(frame: Frame, horizontal: "left" | "right", vertical: "top" | "bottom") {
  return {
    x: horizontal === "left" ? frame.x : frame.x + frame.width,
    y: vertical === "top" ? frame.y : frame.y + frame.height,
  }
}

function edgePoint(frame: Frame, side: Side) {
  const middleX = frame.x + frame.width / 2
  const middleY = frame.y + frame.height / 2
  switch (side) {
    case "left": return { x: frame.x, y: middleY }
    case "right": return { x: frame.x + frame.width, y: middleY }
    case "top": return { x: middleX, y: frame.y }
    case "bottom": return { x: middleX, y: frame.y + frame.height }
  }
}

function seamPoints(frame: Frame, side: Side) {
  const { x, y } = edgePoint(frame, side)
  return side === "left" || side === "right"
    ? [x, frame.y, x, frame.y + frame.height]
    : [frame.x, y, frame.x + frame.width, y]
}

function outline(image: Frame, note?: Frame) {
  if (!note) return image
  const x = Math.min(image.x, note.x)
  const y = Math.min(image.y, note.y)
  const right = Math.max(image.x + image.width, note.x + note.width)
  const bottom = Math.max(image.y + image.height, note.y + note.height)
  return { x, y, width: right - x, height: bottom - y }
}

type Props = {
  asset: Asset
  placement: Placement
  memo?: Memo
  memoBody: string
  editMemo?: () => void
  selected: boolean
  cropping: boolean
  movable: boolean
  dragCancelled: () => boolean
  onEdit: (id: string, change: PlacementGeometry) => Promise<boolean>
  onResizeMemo: (id: string, size: Size) => Promise<void>
}

function useOriginal({ id, original }: Asset) {
  const readOriginal = useEffectEvent(() => original)
  const [decoded, setDecoded] = useState<HTMLImageElement>()

  useEffect(() => {
    const url = URL.createObjectURL(readOriginal())
    const image = new window.Image()
    image.onload = () => setDecoded(image)
    image.src = url
    return () => {
      image.onload = null
      URL.revokeObjectURL(url)
    }
  }, [id])

  return decoded
}

export function CanvasAsset({ asset, placement, memo, memoBody, editMemo, selected, cropping, movable, dragCancelled, onEdit, onResizeMemo }: Props) {
  const image = useOriginal(asset)
  const [preview, setPreview] = useState<Size & { dx?: number; dy?: number }>()
  const [memoPreview, setMemoPreview] = useState<Size>()
  const [cropPreview, setCropPreview] = useState<ReturnType<typeof cropEdge>>()
  const { id, x, y } = placement
  const [dragOrigin, setDragOrigin] = useState<{ x: number; y: number }>()
  const { width, height } = preview ?? placement
  const imageRect = (cropping && cropPreview?.frame) || { x: preview?.dx ?? 0, y: preview?.dy ?? 0, width, height }
  const baseRect = { x: 0, y: 0, width: placement.width, height: placement.height }
  const savedCrop = placement.crop
  const sourceBounds = savedCrop
    ? { originalWidth: savedCrop.width, originalHeight: savedCrop.height }
    : asset
  const fittedSource = cropping ? initialCrop(baseRect, sourceBounds) : undefined
  const cropSource = fittedSource && {
    ...fittedSource,
    x: fittedSource.x + (savedCrop?.x ?? 0),
    y: fittedSource.y + (savedCrop?.y ?? 0),
  }
  const baseNote = memo && attachedMemoRect(baseRect, memo)
  const note = memo && attachedMemoRect(imageRect, { ...memo, ...memoPreview })
  const textBox = note && memoTextRect(note)
  const theme = getComputedStyle(document.documentElement)
  const accent = theme.getPropertyValue("--accent").trim()
  const surface = theme.getPropertyValue("--surface").trim()

  function commitCrop(next: ReturnType<typeof cropEdge>) {
    if (next.frame === baseRect) {
      setCropPreview(undefined)
      return
    }
    setCropPreview(next)
    const frame = next.frame
    void onEdit(id, { kind: "crop", ...frame, x: x + frame.x, y: y + frame.y, crop: next.source })
      .finally(() => setCropPreview(undefined))
  }

  type Point = { x: number; y: number }
  type Resize = (delta: Point) => ReturnType<typeof resizeImageEdge>
  type Crop = (delta: Point) => ReturnType<typeof cropEdge>

  function imageDrag(move: Resize, crop: Crop | undefined, pointAt: (frame: Frame) => Point) {
    if (crop) return {
      onCancel: () => setCropPreview(undefined),
      onPreview: (delta: Point) => {
        const next = crop(delta)
        setCropPreview(next)
        return pointAt(next.frame)
      },
      onCommit: (delta: Point) => commitCrop(crop(delta)),
    }

    return {
      onCancel: () => setPreview(undefined),
      onPreview: (delta: Point) => {
        const next = move(delta)
        setPreview(next)
        return pointAt({ x: next.dx, y: next.dy, width: next.width, height: next.height })
      },
      onCommit: (delta: Point) => {
        const next = move(delta)
        setPreview(next)
        void onEdit(id, { kind: "size", ...next }).finally(() => setPreview(undefined))
      },
    }
  }

  const handleProps = { fill: surface, stroke: accent, draggable: movable, dragCancelled, placementId: id }

  return (
    <Group x={dragOrigin?.x ?? x} y={dragOrigin?.y ?? y}>
      <Group
        name="placement"
        id={id}
        draggable={movable}
        onDragStart={() => setDragOrigin({ x, y })}
        onDragEnd={(event) => {
          const node = event.target
          const offset = node.position()
          const origin = dragOrigin ?? { x, y }
          node.position({ x: 0, y: 0 })
          setDragOrigin(undefined)
          if (dragCancelled()) return
          void onEdit(id, { kind: "position", x: origin.x + offset.x, y: origin.y + offset.y })
        }}
      >
        <Image image={image} {...imageRect} crop={(cropping && cropPreview?.source) || cropSource || placement.crop} />
        {note && (
          <>
            <Rect {...note} name="memo" onDblClick={editMemo} onDblTap={editMemo} fill={surface} />
            {textBox && textBox.width > 0 && textBox.height > 0 && (
              <Text {...textBox} text={memoBody} fill={theme.getPropertyValue("--text").trim()} listening={false} />
            )}
          </>
        )}
        {selected && <>
          <Rect {...outline(imageRect, note)} stroke={accent} strokeWidth={selectionStroke} strokeScaleEnabled={false} />
          {memo && <Line points={seamPoints(imageRect, memo.side)} stroke={accent} strokeWidth={seamStroke}
            strokeScaleEnabled={false} listening={false} />}
          {corners.map(({ key, horizontalEdge, verticalEdge }) => {
            const pointAt = (frame: Frame) => cornerPoint(frame, horizontalEdge, verticalEdge)
            const crop = cropSource && ((delta: Point) => cropCorner(baseRect, cropSource, horizontalEdge, verticalEdge, delta))
            const move = (delta: Point) => resizeImageCorner(placement, horizontalEdge, verticalEdge, delta)
            return <ResizeHandle key={key} {...handleProps} point={pointAt(imageRect)} {...imageDrag(move, crop, pointAt)} />
          })}
          {sides.map((side) => {
            const pointAt = (frame: Frame) => edgePoint(frame, side)
            const axisDelta = (delta: Point) => side === "left" || side === "right" ? delta.x : delta.y
            const crop = cropSource && ((delta: Point) => cropEdge(baseRect, cropSource, side, axisDelta(delta)))
            const move = (delta: Point) => resizeImageEdge(placement, side, axisDelta(delta))
            return <ResizeHandle key={side} {...handleProps} point={pointAt(imageRect)} {...imageDrag(move, crop, pointAt)} />
          })}
          {memo && note && baseNote && (
            <ResizeHandle {...handleProps} point={edgePoint(note, memo.side)}
              onCancel={() => setMemoPreview(undefined)}
              onPreview={(delta) => {
                const start = edgePoint(baseNote, memo.side)
                const next = memoSizeAtEdge(baseRect, memo.side, { x: start.x + delta.x, y: start.y + delta.y })
                setMemoPreview(next)
                return edgePoint(attachedMemoRect(baseRect, { ...next, side: memo.side }), memo.side)
              }}
              onCommit={(delta) => {
                const start = edgePoint(baseNote, memo.side)
                const next = memoSizeAtEdge(baseRect, memo.side, { x: start.x + delta.x, y: start.y + delta.y })
                setMemoPreview(next)
                void onResizeMemo(memo.id, next).finally(() => setMemoPreview(undefined))
              }} />
          )}
        </>}
      </Group>
    </Group>
  )
}
