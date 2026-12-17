import type Konva from "konva"
import { memo, useMemo, type PropsWithChildren, type Ref } from "react"
import { Group, Image as KonvaImage, Layer, Rect as KonvaRect } from "react-konva"

import {
  cropSourceAtFrame,
  groupContentBounds,
  type Asset,
  type MemoSide,
  type Placement,
  type ProjectDocument,
  type Rect,
} from "@/entities/project"

import type { HitHandleKind } from "../model/hit-test"
import type { ScenePreview } from "../model/scene-snapshot"
import type { SelectionState, SelectionTargetKind } from "../model/selection"
import { useOriginal } from "../model/use-original"
import type { Point, Viewport } from "../model/viewport"
import type { CanvasPaint } from "./canvas-paint"
import { ResizeHandle } from "./resize-handle"

const selectionStrokeWidth = 2
const marqueeStrokeWidth = 1
const marqueeFill = "rgba(238, 81, 101, 0.12)"
const cropGuideOpacity = 0.35

type HandleDescriptor = {
  id: HitHandleKind
  point: Point
  touchDirection?: MemoSide
}

type OutlineEntry = {
  id: string
  kind: SelectionTargetKind
  rect: Rect
}

type CropGuideProps = {
  asset: Asset
  placement: Placement
}

export type InteractionLayerProps = PropsWithChildren<{
  bindRoot?: Ref<Konva.Group>
  view?: Viewport
  document: ProjectDocument
  selection: SelectionState
  preview?: ScenePreview
  paint: CanvasPaint
  mobile: boolean
  cropMode: boolean
  marqueeRect?: Rect
  showHandles?: boolean
}>

function eightHandlesForRect(rect: Rect): HandleDescriptor[] {
  const midX = rect.x + (rect.width / 2)
  const midY = rect.y + (rect.height / 2)
  const right = rect.x + rect.width
  const bottom = rect.y + rect.height
  return [
    { id: "nw", point: { x: rect.x, y: rect.y } },
    { id: "n", point: { x: midX, y: rect.y }, touchDirection: "top" },
    { id: "ne", point: { x: right, y: rect.y } },
    { id: "e", point: { x: right, y: midY }, touchDirection: "right" },
    { id: "se", point: { x: right, y: bottom } },
    { id: "s", point: { x: midX, y: bottom }, touchDirection: "bottom" },
    { id: "sw", point: { x: rect.x, y: bottom } },
    { id: "w", point: { x: rect.x, y: midY }, touchDirection: "left" },
  ]
}

function memoHandlesForRect(rect: Rect): HandleDescriptor[] {
  const midX = rect.x + (rect.width / 2)
  const midY = rect.y + (rect.height / 2)
  const right = rect.x + rect.width
  const bottom = rect.y + rect.height
  return [
    { id: "e", point: { x: right, y: midY }, touchDirection: "right" },
    { id: "s", point: { x: midX, y: bottom }, touchDirection: "bottom" },
    { id: "se", point: { x: right, y: bottom } },
  ]
}

function resolveEffectivePlacement(placement: Placement, preview?: ScenePreview): Placement {
  const override = preview?.placements.get(placement.id)
  if (!override) return placement
  return {
    ...placement,
    x: override.x,
    y: override.y,
    width: override.width,
    height: override.height,
    crop: override.crop,
  }
}

const CropGuide = memo(function CropGuide({ asset, placement }: CropGuideProps) {
  const image = useOriginal(asset)
  if (!image) return null

  const frame: Rect = {
    x: placement.x,
    y: placement.y,
    width: placement.width,
    height: placement.height,
  }
  const source = cropSourceAtFrame(frame, asset, placement.crop)
  if (source.width === image.naturalWidth && source.height === image.naturalHeight) {
    return null
  }

  const scale = frame.width / source.width
  const x = frame.x - (source.x * scale)
  const y = frame.y - (source.y * scale)
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale

  return (
    <Group
      listening={false}
      clipFunc={(context) => {
        context.rect(x, y, width, height)
        context.rect(frame.x, frame.y, frame.width, frame.height)
        return ["evenodd"]
      }}
    >
      <KonvaImage
        image={image}
        x={x}
        y={y}
        width={width}
        height={height}
        opacity={cropGuideOpacity}
      />
    </Group>
  )
})

type SelectionHandlesProps = {
  targetKind: SelectionTargetKind
  targetId: string
  rect: Rect
  fill: string
  stroke: string
  mobile: boolean
}

