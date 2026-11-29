import type { ProjectDocument, Rect } from "@/entities/project"

export const defaultPreviewZoom = 100

export type ExportSelectionState = {
  contentKey: string
  applied?: Rect
  draft?: Rect
}

export type ExportSelectionAction =
  | { type: "open" }
  | { type: "cancel" }
  | { type: "reset" }
  | { type: "change"; region: Rect }
  | { type: "apply"; bounds: Rect }

export function exportContentKey(document: ProjectDocument, memoBodies: ReadonlyMap<string, string>): string {
  const assets = new Map(document.assets.map((asset) => [asset.id, asset]))
  const memos = new Map(document.memos.map((memo) => [memo.placementId, memo]))
  const content = [...document.placements].sort((a, b) => a.zIndex - b.zIndex).flatMap((placement) => {
    const asset = assets.get(placement.assetId)
    if (!asset) return []

    const memo = memos.get(placement.id)
    const memoContent = memo && [
      memo.side,
      memo.width,
      memo.height,
      memo.fontSize ?? 16,
      memo.backgroundColor?.toUpperCase(),
      Boolean(memo.hidden),
      memoBodies.get(memo.id) ?? "",
    ]

    return [[
      asset.id,
      asset.mimeType,
      asset.originalWidth,
      asset.originalHeight,
      asset.original.size,
      asset.original.type,
      placement.x,
      placement.y,
      placement.width,
      placement.height,
      Boolean(placement.keepRatio),
      placement.crop ? [placement.crop.x, placement.crop.y, placement.crop.width, placement.crop.height] : null,
      placement.quality / 100,
      placement.opacity,
      memoContent ?? null,
    ]]
  })

  return JSON.stringify(content)
}

export function selectionForContent(state: ExportSelectionState | undefined, contentKey: string): ExportSelectionState {
  if (state?.contentKey === contentKey) return state
  return { contentKey }
}

export function sameRect(left: Rect, right: Rect) {
  return left.x === right.x && left.y === right.y && left.width === right.width && left.height === right.height
}

export function updateExportSelection(
  state: ExportSelectionState | undefined,
  contentKey: string,
  action: ExportSelectionAction,
): ExportSelectionState {
  const current = selectionForContent(state, contentKey)

  if (action.type === "reset") return { contentKey }
  if (action.type === "open") {
    return current.applied ? { contentKey, applied: current.applied, draft: current.applied } : { contentKey }
  }
  if (action.type === "cancel") {
    return current.applied ? { contentKey, applied: current.applied } : { contentKey }
  }
  if (action.type === "change") {
    if (current.applied) return { contentKey, applied: current.applied, draft: action.region }
    return { contentKey, draft: action.region }
  }

  const region = current.draft ?? current.applied
  if (!region || sameRect(region, action.bounds)) return { contentKey }
  return { contentKey, applied: region }
}
