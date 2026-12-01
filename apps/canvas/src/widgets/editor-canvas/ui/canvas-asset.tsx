import { createContext, memo, useContext, useMemo, useState } from "react"
import { Group, Image, Line, Rect } from "react-konva"

import { attachedMemoRect, defaultMemoBackgroundColor, defaultMemoFontSize, defaultOpacity, cropCorner, cropEdge, cropSourceAtFrame, memoInk, memoTextRect, samePlacementGeometry, type Asset, type ChangedSize, type Memo, type Placement, type PlacementGeometry, type PlacementResizeMode, type Rect as Frame, type Size } from "@/entities/project"

import { useObjectActions } from "../model/object-editing"
import { edgePoint, memoSizeAtEdge, resizeImageCorner, resizeImageEdge } from "../model/resize-edge"
import { sampleSelectionImage, selectionContrast } from "../model/selection-contrast"
import { useOriginal } from "../model/use-original"
import { usePendingGeometry } from "../model/use-pending-geometry"
import type { CanvasPaint } from "./canvas-paint"
import { MemoText } from "./memo-text"
import { ResizeHandle } from "./resize-handle"

const sides = ["left", "right", "top", "bottom"] as const
const oppositeSide = { left: "right", right: "left", top: "bottom", bottom: "top" } as const
const corners = [
  { key: "top-left", horizontalEdge: "left", verticalEdge: "top" },
  { key: "top-right", horizontalEdge: "right", verticalEdge: "top" },
  { key: "bottom-left", horizontalEdge: "left", verticalEdge: "bottom" },
  { key: "bottom-right", horizontalEdge: "right", verticalEdge: "bottom" },
] as const

type PlacementPatch = Partial<Pick<Placement, "x" | "y" | "width" | "height" | "crop">>
type MemoPatch = { memoId: string; size: ChangedSize }
type Preview<T> = { id: symbol; value: T }

const selectionStroke = 2
const edgeStroke = 1
const contrastStroke = selectionStroke + 1
const cropGuideOpacity = 0.35

function cornerPoint(frame: Frame, horizontal: "left" | "right", vertical: "top" | "bottom") {
  return {
    x: horizontal === "left" ? frame.x : frame.x + frame.width,
    y: vertical === "top" ? frame.y : frame.y + frame.height,
  }
}