const SelectionHandles = memo(function SelectionHandles({
  targetKind,
  targetId,
  rect,
  fill,
  stroke,
  mobile,
}: SelectionHandlesProps) {
  const rectX = rect.x
  const rectY = rect.y
  const rectWidth = rect.width
  const rectHeight = rect.height

  const descriptors = useMemo(() => {
    const frame = { x: rectX, y: rectY, width: rectWidth, height: rectHeight }
    return targetKind === "memo" ? memoHandlesForRect(frame) : eightHandlesForRect(frame)
  }, [targetKind, rectX, rectY, rectWidth, rectHeight])

  const neighbors = useMemo(
    () => descriptors.map((descriptor) => descriptor.point),
    [descriptors],
  )

  return (
    <>
      {descriptors.map((descriptor) => (
        <ResizeHandle
          key={`${targetId}:${descriptor.id}`}
          point={descriptor.point}
          fill={fill}
          stroke={stroke}
          mobile={mobile}
          touchDirection={descriptor.touchDirection}
          neighbors={neighbors}
          draggable={false}
          placementId={targetKind === "placement" ? targetId : undefined}
          handleId={descriptor.id}
          targetKind={targetKind}
          targetId={targetId}
        />
      ))}
    </>
  )
})

export function InteractionLayer({
  bindRoot,
  view,
  document,
  selection,
  preview,
  paint,
  mobile,
  cropMode,
  marqueeRect,
  showHandles = true,
  children,
}: InteractionLayerProps) {
  const effectivePlacements = useMemo(
    () => document.placements.map((placement) => resolveEffectivePlacement(placement, preview)),
    [document.placements, preview],
  )

  const placementById = useMemo(
    () => new Map(effectivePlacements.map((placement) => [placement.id, placement])),
    [effectivePlacements],
  )

  const assetById = useMemo(
    () => new Map(document.assets.map((asset) => [asset.id, asset])),
    [document.assets],
  )

  const membersByGroup = useMemo(() => {
    const map = new Map<string, Placement[]>()
    for (const placement of effectivePlacements) {
      if (placement.groupId === undefined) continue
      const existing = map.get(placement.groupId)
      if (existing) {
        existing.push(placement)
      } else {
        map.set(placement.groupId, [placement])
      }
    }
    return map
  }, [effectivePlacements])

  const memoById = useMemo(
    () => new Map(document.memos.map((memo) => [memo.id, memo])),
    [document.memos],
  )

  const outlines = useMemo(() => {
    const entries: OutlineEntry[] = []
    for (const id of selection.ids) {
      const groupMembers = membersByGroup.get(id)
      if (groupMembers && groupMembers.length > 0) {
        const bounds = groupContentBounds(groupMembers)
        if (bounds) {
          entries.push({ id, kind: "group", rect: bounds })
        }
        continue
      }

      const placement = placementById.get(id)
      if (placement) {
        entries.push({
          id,
          kind: "placement",
          rect: {
            x: placement.x,
            y: placement.y,
            width: placement.width,
            height: placement.height,
          },
        })
        continue
      }

      const memo = memoById.get(id)
      if (memo && memo.placementId === undefined && memo.x !== undefined && memo.y !== undefined) {
        const override = preview?.memos.get(memo.id)
        entries.push({
          id,
          kind: "memo",
          rect: {
            x: override?.x ?? memo.x,
            y: override?.y ?? memo.y,
            width: override?.width ?? memo.width,
            height: override?.height ?? memo.height,
          },
        })
      }
    }
    return entries
  }, [selection.ids, membersByGroup, placementById, memoById, preview])

  const singleTarget = selection.ids.size === 1 && outlines.length === 1 ? outlines[0] : undefined
  const activeCropPlacement = cropMode && singleTarget?.kind === "placement"
    ? placementById.get(singleTarget.id)
    : undefined
  const activeCropAsset = activeCropPlacement ? assetById.get(activeCropPlacement.assetId) : undefined

  return (
    <Layer>
      <Group
        ref={bindRoot}
        x={view?.x}
        y={view?.y}
        scaleX={view?.scale}
        scaleY={view?.scale}
      >
        {children}
        {activeCropPlacement && activeCropAsset && (
          <CropGuide asset={activeCropAsset} placement={activeCropPlacement} />
        )}
        {outlines.map((entry) => (
          <KonvaRect
            key={`outline:${entry.id}`}
            x={entry.rect.x}
            y={entry.rect.y}
            width={entry.rect.width}
            height={entry.rect.height}
            fillEnabled={false}
            stroke={paint.accent}
            strokeWidth={selectionStrokeWidth}
            strokeScaleEnabled={false}
            listening={false}
          />
        ))}
        {showHandles && singleTarget && (
          <SelectionHandles
            targetKind={singleTarget.kind}
            targetId={singleTarget.id}
            rect={singleTarget.rect}
            fill={paint.accent}
            stroke={paint.ink}
            mobile={mobile}
          />
        )}
        {marqueeRect && (
          <KonvaRect
            listening={false}
            x={marqueeRect.x}
            y={marqueeRect.y}
            width={marqueeRect.width}
            height={marqueeRect.height}
            stroke={paint.accent}
            strokeWidth={marqueeStrokeWidth}
            fill={marqueeFill}
            strokeScaleEnabled={false}
          />
        )}
      </Group>
    </Layer>
  )
}
