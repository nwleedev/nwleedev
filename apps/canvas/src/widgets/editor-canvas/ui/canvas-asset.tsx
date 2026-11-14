import { useEffect, useEffectEvent, useState } from "react"
import { Group, Image, Rect, Text } from "react-konva"

import { attachedMemoRect, cropEdge, initialCrop, resizePlacementAtWidth, memoTextRect, type Asset, type Memo, type Placement, type PlacementGeometry, type Size } from "@/entities/project"

import { memoSizeAtEdge, resizeImageEdge } from "../model/resize-edge"
import { EdgeHandle } from "./edge-handle"
import { ResizeHandle } from "./resize-handle"

const minimumWidth = 1
const cropSides = ["left", "right", "top", "bottom"] as const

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

  function resize(position: { x: number; y: number }) {
    const ratio = placement.height / placement.width
    const projectedWidth = (position.x + position.y * ratio) / (1 + ratio ** 2)
    if (placement.keepRatio === false) {
      return { width: Math.max(minimumWidth, position.x), height: Math.max(minimumWidth, position.y) }
    }
    return resizePlacementAtWidth(placement, Math.max(minimumWidth, projectedWidth))
  }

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
        {selected && <Rect {...imageRect} stroke={accent} listening={false} />}
        {note && (
          <>
            <Rect {...note} name="memo" onDblClick={editMemo} onDblTap={editMemo} fill={surface} stroke={selected ? accent : undefined} />
            {textBox && textBox.width > 0 && textBox.height > 0 && (
              <Text {...textBox} text={memoBody} fill={theme.getPropertyValue("--text").trim()} listening={false} />
            )}
          </>
        )}
      </Group>
      {selected && !cropping && !memo && (
        <ResizeHandle
          point={{ x: width, y: height }}
          fill={surface}
          stroke={accent}
          draggable={movable}
          dragCancelled={dragCancelled}
          onCancel={() => setPreview(undefined)}
          onPreview={(point) => {
            const next = resize(point)
            setPreview(next)
            return { x: next.width, y: next.height }
          }}
          onCommit={(point) => {
            const next = resize(point)
            void onEdit(id, { kind: "size", ...next }).finally(() => setPreview(undefined))
          }}
        />
      )}
      {cropSource && cropSides.map((side) => (
        <EdgeHandle key={side} rect={baseRect} side={side} stroke={accent} draggable={movable}
          dragCancelled={dragCancelled} cancel={() => setCropPreview(undefined)}
          change={(delta, commit) => {
            const next = cropEdge(baseRect, cropSource, side, delta)
            if (!commit) {
              setCropPreview(next)
              return
            }
            if (next.frame === baseRect) {
              setCropPreview(undefined)
              return
            }
            setCropPreview(next)
            const frame = next.frame
            void onEdit(id, { kind: "crop", ...frame, x: x + frame.x, y: y + frame.y, crop: next.source })
              .finally(() => setCropPreview(undefined))
          }} />
      ))}
      {selected && !cropping && memo && baseNote && (
        <>
          <EdgeHandle rect={baseRect} side={memo.side} stroke={accent} draggable={movable}
            dragCancelled={dragCancelled} cancel={() => setPreview(undefined)}
            change={(delta, commit) => {
              const next = resizeImageEdge(placement, memo.side, delta)
              setPreview(next)
              if (commit) void onEdit(id, { kind: "size", ...next }).finally(() => setPreview(undefined))
            }} />
          <EdgeHandle rect={baseNote} side={memo.side} stroke={accent} draggable={movable}
            dragCancelled={dragCancelled} cancel={() => setMemoPreview(undefined)}
            change={(delta, commit) => {
              const x = memo.side === "left" ? baseNote.x : baseNote.x + baseNote.width
              const y = memo.side === "top" ? baseNote.y : baseNote.y + baseNote.height
              const next = memoSizeAtEdge(baseRect, memo.side, { x: x + delta, y: y + delta })
              setMemoPreview(next)
              if (commit) void onResizeMemo(memo.id, next).finally(() => setMemoPreview(undefined))
            }} />
        </>
      )}
    </Group>
  )
}
