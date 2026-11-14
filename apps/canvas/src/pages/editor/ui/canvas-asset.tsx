import { useEffect, useEffectEvent, useState } from "react"
import { Group, Image, Rect, Text } from "react-konva"

import { attachedMemoRect, resizePlacementAtWidth, memoTextRect, type Asset, type Memo, type Placement, type PlacementGeometry, type Size } from "@/entities/project"

import { memoCorner, memoSizeAtCorner } from "../model/memo-resize"
import { ResizeHandle } from "./resize-handle"

const minimumWidth = 1

type Props = {
  asset: Asset
  placement: Placement
  memo?: Memo
  memoBody: string
  selected?: "image" | "memo"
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

export function CanvasAsset({ asset, placement, memo, memoBody, selected, movable, dragCancelled, onEdit, onResizeMemo }: Props) {
  const image = useOriginal(asset)
  const [preview, setPreview] = useState<Size>()
  const [memoPreview, setMemoPreview] = useState<Size>()
  const { id, x, y } = placement
  const { width, height } = preview ?? placement
  const imageRect = { x: 0, y: 0, width, height }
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
    <Group x={x} y={y}>
      <Group
        name="placement"
        id={id}
        draggable={movable}
        onDragEnd={(event) => {
          const node = event.target
          const offset = node.position()
          node.position({ x: 0, y: 0 })
          if (dragCancelled()) return
          void onEdit(id, { kind: "position", x: x + offset.x, y: y + offset.y })
        }}
      >
        <Image image={image} width={width} height={height} crop={placement.crop} />
        {selected === "image" && <Rect width={width} height={height} stroke={accent} listening={false} />}
        {note && (
          <>
            <Rect {...note} name="memo" fill={surface} stroke={selected === "memo" ? accent : undefined} />
            {textBox && textBox.width > 0 && textBox.height > 0 && (
              <Text {...textBox} text={memoBody} fill={theme.getPropertyValue("--text").trim()} listening={false} />
            )}
          </>
        )}
      </Group>
      {selected === "image" && (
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
      {selected === "memo" && memo && note && (
        <ResizeHandle
          point={memoCorner(note, memo.side)}
          fill={surface}
          stroke={accent}
          draggable={movable}
          dragCancelled={dragCancelled}
          onCancel={() => setMemoPreview(undefined)}
          onPreview={(point) => {
            const next = memoSizeAtCorner(imageRect, memo.side, point)
            setMemoPreview(next)
            return memoCorner(attachedMemoRect(imageRect, { side: memo.side, ...next }), memo.side)
          }}
          onCommit={(point) => {
            const next = memoSizeAtCorner(imageRect, memo.side, point)
            void onResizeMemo(memo.id, next).finally(() => setMemoPreview(undefined))
          }}
        />
      )}
    </Group>
  )
}