function seamPoints(frame: Frame, side: Memo["side"]) {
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

type CanvasAssetOptions = {
  paint: CanvasPaint
  mobile: boolean
  movable: boolean
  dragCancelled: () => boolean
  onEditMemo?: (id: string) => void
}

export const CanvasAssetContext = createContext<CanvasAssetOptions | undefined>(undefined)

type CanvasAssetProps = {
  asset: Asset
  placement: Placement
  memo?: Memo
  memoBody?: string
  selected: boolean
  resizeMode?: PlacementResizeMode
}

function sameMemo(previous?: Memo, next?: Memo) {
  if (previous === next) return true
  if (!previous || !next) return false
  if (previous.id !== next.id || previous.side !== next.side) return false
  if (previous.width !== next.width || previous.height !== next.height) return false
  return previous.fontSize === next.fontSize && previous.backgroundColor === next.backgroundColor
}

function sameCanvasAsset(previous: CanvasAssetProps, next: CanvasAssetProps) {
  if (previous.selected !== next.selected || previous.resizeMode !== next.resizeMode) return false
  if (previous.memoBody !== next.memoBody || !sameMemo(previous.memo, next.memo)) return false
  const { asset, placement } = next
  if (previous.asset.id !== asset.id || previous.placement.id !== placement.id) return false
  if (previous.asset.originalWidth !== asset.originalWidth || previous.asset.originalHeight !== asset.originalHeight) return false
  if (previous.placement.opacity !== placement.opacity) return false
  return samePlacementGeometry(previous.placement, placement)
}

type CropGuideProps = { image: HTMLImageElement; frame: Frame; source: Frame }

function CropGuide({ image, frame, source }: CropGuideProps) {
  if (source.width === image.naturalWidth && source.height === image.naturalHeight) return null

  const scale = frame.width / source.width
  const x = frame.x - (source.x * scale)
  const y = frame.y - (source.y * scale)
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale

  return (
    <Group listening={false} clipFunc={(context) => {
      context.rect(x, y, width, height)
      context.rect(frame.x, frame.y, frame.width, frame.height)
      return ["evenodd"]
    }}>
      <Image image={image} x={x} y={y} width={width} height={height}
        opacity={cropGuideOpacity} globalCompositeOperation="destination-over" />
    </Group>
  )
}

export const CanvasAsset = memo(function CanvasAsset({ asset, placement, memo, memoBody, selected, resizeMode }: CanvasAssetProps) {
  const options = useContext(CanvasAssetContext)
  if (!options) throw new Error("Canvas assets require shared canvas options")
  const { paint, mobile, movable, dragCancelled, onEditMemo } = options
  const { editPlacement, resizeMemo, openInspector: showInspector } = useObjectActions()
  const image = useOriginal(asset)
  const cropping = resizeMode === "crop"
  const [preview, setPreview] = useState<Preview<Size & { dx?: number; dy?: number }>>()
  const [memoPreview, setMemoPreview] = useState<Preview<ChangedSize>>()
  const [cropPreview, setCropPreview] = useState<Preview<ReturnType<typeof cropEdge>>>()
  const placementChanges = usePendingGeometry<PlacementPatch>()
  const memoChanges = usePendingGeometry<MemoPatch>()
  const keepRatio = resizeMode === undefined || cropping ? placement.keepRatio : resizeMode === "ratio"
  const displayedPlacement = Object.assign({ ...placement, keepRatio }, ...placementChanges.visible)
  const pendingMemoChanges = memoChanges.visible
    .filter(({ memoId }) => memoId === memo?.id)
    .map(({ size }) => size)
  const displayedMemo: Memo | undefined = memo && Object.assign({ ...memo }, ...pendingMemoChanges)
  const { id, x, y } = displayedPlacement
  const [dragOrigin, setDragOrigin] = useState<{ x: number; y: number }>()
  const { width, height } = preview?.value ?? displayedPlacement
  const cropFrame = cropPreview?.value.frame
  const imageRect = (cropping && cropFrame) || { x: preview?.value.dx ?? 0, y: preview?.value.dy ?? 0, width, height }
  const baseRect = { x: 0, y: 0, width: displayedPlacement.width, height: displayedPlacement.height }
  const savedCrop = displayedPlacement.crop
  const cropSource = cropping ? cropSourceAtFrame(baseRect, asset, savedCrop) : undefined
  const visibleCrop = cropping ? (cropPreview?.value.source ?? cropSource) : undefined
  const baseNote = displayedMemo && attachedMemoRect(baseRect, displayedMemo)
  const note = displayedMemo && attachedMemoRect(imageRect, { ...displayedMemo, ...memoPreview?.value })
  const memoSide = displayedMemo?.side
  const inward = memoSide && oppositeSide[memoSide]
  const textBox = note && memoTextRect(note)
  const selectionRect = outline(imageRect, note)
  const outlineStroke = selected ? selectionStroke : edgeStroke
  const handlePoints = selected ? [
    ...corners.map(({ horizontalEdge, verticalEdge }) => cornerPoint(imageRect, horizontalEdge, verticalEdge)),
    ...sides.map((side) => edgePoint(imageRect, side)),
    ...(note && displayedMemo ? [edgePoint(note, displayedMemo.side)] : []),
  ] : []
  const editMemo = memo && onEditMemo ? () => onEditMemo(memo.id) : undefined
  const { accent, ink, line, background } = paint
  const sample = useMemo(() => (selected && image ? sampleSelectionImage(image, savedCrop) : undefined),
    [image, savedCrop, selected])
  const opacity = (displayedPlacement.opacity ?? defaultOpacity) / 100
  const support = sample ? selectionContrast(sample, imageRect, selectionRect, { accent, background }, opacity) : []
  const showMemoHint = selected && memoBody === ""
  const noteText = showMemoHint ? "메모 입력" : memoBody
  const memoBackground = displayedMemo?.backgroundColor ?? defaultMemoBackgroundColor

  function savePlacement(change: PlacementGeometry, value: PlacementPatch) {
    placementChanges.commit(value, () => editPlacement(id, change))
  }

  function openInspector() {
    if (!movable || !selected || cropping) return
    showInspector()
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
        const size = resize(delta)
        memoChanges.commit({ memoId: memo.id, size }, () => resizeMemo(memo.id, size))
      },
    }
  }

  return (
    <Group x={dragOrigin?.x ?? x} y={dragOrigin?.y ?? y}>
      <Group
        name="placement"
        id={id}
        draggable={movable}
        onDragStart={(event) => {
          if (event.target === event.currentTarget) setDragOrigin({ x, y })
        }}
        onDragEnd={(event) => {
          const node = event.currentTarget
          if (event.target !== node) return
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
        {image && visibleCrop && <CropGuide image={image} frame={imageRect} source={visibleCrop} />}
        <Image image={image} x={imageRect.x} y={imageRect.y} width={imageRect.width} height={imageRect.height}
          crop={visibleCrop ?? savedCrop}
          opacity={opacity} onDblClick={openInspector} />
        {note && (
          <>
            <Rect x={note.x} y={note.y} width={note.width} height={note.height} name="memo" id={displayedMemo?.id}
              onDblClick={editMemo} onDblTap={mobile ? undefined : editMemo}
              fill={memoBackground} />
            {noteText && textBox && textBox.width > 0 && textBox.height > 0 && (
              <MemoText rect={textBox} body={noteText} hint={showMemoHint}
                fill={memoInk(memoBackground, ink)}
                fontSize={displayedMemo?.fontSize ?? defaultMemoFontSize}
                typography={paint.memo} />
            )}
          </>
        )}
        <Group clipX={selectionRect.x} clipY={selectionRect.y} clipWidth={selectionRect.width} clipHeight={selectionRect.height}>
          {support.map(({ id, points, color }) => <Line key={id} points={points} stroke={color}
            strokeWidth={2 * contrastStroke} strokeScaleEnabled={false} listening={false} />)}
          <Rect x={selectionRect.x} y={selectionRect.y} width={selectionRect.width} height={selectionRect.height}
            fillEnabled={false} stroke={selected ? accent : line} strokeWidth={2 * outlineStroke}
            strokeScaleEnabled={false} />
        </Group>
        {note && memoSide && <Group clipX={note.x} clipY={note.y} clipWidth={note.width} clipHeight={note.height} listening={false}>
          <Line points={seamPoints(imageRect, memoSide)} stroke={selected ? accent : line}
            strokeWidth={2 * edgeStroke} strokeScaleEnabled={false} />
        </Group>}
        {selected && <>
          {corners.map(({ key, horizontalEdge, verticalEdge }) => {
            const pointAt = (frame: Frame) => cornerPoint(frame, horizontalEdge, verticalEdge)
            const crop = cropSource && ((delta: Point) => cropCorner(baseRect, cropSource, horizontalEdge, verticalEdge, delta))
            const move = (delta: Point) => resizeImageCorner(displayedPlacement, horizontalEdge, verticalEdge, delta)
            const touchesMemo = memoSide === horizontalEdge || memoSide === verticalEdge
            return <ResizeHandle key={key} point={pointAt(imageRect)} fill={accent} stroke={ink} draggable={movable}
              mobile={mobile} neighbors={handlePoints} touchDirection={touchesMemo ? inward : undefined}
              placementId={id} dragCancelled={dragCancelled} gesture={imageDrag(move, crop, pointAt)} />
          })}
          {sides.map((side) => {
            const pointAt = (frame: Frame) => edgePoint(frame, side)
            const axisDelta = (delta: Point) => side === "left" || side === "right" ? delta.x : delta.y
            const crop = cropSource && ((delta: Point) => cropEdge(baseRect, cropSource, side, axisDelta(delta)))
            const move = (delta: Point) => resizeImageEdge(displayedPlacement, side, axisDelta(delta))
            return <ResizeHandle key={side} point={pointAt(imageRect)} fill={accent} stroke={ink} draggable={movable}
              mobile={mobile} neighbors={handlePoints} touchDirection={side === memoSide ? inward : undefined}
              placementId={id} dragCancelled={dragCancelled} gesture={imageDrag(move, crop, pointAt)} />
          })}
          {displayedMemo && note && baseNote && (
            <ResizeHandle point={edgePoint(note, displayedMemo.side)} fill={accent} stroke={ink} draggable={movable}
              mobile={mobile} neighbors={handlePoints} touchDirection={memoSide}
              placementId={id} dragCancelled={dragCancelled} gesture={memoDrag(displayedMemo, baseNote)} />
          )}
        </>}
      </Group>
    </Group>
  )
}, sameCanvasAsset)
