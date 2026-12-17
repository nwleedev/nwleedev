import {
  borderOuterBounds,
  defaultMemoBackgroundColor,
  defaultOpacity,
  groupContentBounds,
  outsideBadgeRect,
  readMemoBodies,
  resolveBorderStyle,
  resolveGroupBadgeLabel,
  resolvePlacementBadgeLabel,
  type BorderStyle,
  type Placement,
  type ProjectDocument,
  type Rect,
} from "@/entities/project"

import { exportBounds } from "@/shared/export"

import { mapPlacedAssets } from "./placed-assets"

export type ExportFormat = "png" | "jpg" | "svg"
export type MemoTypography = { fontFamily: string; lineHeightRatio: number }
export type Region = { kind: "rectangle" | "ellipse" | "freehand"; points: readonly { x: number; y: number }[] }
export type ExportBadge = { rect: Rect; label: string; kind: "image" | "group" }
export type ExportGroupFrame = { id: string; zIndex: number; bounds: Rect; border: BorderStyle; badge: ExportBadge }
export type ExportStandaloneMemo = {
  id: string
  zIndex: number
  rect: Rect
  body: string
  fontSize?: number
  backgroundColor?: string
}
export type BadgePaint = {
  surface: string
  ink: string
  border: string
  groupSurface: string
  groupBorder: string
}
export const defaultBadgePaint: BadgePaint = {
  surface: "#161416",
  ink: "#f4f2ee",
  border: "rgba(244, 242, 238, 0.72)",
  groupSurface: "#231f26",
  groupBorder: "rgba(244, 242, 238, 0.86)",
}
export type ExportImage = {
  id: string
  zIndex?: number
  groupId?: string
  rect: Rect
  original: Blob
  quality: number
  opacity?: number
  crop?: Rect
  border?: BorderStyle
  badge?: ExportBadge
}
export type ResolvedExportImage = ExportImage & {
  zIndex: number
  border: BorderStyle
  badge: ExportBadge
}
export type ExportRequest = {
  previewOnly?: boolean
  bounds: Rect
  region?: Region
  format: ExportFormat
  quality: number
  images: readonly ExportImage[]
  groups?: readonly ExportGroupFrame[]
  memos?: readonly ExportStandaloneMemo[]
  ink: string
  badgePaint?: BadgePaint
  memoTypography?: MemoTypography
}
export type ExportResult = { blob: Blob; clippedMemo: boolean }
export type RenderExport = (request: ExportRequest, signal: AbortSignal) => Promise<ExportResult>

export function exportImages(document: ProjectDocument): ResolvedExportImage[] {
  return mapPlacedAssets(document, (placement, asset) => {
    const { id, zIndex, groupId, x, y, width, height, quality, crop, opacity } = placement
    const rect = { x, y, width, height }
    const border = resolveBorderStyle(placement.border)
    const label = resolvePlacementBadgeLabel(placement)
    const badge: ExportBadge = { rect: outsideBadgeRect(rect, label), label, kind: "image" }
    return {
      id,
      zIndex,
      ...(groupId !== undefined ? { groupId } : {}),
      rect,
      original: asset.original,
      quality: quality / 100,
      opacity: (opacity ?? defaultOpacity) / 100,
      ...(crop !== undefined ? { crop } : {}),
      border,
      badge,
    }
  })
}

export function exportGroups(document: ProjectDocument): ExportGroupFrame[] {
  const groups = document.groups ?? []
  if (groups.length === 0) return []
  const assetIds = new Set(document.assets.map(({ id }) => id))
  const membersByGroup = new Map<string, Placement[]>()

  for (const placement of document.placements) {
    if (placement.groupId === undefined || !assetIds.has(placement.assetId)) continue
    const list = membersByGroup.get(placement.groupId)
    if (list) list.push(placement)
    else membersByGroup.set(placement.groupId, [placement])
  }

  const frames: ExportGroupFrame[] = []
  groups.forEach((group, index) => {
    const members = membersByGroup.get(group.id)
    if (!members || members.length === 0) return
    const bounds = groupContentBounds(members)
    if (!bounds) return
    const border = resolveBorderStyle(group.border)
    const label = resolveGroupBadgeLabel({ label: group.label, order: index + 1 })
    const badge: ExportBadge = { rect: outsideBadgeRect(bounds, label), label, kind: "group" }
    frames.push({
      id: group.id,
      zIndex: group.zIndex,
      bounds,
      border,
      badge,
    })
  })
  return frames
}

export function exportStandaloneMemos(
  document: ProjectDocument,
  memoBodies?: ReadonlyMap<string, string>,
): ExportStandaloneMemo[] {
  const candidates = document.memos.filter(
    (memo) => (memo.hidden !== true) && (memo.x !== undefined) && (memo.y !== undefined),
  )
  if (candidates.length === 0) return []
  const bodies = memoBodies ?? readMemoBodies(document.memoUpdates)
  const items: ExportStandaloneMemo[] = []

  for (const memo of candidates) {
    if (memo.x === undefined || memo.y === undefined) continue
    items.push({
      id: memo.id,
      zIndex: memo.zIndex ?? 0,
      rect: { x: memo.x, y: memo.y, width: memo.width, height: memo.height },
      body: bodies.get(memo.id) ?? "",
      ...(memo.fontSize !== undefined ? { fontSize: memo.fontSize } : {}),
      backgroundColor: memo.backgroundColor ?? defaultMemoBackgroundColor,
    })
  }
  return items.sort((left, right) => left.zIndex - right.zIndex)
}

export function requestBounds(
  images: readonly ExportImage[],
  margin: number,
  region?: Region,
  groups?: readonly ExportGroupFrame[],
  memos?: readonly ExportStandaloneMemo[],
) {
  if (!region) {
    const rects: Rect[] = []
    for (const image of images) {
      rects.push(image.rect)
      if (image.badge) rects.push(image.badge.rect)
    }
    if (groups) {
      for (const group of groups) {
        const strokeWidth = group.border.enabled ? group.border.width : 0
        rects.push(borderOuterBounds(group.bounds, strokeWidth), group.badge.rect)
      }
    }
    if (memos) {
      for (const memo of memos) {
        rects.push(memo.rect)
      }
    }
    return exportBounds(rects, margin)
  }
  const [first] = region.points
  if (!first || !region.points.some(({ x }) => x !== first.x) || !region.points.some(({ y }) => y !== first.y)) {
    return undefined
  }
  return exportBounds(region.points.map(({ x, y }) => ({ x, y, width: 0, height: 0 })), 0)
}

