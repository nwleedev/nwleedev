import { memo, useEffect, useEffectEvent, useState } from "react"
import { Group, Image, Line, Rect, Text } from "react-konva"

import { attachedMemoRect, defaultMemoFontSize, cropCorner, cropEdge, cropSourceAtFrame, memoTextRect, type Asset, type ChangedSize, type Memo, type Placement, type PlacementGeometry, type PlacementResizeMode, type Rect as Frame, type Size } from "@/entities/project"

import { queueGeometry, settleGeometry, visibleGeometry, type PendingGeometry } from "../model/pending-geometry"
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
type PlacementPatch = Partial<Pick<Placement, "x" | "y" | "width" | "height" | "crop">>
type MemoPatch = { memoId: string; size: ChangedSize }
type Preview<T> = { id: symbol; value: T }

const selectionStroke = 2
const seamStroke = 1
const cropGuideOpacity = 0.35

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
  onEditMemo?: (id: string) => void
  onOpenInspector: () => void
  selected: boolean
  resizeMode?: PlacementResizeMode
  movable: boolean
  dragCancelled: () => boolean
  revision: number
  onEdit: (id: string, change: PlacementGeometry) => Promise<number | false>
  onResizeMemo: (id: string, size: ChangedSize) => Promise<number | false>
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

type CropGuideProps = { asset: Asset; placement: Placement }

export function CanvasCropGuide({ asset, placement }: CropGuideProps) {
  const image = useOriginal(asset)
  if (!image) return null

  const source = placement.crop ?? {
    x: 0,
    y: 0,
    width: asset.originalWidth,
    height: asset.originalHeight,
  }
  const scale = Math.max(placement.width / source.width, placement.height / source.height)
  const width = source.width * scale
  const height = source.height * scale

  return <Image image={image} x={placement.x + (placement.width - width) / 2}
    y={placement.y + (placement.height - height) / 2} width={width} height={height}
    crop={placement.crop} opacity={cropGuideOpacity} listening={false} />
}

