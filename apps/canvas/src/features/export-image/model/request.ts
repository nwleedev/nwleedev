import { attachedMemoRect, defaultMemoBackgroundColor, defaultOpacity, readMemoBodies, type ProjectDocument, type Rect } from "@/entities/project"

import { exportBounds } from "@/shared/export"

export type ExportFormat = "png" | "jpg" | "svg"
export type MemoTypography = { fontFamily: string; lineHeightRatio: number }
export type Region = { kind: "rectangle" | "ellipse" | "freehand"; points: readonly { x: number; y: number }[] }
export type ExportImage = {
  id: string
  rect: Rect
  original: Blob
  quality: number
  opacity?: number
  crop?: Rect
  memo?: { rect: Rect; body: string; fontSize?: number; backgroundColor?: string }
}
export type ExportRequest = {
  previewOnly?: boolean
  bounds: Rect
  region?: Region
  format: ExportFormat
  quality: number
  images: readonly ExportImage[]
  ink: string
  memoTypography?: MemoTypography
}
export type ExportResult = { blob: Blob; clippedMemo: boolean }
export type RenderExport = (request: ExportRequest, signal: AbortSignal) => Promise<ExportResult>

type ExportImagesOptions = {
  includeMemos?: boolean
  memoBodies?: ReadonlyMap<string, string>
}

export function exportImages(document: ProjectDocument, { includeMemos = true, memoBodies }: ExportImagesOptions = {}): ExportImage[] {
  const assets = new Map(document.assets.map((asset) => [asset.id, asset]))
  const memos = includeMemos ? new Map(document.memos.filter(({ hidden }) => !hidden).map((memo) => [memo.placementId, memo])) : undefined
  const bodies = memos?.size ? (memoBodies ?? readMemoBodies(document.memoUpdates)) : undefined
  return [...document.placements].sort((a, b) => a.zIndex - b.zIndex).flatMap((placement) => {
    const asset = assets.get(placement.assetId)
    if (!asset) return []
    const { id, x, y, width, height, quality, crop, opacity } = placement
    const rect = { x, y, width, height }
    const memo = memos?.get(id)
    const item = { id, rect, original: asset.original, quality: quality / 100, opacity: (opacity ?? defaultOpacity) / 100, crop }
    if (!memo) return [item]
    return [{ ...item, memo: {
      rect: attachedMemoRect(rect, memo),
      body: bodies?.get(memo.id) ?? "",
      fontSize: memo.fontSize,
      backgroundColor: memo.backgroundColor ?? defaultMemoBackgroundColor,
    } }]
  })
}

export function requestBounds(images: readonly ExportImage[], margin: number, region?: Region) {
  if (!region) return exportBounds(images.flatMap(({ rect, memo }) => memo ? [rect, memo.rect] : [rect]), margin)
  const [first] = region.points
  if (!first || !region.points.some(({ x }) => x !== first.x) || !region.points.some(({ y }) => y !== first.y)) {
    return undefined
  }
  return exportBounds(region.points.map(({ x, y }) => ({ x, y, width: 0, height: 0 })), 0)
}