export const CanvasAsset = memo(function CanvasAsset({ asset, placement, memo, memoBody, onEditMemo, onOpenInspector, selected, resizeMode, movable, dragCancelled, revision, onEdit, onResizeMemo }: Props) {
  const image = useOriginal(asset)
  const cropping = resizeMode === "crop"
  const [preview, setPreview] = useState<Preview<Size & { dx?: number; dy?: number }>>()
  const [memoPreview, setMemoPreview] = useState<Preview<ChangedSize>>()
  const [cropPreview, setCropPreview] = useState<Preview<ReturnType<typeof cropEdge>>>()
  const [pending, setPending] = useState<PendingGeometry<PlacementPatch>>([])
  const [pendingMemo, setPendingMemo] = useState<PendingGeometry<MemoPatch>>([])
  const pendingPlacementChanges = visibleGeometry(pending, revision)
  const keepRatio = resizeMode === undefined || cropping ? placement.keepRatio : resizeMode === "ratio"
  const displayedPlacement = Object.assign({ ...placement, keepRatio }, ...pendingPlacementChanges)
  const pendingMemoChanges = visibleGeometry(pendingMemo, revision)
    .filter(({ memoId }) => memoId === memo?.id)
    .map(({ size }) => size)
  const displayedMemo = memo && Object.assign({ ...memo }, ...pendingMemoChanges)
  const { id, x, y } = displayedPlacement
  const [dragOrigin, setDragOrigin] = useState<{ x: number; y: number }>()
  const { width, height } = preview?.value ?? displayedPlacement
  const cropFrame = cropPreview?.value.frame
  const imageRect = (cropping && cropFrame) || { x: preview?.value.dx ?? 0, y: preview?.value.dy ?? 0, width, height }
  const baseRect = { x: 0, y: 0, width: displayedPlacement.width, height: displayedPlacement.height }
  const savedCrop = displayedPlacement.crop
  const cropSource = cropping ? cropSourceAtFrame(baseRect, asset, savedCrop) : undefined
  const baseNote = displayedMemo && attachedMemoRect(baseRect, displayedMemo)
  const note = displayedMemo && attachedMemoRect(imageRect, { ...displayedMemo, ...memoPreview?.value })
  const textBox = note && memoTextRect(note)
  const editMemo = memo && onEditMemo ? () => onEditMemo(memo.id) : undefined
  const theme = getComputedStyle(document.documentElement)
  const accent = theme.getPropertyValue("--accent").trim()
  const surface = theme.getPropertyValue("--surface").trim()

  function savePlacement(change: PlacementGeometry, value: PlacementPatch) {
    const editId = Symbol()
    setPending((current) => queueGeometry(current, editId, value, revision))
    void onEdit(id, change).then(
      (savedRevision) => setPending((current) => settleGeometry(current, editId, savedRevision)),
      () => setPending((current) => settleGeometry(current, editId, false)),
    )
  }

  function saveMemoSize(memoId: string, size: ChangedSize) {
    const editId = Symbol()
    setPendingMemo((current) => queueGeometry(current, editId, { memoId, size }, revision))
    void onResizeMemo(memoId, size).then(
      (savedRevision) => setPendingMemo((current) => settleGeometry(current, editId, savedRevision)),
      () => setPendingMemo((current) => settleGeometry(current, editId, false)),
    )
  }

  function openInspector() {
    if (!movable || !selected || cropping) return
    onOpenInspector()
  }

  type Point = { x: number; y: number }
  type Resize = (delta: Point) => ReturnType<typeof resizeImageEdge>
  type Crop = (delta: Point) => ReturnType<typeof cropEdge>

  function imageDrag(move: Resize, crop: Crop | undefined, pointAt: (frame: Frame) => Point) {
    const gestureId = Symbol()
    if (crop) return {
      onCancel: () => setCropPreview((current) => current?.id === gestureId ? undefined : current),
      onPreview: (delta: Point) => {
        const next = crop(delta)
        setCropPreview({ id: gestureId, value: next })
        return pointAt(next.frame)
      },
      onCommit: (delta: Point) => {
        const next = crop(delta)
        setCropPreview((current) => current?.id === gestureId ? undefined : current)
        if (next.frame === baseRect) return
        const { frame } = next
        const change: PlacementGeometry = {
          kind: "crop",
          width: frame.width,
          height: frame.height,
          dx: frame.x,
          dy: frame.y,
          crop: next.source,
        }
        const value: PlacementPatch = {
          ...(frame.x !== 0 ? { x: displayedPlacement.x + frame.x } : {}),
          ...(frame.y !== 0 ? { y: displayedPlacement.y + frame.y } : {}),
          width: frame.width,
          height: frame.height,
          crop: next.source,
        }
        savePlacement(change, value)
      },
    }

    return {
      onCancel: () => setPreview((current) => current?.id === gestureId ? undefined : current),
      onPreview: (delta: Point) => {
        const next = move(delta)
        setPreview({ id: gestureId, value: next })
        return pointAt({ x: next.dx, y: next.dy, width: next.width, height: next.height })
      },
      onCommit: (delta: Point) => {
        const next = move(delta)
        setPreview((current) => current?.id === gestureId ? undefined : current)
        const { width, height, dx, dy } = next
        const widthChanged = width !== baseRect.width
        const heightChanged = height !== baseRect.height
        if (!widthChanged && !heightChanged) return

        const size = widthChanged
          ? (heightChanged ? { width, height } : { width })
          : { height }
        const value: PlacementPatch = {
          ...size,
          ...(dx !== 0 ? { x: displayedPlacement.x + dx } : {}),
          ...(dy !== 0 ? { y: displayedPlacement.y + dy } : {}),
        }
        savePlacement({ kind: "size", ...size, dx, dy }, value)
      },
    }
  }

  const handleProps = { fill: surface, stroke: accent, draggable: movable, dragCancelled, placementId: id }
  const memoGestureId = Symbol()

  function memoDrag(memo: Memo, startFrame: Frame) {
    const { side } = memo
    const start = edgePoint(startFrame, side)
    const resize = (delta: Point) =>
      memoSizeAtEdge(baseRect, side, { x: start.x + delta.x, y: start.y + delta.y })
    const clear = () => setMemoPreview((current) => current?.id === memoGestureId ? undefined : current)

    return {
      onCancel: clear,
      onPreview: (delta: Point) => {
        const next = resize(delta)
        setMemoPreview({ id: memoGestureId, value: next })
        return edgePoint(attachedMemoRect(baseRect, { ...memo, ...next }), side)
      },
      onCommit: (delta: Point) => {
        clear()
        saveMemoSize(memo.id, resize(delta))
      },
    }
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
          if (dragCancelled()) {
            node.position({ x: 0, y: 0 })
            setDragOrigin(undefined)
            return
          }
          const position = { x: origin.x + offset.x, y: origin.y + offset.y }
          savePlacement({ kind: "position", ...position }, position)
          node.position({ x: 0, y: 0 })
          setDragOrigin(undefined)
        }}
      >
        <Image image={image} {...imageRect} crop={(cropping && cropPreview?.value.source) || cropSource || displayedPlacement.crop}
          onDblClick={openInspector} />
        {note && (
          <>
            <Rect {...note} name="memo" onDblClick={editMemo} onDblTap={editMemo} fill={surface} />
            {textBox && textBox.width > 0 && textBox.height > 0 && (
              <Text {...textBox} text={memoBody} fill={theme.getPropertyValue("--text").trim()}
                fontFamily={theme.getPropertyValue("--memo-font-family").trim()}
                fontSize={displayedMemo?.fontSize ?? defaultMemoFontSize}
                lineHeight={Number(theme.getPropertyValue("--memo-line-height"))}
                listening={false} />
            )}
          </>
        )}
        {selected && <>
          <Rect {...outline(imageRect, note)} fillEnabled={false} stroke={accent} strokeWidth={selectionStroke} strokeScaleEnabled={false} />
          {displayedMemo && <Line points={seamPoints(imageRect, displayedMemo.side)} stroke={accent} strokeWidth={seamStroke}
            strokeScaleEnabled={false} listening={false} />}
          {corners.map(({ key, horizontalEdge, verticalEdge }) => {
            const pointAt = (frame: Frame) => cornerPoint(frame, horizontalEdge, verticalEdge)
            const crop = cropSource && ((delta: Point) => cropCorner(baseRect, cropSource, horizontalEdge, verticalEdge, delta))
            const move = (delta: Point) => resizeImageCorner(displayedPlacement, horizontalEdge, verticalEdge, delta)
            return <ResizeHandle key={key} {...handleProps} point={pointAt(imageRect)} {...imageDrag(move, crop, pointAt)} />
          })}
          {sides.map((side) => {
            const pointAt = (frame: Frame) => edgePoint(frame, side)
            const axisDelta = (delta: Point) => side === "left" || side === "right" ? delta.x : delta.y
            const crop = cropSource && ((delta: Point) => cropEdge(baseRect, cropSource, side, axisDelta(delta)))
            const move = (delta: Point) => resizeImageEdge(displayedPlacement, side, axisDelta(delta))
            return <ResizeHandle key={side} {...handleProps} point={pointAt(imageRect)} {...imageDrag(move, crop, pointAt)} />
          })}
          {displayedMemo && note && baseNote && (
            <ResizeHandle {...handleProps} point={edgePoint(note, displayedMemo.side)} {...memoDrag(displayedMemo, baseNote)} />
          )}
        </>}
      </Group>
    </Group>
  )
})
